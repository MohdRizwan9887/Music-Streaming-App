const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/playlist_service')
  .then(() => console.log('Playlist Service MongoDB Connected'))
  .catch(err => console.log(err));

app.get('/api/playlist/health', (req, res) => {
  res.json({ message: 'Playlist Service is running' });
});

const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`Playlist Service running on port ${PORT}`);
});
