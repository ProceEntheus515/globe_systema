# CRO - Global Threat Intelligence Visualizer

## Introducción
Este proyecto fue diseñado específicamente para la visualización en tiempo real y a nivel corporativo de volúmenes masivos de datos (Logs de IP, Consultas DNS y Actividad de Red Externa). A diferencia de los mapas tradicionales, esta interfaz ha sido rediseñada para erradicar la fatiga visual de los operadores del CRO (Centro de Respuesta y Operaciones).

El globo terráqueo sirve como un motor de correlación de inteligencia de amenazas, permitiendo a los analistas de ciberseguridad rastrear el origen, el volumen y la distribución estructural de los ataques en milisegundos sin sobrecarga cognitiva.

## Fundamentos del Diseño Táctico

### 1. Sistema de Agrupación Tridimensional (HexBins)
**Problema:** Procesar cientos de resoluciones DNS o conexiones IP por minuto genera una lluvia de puntos, banderas y textos superpuestos. Es inmanejable para el ojo humano.
**Solución Arquitectónica:** 
Se emplea la tecnología lógica de HexBins 3D. El motor dinámico fragmenta el globo entero en pequeñas celdas hexagonales. A medida que las IPs de red fluyen e "impactan" el globo en localizaciones aleatorias geográficas:
- El hexágono **acumula** el volumen total de tráfico.
- Si una zona recibe picos atípicos (anomalía de volumen / DDoS / Flood Resolutivo), el hexágono incrementará drásticamente su altitud espacial (como una torre) y cambiará su espectro de color verde cian de "Seguro" a un espectro Rojo de amenaza severa.
- El analista puede identificar instantáneamente ataques coordinados en áreas globales (ej., Europa del Este).

### 2. Trazado Correlacional Grafado de Redes Externas (Laser Arcs)
**Problema:** Una consulta aislada de DNS no nos cuenta una historia sin correlación de por medio.
**Solución Arquitectónica:**
No dependemos de la topología de la red interna. Si un log A y un log B comparten el mismo origen, el mismo ISP, una red Anycast, o se descubrió que ambas pertenecen a un ASN marcado en herramientas OSINT como malicioso (ej: AlienVault OTX, Shodan), el globo dispara un modelo correlacional.
- Se crea inmediatamente un **Arco de Fuego Transcontinental**, una fibra óptica virtual que mapea físicamente y conecta las instancias que se hablan entre sí (por ejemplo, los clientes de la red Zombie Botnet impactando un DNS o Centro de Datos principal).

### 3. Vigilancia Autónoma (Auto-Pilot Cinematográfico)
**Problema:** Forzar la rotación del globo en cada ping marea estrepitosamente a los ingenieros si hay más de 30 "pings" por minuto. 
**Solución Arquitectónica:** 
El globo posee una órbita pasiva estabilizada automatizada con rotación mínima. Actúa como un *Holomapa Pasivo*. Si el ingeniero necesita detener la rotación o explorar un ataque, usará libremente el cursor (ratón). De otra forma operará como visualización ambiental pasiva para displays masivos del SOC/CRO.

## Arquitectura Base
- **Motor:** Node.js (Vite + React)
- **Capa Visual Primaria:** Three.js / WebGL / React-Globe.gl
- **Material de Malla Topográfica:** Vectores de formato GeoJSON (Evita la pixelación mediante procesado matemático durante los zooms operacionales de emergencia).
- **Mapeo Fito-Geográfico Superficial:** Superficie Blue Marble con sombras especulares controladas para el contraste diurno. Reflexión metálica neutra.

**Estado Operativo:** ACTIVO
