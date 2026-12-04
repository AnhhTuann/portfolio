import express from 'express';
import { pool } from '../db.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

const badRequest = (res) =>
  res.status(400).json({ success: false, message: 'Invalid data.' });

const text = (value) => typeof value === 'string';
const nonEmpty = (value) => text(value) && value.trim().length > 0;
const strings = (value) => Array.isArray(value) && value.every(text);
const webLink = (value) => text(value) && (value === '' || /^https?:\/\/[^\s]+$/i.test(value));
const image = (value) => webLink(value) || (text(value) && (
  /^\/(?!\/)[^\s]*$/.test(value) ||
  /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+=*$/i.test(value)
));

const validate = (checks, required = []) => (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return badRequest(res);

  const invalidFields = Object.entries(checks)
    .filter(([key, check]) => Object.hasOwn(body, key) ? !check(body[key]) : required.includes(key))
    .map(([key]) => key);
  if (invalidFields.length) {
    return res.status(400).json({
      success: false,
      message: `Trường thiếu hoặc không hợp lệ: ${invalidFields.join(', ')}.`
    });
  }
  next();
};

const missingRecord = (res) =>
  res.status(404).json({ success: false, message: 'Bản ghi không còn tồn tại.' });

const projectFields = {
  name: nonEmpty, painPoint: text, techStack: strings,
  imageUrl: image, liveLink: webLink, sourceCode: webLink
};
const artworkFields = { title: nonEmpty, imageUrl: value => value !== '' && image(value), description: text };

router.param('id', (_req, res, next, id) => {
  if (!/^\d{1,10}$/.test(id) || Number(id) > 2147483647) return badRequest(res);
  next();
});

// Snake_case -> camelCase row mapper
const mapRow = (row) => {
  if (!row) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = v;
  }
  return out;
};

const mapRows = (rows) => rows.map(mapRow);

// ---------------- PROJECTS ----------------
router.get('/projects', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM projects ORDER BY created_at DESC');
    res.json(mapRows(rows));
  } catch (err) {
    next(err);
  }
});

router.get('/projects/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM projects WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Project not found' });
    res.json(mapRow(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/projects', authMiddleware, validate(projectFields, ['name']), async (req, res, next) => {
  try {
    const { name, painPoint, techStack = [], imageUrl = '', liveLink = '', sourceCode = '' } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO projects (name, pain_point, tech_stack, image_url, live_link, source_code)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [name, painPoint, JSON.stringify(techStack), imageUrl, liveLink, sourceCode]
    );
    res.json({ success: true, id: rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id', authMiddleware, validate(projectFields), async (req, res, next) => {
  try {
    const { name, painPoint, techStack, imageUrl, liveLink, sourceCode } = req.body;
    const { rowCount } = await pool.query(
      `UPDATE projects SET
        name = COALESCE($2, name),
        pain_point = COALESCE($3, pain_point),
        tech_stack = COALESCE($4, tech_stack),
        image_url = COALESCE($5, image_url),
        live_link = COALESCE($6, live_link),
        source_code = COALESCE($7, source_code)
       WHERE id = $1`,
      [req.params.id, name, painPoint, techStack !== undefined ? JSON.stringify(techStack) : null, imageUrl, liveLink, sourceCode]
    );
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/projects/:id', authMiddleware, async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM projects WHERE id = $1', [req.params.id]);
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ---------------- ARTWORKS ----------------
router.get('/artworks', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM artworks ORDER BY created_at DESC');
    res.json(mapRows(rows));
  } catch (err) {
    next(err);
  }
});

router.get('/artworks/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM artworks WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Artwork not found' });
    res.json(mapRow(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/artworks', authMiddleware, validate(artworkFields, ['title', 'imageUrl']), async (req, res, next) => {
  try {
    const { title, imageUrl, description = '' } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO artworks (title, image_url, description) VALUES ($1, $2, $3) RETURNING id`,
      [title, imageUrl, description]
    );
    res.json({ success: true, id: rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.put('/artworks/:id', authMiddleware, validate(artworkFields), async (req, res, next) => {
  try {
    const { title, imageUrl, description } = req.body;
    const { rowCount } = await pool.query(
      `UPDATE artworks SET
        title = COALESCE($2, title),
        image_url = COALESCE($3, image_url),
        description = COALESCE($4, description)
       WHERE id = $1`,
      [req.params.id, title, imageUrl, description]
    );
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/artworks/:id', authMiddleware, async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM artworks WHERE id = $1', [req.params.id]);
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ---------------- MESSAGES ----------------
router.get('/messages', authMiddleware, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM messages ORDER BY created_at DESC');
    res.json(mapRows(rows));
  } catch (err) {
    next(err);
  }
});

router.post('/messages', validate({
  name: value => nonEmpty(value) && value.length <= 200,
  email: value => text(value) && value.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(value),
  message: value => nonEmpty(value) && value.length <= 10000
}, ['name', 'email', 'message']), async (req, res, next) => {
  try {
    const { name, email, message } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO messages (name, email, message) VALUES ($1, $2, $3) RETURNING id`,
      [name, email, message]
    );
    res.json({ success: true, id: rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.put('/messages/:id', authMiddleware, validate({ read: value => typeof value === 'boolean' }, ['read']), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('UPDATE messages SET read = $2 WHERE id = $1', [req.params.id, req.body.read]);
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/messages/:id', authMiddleware, async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM messages WHERE id = $1', [req.params.id]);
    if (!rowCount) return missingRecord(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ---------------- PROFILE ----------------
router.get('/profile', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM profile WHERE id = 1');
    res.json(mapRow(rows[0] || { name: '', avatarUrl: '', description: '', role: [] }));
  } catch (err) {
    next(err);
  }
});

router.put('/profile', authMiddleware, validate({ name: text, avatarUrl: image, description: text, role: strings }), async (req, res, next) => {
  try {
    const { name, avatarUrl, description, role = [] } = req.body;
    await pool.query(
      `INSERT INTO profile (id, name, avatar_url, description, role)
       VALUES (1, $1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         avatar_url = EXCLUDED.avatar_url,
         description = EXCLUDED.description,
         role = EXCLUDED.role`,
      [name ?? '', avatarUrl ?? '', description ?? '', JSON.stringify(role)]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
