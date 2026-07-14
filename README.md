# Medical-2

Ohio Community Health Risk Prioritization Dashboard.

This repository contains a static dashboard for county-level health burden prioritization in Ohio. The dashboard uses precomputed research outputs prepared from SatHealth and County Health Rankings data.

## Run the website

```bash
cd web
npm run dev
```

Open:

```text
http://127.0.0.1:3000
```

If `npm` is not needed, the same website can be served directly:

```bash
python3 -m http.server 3000 -d web
```

## Validate

```bash
cd web
npm run check
```

or from the repository root:

```bash
npm run build
npm run check
```

## Deploy on Vercel

The website source lives in `web/`, so Vercel is configured by `vercel.json` at the repository root:

- Build command: `npm run build`
- Output directory: `web`
- Framework preset: Other

Do not set the Vercel root directory to `web` unless you also update the build command and output directory.

## Data note

The website uses static web-ready data under `web/public/data/`. Results represent predictive associations at the county level and should not be interpreted as causal relationships or individual health risk.
