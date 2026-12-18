require('dotenv').config();

const express = require('express');
const multer = require('multer');
const { v2: cloudinary } = require('cloudinary');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();

const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!process.env.VERCEL) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const CLOUD_NAME = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const API_KEY = (process.env.CLOUDINARY_API_KEY || '').trim();
const API_SECRET = (process.env.CLOUDINARY_API_SECRET || '').trim();
const CLOUDINARY_FOLDER = (process.env.CLOUDINARY_FOLDER || 'shubhansh-portfolio').trim();
const HAS_CLOUDINARY = Boolean(CLOUD_NAME && API_KEY && API_SECRET);

if (HAS_CLOUDINARY) {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
    secure: true
  });
}

const ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 35 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return cb(new Error('Unsupported image format. Allowed: png, jpg, jpeg, webp, gif, svg, avif.'));
    }
    cb(null, true);
  }
});

app.use(express.json({ limit: '10mb' }));
app.use(
  express.static(PUBLIC_DIR, {
    setHeaders: (res, filePath) => {
      if (/\.(html|js|css)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

const SESSION_COOKIE = 'portfolio_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function signSessionToken(payloadObj, secret) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const secret = await db.getOrCreateSessionSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || !parsed.exp || Date.now() > parsed.exp) return null;
    const admin = await db.getAdminUser();
    if (!admin || parsed.username !== admin.username || parsed.updatedAt !== admin.updatedAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function setSessionCookie(res, adminInfo) {
  const secret = await db.getOrCreateSessionSecret();
  const token = signSessionToken(
    {
      username: adminInfo.username,
      updatedAt: adminInfo.updatedAt,
      exp: Date.now() + SESSION_TTL_MS
    },
    secret
  );
  const isProdHttps = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
  const secureFlag = isProdHttps ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureFlag}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

async function getAuthenticatedAdmin(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[SESSION_COOKIE]);
}

async function requireAdmin(req, res, next) {
  try {
    const session = await getAuthenticatedAdmin(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.admin = session;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

function sanitizeFilenameBase(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const base = path
    .basename(originalName, ext)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return { base: base || 'artwork', ext };
}

function uploadToCloudinary(buffer, baseName) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: CLOUDINARY_FOLDER,
        resource_type: 'image',
        use_filename: true,
        unique_filename: true,
        filename_override: baseName
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

function deleteLocalUploadUrl(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const fileName = url.slice('/uploads/'.length);
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    return;
  }
  const fullPath = path.resolve(UPLOADS_DIR, fileName);
  if (fullPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep) && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    await db.ensureInitialized();
    res.json({
      ok: true,
      db: db.DB_MODE,
      mediaProvider: HAS_CLOUDINARY ? 'cloudinary' : 'local',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const session = await getAuthenticatedAdmin(req);
    if (!session) {
      return res.json({ authenticated: false, username: null });
    }
    res.json({ authenticated: true, username: session.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const admin = await db.authenticateAdmin(username, password);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    await setSessionCookie(res, admin);
    res.json({ ok: true, username: admin.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAdmin, async (req, res) => {
  const { currentPassword, newUsername, newPassword } = req.body || {};
  try {
    const updated = await db.updateAdminCredentials({ currentPassword, newUsername, newPassword });
    await setSessionCookie(res, updated);
    res.json({ ok: true, username: updated.username });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/storage/status', requireAdmin, (_req, res) => {
  const dbLabel =
    db.DB_MODE === 'turso'
      ? 'Turso Cloud SQLite'
      : db.DB_MODE === 'vercel-tmp'
      ? 'Temporary /tmp SQLite (Add TURSO_DATABASE_URL in Vercel Env Vars for persistence!)'
      : 'Local SQLite (data/portfolio.db)';

  res.json({
    db: dbLabel,
    dbMode: db.DB_MODE,
    mediaProvider: HAS_CLOUDINARY ? 'cloudinary' : 'local',
    cloudName: HAS_CLOUDINARY ? CLOUD_NAME : null,
    folder: HAS_CLOUDINARY ? CLOUDINARY_FOLDER : 'public/uploads/'
  });
});

app.get('/api/portfolio', async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await db.getPortfolio());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/portfolio', requireAdmin, async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Portfolio payload must be a JSON object.' });
  }
  try {
    await db.savePortfolio(req.body);
    res.json(await db.getPortfolio());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/reset', requireAdmin, async (_req, res) => {
  try {
    res.json(await db.resetPortfolio());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Direct-to-Cloudinary signature endpoint (bypasses Vercel 4.5 MB serverless body limit)
app.post('/api/upload/signature', requireAdmin, (_req, res) => {
  if (!HAS_CLOUDINARY) {
    return res.json({ direct: false });
  }
  const timestamp = Math.round(Date.now() / 1000);
  const paramsToSign = { timestamp, folder: CLOUDINARY_FOLDER };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, API_SECRET);
  res.json({
    direct: true,
    signature,
    timestamp,
    cloudName: CLOUD_NAME,
    apiKey: API_KEY,
    folder: CLOUDINARY_FOLDER
  });
});

app.post('/api/media/register', requireAdmin, async (req, res) => {
  const { url, publicId, filename, width, height, bytes, format } = req.body || {};
  if (!url) {
    return res.status(400).json({ error: 'Missing media url.' });
  }
  try {
    const id = `med-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const asset = await db.insertMediaAsset({
      id,
      url,
      publicId: publicId || '',
      provider: 'cloudinary',
      filename: filename || 'artwork',
      width: width ?? null,
      height: height ?? null,
      bytes: bytes ?? null,
      format: format || ''
    });
    res.json(asset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/upload', requireAdmin, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file uploaded.' });
  }

  const { base, ext } = sanitizeFilenameBase(req.file.originalname);
  const id = `med-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  try {
    if (HAS_CLOUDINARY) {
      const uploaded = await uploadToCloudinary(req.file.buffer, base);
      const asset = await db.insertMediaAsset({
        id,
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        provider: 'cloudinary',
        filename: req.file.originalname,
        width: uploaded.width,
        height: uploaded.height,
        bytes: uploaded.bytes,
        format: uploaded.format
      });
      return res.json(asset);
    }

    if (process.env.VERCEL) {
      return res.status(400).json({
        error: 'Cloudinary environment variables are required for uploads on Vercel.'
      });
    }

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const uniqueName = `${base}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`;
    const destination = path.join(UPLOADS_DIR, uniqueName);
    fs.writeFileSync(destination, req.file.buffer);

    const asset = await db.insertMediaAsset({
      id,
      url: `/uploads/${uniqueName}`,
      publicId: '',
      provider: 'local',
      filename: req.file.originalname,
      width: null,
      height: null,
      bytes: req.file.size,
      format: ext.replace('.', '')
    });
    return res.json(asset);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Upload failed.' });
  }
});

app.get('/api/media', requireAdmin, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await db.listMediaAssets());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/media/:id', requireAdmin, async (req, res) => {
  try {
    const asset = await db.getMediaAsset(req.params.id);
    if (!asset) {
      return res.status(404).json({ error: 'Media asset not found.' });
    }
    if (asset.provider === 'cloudinary' && asset.publicId && HAS_CLOUDINARY) {
      await cloudinary.uploader.destroy(asset.publicId, { resource_type: 'image' });
    } else if (asset.provider === 'local') {
      deleteLocalUploadUrl(asset.url);
    }
    await db.deleteMediaAsset(asset.id);
    return res.json({ deleted: true, id: asset.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/upload', requireAdmin, (req, res) => {
  const url = String(req.query.url || '');
  if (!url.startsWith('/uploads/')) {
    return res.status(400).json({ error: 'Only /uploads/* files can be deleted.' });
  }
  deleteLocalUploadUrl(url);
  res.json({ deleted: true });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || 'Request error' });
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

module.exports = app;
