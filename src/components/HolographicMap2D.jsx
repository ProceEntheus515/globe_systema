import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoGraticule10, geoDistance, geoInterpolate } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';

const VIEWPORT_WIDTH = 1440;
const VIEWPORT_HEIGHT = 720;
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const isFiniteCoordinate = (value) => Number.isFinite(value);
const WRAP_SPLIT_THRESHOLD = VIEWPORT_WIDTH * 0.34;

function buildGeodesicArcPath(startCoordinate, endCoordinate, projection) {
  const angularDistance = geoDistance(startCoordinate, endCoordinate);
  const interpolation = geoInterpolate(startCoordinate, endCoordinate);
  const sampleSteps = Math.min(64, Math.max(16, Math.ceil((angularDistance / Math.PI) * 58)));

  let pathSegments = '';
  let previousPoint = null;
  for (let index = 0; index <= sampleSteps; index += 1) {
    const progress = index / sampleSteps;
    const geographicPoint = interpolation(progress);
    const projectedPoint = projection(geographicPoint);
    if (!projectedPoint) continue;
    if (!isFiniteCoordinate(projectedPoint[0]) || !isFiniteCoordinate(projectedPoint[1])) continue;

    const hasWrapJump =
      previousPoint !== null && Math.abs(projectedPoint[0] - previousPoint[0]) > WRAP_SPLIT_THRESHOLD;
    if (previousPoint === null || hasWrapJump) {
      pathSegments += `${pathSegments ? ' ' : ''}M ${projectedPoint[0]} ${projectedPoint[1]}`;
    } else {
      pathSegments += ` L ${projectedPoint[0]} ${projectedPoint[1]}`;
    }
    previousPoint = projectedPoint;
  }

  return pathSegments;
}

export default function HolographicMap2D({
  countries,
  arcsData,
  hexData,
  selectedHex,
  onHexSelect,
  onBackgroundClick
}) {
  const svgRef = useRef(null);
  const mapTransformGroupRef = useRef(null);
  const tooltipRef = useRef(null);
  const zoomBehaviorRef = useRef(null);
  const zoomTransformRef = useRef(zoomIdentity);
  const selectedHexProjectionRef = useRef(null);
  const zoomRafRef = useRef(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [isPanning, setIsPanning] = useState(false);

  const mapGeoJson = useMemo(
    () => ({ type: 'FeatureCollection', features: countries?.features ?? [] }),
    [countries]
  );
  const hasCountryFeatures = mapGeoJson.features.length > 0;

  const projection = useMemo(() => {
    const projected = geoNaturalEarth1();
    if (hasCountryFeatures) {
      projected.fitSize([VIEWPORT_WIDTH, VIEWPORT_HEIGHT], mapGeoJson);
    } else {
      // Fallback estable mientras carga GeoJSON para evitar NaN en paths.
      projected.scale(229).translate([VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2]);
    }
    return projected;
  }, [mapGeoJson, hasCountryFeatures]);

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);
  const graticulePath = useMemo(() => {
    const path = pathGenerator(geoGraticule10());
    if (!path || path.includes('NaN')) return '';
    return path;
  }, [pathGenerator]);

  const projectedHexPoints = useMemo(() => {
    return hexData
      .map((point) => {
        const projected = projection([point.lng, point.lat]);
        if (!projected) return null;
        if (!isFiniteCoordinate(projected[0]) || !isFiniteCoordinate(projected[1])) return null;
        return { ...point, x: projected[0], y: projected[1] };
      })
      .filter(Boolean);
  }, [hexData, projection]);

  const projectedArcs = useMemo(() => {
    return arcsData
      .map((arc, index) => {
        const startCoordinate = [arc.startLng, arc.startLat];
        const endCoordinate = [arc.endLng, arc.endLat];
        const arcPath = buildGeodesicArcPath(startCoordinate, endCoordinate, projection);
        if (!arcPath) return null;
        return {
          id: arc.routeId || arc.arcId || `arc-fallback-${index}-${arc.startLat}-${arc.endLat}-${arc.endLng}`,
          path: arcPath,
          stroke: arc.stroke ? Math.max(0.8, arc.stroke * 9) : 1.4,
          color: arc.color || '#FFD000'
        };
      })
      .filter((arc) => arc && arc.path && !arc.path.includes('NaN'))
      .filter(Boolean);
  }, [arcsData, projection]);

  const projectedSelectedHex = useMemo(() => {
    if (!selectedHex) return null;
    const projected = projection([selectedHex.lng, selectedHex.lat]);
    if (!projected) return null;
    if (!isFiniteCoordinate(projected[0]) || !isFiniteCoordinate(projected[1])) return null;
    return { ...selectedHex, x: projected[0], y: projected[1] };
  }, [selectedHex, projection]);

  const updateTooltipPosition = () => {
    if (!tooltipRef.current || !selectedHexProjectionRef.current) return;
    const transform = zoomTransformRef.current;
    const projected = selectedHexProjectionRef.current;
    const transformedX = projected.x * transform.k + transform.x;
    const transformedY = projected.y * transform.k + transform.y;
    tooltipRef.current.style.left = `${(transformedX / VIEWPORT_WIDTH) * 100}%`;
    tooltipRef.current.style.top = `${(transformedY / VIEWPORT_HEIGHT) * 100}%`;
  };

  const scheduleZoomUiUpdate = () => {
    if (zoomRafRef.current) return;
    zoomRafRef.current = requestAnimationFrame(() => {
      zoomRafRef.current = null;
      setZoomScale(zoomTransformRef.current.k);
      updateTooltipPosition();
    });
  };

  useEffect(() => {
    if (!svgRef.current) return;

    const svgSelection = select(svgRef.current);
    const zoomBehavior = zoom()
      .scaleExtent([MIN_ZOOM, MAX_ZOOM])
      .translateExtent([
        [0, 0],
        [VIEWPORT_WIDTH, VIEWPORT_HEIGHT]
      ])
      .on('start', () => {
        setIsPanning(true);
      })
      .on('zoom', (event) => {
        zoomTransformRef.current = event.transform;
        if (mapTransformGroupRef.current) {
          mapTransformGroupRef.current.setAttribute('transform', event.transform.toString());
        }
        scheduleZoomUiUpdate();
      })
      .on('end', () => {
        setIsPanning(false);
      });

    zoomBehaviorRef.current = zoomBehavior;
    svgSelection.call(zoomBehavior).on('dblclick.zoom', null);

    return () => {
      if (zoomRafRef.current) {
        cancelAnimationFrame(zoomRafRef.current);
      }
      svgSelection.on('.zoom', null);
    };
  }, []);

  useEffect(() => {
    selectedHexProjectionRef.current = projectedSelectedHex;
    updateTooltipPosition();
  }, [projectedSelectedHex]);

  const applyZoom = (nextScale) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const clampedScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale));
    const currentTransform = zoomTransformRef.current;
    const viewportCenter = [VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2];
    const newTransform = zoomIdentity
      .translate(currentTransform.x, currentTransform.y)
      .scale(clampedScale);

    select(svgRef.current)
      .transition()
      .duration(180)
      .call(zoomBehaviorRef.current.transform, newTransform, viewportCenter);
  };

  const handleZoomIn = () => applyZoom(zoomTransformRef.current.k * 1.25);
  const handleZoomOut = () => applyZoom(zoomTransformRef.current.k / 1.25);
  const handleZoomReset = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomBehaviorRef.current.transform, zoomIdentity);
  };

  return (
    <div className="map2d-shell" onClick={onBackgroundClick}>
      <div className="map2d-zoom-controls">
        <button type="button" onClick={handleZoomIn} aria-label="Acercar mapa 2D">
          +
        </button>
        <button type="button" onClick={handleZoomOut} aria-label="Alejar mapa 2D">
          -
        </button>
        <button type="button" onClick={handleZoomReset} aria-label="Restablecer zoom de mapa 2D">
          Reset
        </button>
        <span>{zoomScale.toFixed(2)}x</span>
      </div>

      <svg
        ref={svgRef}
        className="map2d-svg"
        viewBox={`0 0 ${VIEWPORT_WIDTH} ${VIEWPORT_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <filter id="holoGlow">
            <feGaussianBlur stdDeviation="2.6" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g ref={mapTransformGroupRef} transform="translate(0,0) scale(1)">
          <g className="map2d-grid-layer">
          <path d={graticulePath || ''} className="map2d-graticule" />
          </g>

          <g className="map2d-countries-layer">
            {(mapGeoJson.features || []).map((feature, index) => {
              const countryPath = pathGenerator(feature) || '';
              if (!countryPath || countryPath.includes('NaN')) return null;
              return <path key={`country-${index}`} d={countryPath} className="map2d-country" />;
            })}
          </g>

          <g className={`map2d-arcs-layer ${isPanning ? 'is-panning' : ''}`} filter="url(#holoGlow)">
            {projectedArcs.map((arc) => (
              <path
                key={`single-${arc.id}`}
                d={arc.path}
                className="map2d-arc map2d-arc--single"
                pathLength={100}
                style={{ strokeWidth: Math.max(1.1, arc.stroke), stroke: arc.color }}
              />
            ))}
          </g>

          <g className="map2d-hex-layer">
            {projectedHexPoints.map((point, index) => {
              const pointRadius = Math.min(8, 2 + point.weight * 0.03);
              const toneClass = point.weight >= 100 ? 'is-hot' : point.weight >= 50 ? 'is-warm' : 'is-cool';
              return (
                <circle
                  key={`hex-${index}`}
                  cx={point.x}
                  cy={point.y}
                  r={pointRadius}
                  className={`map2d-hotspot ${toneClass}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onHexSelect({ lat: point.lat, lng: point.lng, weight: point.weight, id: Date.now() });
                  }}
                />
              );
            })}
          </g>

          {projectedSelectedHex ? (
            <g className="map2d-selection-layer" filter="url(#holoGlow)">
              <circle cx={projectedSelectedHex.x} cy={projectedSelectedHex.y} r="11" className="map2d-selection-ring" />
              <line
                x1={projectedSelectedHex.x}
                y1={projectedSelectedHex.y}
                x2={projectedSelectedHex.x + 34}
                y2={projectedSelectedHex.y - 34}
                className="map2d-selection-arm"
              />
            </g>
          ) : null}
        </g>
      </svg>

      {projectedSelectedHex ? (
        <div
          ref={tooltipRef}
          className="map2d-tooltip"
          style={{ left: '0%', top: '0%' }}
        >
          <b>&gt; INTERCEPTACION TACTICA</b>
          <div>
            <span>ID CLUSTER:</span> SEC-{Math.abs(Math.round(projectedSelectedHex.lat))}-
            {Math.abs(Math.round(projectedSelectedHex.lng))}
          </div>
          <div>
            <span>NIVEL:</span> {projectedSelectedHex.weight >= 190 ? 'CRITICO' : 'ELEVADO'}
          </div>
          <div>
            <span>DENSIDAD:</span> {Math.round(projectedSelectedHex.weight)} PKT/s
          </div>
        </div>
      ) : null}
    </div>
  );
}
