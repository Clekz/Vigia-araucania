# Vigía Araucanía

Radar web de acceso público para monitorear focos de calor satelitales, dirección del humo y riesgo meteorológico de incendios forestales en la Región de La Araucanía, Chile.

## Qué resuelve

Durante el verano, las provincias de Malleco y Cautín concentran episodios de rápida propagación de incendios forestales. En esos momentos suelen aparecer tres problemas prácticos: los datos satelitales sin procesar son difíciles de interpretar para cualquier persona, ver un punto en el mapa no explica hacia dónde empuja el viento el humo o el fuego, y en sectores rurales la señal móvil colapsa justo cuando se necesita información rápida.

Vigía Araucanía traduce datos satelitales y meteorológicos abiertos en una vista clara, sin registro ni cuentas, pensada tanto para uso ciudadano en teléfono como para revisión técnica.

## Qué incluye la aplicación

- **Semáforo del Factor 30-30-30:** evalúa en tiempo real temperatura (30 °C o más), humedad relativa (30% o menos) y viento (30 km/h o más) para 12 comunas de La Araucanía o desde la ubicación GPS del usuario, clasificando el riesgo en Bajo, Moderado, Alto o Crítico 30-30-30.
- **Mapa con proyección de humo a sotavento:** cada foco satelital muestra su intensidad térmica (FRP en MW) y proyecta un cono vectorial de 35 grados hacia donde avanza el viento (`(dirección + 180) % 360`), con un alcance estimado entre 2 km y 14 km.
- **Control de falsos positivos:** filtros por nivel de confianza satelital, potencia radiativa mínima e interruptor rápido para ocultar señales débiles típicas de aserraderos, techos calientes o quemas menores.
- **Time-Lapse de 48 horas:** barra temporal dividida en bloques de 4 horas con reproducción automática para observar aparición, avance o extinción de focos.
- **Modo Baja Señal:** desmonta completamente el mapa para no descargar imágenes, cambia a una lista de texto de alto contraste ordenada por distancia exacta a la comuna o usuario, y respalda el último reporte en el dispositivo (`localStorage`) para seguir operando si se corta la conexión.
- **Modo Simulación:** permite activar un escenario realista de verano crítico en Malleco y Cautín (24 focos evolucionando en 48 horas bajo condiciones 30-30-30), útil para demostraciones o cuando no hay focos activos en vivo.

## Arquitectura técnica

La aplicación está construida con **Next.js (App Router)**, **React 19**, **TypeScript estricto**, **Tailwind CSS**, **Leaflet / React-Leaflet** (cargado solo en cliente con `ssr: false`) y **Turf.js** para cálculos geodésicos. No utiliza base de datos ni autenticación.

```text
Cliente (Next.js + Leaflet + Turf.js)
  |
  |-- GET /api/hotspots --> NASA FIRMS (VIIRS_SNPP_NRT, últimos 2 días, bbox La Araucanía)
  |                         Parseo CSV -> JSON en servidor con hora America/Santiago
  |
  |-- GET /api/weather  --> Open-Meteo (temperatura, humedad, viento y dirección)
  |                         Evaluación 30-30-30 y cálculo de dirección a sotavento
  |
  +-- localStorage      --> Última comuna elegida y caché local para Modo Baja Señal
```

### Seguridad y privacidad

- **Claves solo en servidor:** `NASA_FIRMS_MAP_KEY` se lee exclusivamente en el backend y nunca se expone al navegador.
- **Privacidad por diseño (Ley 19.628 / Ley 21.719):** no recopila datos personales, no usa cookies ni rastreadores. El GPS solo se solicita tras acción explícita del usuario, se redondea a 3 decimales (~110 m) antes de consultar clima y nunca se almacena en un servidor.
- **Endurecimiento HTTP y protección de APIs:** `next.config.ts` aplica `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `Permissions-Policy`. Los endpoints en `/api/*` incorporan caché de 10 minutos (`revalidate: 600`), timeouts de 8 segundos, límite de tasa por IP (`60 req/min`) y validación geográfica restringida a Chile.

## Instalación local

Requisitos: Node.js 20 o superior.

```bash
npm install
cp .env.example .env.local
```

1. Solicita una clave gratuita de NASA FIRMS en https://firms.modaps.eosdis.nasa.gov/api/map_key/ y pégala en `.env.local`:

```env
NASA_FIRMS_MAP_KEY=tu_clave_aqui
```

2. Inicia el servidor de desarrollo:

```bash
npm run dev
```

Abre `http://localhost:3000`. Si aún no configuras la clave de NASA FIRMS, la aplicación funciona de igual forma activando el Modo Simulación desde la barra superior.

Para compilar y probar el build de producción:

```bash
npm run build
npm run start
```

## Despliegue

El repositorio está listo para desplegarse directamente en **Vercel** (o alternativas compatibles con Next.js como Netlify, Railway o Render):

1. Importa el repositorio desde GitHub en Vercel.
2. Agrega `NASA_FIRMS_MAP_KEY` en **Settings -> Environment Variables** (nunca subas `.env.local` al repositorio).
3. Ejecuta el despliegue. Cada `git push` a `main` actualizará producción automáticamente.

## Aviso legal

Vigía Araucanía es una herramienta informativa ciudadana de carácter complementario. No constituye un sistema oficial de alerta ni sustituye los reportes o instrucciones de **SENAPRED**, **CONAF** ni las alertas **SAE**. Ante humo o fuego cercano, llama al **130 (CONAF)** o **132 (Bomberos)**.
