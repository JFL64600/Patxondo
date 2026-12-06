# Patxondo

Patxondo is an independent Angular portal for the association's tools. Plakondo is its first tool,
focused on sports tournaments. The application is designed so tools can be added without making
Plakondo the portal itself or introducing a dependency on Gaia.

## Development

```bash
npm install
npm start
```

The development server is available at `http://localhost:4200/`.

## Project structure

- `src/app/app.*` — portal layout, navigation, and route configuration.
- `src/app/home` — Patxondo portal home page.
- `src/app/tools/plakondo` — Plakondo pages and tournament domain rules.
- `src/app/tools/plakondo/core/data` — Firebase-agnostic repository contract for the future event adapter.
- `src/app/shared` — UI shared by the portal and its tools, as it is introduced.
- `src/app/core` — cross-tool services, as they are introduced.

The home page is `/`; the Plakondo tool starts at `/plakondo`. Tool routes are lazy-loaded.
The portal's restrained layout is inspired by Gaia. Its default brick-red palette is based on the
Patxondo SVG supplied for the project.
The header button switches between the default light theme and a Gaia-inspired dark theme; the
choice is saved in browser local storage.

## Firebase status

Firebase is not connected yet. No Firebase SDK, project configuration, credentials, or security
rules are included. A Firebase-agnostic repository contract is prepared; event management and
persistence are deferred until Firebase is ready.

## Checks

```bash
npm run build
npm test -- --watch=false
```

## GitHub Pages deployment

The GitHub Actions workflow in `.github/workflows/pages.yml` tests and builds the application on
pull requests and deploys it on pushes to `main` or manual runs. The production build uses
`/Patxondo/` as its base path and copies `index.html` to `404.html` so Angular routes can load when
opened directly. GitHub Pages still returns HTTP 404 for those fallback responses.

To enable deployment, configure **Settings → Pages → Build and deployment → Source** as
**GitHub Actions**. The intended URL is `https://jfl64600.github.io/Patxondo/`.
GitHub Pages sites are publicly accessible. GitHub Free requires the repository to be public;
a private repository requires an eligible paid plan. No Firebase configuration is deployed.

To reproduce the Pages build locally:

```bash
npm run build:pages
```
