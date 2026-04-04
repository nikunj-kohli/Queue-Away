# Queue Away Rebuild

This project is rebuilt with:

- `client`: React + Vite (JS) frontend, preserving the previous UI.
- `backend`: Node + Express API with a single environment file.

## Folder Structure

```
client/
backend/
```

## Run Locally

1. Install dependencies:

```bash
npm install --prefix client
npm install --prefix backend
```

2. Start backend:

```bash
npm run dev --prefix backend
```

3. Start client:

```bash
npm run dev --prefix client
```

Client runs on `http://localhost:5173` and backend runs on `http://localhost:5000`.

## Environment

Only one `.env` is used and it is in `backend/.env`.

## Deployment

Recommended setup:

- Frontend: Cloudflare Pages
- Backend: Render Web Service
- Database/Auth: existing Supabase project

### Frontend on Cloudflare Pages

Build settings:

- Build command: `npm ci && npm run build --prefix client`
- Build output directory: `client/dist`
- Root directory: repository root

Required environment variables:

- `VITE_API_BASE_URL` = your Render backend URL, for example `https://queue-away-api.onrender.com/api`
- `VITE_SUPABASE_URL` = your Supabase project URL
- `VITE_SUPABASE_ANON_KEY` = your Supabase anon key

Important:

- The frontend uses BrowserRouter, so Cloudflare Pages must serve `client/public/_redirects` for SPA fallback.
- Add your Cloudflare domain to Supabase Auth redirect URLs.

### Backend on Render

Service settings:

- Runtime: Node
- Build command: `npm ci --prefix backend`
- Start command: `npm start --prefix backend`
- Root directory: repository root, or set service root to `backend`

Required environment variables:

- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `CLIENT_URLS` should include your Cloudflare domain, for example `https://queue-away.pages.dev,https://your-custom-domain.com`

### Left before deployment

1. Create the Render backend service and verify it returns `/api/health`.
2. Create the Cloudflare Pages site and point `VITE_API_BASE_URL` at the Render URL.
3. Add the Cloudflare site URL to Supabase Auth allowed redirect URLs.
4. Update `CLIENT_URLS` on Render to include the Cloudflare domain(s).
5. Do one production login and one booking/acceptance flow end-to-end.
