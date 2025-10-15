const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
const mm = require('music-metadata');

const app = express();
app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/music_catalog';
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/app/uploads';
const STREAM_BASE = process.env.STREAM_BASE || 'http://localhost:3004';

mongoose.connect(MONGO_URI)
  .then(() => console.log('[upload] Mongo connected'))
  .catch(err => { console.error('[upload] Mongo error:', err); process.exit(1); });

// Ensure uploads folder exists & is writable
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
try { fs.chmodSync(UPLOAD_DIR, 0o777); } catch {}

const trackSchema = new mongoose.Schema({
  title: { type: String, required: true },
  artist: { type: String, default: 'Unknown Artist' },
  album: { type: String, default: 'Unknown Album' },
  genre: { type: String, default: 'Unknown' },
  duration: Number,
  mimeType: String,
  storagePath: { type: String, required: true },
  storageFileName: { type: String, required: true },
  originalFileName: String,
  sizeBytes: Number,
  plays: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'tracks' });

const Track = mongoose.model('Track', trackSchema);

// Multer setup
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '');
    cb(null, `${randomUUID()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 200 }, // 200MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('audio/')) return cb(null, true);
    cb(new Error('Only audio files are allowed'));
  }
});

app.get('/api/upload/health', (_req, res) => res.json({ ok: true }));

/**
 * Upload endpoint
 * form-data:
 *   file: <audio file>  (required)
 *   title, artist, album, genre (optional)
 */
app.post('/api/upload/tracks', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    const { title, artist, album, genre } = req.body;
    const fullPath = path.join(UPLOAD_DIR, req.file.filename);

    let duration;
    let mimeType = req.file.mimetype;
    try {
      const meta = await mm.parseFile(fullPath, { duration: true });
      duration = meta.format.duration;
      mimeType = meta.format.mimeType || mimeType;
    } catch (e) {
      console.warn('[upload] metadata parse failed:', e.message);
    }

    const track = await Track.create({
      title: title || (req.file.originalname?.replace(path.extname(req.file.originalname), '') || 'Untitled'),
      artist: artist || 'Unknown Artist',
      album: album || 'Unknown Album',
      genre: genre || 'Unknown',
      duration,
      mimeType,
      storagePath: fullPath,
      storageFileName: req.file.filename,
      originalFileName: req.file.originalname,
      sizeBytes: req.file.size
    });

    res.status(201).json({
      track,
      streamingUrl: `${STREAM_BASE}/api/stream/${track._id}`
    });
  } catch (err) {
    console.error('[upload] error:', err);
    res.status(500).json({ message: 'Upload failed', error: err.message });
  }
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => console.log(`[upload] listening on ${PORT}`));

