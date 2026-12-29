# Travel app backend (Cloudflare Worker)

Data lives in the private repo `askming/travel-app-data` (`db.json`, `comments.json`), and photos live in the Cloudflare R2 bucket `travel-app-photos`. This Worker (`https://travel-app-api.askming.workers.dev`) is the only thing that talks to either.

- Deploy Worker changes: `npx wrangler deploy` (from this folder)
- Rotate secrets (run in a real terminal, since it prompts): `npx wrangler secret put GITHUB_TOKEN | OWNER_PASSWORD | SESSION_SECRET`
  - `GITHUB_TOKEN`: fine-grained token, `travel-app-data` repo only, Contents read/write. It expires yearly, so renew it before then.
  - Changing `SESSION_SECRET` signs out every device.
- Local dev: the project-root `.env.local` needs `VITE_API_URL=https://travel-app-api.askming.workers.dev`
- `../scripts/migrate-from-supabase.mjs`: the one-time import from Supabase (done 2026-12-29).
