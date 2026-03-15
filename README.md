# Ephemeral Node.js Chat Server

A real-time chat application with **no message persistence**. All conversations exist only in memory and are discarded when users leave or the server restarts.

## Features

- **Multiple concurrent chat sessions** – Create or join rooms
- **Room list** – See all open rooms and double-click to join
- **Custom display names** – Set your name in the lobby or edit it anytime in the chat
- **User list in room** – See who’s in the room in the "In this room" panel
- **Real-time messaging** – WebSocket-based communication via Socket.IO
- **Weather MCP** – Type `/weather <city>` to get live weather (e.g. `/weather London`)
- **No persistent storage** – Messages exist only during the active session
- **User join/leave notifications** – See when others join or leave the room
- **Input sanitization** – Protection against injection attacks

## Quick Start

```bash
npm install
npm start
```

Then open http://localhost:3000 in your browser.

For development with auto-reload:

```bash
npm run dev
```

### Changing the port

The server uses port 3000 by default. To use a different port (e.g. when 3000 is already in use):

**PowerShell:**
```powershell
$env:PORT=3001; npm start
```

**Bash / Linux / macOS:**
```bash
PORT=3001 npm start
```

**Windows (cmd):**
```cmd
set PORT=3001 && npm start
```

Then open http://localhost:3001 (or your chosen port) in your browser.

## Project Structure

```
mcp_sample/
├── server/
│   └── server.js      # Express + Socket.IO server
├── client/
│   ├── index.html     # Chat UI
│   ├── style.css      # Styles
│   └── client.js      # Socket.IO client logic
├── package.json
└── README.md
```

## How to Use

1. **Set your name** (optional) – Enter a display name in the lobby; you can change it later with "Edit name".
2. **Create a room** – Click "Create New Room" to start a chat session. Share the room ID with others.
3. **Join a room** – Double-click any room in the list, or create a new one.
4. **Chat** – Type messages and press Enter or click Send.
5. **Weather** – Type `/weather <city>` (e.g. `/weather Tokyo`) to get current weather from the Weather bot.
6. **Leave** – Click "Leave Room" to exit. When the last user leaves, the room is automatically deleted.

### Chat Commands

| Command | Description |
|--------|-------------|
| `/weather <city>` | Get current weather for a city (e.g. `/weather London`) |

## Technology Stack

- **Node.js** – Runtime
- **Express.js** – Static file serving
- **Socket.IO** – WebSocket communication
- **Open-Meteo API** – Weather data (free, no API key)
- **HTML/CSS/JavaScript** – Client interface

## Security

- User input is sanitized (angle brackets removed, length limited)
- Room IDs are validated before joining
- Deploy with HTTPS/WSS for production
