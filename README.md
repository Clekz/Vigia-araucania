# 🔥 Vigía Araucanía

**Radar ciudadano en tiempo real de focos de calor, proyección de humo por viento y riesgo meteorológico 30-30-30 para la Región de La Araucanía, Chile.**

Vigía Araucanía combina detección satelital infrarroja (**NASA FIRMS — VIIRS SNPP NRT**) con meteorología local en vivo (**Open-Meteo**) y geometría geodésica (**Turf.js**) en una interfaz rápida, sin login y preparada tanto para habitantes de sectores rurales con señal inestable como para analistas técnicos.

---

## El Problema en La Araucanía

Cada verano, las provincias de **Malleco** (Lumaco, Purén, Angol, Victoria) y **Cautín** (Galvarino, Cholchol, Lautaro, Nueva Imperial, Temuco, Padre Las Casas) enfrentan episodios de alta vulnerabilidad frente a incendios forestales. En terreno surgen tres brechas críticas:

1. **Información fragmentada:** Los reportes satelitales crudos (CSV/coordenadas) son difíciles de interpretar para la ciudadanía en momentos de estrés.
2. **Desconexión entre focos y viento:** Saber dónde hay un foco no basta sin entender hacia dónde empuja el viento la columna de humo y el avance probable del fuego.
3. **Baja conectividad rural:** Durante emergencias, las redes móviles rurales colapsan y los mapas pesados con tiles dejan de cargar.

**Vigía Araucanía** resuelve estas brechas con un semáforo claro del **Factor 30-30-30**, conos vectoriales de proyección a sotavento, control de falsos positivos, Time-Lapse de 48 horas y un **Modo Baja Señal** que desmonta el mapa y opera incluso desde caché local.

---

## Arquitectura del Sistema

```text
Navegador (React 19 + Next.js App Router + Leaflet SSR-off + Turf.js)
  │
  ├── GET /api/hotspots  ──► Next.js Route Handler (caché 10 min)
  │                             ├── Lee process.env.NASA_FIRMS_MAP_KEY (solo servidor)
  │                             ├── Consulta NASA FIRMS VIIRS_SNPP_NRT (-73.6,-39.6,-70.8,-37.5 / 2 días)
  │                             └── Parsea CSV → JSON tipado en hora local America/Santiago
  │
  ├── GET /api/weather   ──► Next.js Route Handler (caché 10 min)
  │                             ├── Consulta Open-Meteo (temp, humedad, viento, dirección)
  │                             └── Calcula Índice 30-30-30 + dirección sotavento ((dir + 180) % 360)
  │
  └── localStorage       ──► Persistencia ligera (última comuna + caché offline para Modo Baja Señal)
```

### Principios de Seguridad, Privacidad y Cumplimiento (Chile / OWASP)
- **Zero-Exposure API Key:** `NASA_FIRMS_MAP_KEY` jamás se expone al cliente ni se prefija con `NEXT_PUBLIC_`.
- **Privacidad por diseño (Ley 19.628 / Ley 21.719):** Sin login, sin base de datos ni cookies de rastreo. La ubicación GPS solo se solicita con consentimiento expreso del usuario, se redondea a 3 decimales (~110 m) antes de consultar Open-Meteo y se guarda únicamente en `localStorage`.
- **Cabeceras HTTP endurecidas:** `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (`geolocation=(self)`) y `poweredByHeader: false` configurados en `next.config.ts`.
- **Protección de endpoints (`/api/*`):** Rate limiting por IP (`60 req/min`, cabeceras `X-RateLimit-*` y `429`), *timeouts* de 8 s (`AbortSignal.timeout`) en llamadas externas, caché de servidor de 10 min (`revalidate: 600`) y validación geográfica restringida al territorio de Chile en `/api/weather`.
- **Resiliencia:** Si falta la API key, falla la red o hay 0 focos activos, la app responde con claridad e invita a explorar el **Modo Simulación** (24 focos realistas evolucionando en 48 h en Malleco y Cautín bajo condiciones críticas 30-30-30).

---

## Funcionalidades Principales

- **Semáforo del Factor 30-30-30:** Evalúa en tiempo real Temperatura ≥ 30 °C, Humedad ≤ 30 % y Viento ≥ 30 km/h (`Bajo`, `Moderado`, `Alto`, `Crítico 30-30-30`) con selector de 12 comunas de La Araucanía y geolocalización GPS.
- **Conos Vectoriales de Viento y Humo:** Proyectados en dirección *sotavento* (`(windDirection + 180) % 360`), con apertura de 35° y alcance acotado entre 2 km y 14 km proporcional a velocidad del viento y potencia radiativa (FRP).
- **Filtros Inteligentes:** Control por confianza satelital (`Alta`, `Nominal`, `Baja`), slider de FRP mínimo e interruptor rápido **"Ocultar posibles falsos positivos"** (filtra aserraderos y quemas menores).
- **Time-Lapse 48 horas:** Reproducción Play/Pausa y slider por bloques de 4 horas para observar aparición, propagación y extinción de focos.
- **Modo Baja Señal:** Desmonta completamente Leaflet (cero descarga de tiles), cambia a texto de alto contraste ordenado por cercanía exacta y respalda el último reporte en `localStorage`.
- **Modo Simulación:** Escenario de verano crítico en Malleco y Cautín para demostraciones y portafolio.

---

## Configuración Local

### 1. Instalar dependencias
```bash
npm install
```

### 2. Obtener y configurar la clave gratuita de NASA FIRMS
1. Solicita una `MAP_KEY` gratuita en el portal oficial de NASA FIRMS:  
   https://firms.modaps.eosdis.nasa.gov/api/map_key/
2. Copia el archivo de ejemplo y agrega tu clave:
```bash
cp .env.example .env.local
```
3. Edita `.env.local`:
```env
NASA_FIRMS_MAP_KEY=tu_clave_real_de_nasa_firms
```
*(Nota: `.env.local` está ignorado en `.gitignore`. Si aún no tienes clave, puedes ejecutar la app igualmente y activar el **Modo Simulación** desde la barra superior).*

### 3. Ejecutar en desarrollo
```bash
npm run dev
```
Abre [http://localhost:3000](http://localhost:3000).

### 4. Compilar para producción
```bash
npm run build
npm run start
```

---

## Despliegue en Vercel

1. Sube este repositorio a GitHub/GitLab/Bitbucket.
2. Importa el proyecto en [Vercel](https://vercel.com/new) (detecta Next.js automáticamente).
3. En **Settings → Environment Variables**, agrega:
   - `NASA_FIRMS_MAP_KEY` = tu clave de NASA FIRMS.
4. Haz clic en **Deploy**. Los Route Handlers `app/api/hotspots` y `app/api/weather` aprovecharán automáticamente el caché incremental (`revalidate = 600`) en la red edge/serverless de Vercel.

---

## Stack Tecnológico

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript estricto
- **Estilos e Iconos:** Tailwind CSS v4 + `lucide-react` + tipografía `Inter` (`tabular-nums`)
- **GIS y Mapas:** `leaflet` + `react-leaflet` (`ssr: false`) + `@turf/turf`
- **Datos Abiertos:** NASA FIRMS (`VIIRS_SNPP_NRT`) + Open-Meteo Forecast API

---

## Aviso Legal

Vigía Araucanía es una herramienta ciudadana informativa de carácter **complementario**. No reemplaza los canales oficiales de **SENAPRED**, **CONAF** ni las alertas **SAE**. Ante presencia de humo o fuego, llama al **130 (CONAF)** o **132 (Bomberos)**.
