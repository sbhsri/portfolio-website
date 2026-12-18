const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'portfolio.db');
const LEGACY_PORTFOLIO_PATH = path.join(DATA_DIR, 'portfolio.json');
const DEFAULT_PORTFOLIO_PATH = path.join(DATA_DIR, 'default-portfolio.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    subtitle TEXT NOT NULL DEFAULT '',
    cover_image TEXT NOT NULL DEFAULT '',
    hero_image TEXT NOT NULL DEFAULT '',
    visible INTEGER NOT NULL DEFAULT 1,
    meta_json TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS collection_items (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    year TEXT NOT NULL DEFAULT '',
    medium TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    layout TEXT NOT NULL DEFAULT 'framed',
    show_details INTEGER NOT NULL DEFAULT 0,
    visible INTEGER NOT NULL DEFAULT 1,
    meta_json TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    public_id TEXT NOT NULL DEFAULT '',
    provider TEXT NOT NULL,
    filename TEXT NOT NULL DEFAULT '',
    width INTEGER,
    height INTEGER,
    bytes INTEGER,
    format TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS internal_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function savePortfolio(data) {
  const settingKeys = ['site', 'navigation', 'socialLinks', 'homeSections', 'about'];
  const upsertSetting = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const insertCollection = db.prepare(`
    INSERT INTO collections (id, sort_order, title, slug, subtitle, cover_image, hero_image, visible, meta_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO collection_items (
      id, collection_id, sort_order, kind, title, year, medium, caption, description,
      image_url, layout, show_details, visible, meta_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const key of settingKeys) {
      upsertSetting.run(key, JSON.stringify(data[key] ?? {}));
    }

    db.exec('DELETE FROM collection_items');
    db.exec('DELETE FROM collections');

    const collections = Array.isArray(data.collections) ? data.collections : [];
    const seenSlugs = new Set();

    collections.forEach((col, colIdx) => {
      let slug = String(col.slug || col.id || `collection-${colIdx + 1}`).trim();
      while (seenSlugs.has(slug)) {
        slug = `${slug}-${colIdx + 1}`;
      }
      seenSlugs.add(slug);

      const {
        id,
        title,
        subtitle,
        coverImage,
        heroImage,
        visible,
        items,
        slug: _ignoredSlug,
        ...extraColMeta
      } = col;

      const colId = String(id || `col-${colIdx + 1}`);
      insertCollection.run(
        colId,
        colIdx,
        String(title || ''),
        slug,
        String(subtitle || ''),
        String(coverImage || ''),
        String(heroImage || ''),
        visible === false ? 0 : 1,
        JSON.stringify(extraColMeta)
      );

      const colItems = Array.isArray(items) ? items : [];
      colItems.forEach((item, itemIdx) => {
        const {
          id: itemId,
          kind,
          title: itemTitle,
          year,
          medium,
          caption,
          description,
          imageUrl,
          layout,
          showDetails,
          visible: itemVisible,
          ...extraItemMeta
        } = item;

        insertItem.run(
          String(itemId || `item-${colIdx}-${itemIdx}-${Date.now()}`),
          colId,
          itemIdx,
          String(kind || 'artwork'),
          String(itemTitle || ''),
          String(year || ''),
          String(medium || ''),
          String(caption || ''),
          String(description || ''),
          String(imageUrl || ''),
          String(layout || 'framed'),
          showDetails ? 1 : 0,
          itemVisible === false ? 0 : 1,
          JSON.stringify(extraItemMeta)
        );
      });
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getPortfolio() {
  const allowedKeys = new Set(['site', 'navigation', 'socialLinks', 'homeSections', 'about']);
  const settingRows = db.prepare('SELECT key, value FROM settings').all();
  const result = {
    site: {},
    navigation: [],
    socialLinks: [],
    homeSections: [],
    collections: [],
    about: {}
  };

  for (const row of settingRows) {
    if (!allowedKeys.has(row.key)) continue;
    result[row.key] = parseJsonSafe(row.value, result[row.key]);
  }

  const colRows = db.prepare('SELECT * FROM collections ORDER BY sort_order ASC').all();
  const itemRows = db.prepare('SELECT * FROM collection_items ORDER BY sort_order ASC').all();

  const itemsByCol = new Map();
  for (const item of itemRows) {
    const extra = parseJsonSafe(item.meta_json, {});
    const formatted = {
      id: item.id,
      kind: item.kind,
      title: item.title,
      year: item.year,
      medium: item.medium,
      caption: item.caption,
      description: item.description,
      imageUrl: item.image_url,
      layout: item.layout,
      showDetails: item.show_details === 1,
      visible: item.visible === 1,
      ...extra
    };
    if (!itemsByCol.has(item.collection_id)) itemsByCol.set(item.collection_id, []);
    itemsByCol.get(item.collection_id).push(formatted);
  }

  result.collections = colRows.map((col) => {
    const extra = parseJsonSafe(col.meta_json, {});
    return {
      id: col.id,
      title: col.title,
      slug: col.slug,
      subtitle: col.subtitle,
      coverImage: col.cover_image,
      heroImage: col.hero_image,
      visible: col.visible === 1,
      ...extra,
      items: itemsByCol.get(col.id) || []
    };
  });

  return result;
}

function initializeDatabase() {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM settings').get();
  if (countRow.cnt === 0) {
    const seedSource = fs.existsSync(LEGACY_PORTFOLIO_PATH)
      ? LEGACY_PORTFOLIO_PATH
      : DEFAULT_PORTFOLIO_PATH;

    if (fs.existsSync(seedSource)) {
      const seedData = JSON.parse(fs.readFileSync(seedSource, 'utf8'));
      savePortfolio(seedData);
    }
  }

  const adminCount = db.prepare('SELECT COUNT(*) AS cnt FROM admin_users').get();
  if (adminCount.cnt === 0) {
    const initUser = (process.env.ADMIN_INIT_USERNAME || 'admin').trim();
    const initPass = process.env.ADMIN_INIT_PASSWORD || crypto.randomBytes(12).toString('base64url');
    const initialHash = hashPassword(initPass);
    db.prepare('INSERT INTO admin_users (id, username, password_hash, updated_at) VALUES (1, ?, ?, ?)').run(
      initUser,
      initialHash,
      new Date().toISOString()
    );
    if (!process.env.ADMIN_INIT_PASSWORD) {
      console.log(`[Auth] Initialized admin user "${initUser}" with generated password: ${initPass}`);
    }
  }
  // Remove any legacy secret row from settings so it can never appear in portfolio JSON
  db.prepare('DELETE FROM settings WHERE key = ?').run('admin_session_secret');
}

function getOrCreateSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  const row = db.prepare('SELECT value FROM internal_secrets WHERE key = ?').get('admin_session_secret');
  if (row && row.value) {
    return row.value;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO internal_secrets (key, value) VALUES (?, ?)').run('admin_session_secret', secret);
  return secret;
}

function getAdminUser() {
  return db.prepare('SELECT id, username, password_hash AS passwordHash, updated_at AS updatedAt FROM admin_users WHERE id = 1').get();
}

function authenticateAdmin(username, password) {
  const user = getAdminUser();
  if (!user) return null;
  if (String(username || '').trim() !== user.username) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return { username: user.username, updatedAt: user.updatedAt };
}

function updateAdminCredentials({ currentPassword, newUsername, newPassword }) {
  const user = getAdminUser();
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    throw new Error('Current password is incorrect.');
  }

  const cleanUsername = String(newUsername || user.username).trim();
  if (cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters.');
  }

  let nextHash = user.passwordHash;
  if (newPassword !== undefined && newPassword !== '') {
    if (String(newPassword).length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    nextHash = hashPassword(newPassword);
  }

  const updatedAt = new Date().toISOString();
  db.prepare('UPDATE admin_users SET username = ?, password_hash = ?, updated_at = ? WHERE id = 1').run(
    cleanUsername,
    nextHash,
    updatedAt
  );
  return { username: cleanUsername, updatedAt };
}

function resetPortfolio() {
  if (!fs.existsSync(DEFAULT_PORTFOLIO_PATH)) {
    throw new Error('Default seed file not found.');
  }
  const defaults = JSON.parse(fs.readFileSync(DEFAULT_PORTFOLIO_PATH, 'utf8'));
  savePortfolio(defaults);
  return getPortfolio();
}

function insertMediaAsset(asset) {
  const stmt = db.prepare(`
    INSERT INTO media_assets (id, url, public_id, provider, filename, width, height, bytes, format, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const createdAt = new Date().toISOString();
  stmt.run(
    asset.id,
    asset.url,
    asset.publicId || '',
    asset.provider,
    asset.filename || '',
    asset.width ?? null,
    asset.height ?? null,
    asset.bytes ?? null,
    asset.format || '',
    createdAt
  );
  return { ...asset, createdAt };
}

function listMediaAssets() {
  return db
    .prepare(
      'SELECT id, url, public_id AS publicId, provider, filename, width, height, bytes, format, created_at AS createdAt FROM media_assets ORDER BY created_at DESC'
    )
    .all();
}

function getMediaAsset(id) {
  return db
    .prepare(
      'SELECT id, url, public_id AS publicId, provider, filename, width, height, bytes, format, created_at AS createdAt FROM media_assets WHERE id = ?'
    )
    .get(id);
}

function deleteMediaAsset(id) {
  db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
}

initializeDatabase();

module.exports = {
  DB_PATH,
  getPortfolio,
  savePortfolio,
  resetPortfolio,
  insertMediaAsset,
  listMediaAssets,
  getMediaAsset,
  deleteMediaAsset,
  getOrCreateSessionSecret,
  getAdminUser,
  authenticateAdmin,
  updateAdminCredentials
};
