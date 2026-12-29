# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Backend

Data lives in the private repo `askming/travel-app-data` (`db.json`, `comments.json`), and photos live in the Cloudflare R2 bucket `travel-app-photos`. The Cloudflare Worker in `worker/` (`https://travel-app-api.askming.workers.dev`) is the only thing that talks to either.

- Deploy Worker changes: `cd worker && npx wrangler deploy`
- Rotate secrets (run in a real terminal, since it prompts): `npx wrangler secret put GITHUB_TOKEN | OWNER_PASSWORD | SESSION_SECRET`
  - `GITHUB_TOKEN`: fine-grained token, `travel-app-data` repo only, Contents read/write. It expires yearly, so renew it before then.
  - Changing `SESSION_SECRET` signs out every device.
- Local dev: `.env.local` needs `VITE_API_URL=https://travel-app-api.askming.workers.dev`
- `scripts/migrate-from-supabase.mjs`: the one-time import from Supabase (done 2026-12-29).
