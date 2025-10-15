import React, { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import './App.css';

// Services you exposed via docker-compose ports:
const API_BASE = 'http://localhost:3001';    // auth
const CATALOG_BASE = 'http://localhost:3002'; // catalog
const STREAM_FALLBACK_BASE = 'http://localhost:3004'; // used only if streamingUrl missing

// Helper functions
const getInitials = (name) => {
  if (!name) return '?';
  return name
    .split(' ')
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

const getTrackColor = (title) => {
  const colors = ['#1DB954', '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8'];
  const index = title ? title.charCodeAt(0) % colors.length : 0;
  return colors[index];
};

function App() {
  const [user, setUser] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [artists, setArtists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('home');
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [signupData, setSignupData] = useState({ username: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');

  const audioRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  // Check if user is logged in on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) checkAuth(token);
  }, []);

  const checkAuth = async (token) => {
    try {
      const response = await axios.get(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUser(response.data);
      loadInitialData();
    } catch {
      localStorage.removeItem('token');
    }
  };

  const loadInitialData = async () => {
    try {
      setDataError('');
      const [tracksRes, artistsRes] = await Promise.all([
        axios.get(`${CATALOG_BASE}/api/catalog/tracks`),
        axios.get(`${CATALOG_BASE}/api/catalog/artists`)
      ]);
      setTracks(tracksRes.data || []);
      setArtists(artistsRes.data || []);
    } catch (error) {
      console.error('Error loading data:', error?.response?.data || error.message);
      setDataError('Failed to load music data. Some features may not work.');
      setTracks([]);
      setArtists([]);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    try {
      const response = await axios.post(`${API_BASE}/api/auth/login`, loginData);
      localStorage.setItem('token', response.data.token);
      setUser(response.data.user);
      setLoginData({ email: '', password: '' });
      loadInitialData();
    } catch (error) {
      setAuthError('Login failed: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    try {
      const response = await axios.post(`${API_BASE}/api/auth/signup`, signupData);
      localStorage.setItem('token', response.data.token);
      setUser(response.data.user);
      setSignupData({ username: '', email: '', password: '' });
      loadInitialData();
    } catch (error) {
      setAuthError('Signup failed: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setUser(null);
    setCurrentTrack(null);
    setIsPlaying(false);
    setTracks([]);
    setArtists([]);
    setDataError('');
  };

  const filteredTracks = useMemo(() => {
    if (!searchQuery.trim()) return tracks;
    const q = searchQuery.toLowerCase();
    return tracks.filter((t) => {
      const artistName = (t.artist?.name || t.artist || '').toLowerCase();
      const title = (t.title || '').toLowerCase();
      const albumTitle = (t.album?.title || t.album || '').toLowerCase();
      return title.includes(q) || artistName.includes(q) || albumTitle.includes(q);
    });
  }, [searchQuery, tracks]);

  const buildStreamingUrl = (track) =>
    track.streamingUrl || `${STREAM_FALLBACK_BASE}/api/stream/${track._id}`;

  const playTrack = (track) => {
    setCurrentTrack(track);
    setIsPlaying(true);
    setProgress(0);
    setDuration(0);
    // bump play count in catalog
    axios.post(`${CATALOG_BASE}/api/catalog/tracks/${track._id}/play`).catch(() => {});
  };

  const togglePlay = () => setIsPlaying((p) => !p);

  // Wire audio element to state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setProgress(audio.currentTime);
    const onMeta = () => setDuration(audio.duration || 0);
    const onEnd = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
    };
  }, []);

  // Apply src + play/pause when track or isPlaying changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (currentTrack) {
      const newSrc = buildStreamingUrl(currentTrack);
      if (audio.src !== newSrc) {
        audio.src = newSrc;
      }
      if (isPlaying) {
        audio.play().catch((e) => console.warn('play error:', e.message));
      } else {
        audio.pause();
      }
    } else {
      audio.pause();
      audio.src = '';
    }
  }, [currentTrack, isPlaying]);

  const seek = (pct) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = pct * duration;
  };

  const mmss = (sec) => {
    if (!isFinite(sec) || sec < 0) return '--:--';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const displayArtist = (t) => t?.artist?.name || t?.artist || 'Unknown Artist';
  const displayAlbum = (t) => t?.album?.title || t?.album || 'Single';
  const displayDuration = (t) => (t?.duration ? mmss(t.duration) : '--:--');

  // -----------------
  // AUTH SCREEN
  // -----------------
  if (!user) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h1>🎵 Music Stream</h1>
          <p className="auth-subtitle">Listen to your favorite music anytime, anywhere</p>

          {authError && <div className="error-message">{authError}</div>}

          <div className="auth-forms">
            <div className="form-section">
              <h3>Login to Your Account</h3>
              <form onSubmit={handleLogin}>
                <div className="form-group">
                  <input
                    type="email"
                    placeholder="Email address"
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <input
                    type="password"
                    placeholder="Password"
                    value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                    required
                    disabled={loading}
                  />
                </div>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Logging in...' : 'Login'}
                </button>
              </form>
            </div>

            <div className="divider"><span>OR</span></div>

            <div className="form-section">
              <h3>Create New Account</h3>
              <form onSubmit={handleSignup}>
                <div className="form-group">
                  <input
                    type="text"
                    placeholder="Username"
                    value={signupData.username}
                    onChange={(e) => setSignupData({ ...signupData, username: e.target.value })}
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <input
                    type="email"
                    placeholder="Email address"
                    value={signupData.email}
                    onChange={(e) => setSignupData({ ...signupData, email: e.target.value })}
                    required
                    disabled={loading}
                  />
                </div>
                <div className="form-group">
                  <input
                    type="password"
                    placeholder="Password"
                    value={signupData.password}
                    onChange={(e) => setSignupData({ ...signupData, password: e.target.value })}
                    required
                    disabled={loading}
                  />
                </div>
                <button type="submit" className="btn-secondary" disabled={loading}>
                  {loading ? 'Creating Account...' : 'Sign Up'}
                </button>
              </form>
            </div>
          </div>

          <div className="auth-footer">
            <p>By continuing, you agree to Music Stream's Terms of Service and Privacy Policy.</p>
          </div>
        </div>
      </div>
    );
  }

  // -----------------
  // MAIN APP
  // -----------------
  return (
    <div className="app">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <h2>🎵 Music Stream</h2>
        </div>

        <nav className="sidebar-nav">
          <button className={`nav-item ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>🏠 Home</button>
          <button className={`nav-item ${activeTab === 'search' ? 'active' : ''}`} onClick={() => setActiveTab('search')}>🔍 Search</button>
          <button className={`nav-item ${activeTab === 'library' ? 'active' : ''}`} onClick={() => setActiveTab('library')}>📚 Your Library</button>
          <button className={`nav-item ${activeTab === 'playlists' ? 'active' : ''}`} onClick={() => setActiveTab('playlists')}>🎵 Playlists</button>
          <button className={`nav-item ${activeTab === 'artists' ? 'active' : ''}`} onClick={() => setActiveTab('artists')}>👨‍🎤 Artists</button>
        </nav>

        <div className="user-section">
          <div className="user-info">
            <strong>{user.username}</strong>
            <span>{user.subscription} plan</span>
          </div>
          <button onClick={handleLogout} className="logout-btn">Logout</button>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Search Bar */}
        <div className="search-bar">
          <form onSubmit={(e) => e.preventDefault()} className="search-form">
            <input
              type="text"
              placeholder="Search for songs, artists, albums..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="button">🔍</button>
          </form>
        </div>

        {/* Content */}
        <div className="content-area">
          {dataError && <div className="error-message" style={{ marginBottom: 20 }}>{dataError}</div>}

          {activeTab === 'home' && (
            <div className="home-tab">
              <h1>Good morning, {user.username}! 👋</h1>

              <section className="recent-tracks">
                <h2>Recently Added</h2>
                <div className="tracks-grid">
                  {tracks.slice(0, 6).map(track => (
                    <div key={track._id} className="track-card">
                      <div className="track-image">
                        <div className="image-placeholder" style={{ background: getTrackColor(track.title) }}>
                          {getInitials(track.title)}
                        </div>
                        <div className="play-overlay" onClick={() => playTrack(track)}>▶</div>
                      </div>
                      <div className="track-info">
                        <h4>{track.title}</h4>
                        <p>{displayArtist(track)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'search' && (
            <div className="search-tab">
              <h1>Search</h1>
              <div className="search-results">
                <h2>All Songs</h2>
                <div className="tracks-list">
                  {filteredTracks.map(track => (
                    <div key={track._id} className="track-row">
                      <div className="track-main">
                        <div className="track-image-small">
                          <div className="image-placeholder-small" style={{ background: getTrackColor(track.title) }}>
                            {getInitials(track.title)}
                          </div>
                        </div>
                        <button className="play-btn" onClick={() => playTrack(track)}>
                          {currentTrack?._id === track._id && isPlaying ? '❚❚' : '▶'}
                        </button>
                        <div className="track-details">
                          <strong>{track.title}</strong>
                          <span>{displayArtist(track)}</span>
                        </div>
                      </div>
                      <div className="track-meta">
                        <span>{displayAlbum(track)}</span>
                        <span>{displayDuration(track)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'artists' && (
            <div className="artists-tab">
              <h1>Artists</h1>
              <div className="artists-grid">
                {artists.map(artist => (
                  <div key={artist._id} className="artist-card">
                    <div className="artist-image">
                      <div className="image-placeholder" style={{ background: getTrackColor(artist.name) }}>
                        {getInitials(artist.name)}
                      </div>
                    </div>
                    <h3>{artist.name}</h3>
                    <p>{artist.trackCount || 0} tracks</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'playlists' && (
            <div className="playlists-tab">
              <div className="playlists-header">
                <h1>Your Playlists</h1>
                <button
                  className="btn-primary"
                  onClick={() =>
                    setPlaylists((p) => [...p, { id: Date.now(), name: `My Playlist #${p.length + 1}`, tracks: [] }])
                  }
                >
                  Create Playlist
                </button>
              </div>

              <div className="playlists-grid">
                {playlists.map(playlist => (
                  <div key={playlist.id} className="playlist-card">
                    <div className="playlist-image">
                      <div className="image-placeholder" style={{ background: getTrackColor(playlist.name) }}>
                        {getInitials(playlist.name)}
                      </div>
                    </div>
                    <h3>{playlist.name}</h3>
                    <p>{playlist.tracks.length} songs</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'library' && (
            <div className="home-tab">
              <h1>Your Library</h1>
              <p>Your saved music, artists, and playlists will appear here.</p>
            </div>
          )}
        </div>
      </div>

      {/* Music Player (global) */}
      {currentTrack && (
        <div className="music-player">
          <div className="player-track">
            <div className="track-now-playing">
              <strong>{currentTrack.title}</strong>
              <span>{displayArtist(currentTrack)}</span>
            </div>
          </div>

          <div className="player-controls">
            <button title="Previous" disabled>⏮</button>
            <button onClick={togglePlay} className="play-pause">{isPlaying ? '⏸' : '▶'}</button>
            <button title="Next" disabled>⏭</button>
          </div>

          <div className="player-progress">
            <span className="time">{mmss(progress)}</span>
            <div
              className="progress-bar"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = (e.clientX - rect.left) / rect.width;
                seek(Math.max(0, Math.min(1, pct)));
              }}
            >
              <div className="progress" style={{ width: duration ? `${(progress / duration) * 100}%` : '0%' }} />
            </div>
            <span className="time">{mmss(duration)}</span>
          </div>

          {/* Hidden/compact audio element that actually plays the stream */}
          <audio ref={audioRef} preload="metadata" />
        </div>
      )}
    </div>
  );
}

export default App;
