# Guía de Integración para Claude Code (OSINT Interno)

## Objetivo
Integrar este dashboard en un sistema OSINT interno **sin romper** el globo holográfico 3D ni el mapa holográfico 2D, y modificando lo mínimo posible.

La regla principal es: **mantener intacta la capa visual** y agregar solo los “enchufes” de datos.

---

## Stack exacto del proyecto

- `react` `^19.2.4`
- `react-dom` `^19.2.4`
- `vite` `^8.0.1`
- `three` `^0.183.2`
- `react-globe.gl` `^2.37.0`
- `d3-geo` `^3.1.1`
- `d3-selection` `^3.0.0`
- `d3-zoom` `^3.0.0`

Render:
- **3D**: WebGL/canvas (`react-globe.gl` + `three`)
- **2D**: SVG (`d3-geo` + `d3-selection` + `d3-zoom`)

---

## Arquitectura actual (qué no tocar)

Archivos críticos:
- `src/App.jsx` -> orquestación de datos + estado global de visualización.
- `src/components/HolographicMap2D.jsx` -> proyección 2D SVG y zoom/pan.
- `src/components/ViewModeSwitch.jsx` -> switch 2D/3D.
- `src/data/dnsRouteEngine.js` -> motor mock/semántico de rutas.

**No romper estos contratos visuales**:
- `arcsData` alimenta 3D y 2D.
- `hexData` alimenta hotspots/hexbins.
- `countries.features` alimenta polígonos del mundo.

---

## Contratos de datos que espera la UI

### 1) ArcRecord (arcos)
Cada arco que se renderiza debe incluir como mínimo:

```js
{
  routeId: string,        // id estable para key/dedupe
  arcId: string,          // id de compatibilidad
  createdAt: number,      // epoch ms
  expiresAt: number,      // epoch ms
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number,
  altitude: number,       // 0..1 aprox
  color: string,          // hex o rgba
  stroke: number,         // grosor lógico
  dashLength: number,     // longitud de trazo animado
  dashStart: number,      // offset inicial
  dnsDetail?: {           // opcional para drawer
    query?: string,
    client_name?: string,
    client_ip?: string,
    country?: string,
    org?: string,
    asn?: string,
    block_type?: string
  }
}
```

### 2) HexPoint (hotspots/hex)

```js
{
  lat: number,
  lng: number,
  weight: number
}
```

### 3) Countries GeoJSON
Debe respetar `FeatureCollection` con `features` válidas.

---

## Estrategia de integración recomendada (mínimo cambio)

## NO REESCRIBIR COMPONENTES
- No rehacer `HolographicMap2D.jsx`.
- No rehacer el árbol JSX de `Globe` en `App.jsx`.
- No cambiar la lógica de transición 2D/3D.

## SÍ crear capa adaptadora
Crear un módulo nuevo, por ejemplo:
- `src/integrations/osintAdapter.js`

Ese módulo debe:
1. consumir API/SSE internas del panel destino,
2. normalizar respuestas al contrato `ArcRecord` y `HexPoint`,
3. entregar datos limpios a `App.jsx`.

---

## Dónde enchufar en `App.jsx`

1. **Carga de países**: mantenerla como está.
2. **Bucle de datos**: reemplazar solo el origen de datos (mock -> adapter) manteniendo `setArcsData(...)` y `setHexData(...)`.
3. **Selecciones**: respetar `handleHexSelect` y `clearSelectedHex`.
4. **Auto-rotación**: no tocar `controls.autoRotate` ni su inicialización.

---

## Reglas de no ruptura para Claude

1. No eliminar imports de `react-globe.gl`, `three`, `d3-*`.
2. No cambiar nombres de props que consumen 2D/3D (`arcsData`, `hexData`, `countries`).
3. No introducir `NaN` en coordenadas; filtrar siempre.
4. No silenciar warnings críticos; corregir causa.
5. No reemplazar el globo 3D por SVG ni el mapa 2D por canvas.
6. Mantener `routeId` estable para deduplicación.

---

## Errores típicos y cómo evitarlos

### `Unexpected token '<' ... is not valid JSON`
La API devolvió HTML en vez de JSON.
- Verificar base URL/proxy.
- En adapter validar `Content-Type: application/json`.

### `THREE.THREE.Clock deprecated`
No ocultar warning: aplicar compatibilidad `Clock -> Timer` antes de cargar el globo.

### Arcos cruzando mal el mapa 2D
No construir paths con coordenadas arbitrarias.
- Usar interpolación geodésica y cortar saltos en antimeridiano.

### Pantalla blanca en 3D
- Proteger con ErrorBoundary.
- Verificar contexto WebGL y orden de inicialización del globo.

---

## Checklist de integración (obligatorio)

1. `npm install` sin errores.
2. `npm run build` exitoso.
3. Vista 3D carga, rota y renderiza arcos.
4. Vista 2D carga, hace zoom/pan y renderiza arcos.
5. Click en arco abre detalle (si `dnsDetail` disponible).
6. Sin errores `NaN` en SVG.
7. Sin crash por WebGL context.

---

## Prompt sugerido para Claude Code

Usar este bloque en Claude para reducir desviaciones:

```md
Integra esta app en el panel OSINT interno con cambios mínimos.

Reglas estrictas:
1) No reescribas componentes visuales principales (`App.jsx`, `HolographicMap2D.jsx`) salvo el bloque de fuente de datos.
2) Crea `src/integrations/osintAdapter.js` para conectar APIs/SSE internas.
3) Devuelve datos normalizados al contrato ArcRecord y HexPoint.
4) Mantén `arcsData`, `hexData` y `countries` como estado de entrada visual.
5) No cambies la arquitectura 3D (react-globe.gl) ni 2D (d3 SVG).
6) Si falta endpoint, implementa fallback seguro sin romper render.
7) Ejecuta build y corrige errores de integración antes de finalizar.
```

---

## Resumen operativo

Para integrar en otro sistema, no hay que “reconstruir” el mapa holográfico.
Solo hay que sustituir la fuente de datos por un adapter, respetando el contrato de arcos/hex y preservando la capa visual existente.

