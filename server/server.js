/**
 * Ephemeral Node.js Chat Server
 * Real-time chat with no message persistence - all data in memory only
 */

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '..', 'client')));

// Attach Socket.IO to server
const io = new Server(server);

// In-memory session storage - no persistence
const sessions = new Map();

// Generate unique IDs
function generateId(prefix = '') {
  return prefix + '-' + Math.random().toString(36).substr(2, 9);
}

function generateRoomId() {
  return 'room-' + Math.random().toString(36).substr(2, 6);
}

// Sanitize user input to prevent injection attacks
function sanitizeInput(str) {
  if (typeof str !== 'string') return '';
  return str
    .trim()
    .slice(0, 2000)  // Limit message length
    .replace(/[<>]/g, '')  // Remove angle brackets to prevent HTML injection
    .replace(/\s+/g, ' ');
}

function sanitizeDisplayName(str) {
  if (typeof str !== 'string') return '';
  const name = str.trim().slice(0, 32).replace(/[<>]/g, '').replace(/\s+/g, ' ');
  return name || null;
}

function isValidRoomId(roomId) {
  return typeof roomId === 'string' && 
         /^room-[a-z0-9]+$/.test(roomId) && 
         roomId.length <= 20;
}

async function getRoomUsers(roomId) {
  const sockets = await io.in(roomId).fetchSockets();
  return sockets.map((s) => ({
    userId: s.userId,
    displayName: s.displayName || s.userId
  }));
}

function broadcastRoomUsers(roomId) {
  getRoomUsers(roomId).then((users) => {
    io.to(roomId).emit('room_users', users);
  });
}

// Weather MCP - fetch weather via Open-Meteo API (free, no API key)
const WEATHER_BOT = { userId: 'weather', displayName: 'Weather' };

async function fetchWeather(location) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`;
  const geoRes = await fetch(geoUrl);
  const geoData = await geoRes.json();
  if (!geoData.results || geoData.results.length === 0) {
    return { error: `Location "${location}" not found.` };
  }
  const { latitude, longitude, name, admin1, country } = geoData.results[0];
  const placeName = [name, admin1, country].filter(Boolean).join(', ');
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&timezone=auto`;
  const weatherRes = await fetch(weatherUrl);
  const weatherData = await weatherRes.json();
  if (!weatherData.current) {
    return { error: 'Could not fetch weather data.' };
  }
  const c = weatherData.current;
  const temp = c.temperature_2m != null ? `${c.temperature_2m}°C` : '—';
  const humidity = c.relative_humidity_2m != null ? `${c.relative_humidity_2m}%` : '—';
  const wind = c.wind_speed_10m != null ? `${c.wind_speed_10m} km/h` : '—';
  const codes = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Foggy', 48: 'Foggy', 51: 'Drizzle', 61: 'Rain', 80: 'Rain', 95: 'Thunderstorm', 96: 'Thunderstorm' };
  const desc = codes[c.weather_code] || 'Unknown';
  return {
    content: `🌤️ ${placeName}: ${desc}, ${temp}, humidity ${humidity}, wind ${wind}`,
    placeName
  };
}

// WebSocket connection handling
io.on('connection', (socket) => {
  // Assign temporary user ID and display name
  const userId = generateId('user');
  socket.userId = userId;
  socket.displayName = userId;
  socket.roomId = null;

  console.log(`Client connected: ${socket.id} (${userId})`);

  // List available rooms
  socket.on('list_rooms', (callback) => {
    const rooms = [];
    for (const [roomId, session] of sessions) {
      rooms.push({ roomId, userCount: session.users.size });
    }
    callback?.(rooms);
  });

  // Create new chat room
  socket.on('create_room', (data, callback) => {
    if (typeof data === 'function') {
      callback = data;
      data = {};
    }
    if (socket.roomId) {
      return callback?.({ error: 'Already in a room' });
    }
    const roomId = generateRoomId();
    sessions.set(roomId, { users: new Set(), createdAt: Date.now() });
    sessions.get(roomId).users.add(socket.id);
    socket.join(roomId);
    socket.roomId = roomId;
    console.log(`Room created: ${roomId}`);
    io.emit('rooms_updated');
    // Apply display name if provided
    const displayName = sanitizeDisplayName(data?.displayName);
    if (displayName) socket.displayName = displayName;
    callback?.({ roomId, userId: socket.userId, displayName: socket.displayName });
    broadcastRoomUsers(roomId);
  });

  // Update display name
  socket.on('update_name', (data) => {
    const name = sanitizeDisplayName(typeof data === 'string' ? data : data?.displayName);
    if (!name) return;
    const oldName = socket.displayName;
    socket.displayName = name;
    if (socket.roomId) {
      socket.to(socket.roomId).emit('name_changed', {
        userId: socket.userId,
        oldName,
        displayName: name
      });
      broadcastRoomUsers(socket.roomId);
    }
  });

  // Join existing chat room
  socket.on('join_room', (data, callback) => {
    if (socket.roomId) {
      return callback?.({ error: 'Already in a room' });
    }
    const payload = typeof data === 'string' ? { roomId: data } : (data || {});
    const roomId = payload.roomId;
    if (!isValidRoomId(roomId)) {
      return callback?.({ error: 'Invalid room ID' });
    }
    if (!sessions.has(roomId)) {
      return callback?.({ error: 'Room does not exist' });
    }
    sessions.get(roomId).users.add(socket.id);
    socket.join(roomId);
    socket.roomId = roomId;
    const displayName = sanitizeDisplayName(payload.displayName);
    if (displayName) socket.displayName = displayName;
    // Notify others in room
    socket.to(roomId).emit('user_joined', { userId: socket.userId, displayName: socket.displayName });
    callback?.({ roomId, userId: socket.userId, displayName: socket.displayName });
    io.emit('rooms_updated');
    broadcastRoomUsers(roomId);
  });

  // Send message
  socket.on('send_message', (data) => {
    if (!socket.roomId) return;
    const content = sanitizeInput(typeof data === 'string' ? data : data?.content);
    if (!content) return;

    // Weather MCP: /weather <city>
    const weatherMatch = content.match(/^\/weather\s+(.+)$/i);
    if (weatherMatch) {
      const location = weatherMatch[1].trim();
      if (!location) {
        io.to(socket.roomId).emit('message', {
          userId: WEATHER_BOT.userId,
          displayName: WEATHER_BOT.displayName,
          content: 'Usage: /weather <city> (e.g. /weather London)',
          timestamp: Date.now()
        });
        return;
      }
      fetchWeather(location).then((result) => {
        io.to(socket.roomId).emit('message', {
          userId: WEATHER_BOT.userId,
          displayName: WEATHER_BOT.displayName,
          content: result.error || result.content,
          timestamp: Date.now()
        });
      }).catch(() => {
        io.to(socket.roomId).emit('message', {
          userId: WEATHER_BOT.userId,
          displayName: WEATHER_BOT.displayName,
          content: 'Weather service temporarily unavailable.',
          timestamp: Date.now()
        });
      });
      return;
    }

    io.to(socket.roomId).emit('message', {
      userId: socket.userId,
      displayName: socket.displayName,
      content,
      timestamp: Date.now()
    });
  });

  // Leave room (explicit)
  socket.on('leave_room', (callback) => {
    if (!socket.roomId) {
      return callback?.({ success: true });
    }
    const roomId = socket.roomId;
    const session = sessions.get(roomId);
    if (session) {
      session.users.delete(socket.id);
      socket.leave(roomId);
      socket.to(roomId).emit('user_left', { userId: socket.userId, displayName: socket.displayName });
      if (session.users.size > 0) {
        broadcastRoomUsers(roomId);
      } else {
        sessions.delete(roomId);
        console.log(`Room deleted (empty): ${roomId}`);
        io.emit('rooms_updated');
      }
    }
    socket.roomId = null;
    callback?.({ success: true });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
    if (socket.roomId) {
      const session = sessions.get(socket.roomId);
      if (session) {
        session.users.delete(socket.id);
        socket.to(socket.roomId).emit('user_left', { userId: socket.userId, displayName: socket.displayName });
        if (session.users.size > 0) {
          broadcastRoomUsers(socket.roomId);
        } else {
          sessions.delete(socket.roomId);
          console.log(`Room deleted (empty): ${socket.roomId}`);
          io.emit('rooms_updated');
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Ephemeral Chat Server running at http://localhost:${PORT}`);
});
