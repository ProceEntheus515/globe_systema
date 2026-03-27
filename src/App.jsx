import React, { useEffect, useRef, useState } from 'react';
import HolographicMap2D from './components/HolographicMap2D';
import ViewModeSwitch from './components/ViewModeSwitch';
import './App.css';

const HOME_COORDINATE = { lat: -34.61921225901732, lng: -58.424454035690246 };
const LAND_CENTERS = [
  { lat: 39.8, lng: -98.5 },
  { lat: 51.0, lng: 10.0 },
  { lat: 35.8, lng: 104.1 },
  { lat: -23.5, lng: -46.6 },
  { lat: 20.5, lng: 78.9 },
  { lat: 35.6, lng: 139.6 },
  { lat: -25.2, lng: 133.7 },
  { lat: -34.6, lng: -58.3 }
];

const DATA_ENGINE_CONFIG = {
  ENDPOINTS_PER_TICK: 8,
  ARCS_PER_TICK: 1,
  MAX_ACTIVE_HEX_CELLS: 220,
  MAX_ARCS_HISTORY: 18,
  TICK_MS: 1200,
  ARC_TTL_MS: 5200
};

const createEndpointNearCenter = () => {
  const center = LAND_CENTERS[Math.floor(Math.random() * LAND_CENTERS.length)];
  return {
    lat: center.lat + (Math.random() - 0.5) * 6,
    lng: center.lng + (Math.random() - 0.5) * 8
  };
};

const isNearAnyLandCenter = (point) =>
  LAND_CENTERS.some((center) => {
    const latDistance = Math.abs(point.lat - center.lat);
    const lngDistance = Math.abs(point.lng - center.lng);
    return latDistance <= 5 && lngDistance <= 7;
  });

const calculateArcAltitude = ({ startLat, startLng, endLat, endLng }) => {
  const latDistance = Math.abs(endLat - startLat);
  const lngDistance = Math.abs(endLng - startLng);
  const normalizedDistance = Math.min((latDistance + lngDistance) / 220, 1);
  return 0.3 + normalizedDistance * 0.22;
};

const buildArcSegment = ({ startPoint, endPoint, arcId, createdAt }) => ({
  arcId,
  createdAt,
  expiresAt: createdAt + DATA_ENGINE_CONFIG.ARC_TTL_MS,
  startLat: startPoint.lat,
  startLng: startPoint.lng,
  endLat: endPoint.lat,
  endLng: endPoint.lng,
  altitude: calculateArcAltitude({
    startLat: startPoint.lat,
    startLng: startPoint.lng,
    endLat: endPoint.lat,
    endLng: endPoint.lng
  }),
  colorOuter: '#FFD000',
  colorInner: '#FFD000',
  dashStart: 0
});

const shouldRouteViaPacific = (destination) => destination.lng >= 70 && destination.lat >= 5;

const buildMockArcs = ({ endpoints, getNextArcId }) => {
  const createdAt = Date.now();
  return endpoints.slice(0, DATA_ENGINE_CONFIG.ARCS_PER_TICK).flatMap((destination) => {
    if (!shouldRouteViaPacific(destination)) {
      return [
        buildArcSegment({
          startPoint: HOME_COORDINATE,
          endPoint: destination,
          arcId: getNextArcId(),
          createdAt
        })
      ];
    }

    const pacificWaypoint = { lat: -26, lng: -150 };
    return [
      buildArcSegment({
        startPoint: HOME_COORDINATE,
        endPoint: pacificWaypoint,
        arcId: getNextArcId(),
        createdAt
      }),
      buildArcSegment({
        startPoint: pacificWaypoint,
        endPoint: destination,
        arcId: getNextArcId(),
        createdAt
      })
    ];
  });
};

const toMeteorLayers = (arcs) =>
  arcs.flatMap((arc) => [
    {
      ...arc,
      arcLayerId: `${arc.arcId}-outer`,
      color: arc.colorOuter,
      stroke: 0.14,
      dashLength: 0.26
    },
    {
      ...arc,
      arcLayerId: `${arc.arcId}-inner`,
      color: arc.colorInner,
      stroke: 0.09,
      dashLength: 0.2
    }
  ]);

export default function App() {
  const globeRef = useRef();
  const heatmapGrid = useRef({});
  const arcSequenceRef = useRef(0);
  const lastHexClickTimestampRef = useRef(0);

  const [countries, setCountries] = useState({ features: [] });
  const [selectedHex, setSelectedHex] = useState(null);
  const [hexData, setHexData] = useState([]);
  const [arcsData, setArcsData] = useState([]);
  const [GlobeComponent, setGlobeComponent] = useState(null);
  const [isAutoRotateEnabled, setIsAutoRotateEnabled] = useState(true);
  const [viewMode, setViewMode] = useState('globe3d');

  useEffect(() => {
    let isMounted = true;

    const loadGlobeWithTimerCompatibility = async () => {
      const threeModule = await import('three');
      if (threeModule?.Timer) {
        // Compatibilidad explícita: exponemos un namespace global que mapea Clock -> Timer.
        const threeCompatNamespace = { ...threeModule, Clock: threeModule.Timer };
        threeCompatNamespace.THREE = threeCompatNamespace;
        globalThis.THREE = threeCompatNamespace;
      }

      const globeModule = await import('react-globe.gl');
      if (!isMounted) return;
      setGlobeComponent(() => globeModule.default);
    };

    loadGlobeWithTimerCompatibility().catch((error) => {
      console.error('No se pudo cargar react-globe.gl con compatibilidad Timer:', error);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!document.getElementById('cyber-styles')) {
      const style = document.createElement('style');
      style.id = 'cyber-styles';
      style.innerHTML = `
        @keyframes growArm {
          0% { transform: scaleY(0); }
          100% { transform: scaleY(1); }
        }
        @keyframes openBox {
          0% { transform: scaleX(0) scaleY(0.01); opacity: 0; }
          40% { transform: scaleX(1) scaleY(0.01); opacity: 1; }
          100% { transform: scaleX(1) scaleY(1); opacity: 1; }
        }
        @keyframes revealText {
          0% { opacity: 0; filter: blur(4px); }
          100% { opacity: 1; filter: blur(0px); text-shadow: 0 0 8px rgba(0,255,255,0.6); }
        }
      `;
      document.head.appendChild(style);
    }

    fetch(
      'https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson'
    )
      .then((res) => res.json())
      .then((data) => {
        setCountries(data);
        if (!globeRef.current) return;
        globeRef.current.pointOfView({ lat: -34.6192, lng: -58.4244, altitude: 1.8 }, 2500);

        if (typeof globeRef.current.globeMaterial !== 'function') {
          return;
        }

        const globeMaterial = globeRef.current.globeMaterial();
        if (!globeMaterial || !globeMaterial.color) return;
        globeMaterial.color.set('#000b18');
        globeMaterial.wireframe = false;
        globeMaterial.transparent = false;
      })
      .catch((err) => console.warn('Error cargando GeoJSON (normal tras muchos hot-reloads):', err));
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      const endpoints = Array.from({ length: DATA_ENGINE_CONFIG.ENDPOINTS_PER_TICK }).map(() => {
        const candidate = createEndpointNearCenter();
        if (isNearAnyLandCenter(candidate)) return candidate;
        return LAND_CENTERS[Math.floor(Math.random() * LAND_CENTERS.length)];
      });

      const getNextArcId = () => {
        arcSequenceRef.current += 1;
        return `arc-${arcSequenceRef.current}`;
      };
      const arcSegments = buildMockArcs({ endpoints, getNextArcId });

      endpoints.forEach((point) => {
        const gridKey = `${Math.round(point.lat / 2) * 2}_${Math.round(point.lng / 2) * 2}`;
        if (!heatmapGrid.current[gridKey]) {
          heatmapGrid.current[gridKey] = { lat: point.lat, lng: point.lng, weight: 15 };
        } else {
          heatmapGrid.current[gridKey].weight += 10;
        }
      });

      Object.keys(heatmapGrid.current).forEach((gridKey) => {
        const cell = heatmapGrid.current[gridKey];
        if (cell.weight > 50) {
          cell.weight -= 0.1;
        } else {
          cell.weight -= 1;
        }
        if (cell.weight <= 0) {
          delete heatmapGrid.current[gridKey];
        }
      });

      const activeCells = Object.values(heatmapGrid.current);
      if (activeCells.length > DATA_ENGINE_CONFIG.MAX_ACTIVE_HEX_CELLS) {
        activeCells.sort((a, b) => b.weight - a.weight);
        setHexData(activeCells.slice(0, DATA_ENGINE_CONFIG.MAX_ACTIVE_HEX_CELLS));
      } else {
        setHexData(activeCells);
      }

      const layeredArcs = toMeteorLayers(arcSegments);
      setArcsData((previousArcs) => {
        const now = Date.now();
        const aliveArcs = previousArcs.filter((arc) => !arc.expiresAt || arc.expiresAt > now);
        return [...aliveArcs.slice(-DATA_ENGINE_CONFIG.MAX_ARCS_HISTORY), ...layeredArcs];
      });
    }, DATA_ENGINE_CONFIG.TICK_MS);

    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!globeRef.current) return;
    const controls = globeRef.current.controls();
    controls.autoRotate = isAutoRotateEnabled;
    controls.autoRotateSpeed = 0.5;
  }, [isAutoRotateEnabled]);

  const shouldIgnoreImmediateClear = () => Date.now() - lastHexClickTimestampRef.current < 180;

  const handleHexSelect = (hex) => {
    lastHexClickTimestampRef.current = Date.now();
    setSelectedHex({
      lat: hex.lat,
      lng: hex.lng,
      weight: hex.weight,
      id: Date.now()
    });
  };

  const clearSelectedHex = () => {
    if (shouldIgnoreImmediateClear()) return;
    setSelectedHex(null);
  };

  return (
    <div className="app-root">
      <div className="hud-panel">
        <h2>CRO GLOBAL THREAT INTELLIGENCE</h2>
        <span className="hud-live">[LIVE]</span> LOGS INGRESANDO: ~1000/min
        <br />
        CORRELACIONES A-APT ACTIVAS: {arcsData.length}
        <br />
        ESTADO DE SERVIDORES: <span className="hud-server-ok">OPERATIVO</span>

        <div className="hud-control-row">
          <span style={{ color: '#b8fff1' }}>Rotacion automatica</span>
          <label style={{ position: 'relative', display: 'inline-block', width: '44px', height: '24px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isAutoRotateEnabled}
              onChange={(event) => setIsAutoRotateEnabled(event.target.checked)}
              style={{ opacity: 0, width: 0, height: 0 }}
              aria-label="Activar o desactivar rotacion automatica"
            />
            <span
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '999px',
                backgroundColor: isAutoRotateEnabled ? '#00ff88' : '#34414d',
                boxShadow: isAutoRotateEnabled ? '0 0 10px rgba(0,255,136,0.6)' : 'none',
                transition: 'background-color 0.2s ease'
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: '3px',
                left: isAutoRotateEnabled ? '23px' : '3px',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                transition: 'left 0.2s ease'
              }}
            />
          </label>
          <span style={{ minWidth: '30px', textAlign: 'left', color: isAutoRotateEnabled ? '#00ff88' : '#ff6b6b' }}>
            {isAutoRotateEnabled ? 'ON' : 'OFF'}
          </span>
        </div>

        <div className="hud-control-row">
          <span style={{ color: '#b8fff1' }}>Vista</span>
          <ViewModeSwitch viewMode={viewMode} onChange={setViewMode} />
        </div>
      </div>

      <div className={`scene-layer ${viewMode === 'globe3d' ? 'is-visible' : 'is-hidden'}`}>
        {GlobeComponent ? (
          <GlobeComponent
          ref={globeRef}
          ringsData={[HOME_COORDINATE]}
          ringColor={() => '#00ff88'}
          ringMaxRadius={2}
          ringPropagationSpeed={1}
          ringRepeatPeriod={800}
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
          backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
          showGraticules={true}
          polygonsData={countries.features}
          polygonAltitude={0.001}
          polygonCapColor={() => 'rgba(0, 10, 20, 0.7)'}
          polygonSideColor={() => 'rgba(0, 50, 100, 0.1)'}
          polygonStrokeColor={() => 'rgba(0, 100, 255, 0.8)'}
          onPolygonClick={clearSelectedHex}
          hexBinPointsData={hexData}
          hexBinPointWeight="weight"
          hexBinResolution={2}
          hexMargin={0.3}
          hexTopColor={(hex) => {
            const weight = hex.sumWeight;
            if (weight >= 190) return '#ff0033';
            if (weight >= 100) return '#ff8800';
            if (weight >= 50) return '#ffff00';
            return 'rgba(0, 255, 120, 0.7)';
          }}
          hexSideColor={(hex) => {
            const weight = hex.sumWeight;
            if (weight >= 190) return 'rgba(255, 0, 50, 0.4)';
            if (weight >= 100) return 'rgba(255, 136, 0, 0.3)';
            if (weight >= 50) return 'rgba(255, 255, 0, 0.2)';
            return 'rgba(0, 255, 120, 0.1)';
          }}
          hexAltitude={(hex) => Math.min(hex.sumWeight * 0.001, 0.19)}
          hexBinMerge={false}
          hexTransitionDuration={0}
          onHexBinClick={(hex) => {
            handleHexSelect({
              lat: hex.points[0].lat,
              lng: hex.points[0].lng,
              weight: hex.sumWeight
            });
          }}
          onGlobeClick={clearSelectedHex}
          htmlElementsData={selectedHex ? [selectedHex] : []}
          htmlLat="lat"
          htmlLng="lng"
          htmlAltitude={0.015}
          htmlElement={(data) => {
            const element = document.createElement('div');
            element.style.cssText = 'position:relative; pointer-events:none; z-index:1000;';
            element.innerHTML = `
              <div style="position:absolute; bottom:0; left:0;">
                <div style="position:absolute; bottom:0; left:0; width:2px; height:100px; background:#00ffff; transform-origin:bottom; animation:growArm 0.35s cubic-bezier(0.1,1,0.1,1) forwards; box-shadow:0 0 8px #00ffff;"></div>
                <div style="position:absolute; bottom:88px; left:12px; transform-origin:top left; transform:scaleX(0) scaleY(0.01); animation:openBox 0.45s ease-out 0.35s forwards; background:rgba(0,5,15,0.9); border:1px solid #00ffff; border-left:3px solid #ff0055; padding:14px 16px; box-shadow:0 4px 20px rgba(0,255,255,0.2);">
                  <div style="opacity:0; animation:revealText 0.4s ease-out 0.8s forwards; white-space:nowrap; font-family:monospace; font-size:13px; line-height:1.7; color:#00ffff;">
                    <b style="color:#fff; font-size:14px;">&gt; INTERCEPTACION TACTICA</b><br/>
                    <span style="color:#ff0055;">ID CLUSTER&nbsp;:</span> SEC-${Math.abs(Math.round(data.lat))}-${Math.abs(Math.round(data.lng))}-${String(data.id).slice(-4)}<br/>
                    <span style="color:#ff0055;">NIVEL&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</span> <span style="color:${data.weight >= 190 ? '#ff0033' : '#ffff00'}">${data.weight >= 190 ? 'CRITICO' : 'ELEVADO'}</span><br/>
                    <span style="color:#ff0055;">DENSIDAD&nbsp;&nbsp;&nbsp;:</span> <b style="color:#00ffff;">${Math.round(data.weight)} PKT/s</b>
                  </div>
                </div>
              </div>
            `;
            return element;
          }}
          arcsData={arcsData}
          arcColor="color"
          arcStroke="stroke"
          arcDashLength="dashLength"
          arcDashGap={1.4}
          arcDashInitialGap="dashStart"
          arcDashAnimateTime={4800}
          arcAltitude="altitude"
          />
        ) : null}
      </div>

      <div className={`scene-layer ${viewMode === 'map2d' ? 'is-visible' : 'is-hidden'}`}>
        <HolographicMap2D
          countries={countries}
          arcsData={arcsData}
          hexData={hexData}
          selectedHex={selectedHex}
          onHexSelect={handleHexSelect}
          onBackgroundClick={clearSelectedHex}
        />
      </div>
    </div>
  );
}
