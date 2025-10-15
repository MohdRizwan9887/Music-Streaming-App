const express = require('express');
const cors = require('cors');
const fs = require('fs');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/music_catalog';
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/app/uploads';

mongoose.connect(MONGO_URI)
  .then(() => console.log('[stream] Mongo connected'))
  .catch(err => { console.error('[stream] Mongo error:', err); process.exit(1); });

const trackSchema = new mongoose.Schema({
  storagePath: { type: String, required: true },
  mimeType: String,
  title: String,
  plays: { type: Number, default: 0 }
}, { collection: 'tracks' });

const Track = mongoose.model('Track', trackSchema);

app.get('/api/streaming/health', (_req, res) => res.json({ ok: true }));

// optional plays counter if your UI calls it
app.post('/api/stream/:id/play', async (req, res) => {
  try {
    await Track.findByIdAndUpdate(req.params.id, { $inc: { plays: 1 } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: 'Failed to bump plays', error: e.message });
  }
});

// HTTP Range streaming
app.get('/api/stream/:id', async (req, res) => {
  try {
    const track = await Track.findById(req.params.id);
    if (!track) return res.status(404).json({ message: 'Track not found' });

    const filePath = track.storagePath;
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found on disk' });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const mime = track.mimeType || 'audio/mpeg';

    if (!range) {
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': fileSize,
        'Accept-Ranges': 'bytes'
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    // Parse "bytes=start-end"
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : fileSize - 1;

    if (Number.isNaN(start) || start >= fileSize || end >= fileSize) {
      res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunkSize = (end - start) + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=31536000, immutable'
    });

    fs.createReadStream(filePath, { start, end }).pipe(res);
  } catch (err) {
    console.error('[stream] error:', err);
    res.status(500).json({ message: 'Stream error', error: err.message });
  }
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  console.log(`[stream] listening on ${PORT}`);
  // Verify uploads dir exists (useful for debugging mounts)
  try {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  } catch {}
});

