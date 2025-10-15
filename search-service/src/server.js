const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/search_service')
  .then(() => console.log('Search Service MongoDB Connected'))
  .catch(err => console.log(err));

app.get('/api/search/health', (req, res) => {
  res.json({ message: 'Search Service is running' });
});

const PORT = process.env.PORT || 3006;
app.listen(PORT, () => {
  console.log(`Search Service running on port ${PORT}`);
});
