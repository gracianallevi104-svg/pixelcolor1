'use strict';

const express      = require('express');
const bcrypt       = require('bcryptjs');
const jwt          = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const Database     = require('better-sqlite3');
const multer       = require('multer');
const path         = require('path');
const fs           = require('fs');
const { v4: uuidv4 } = require('uuid');

// ── CONFIG ──────────────────────────────────────────────────────────────────
const PORT       = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'pixelcolor_super_secret_change_in_production';
const DATA_DIR   = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_PATH    = path.join(DATA_DIR, 'pixelcolor.db');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

// Ensure dirs exist
fs.mkdirSync(DATA_DIR,    { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ── DATABASE ─────────────────────────────────────────────────────────────────
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    username   TEXT UNIQUE NOT NULL,
    email      TEXT UNIQUE NOT NULL,
    password   TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS galleries (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    cols        INTEGER NOT NULL,
    rows        INTEGER NOT NULL,
    cell_size   INTEGER NOT NULL,
    pixels      TEXT NOT NULL,
    colors      TEXT NOT NULL,
    thumbnail   TEXT NOT NULL DEFAULT '',
    plays       INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS progress (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gallery_id TEXT NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
    painted    TEXT NOT NULL DEFAULT '[]',
    user_colors TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE(user_id, gallery_id)
  );
`);

// ── MULTER (thumbnail upload) ─────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOADS_DIR),
  filename:    (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname))
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB thumbnails
  fileFilter: (_, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Solo imágenes'));
  }
});

// ── EXPRESS ──────────────────────────────────────────────────────────────────
const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// ── AUTH MIDDLEWARE ───────────────────────────────────────────────────────────
function authRequired(req, res, next) {
  const token = req.cookies.token || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No autenticado' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido' });
  }
}

function optionalAuth(req, _, next) {
  const token = req.cookies.token || (req.headers.authorization || '').replace('Bearer ', '');
  if (token) {
    try { req.user = jwt.verify(token, JWT_SECRET); } catch {}
  }
  next();
}

// ── ROUTES: AUTH ──────────────────────────────────────────────────────────────

// Register
app.post('/api/register', async (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password)
    return res.status(400).json({ error: 'Faltan campos' });
  if (username.length < 3 || username.length > 30)
    return res.status(400).json({ error: 'Usuario: 3-30 caracteres' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Contraseña: mínimo 6 caracteres' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Email inválido' });

  const hash = await bcrypt.hash(password, 10);
  const id   = uuidv4();
  try {
    db.prepare('INSERT INTO users (id,username,email,password) VALUES (?,?,?,?)')
      .run(id, username.trim(), email.toLowerCase().trim(), hash);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      if (e.message.includes('username')) return res.status(409).json({ error: 'Usuario ya existe' });
      return res.status(409).json({ error: 'Email ya registrado' });
    }
    throw e;
  }

  const token = jwt.sign({ id, username }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('token', token, { httpOnly: true, maxAge: 30*24*3600*1000, sameSite: 'lax' });
  res.json({ ok: true, user: { id, username } });
});

// Login
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Faltan campos' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (!user) return res.status(401).json({ error: 'Email o contraseña incorrectos' });

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ error: 'Email o contraseña incorrectos' });

  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('token', token, { httpOnly: true, maxAge: 30*24*3600*1000, sameSite: 'lax' });
  res.json({ ok: true, user: { id: user.id, username: user.username } });
});

// Logout
app.post('/api/logout', (_, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

// Me
app.get('/api/me', authRequired, (req, res) => {
  const user = db.prepare('SELECT id, username, email, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json({ user });
});

// ── ROUTES: GALLERY ───────────────────────────────────────────────────────────

// List gallery (all users, paginated) — requires auth
app.get('/api/gallery', authRequired, (req, res) => {
  const limit  = Math.min(parseInt(req.query.limit  || 20), 50);
  const offset = parseInt(req.query.offset || 0);
  const search = req.query.search ? `%${req.query.search}%` : '%';

  const rows = db.prepare(`
    SELECT g.id, g.title, g.description, g.cols, g.rows, g.thumbnail,
           g.plays, g.created_at, u.username AS author
    FROM galleries g
    JOIN users u ON u.id = g.user_id
    WHERE g.title LIKE ? OR u.username LIKE ?
    ORDER BY g.created_at DESC
    LIMIT ? OFFSET ?
  `).all(search, search, limit, offset);

  const total = db.prepare(`
    SELECT COUNT(*) AS n FROM galleries g JOIN users u ON u.id=g.user_id
    WHERE g.title LIKE ? OR u.username LIKE ?
  `).get(search, search).n;

  res.json({ rows, total });
});

// Get single gallery (full pixel data) — requires auth
app.get('/api/gallery/:id', authRequired, (req, res) => {
  const g = db.prepare(`
    SELECT g.*, u.username AS author
    FROM galleries g JOIN users u ON u.id=g.user_id
    WHERE g.id = ?
  `).get(req.params.id);
  if (!g) return res.status(404).json({ error: 'No encontrado' });

  // increment plays
  db.prepare('UPDATE galleries SET plays = plays + 1 WHERE id = ?').run(g.id);

  // load user's progress if any
  const prog = db.prepare('SELECT painted, user_colors FROM progress WHERE user_id=? AND gallery_id=?')
    .get(req.user.id, g.id);

  res.json({
    gallery: {
      ...g,
      pixels: JSON.parse(g.pixels),
      colors: JSON.parse(g.colors),
    },
    progress: prog ? {
      painted:    JSON.parse(prog.painted),
      userColors: JSON.parse(prog.user_colors),
    } : null
  });
});

// Publish a new pixelart — requires auth
app.post('/api/gallery', authRequired, (req, res) => {
  const { title, description, cols, rows, cellSize, pixels, colors, thumbnail } = req.body || {};
  if (!title || !pixels || !colors || !cols || !rows)
    return res.status(400).json({ error: 'Faltan datos' });
  if (title.length > 80)
    return res.status(400).json({ error: 'Título muy largo (máx 80 chars)' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO galleries (id, user_id, title, description, cols, rows, cell_size, pixels, colors, thumbnail)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, req.user.id,
    title.trim(), (description || '').trim(),
    cols, rows, cellSize || 28,
    JSON.stringify(pixels),
    JSON.stringify(colors),
    thumbnail || ''
  );

  res.json({ ok: true, id });
});

// Delete own gallery
app.delete('/api/gallery/:id', authRequired, (req, res) => {
  const g = db.prepare('SELECT user_id FROM galleries WHERE id=?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'No encontrado' });
  if (g.user_id !== req.user.id) return res.status(403).json({ error: 'No autorizado' });
  db.prepare('DELETE FROM galleries WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// Save progress
app.post('/api/progress/:galleryId', authRequired, (req, res) => {
  const { painted, userColors } = req.body || {};
  if (!painted || !userColors) return res.status(400).json({ error: 'Faltan datos' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO progress (id, user_id, gallery_id, painted, user_colors, updated_at)
    VALUES (?, ?, ?, ?, ?, unixepoch())
    ON CONFLICT(user_id, gallery_id) DO UPDATE SET
      painted     = excluded.painted,
      user_colors = excluded.user_colors,
      updated_at  = unixepoch()
  `).run(id, req.user.id, req.params.galleryId, JSON.stringify(painted), JSON.stringify(userColors));

  res.json({ ok: true });
});

// My published galleries
app.get('/api/my-gallery', authRequired, (req, res) => {
  const rows = db.prepare(`
    SELECT id, title, description, cols, rows, thumbnail, plays, created_at
    FROM galleries WHERE user_id = ? ORDER BY created_at DESC
  `).all(req.user.id);
  res.json({ rows });
});

// ── CATCH ALL → SPA ──────────────────────────────────────────────────────────
app.get('*', (_, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ── START ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  PixelColor corriendo en http://localhost:${PORT}`);
  console.log(`📁  Datos en: ${DATA_DIR}`);
});
