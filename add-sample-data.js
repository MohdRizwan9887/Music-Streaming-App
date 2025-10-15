// add-sample-data.js - Updated with authentication
const { MongoClient } = require('mongodb');

// Use the same credentials as in docker-compose
const uri = 'mongodb://admin:password@localhost:27017';
const client = new MongoClient(uri);

async function addSampleData() {
  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db('music_catalog');

    // Clear existing collections
    await db.collection('artists').deleteMany({});
    await db.collection('albums').deleteMany({});
    await db.collection('tracks').deleteMany({});

    // Add artists
    const artists = [
      {
        name: "The Weeknd",
        bio: "Canadian singer and songwriter",
        genre: ["R&B", "Pop"],
        imageUrl: "https://example.com/weeknd.jpg",
        createdAt: new Date()
      },
      {
        name: "Dua Lipa", 
        bio: "English singer and songwriter",
        genre: ["Pop", "Dance"],
        imageUrl: "https://example.com/dualipa.jpg",
        createdAt: new Date()
      },
      {
        name: "Ed Sheeran",
        bio: "English singer and songwriter", 
        genre: ["Pop", "Folk"],
        imageUrl: "https://example.com/edsheeran.jpg",
        createdAt: new Date()
      }
    ];

    const artistResult = await db.collection('artists').insertMany(artists);
    console.log('Artists added:', artistResult.insertedCount);

    // Add albums
    const albums = [
      {
        title: "After Hours",
        artist: artistResult.insertedIds[0],
        releaseDate: new Date('2020-03-20'),
        coverImage: "https://example.com/afterhours.jpg",
        genre: ["R&B", "Pop"]
      },
      {
        title: "Future Nostalgia",
        artist: artistResult.insertedIds[1],
        releaseDate: new Date('2020-03-27'),
        coverImage: "https://example.com/futurenostalgia.jpg", 
        genre: ["Pop", "Dance"]
      }
    ];

    const albumResult = await db.collection('albums').insertMany(albums);
    console.log('Albums added:', albumResult.insertedCount);

    // Add tracks
    const tracks = [
      {
        title: "Blinding Lights",
        artist: artistResult.insertedIds[0],
        album: albumResult.insertedIds[0],
        duration: 200,
        filePath: "/music/blindinglights.mp3",
        streamUrl: "/stream/blindinglights",
        genre: ["Synthwave", "R&B"],
        plays: 1500000,
        uploadedAt: new Date()
      },
      {
        title: "Save Your Tears",
        artist: artistResult.insertedIds[0],
        album: albumResult.insertedIds[0],
        duration: 215,
        filePath: "/music/saveyourtears.mp3", 
        streamUrl: "/stream/saveyourtears",
        genre: ["Pop", "R&B"],
        plays: 1200000,
        uploadedAt: new Date()
      },
      {
        title: "Don't Start Now",
        artist: artistResult.insertedIds[1],
        album: albumResult.insertedIds[1],
        duration: 183,
        filePath: "/music/dontstartnow.mp3",
        streamUrl: "/stream/dontstartnow", 
        genre: ["Disco", "Pop"],
        plays: 1800000,
        uploadedAt: new Date()
      }
    ];

    const trackResult = await db.collection('tracks').insertMany(tracks);
    console.log('Tracks added:', trackResult.insertedCount);

    console.log('🎉 Sample data added successfully!');
    
  } catch (error) {
    console.error('Error adding sample data:', error);
  } finally {
    await client.close();
  }
}

addSampleData();
