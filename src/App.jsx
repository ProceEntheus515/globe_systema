import React, { useState, useEffect, useRef } from 'react';
import Globe from 'react-globe.gl';

export default function App() {
  const globeRef = useRef();
  
  // Data Vectorial de Países y Rejilla
  const [countries, setCountries] = useState({ features: [] });
  // Guardamos el hexágono clickeado para mostrar el Holograma Físico 2D
  const [selectedHex, setSelectedHex] = useState(null);
  // Generamos matemáticamente la rejilla (Meridianos y Paralelos)
  const [gridData, setGridData] = useState([]);
  
  // Usaremos un Map ref para super optimización de HexBins (agrupar puntos permanentes y eliminar estática)
  const heatmapGrid = useRef({});
  const [hexData, setHexData] = useState([]);
  // Sistema de Correlación (Arcos de Tráfico)
  const [arcsData, setArcsData] = useState([]);
  const [isAutoRotateEnabled, setIsAutoRotateEnabled] = useState(true);

  // Cargar Topología de Fronteras y Centrar Cámara
  useEffect(() => {
    // 1. Inyectamos las animaciones CSS globales para el "Heli-Tooltip Futuro"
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

    // 2. Carga de Países (Capturamos posibles caídas de red o bloqueos CORS por HMR)
    fetch('https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson')
      .then(res => res.json())
      .then(data => {
        setCountries(data);
        if (globeRef.current) {
          globeRef.current.pointOfView({ lat: -34.6192, lng: -58.4244, altitude: 1.8 }, 2500);
          
          // Globo Base Sólido (Abismo oscuro)
          const mat = globeRef.current.globeMaterial();
          mat.color.set('#000b18');
          mat.wireframe = false;       // Quitamos la grilla triangular sucia de la malla base
          mat.transparent = false;     // Sólido para no ver la grilla del lado opuesto de la tierra
        }
      })
      .catch(err => console.warn("Error cargando GeoJSON (normal tras muchos hot-reloads):", err));
  }, []);

  // Centros de Alta Densidad Poblacional / Servidores para no dibujar logs en el océano
  const LAND_CENTERS = [
    { lat: 39.8, lng: -98.5 },   // USA Central
    { lat: 51.0, lng: 10.0 },    // Europa Central
    { lat: 35.8, lng: 104.1 },   // China Central
    { lat: -23.5, lng: -46.6 },  // Brasil (SE)
    { lat: 20.5, lng: 78.9 },    // India
    { lat: 35.6, lng: 139.6 },   // Tokyo, Japón
    { lat: -25.2, lng: 133.7 },  // Australia
    { lat: -34.6, lng: -58.3 }   // Argentina
  ];

  // Motor Generador de Logs Realista (Simulador Centrado en Salida DNS desde Buenos Aires)
  useEffect(() => {
    const HOME_LAT = -34.61921225901732; // Base de Monitoreo Central (SOC en BsAs)
    const HOME_LNG = -58.424454035690246;

    // Optimizando para 60 FPS: El intervalo ahora es de 1000ms (1 render completo por segundo en vez de dos).
    const interval = setInterval(() => {
      // 1. Destinos de DNS (16 destinos por segundo mantienen el ratio de ~1000 logs/min)
      const newEndpoints = Array.from({ length: 16 }).map(() => {
        const center = LAND_CENTERS[Math.floor(Math.random() * LAND_CENTERS.length)];
        // Esparcimiento con desviación
        return {
          lat: center.lat + (Math.random() - 0.5) * 15,
          lng: center.lng + (Math.random() - 0.5) * 20
        };
      });

      // 2. Trazado Periférico (Líneas Ultra Finas y Elegantes)
      const newArcs = newEndpoints.slice(0, 3).map(dest => ({
        startLat: HOME_LAT,
        startLng: HOME_LNG,
        endLat: dest.lat,
        endLng: dest.lng,
        // Gradiente limpio: Semi transparente en casa, a Cyan puro en destino
        color: ['rgba(0, 255, 255, 0.05)', 'rgba(0, 255, 255, 1)']
      }));

      // Sistema de Diccionario Acumulativo (Con decaimiento de zonas frías)
      newEndpoints.forEach(pt => {
        const gridKey = `${Math.round(pt.lat/2)*2}_${Math.round(pt.lng/2)*2}`;
        if (!heatmapGrid.current[gridKey]) {
          heatmapGrid.current[gridKey] = { lat: pt.lat, lng: pt.lng, weight: 15 };
        } else {
          heatmapGrid.current[gridKey].weight += 10;
        }
      });
      
      // PURGA "CIBERNÉTICA" DE 10 SEGUNDOS (Solo afecta a la periferia / Polígonos Verdes)
      Object.keys(heatmapGrid.current).forEach(k => {
        const cell = heatmapGrid.current[k];
        
        if (cell.weight > 50) {
          // Zonas Amarillas, Naranjas y Rojas (Tráfico denso) son CASI inmortales.
          // Solo si dejan de recibir tráfico durante varios minutos empezarán a enfriarse.
          cell.weight -= 0.1;
        } else {
          // Hexágonos Verdes / Chispas pasivas:
          // Pierden 1.0 de peso por ciclo (600ms). Un impacto de "15" durará exactamente
          // 15 * 0.6s = 9 segundos en la pantalla antes de desaparecer por completo si no repite.
          cell.weight -= 1.0;
        }
        
        if (cell.weight <= 0) {
          delete heatmapGrid.current[k];
        }
      });
      
      // Enviamos TODO el historial acumulado. Sin borrar ni decaer NADA.
      setHexData(Object.values(heatmapGrid.current));
      
      // Bajamos el límite máximo simultáneo de la RAM de GPU para quitar stress de renderizado
      setArcsData(prev => [...prev.slice(-80), ...newArcs]);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Configurar Rotación Cinemática Suave (Vigilancia Autónoma)
  useEffect(() => {
    if (globeRef.current) {
      // Tomamos control nativo de ThreeJS OrbitControls
      globeRef.current.controls().autoRotate = isAutoRotateEnabled;
      globeRef.current.controls().autoRotateSpeed = 0.5; // Muy lento para no marear
    }
  }, [isAutoRotateEnabled]);

  return (
    <div style={{ width: '100vw', height: '100vh', margin: 0, padding: 0, backgroundColor: '#000010' }}>
      
      {/* HUD Superior minimalista de estado */}
      <div style={{
        position: 'absolute', top: 20, right: 20, zIndex: 10,
        color: '#00ffcc', fontFamily: 'monospace', fontSize: '13px',
        background: 'transparent', textAlign: 'right'
      }}>
        <h2>CRO GLOBAL THREAT INTELLIGENCE</h2>
        <span style={{ color: '#ff0055' }}>[LIVE]</span> LOGS INGRESANDO: ~1000/min<br/>
        CORRELACIONES A-APT ACTIVAS: {arcsData.length}<br/>
        ESTADO DE SERVIDORES: <span style={{ color: '#00ffcc' }}>OPERATIVO</span>

        <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#b8fff1' }}>Rotación automática</span>
          <label style={{ position: 'relative', display: 'inline-block', width: '44px', height: '24px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isAutoRotateEnabled}
              onChange={(event) => setIsAutoRotateEnabled(event.target.checked)}
              style={{ opacity: 0, width: 0, height: 0 }}
              aria-label="Activar o desactivar rotación automática"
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
      </div>

      {/* Globo Principal */}
      <Globe
        ref={globeRef}

        // --- SISTEMA DEL C.R.O. (Marcador de Base en Buenos Aires) ---
        ringsData={[{ lat: -34.61921225901732, lng: -58.424454035690246 }]}
        ringColor={() => '#00ff88'} // Verde puro marcando nuestro propio servidor seguro
        ringMaxRadius={2} // Radio pequeño para precisión 
        ringPropagationSpeed={1} // Onda constante de emisión
        ringRepeatPeriod={800}

        // Entorno Oscuro Espacial y Abismo Océanico (Grilla holográfica activa por Material)
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
        
        // --- REJILLA FUTURISTA NATIVA (Sin bugs y súper ligera) ---
        showGraticules={true}
        
        // 1. CAPA VECTORIAL: Continentes exactos (Altitude bajo los hexagonos para no interceptar clicks)
        polygonsData={countries.features}
        polygonAltitude={0.001}
        polygonCapColor={() => 'rgba(0, 10, 20, 0.7)'}
        polygonSideColor={() => 'rgba(0, 50, 100, 0.1)'}
        polygonStrokeColor={() => 'rgba(0, 100, 255, 0.8)'}
        onPolygonClick={() => setSelectedHex(null)}
        
        // 2. CAPA AGRUPADA (HEXBINS): resolution=2 = hexagonos mas grandes, MAS area de click
        hexBinPointsData={hexData}
        hexBinPointWeight="weight"
        hexBinResolution={2}
        hexMargin={0.3}
        
        // --- TRANSCICIÓN TERMOGRÁFICA Y EFECTO ALARMA (PULSO) ---
        hexTopColor={d => {
          const w = d.sumWeight;
          if (w >= 190) {
            // Efecto Radar: Al alcanzar masa crítica roja, entra en pulso intermitente por segundo
            const isBlink = Math.floor(Date.now() / 1000) % 2 === 0;
            return isBlink ? '#ff0033' : '#ffcccc'; // Rojo Intenso brillante -> Blanco Incandescente
          }
          if (w >= 100) return '#ff8800'; // Naranja de Alerta
          if (w >= 50) return '#ffff00';  // Amarillo Elevado
          return 'rgba(0, 255, 120, 0.7)'; // Verde base que decaerá rápido
        }}
        hexSideColor={d => {
          const w = d.sumWeight;
          if (w >= 190) {
            const isBlink = Math.floor(Date.now() / 1000) % 2 === 0;
            return isBlink ? 'rgba(255, 0, 50, 0.6)' : 'rgba(255, 0, 50, 0.2)';
          }
          if (w >= 100) return 'rgba(255, 136, 0, 0.3)';
          if (w >= 50) return 'rgba(255, 255, 0, 0.2)';
          return 'rgba(0, 255, 120, 0.1)';
        }}
        
        hexAltitude={d => Math.min(d.sumWeight * 0.001, 0.19)} 
        hexBinMerge={false}
        hexTransitionDuration={0}
        
        // CLICK: Activa el Holograma Arm+Box
        onHexBinClick={(hex) => setSelectedHex({
          lat: hex.points[0].lat,
          lng: hex.points[0].lng,
          weight: hex.sumWeight,
          id: Date.now()
        })}
        onGlobeClick={() => setSelectedHex(null)}

        // 4. CAPA HTML TÁCTICA (Brazo + Tooltip Animado)
        htmlElementsData={selectedHex ? [selectedHex] : []}
        htmlLat="lat"
        htmlLng="lng"
        htmlAltitude={0.015}
        htmlElement={d => {
          const el = document.createElement('div');
          el.style.cssText = 'position:relative; pointer-events:none; z-index:1000;';
          el.innerHTML = `
            <div style="position:absolute; bottom:0; left:0;">
              <div style="position:absolute; bottom:0; left:0; width:2px; height:100px; background:#00ffff; transform-origin:bottom; animation:growArm 0.35s cubic-bezier(0.1,1,0.1,1) forwards; box-shadow:0 0 8px #00ffff;"></div>
              <div style="position:absolute; bottom:88px; left:12px; transform-origin:top left; transform:scaleX(0) scaleY(0.01); animation:openBox 0.45s ease-out 0.35s forwards; background:rgba(0,5,15,0.9); border:1px solid #00ffff; border-left:3px solid #ff0055; padding:14px 16px; box-shadow:0 4px 20px rgba(0,255,255,0.2);">
                <div style="opacity:0; animation:revealText 0.4s ease-out 0.8s forwards; white-space:nowrap; font-family:monospace; font-size:13px; line-height:1.7; color:#00ffff;">
                  <b style="color:#fff; font-size:14px;">&gt; INTERCEPTACIÓN TÁCTICA</b><br/>
                  <span style="color:#ff0055;">ID CLUSTER&nbsp;:</span> SEC-${Math.abs(Math.round(d.lat))}-${Math.abs(Math.round(d.lng))}-${String(d.id).slice(-4)}<br/>
                  <span style="color:#ff0055;">NIVEL&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</span> <span style="color:${d.weight>=190?'#ff0033':'#ffff00'}">${d.weight>=190?'&#x26A0; CRÍTICO':'&#x25B2; ELEVADO'}</span><br/>
                  <span style="color:#ff0055;">DENSIDAD&nbsp;&nbsp;&nbsp;:</span> <b style="color:#00ffff;">${Math.round(d.weight)} PKT/s</b>
                </div>
                <div style="position:absolute;top:0;right:0;width:7px;height:7px;border-top:1px solid #00ffff;border-right:1px solid #00ffff;"></div>
                <div style="position:absolute;bottom:0;right:0;width:7px;height:7px;border-bottom:1px solid #00ffff;border-right:1px solid #00ffff;"></div>
              </div>
            </div>
          `;
          return el;
        }}

        // 3. CAPA CORRELACIONAL (LÍNEAS ULTRA FINAS)
        arcsData={arcsData}
        arcColor="color"
        arcStroke={0.15} // Restablecemos grosor ultra-elegante
        
        // --- EFECTO MÍNIMO ---
        arcDashLength={0.15}  // Segmento corto, puro y fino
        arcDashGap={2}
        arcDashInitialGap={() => 0.0}
        arcDashAnimateTime={3000}
        
        // Parábola elegante
        arcAltitudeAutoScale={0.25}
      />
    </div>
  );
}
