import React, { useMemo } from 'react';
import { geoEquirectangular, geoPath, geoGraticule10 } from 'd3-geo';

const VIEWPORT_WIDTH = 1440;
const VIEWPORT_HEIGHT = 720;

function createArcPath(startPoint, endPoint) {
  const controlX = (startPoint.x + endPoint.x) / 2;
  const controlY = Math.min(startPoint.y, endPoint.y) - Math.abs(endPoint.x - startPoint.x) * 0.12 - 26;
  return `M ${startPoint.x} ${startPoint.y} Q ${controlX} ${controlY} ${endPoint.x} ${endPoint.y}`;
}

export default function HolographicMap2D({
  countries,
  arcsData,
  hexData,
  selectedHex,
  onHexSelect,
  onBackgroundClick
}) {
  const mapGeoJson = useMemo(
    () => ({ type: 'FeatureCollection', features: countries?.features ?? [] }),
    [countries]
  );

  const projection = useMemo(() => {
    const projected = geoEquirectangular();
    projected.fitSize([VIEWPORT_WIDTH, VIEWPORT_HEIGHT], mapGeoJson);
    return projected;
  }, [mapGeoJson]);

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);
  const graticulePath = useMemo(() => pathGenerator(geoGraticule10()), [pathGenerator]);

  const projectedHexPoints = useMemo(() => {
    return hexData
      .map((point) => {
        const projected = projection([point.lng, point.lat]);
        if (!projected) return null;
        return { ...point, x: projected[0], y: projected[1] };
      })
      .filter(Boolean);
  }, [hexData, projection]);

  const projectedArcs = useMemo(() => {
    return arcsData
      .map((arc, index) => {
        const start = projection([arc.startLng, arc.startLat]);
        const end = projection([arc.endLng, arc.endLat]);
        if (!start || !end) return null;
        return {
          id: arc.arcLayerId || arc.arcId || `arc-fallback-${index}-${arc.startLat}-${arc.endLat}-${arc.endLng}`,
          path: createArcPath({ x: start[0], y: start[1] }, { x: end[0], y: end[1] }),
          stroke: arc.stroke ? Math.max(0.8, arc.stroke * 9) : 1.4
        };
      })
      .filter(Boolean);
  }, [arcsData, projection]);

  const projectedSelectedHex = useMemo(() => {
    if (!selectedHex) return null;
    const projected = projection([selectedHex.lng, selectedHex.lat]);
    if (!projected) return null;
    return { ...selectedHex, x: projected[0], y: projected[1] };
  }, [selectedHex, projection]);

  return (
    <div className="map2d-shell" onClick={onBackgroundClick}>
      <svg className="map2d-svg" viewBox={`0 0 ${VIEWPORT_WIDTH} ${VIEWPORT_HEIGHT}`} preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id="holoGlow">
            <feGaussianBlur stdDeviation="2.6" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g className="map2d-grid-layer">
          <path d={graticulePath || ''} className="map2d-graticule" />
        </g>

        <g className="map2d-countries-layer">
          {(mapGeoJson.features || []).map((feature, index) => (
            <path key={`country-${index}`} d={pathGenerator(feature) || ''} className="map2d-country" />
          ))}
        </g>

        <g className="map2d-arcs-layer" filter="url(#holoGlow)">
          {projectedArcs.map((arc) => (
            <path
              key={`outer-${arc.id}`}
              d={arc.path}
              className="map2d-arc map2d-arc--outer"
              pathLength={100}
              style={{ strokeWidth: arc.stroke + 0.8 }}
            />
          ))}
          {projectedArcs.map((arc) => (
            <path
              key={`inner-${arc.id}`}
              d={arc.path}
              className="map2d-arc map2d-arc--inner"
              pathLength={100}
              style={{ strokeWidth: arc.stroke }}
            />
          ))}
          {projectedArcs.map((arc) => (
            <path
              key={`head-${arc.id}`}
              d={arc.path}
              className="map2d-arc map2d-arc--head"
              pathLength={100}
              style={{ strokeWidth: arc.stroke + 1.1 }}
            />
          ))}
        </g>

        <g className="map2d-hex-layer" filter="url(#holoGlow)">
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
      </svg>

      {projectedSelectedHex ? (
        <div
          className="map2d-tooltip"
          style={{
            left: `${(projectedSelectedHex.x / VIEWPORT_WIDTH) * 100}%`,
            top: `${(projectedSelectedHex.y / VIEWPORT_HEIGHT) * 100}%`
          }}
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
