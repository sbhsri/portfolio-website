# Shubhansh Srivastava — Artwork Portfolio & Admin Panel

Minimal personal artwork portfolio website with a built-in Admin Panel, backed by Node.js, Express, LibSQL/SQLite (`@libsql/client`), and Cloudinary media uploads.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your Cloudinary credentials (and optional `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`):
   ```bash
   cp .env.example .env
   ```
3. Start the server:
   ```bash
   npm start
   ```
   - Public site: `http://127.0.0.1:5050/`
   - Admin panel: `http://127.0.0.1:5050/admin`

## Deploying on Vercel

1. Create a free database at [Turso](https://turso.tech/) and copy `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. Import this GitHub repository into [Vercel](https://vercel.com/).
3. Add these Environment Variables in Vercel (**Settings → Environment Variables**):
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `ADMIN_INIT_USERNAME` (e.g. `sbharts`)
   - `ADMIN_INIT_PASSWORD`
   - `SESSION_SECRET` (any random 32+ character string)
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `CLOUDINARY_FOLDER` (`shubhansh-portfolio`)
4. Deploy! Artwork uploads go directly from the Admin browser to Cloudinary, bypassing Vercel's 4.5 MB serverless body limit.
