// music-catalog/src/server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/music_catalog';
const STREAM_PUBLIC_BASE = process.env.STREAM_PUBLIC_BASE || 'http://localhost:3004';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(express.json());
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));

mongoose.connect(MONGO_URI)
  .then(() => console.log('[catalog] Mongo connected'))
  .catch(err => console.error('[catalog] Mongo error:', err));

/**
 * Keep this schema aligned with what upload-service writes
 * collection fixed to 'tracks'
 */
const Track = mongoose.model('Track', new mongoose.Schema({
  title: { type: String, required: true },
  artist: { type: String, default: 'Unknown Artist' },
  album: { type: String, default: 'Unknown Album' },
  genre: { type: String, default: 'Unknown' },
  duration: Number, // seconds
  mimeType: String,
  storagePath: String,
  storageFileName: String,
  originalFileName: String,
  sizeBytes: Number,
  plays: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
}), 'tracks');

app.get('/api/catalog/health', (_req, res) => res.json({ ok: true }));

// Tracks list with public streamingUrl
app.get('/api/catalog/tracks', async (_req, res) => {
  try {
    const tracks = await Track.find({}).sort({ createdAt: -1 }).lean();
    const withUrl = tracks.map(t => ({
      ...t,
      streamingUrl: `${STREAM_PUBLIC_BASE}/api/stream/${t._id}`
    }));
    res.json(withUrl);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Failed to fetch tracks' });
  }
});

// Bump play count
app.post('/api/catalog/tracks/:id/play', async (req, res) => {
  try {
    await Track.findByIdAndUpdate(req.params.id, { $inc: { plays: 1 } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: 'Failed to record play' });
  }
});

// Simple artists list derived from Track.artist
app.get('/api/catalog/artists', async (_req, res) => {
  try {
    const rows = await Track.aggregate([
      { $group: { _id: '$artist', trackCount: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    const artists = rows.map(r => ({ _id: r._id, name: r._id, trackCount: r.trackCount }));
    res.json(artists);
  } catch (e) {
    res.status(500).json({ message: 'Failed to fetch artists' });
  }
});

app.listen(PORT, () => console.log(`[catalog] listening on ${PORT}`));

