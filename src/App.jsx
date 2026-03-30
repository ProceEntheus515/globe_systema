import React, { useCallback, useEffect, useRef, useState } from 'react';
import HolographicMap2D from './components/HolographicMap2D';
import GlobeErrorBoundary from './components/GlobeErrorBoundary';
import ViewModeSwitch from './components/ViewModeSwitch';
import { buildDnsTick, DNS_ENGINE_DEFAULTS, HOME_RESOLVER_COORDINATE } from './data/dnsRouteEngine';
import './App.css';

const DATA_ENGINE_CONFIG = {
  EVENTS_PER_TICK: DNS_ENGINE_DEFAULTS.eventsPerTick,
  MAX_ACTIVE_HEX_CELLS: 220,
  MAX_ACTIVE_ROUTES: DNS_ENGINE_DEFAULTS.maxActiveRoutes,
  DEDUPE_WINDOW_MS: DNS_ENGINE_DEFAULTS.dedupeWindowMs,
  TICK_MS: 1200
};
const SCENE_TRANSITION_MS = 260;

export default function App() {
  const globeRef = useRef();
  const heatmapGrid = useRef({});
  const dnsSequenceRef = useRef(0);
  const routeCacheRef = useRef([]);
  const lastHexClickTimestampRef = useRef(0);
  const hasCenteredRef = useRef(false);

  const [countries, setCountries] = useState({ features: [] });
  const [selectedHex, setSelectedHex] = useState(null);
  const [hexData, setHexData] = useState([]);
  const [arcsData, setArcsData] = useState([]);
  const [dnsAuditMetrics, setDnsAuditMetrics] = useState({
    generatedEvents: 0,
    incomingRoutes: 0,
    uniqueRoutes: 0,
    dedupedRoutes: 0,
    expiredRoutes: 0
  });
  const [isAutoRotateEnabled, setIsAutoRotateEnabled] = useState(true);
  const [viewMode, setViewMode] = useState('globe3d');
  const [mountedScenes, setMountedScenes] = useState({ globe3d: true, map2d: false });
  const [globeInstanceKey, setGlobeInstanceKey] = useState(0);
  const [GlobeComponent, setGlobeComponent] = useState(null);

  const applyGlobeRuntimeConfig = useCallback(() => {
    if (!globeRef.current) return false;

    if (typeof globeRef.current.controls === 'function') {
      const controls = globeRef.current.controls();
      controls.autoRotate = isAutoRotateEnabled;
      controls.autoRotateSpeed = 0.5;
    }

    if (!hasCenteredRef.current && countries?.features?.length > 0) {
      globeRef.current.pointOfView(
        { lat: HOME_RESOLVER_COORDINATE.lat, lng: HOME_RESOLVER_COORDINATE.lng, altitude: 1.8 },
        2500
      );
      hasCenteredRef.current = true;
    }

    if (typeof globeRef.current.globeMaterial === 'function') {
      const globeMaterial = globeRef.current.globeMaterial();
      if (globeMaterial?.color) {
        globeMaterial.color.set('#000b18');
        globeMaterial.wireframe = false;
        globeMaterial.transparent = false;
      }
    }

    return true;
  }, [countries, isAutoRotateEnabled]);

  useEffect(() => {
    let isMounted = true;

    const loadGlobeWithTimerCompatibility = async () => {
      const threeModule = await import('three');
      if (threeModule?.Timer) {
        // Compatibilidad explícita para evitar warnings de Clock deprecado en dependencias del globo.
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

    const DATASET_URLS = [
      'https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_50m_admin_0_countries.geojson',
      'https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson'
    ];

    const fetchCountriesGeoJson = async () => {
      let lastError = null;
      for (const datasetUrl of DATASET_URLS) {
        try {
          const response = await fetch(datasetUrl);
          if (!response.ok) {
            throw new Error(`No se pudo cargar ${datasetUrl}: ${response.status}`);
          }
          return await response.json();
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError || new Error('No se pudo cargar ningún dataset de países');
    };

    fetchCountriesGeoJson()
      .then((data) => {
        setCountries(data);
      })
      .catch((err) => console.warn('Error cargando GeoJSON (normal tras muchos hot-reloads):', err));
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      const now = Date.now();
      const tickResult = buildDnsTick({
        now,
        previousRoutes: routeCacheRef.current,
        sequence: dnsSequenceRef.current,
        config: {
          eventsPerTick: DATA_ENGINE_CONFIG.EVENTS_PER_TICK,
          dedupeWindowMs: DATA_ENGINE_CONFIG.DEDUPE_WINDOW_MS,
          maxActiveRoutes: DATA_ENGINE_CONFIG.MAX_ACTIVE_ROUTES
        }
      });
      dnsSequenceRef.current = tickResult.nextSequence;
      routeCacheRef.current = tickResult.activeRoutes;
      setArcsData(tickResult.renderRoutes);
      setDnsAuditMetrics(tickResult.metrics);

      tickResult.destinationPoints.forEach((point) => {
        const gridKey = `${Math.round(point.lat / 2) * 2}_${Math.round(point.lng / 2) * 2}`;
        if (!heatmapGrid.current[gridKey]) {
          heatmapGrid.current[gridKey] = { lat: point.lat, lng: point.lng, weight: point.weight };
        } else {
          heatmapGrid.current[gridKey].weight += point.weight;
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
    }, DATA_ENGINE_CONFIG.TICK_MS);

    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    setMountedScenes((previousScenes) => ({ ...previousScenes, [viewMode]: true }));
    const hiddenScene = viewMode === 'globe3d' ? 'map2d' : 'globe3d';
    const unmountTimerId = setTimeout(() => {
      setMountedScenes((previousScenes) => ({ ...previousScenes, [hiddenScene]: false }));
    }, SCENE_TRANSITION_MS + 40);
    if (viewMode === 'globe3d') {
      setGlobeInstanceKey((previousKey) => previousKey + 1);
    }
    return () => clearTimeout(unmountTimerId);
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'globe3d') return;

    let attempts = 0;
    const maxAttempts = 30;
    const retryIntervalId = setInterval(() => {
      attempts += 1;
      const didApply = applyGlobeRuntimeConfig();
      if (didApply || attempts >= maxAttempts) {
        clearInterval(retryIntervalId);
      }
    }, 80);

    return () => clearInterval(retryIntervalId);
  }, [applyGlobeRuntimeConfig, globeInstanceKey, GlobeComponent, viewMode]);

  useEffect(() => {
    // Cuando remonta una nueva instancia del globo permitimos recentrado inicial una sola vez.
    hasCenteredRef.current = false;
  }, [globeInstanceKey]);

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
        RUTAS DNS ACTIVAS (UNICAS): {arcsData.length}
        <br />
        EVENTOS/TICK: {dnsAuditMetrics.generatedEvents} | DEDUPE: {dnsAuditMetrics.dedupedRoutes} | EXPIRADAS:{' '}
        {dnsAuditMetrics.expiredRoutes}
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

      {mountedScenes.globe3d ? (
        <div className={`scene-layer ${viewMode === 'globe3d' ? 'is-visible' : 'is-hidden'}`}>
          <GlobeErrorBoundary key={`boundary-${globeInstanceKey}`}>
            {GlobeComponent ? (
              <GlobeComponent
                key={`globe-${globeInstanceKey}`}
                ref={globeRef}
                ringsData={[HOME_RESOLVER_COORDINATE]}
                ringColor={() => '#00ff88'}
                ringMaxRadius={2}
                ringPropagationSpeed={1}
                ringRepeatPeriod={800}
                globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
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
                arcDashAnimateTime={1000}
                arcAltitude="altitude"
                onGlobeReady={applyGlobeRuntimeConfig}
              />
            ) : null}
          </GlobeErrorBoundary>
        </div>
      ) : null}

      {mountedScenes.map2d ? (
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
      ) : null}
    </div>
  );
}
