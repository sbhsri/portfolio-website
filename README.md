# Shubhansh Srivastava — Artwork Portfolio & Admin Panel

Minimal personal artwork portfolio website with a built-in Admin Panel, backed by Node.js, Express, SQLite (`node:sqlite`), and Cloudinary media uploads.

## Setup

1. Install dependencies (requires Node.js 22+):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Cloudinary credentials (and optional initial admin credentials):
   ```bash
   cp .env.example .env
   ```
3. Start the server:
   ```bash
   npm start
   ```
   - Public site: `http://127.0.0.1:5050/`
   - Admin panel: `http://127.0.0.1:5050/admin`
