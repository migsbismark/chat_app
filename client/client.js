/**
 * Ephemeral Chat - Client
 * Connects to server via Socket.IO for real-time messaging
 */

const socket = io();

const lobby = document.getElementById('lobby');
const chat = document.getElementById('chat');
const lobbyError = document.getElementById('lobby-error');
const roomLabel = document.getElementById('room-label');
const roomList = document.getElementById('room-list');
const roomListEmpty = document.getElementById('room-list-empty');
const lobbyNameInput = document.getElementById('lobby-name-input');
const messagesEl = document.getElementById('messages');
const userList = document.getElementById('user-list');
const messageInput = document.getElementById('message-input');
const statusEl = document.getElementById('status');
const nameDisplay = document.getElementById('name-display');
const nameInput = document.getElementById('name-input');
const btnEditName = document.getElementById('btn-edit-name');

let currentRoomId = null;
let myUserId = null;
let myDisplayName = null;

// UI helpers
function showLobby() {
  lobby.classList.remove('hidden');
  chat.classList.add('hidden');
  currentRoomId = null;
  nameDisplay.classList.remove('hidden');
  nameInput.classList.add('hidden');
}

function showChat(roomId, displayName) {
  lobby.classList.add('hidden');
  chat.classList.remove('hidden');
  currentRoomId = roomId;
  myDisplayName = displayName || myUserId;
  roomLabel.textContent = `Room: ${roomId}`;
  nameDisplay.textContent = myDisplayName;
  nameDisplay.classList.remove('hidden');
  nameInput.classList.add('hidden');
  nameInput.value = myDisplayName;
  messagesEl.innerHTML = '';
  userList.innerHTML = '';
}

function setLobbyError(msg) {
  lobbyError.textContent = msg || '';
}

function setStatus(connected) {
  statusEl.textContent = connected ? 'Connected' : 'Disconnected';
  statusEl.className = 'status ' + (connected ? 'connected' : 'disconnected');
}

function appendMessage(data) {
  const div = document.createElement('div');
  div.className = 'message ' + (data.type || 'other');
  const content = escapeHtml(data.content || '');
  div.innerHTML = data.sender ? `<span class="sender">${escapeHtml(data.sender)}: </span>${content}` : content;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function updateRoomList(rooms) {
  roomList.innerHTML = '';
  if (!rooms || rooms.length === 0) {
    roomListEmpty.classList.remove('hidden');
    return;
  }
  roomListEmpty.classList.add('hidden');
  for (const { roomId, userCount } of rooms) {
    const item = document.createElement('div');
    item.className = 'room-list-item';
    item.dataset.roomId = roomId;
    item.setAttribute('role', 'listitem');
    item.innerHTML = `<span class="room-id">${escapeHtml(roomId)}</span><span class="room-count">${userCount} user${userCount !== 1 ? 's' : ''}</span>`;
    roomList.appendChild(item);
  }
}

function fetchRooms() {
  socket.emit('list_rooms', (rooms) => {
    updateRoomList(rooms);
  });
}

// Socket events
socket.on('connect', () => {
  setStatus(true);
  setLobbyError('');
  fetchRooms();
});

socket.on('rooms_updated', () => {
  fetchRooms();
});

socket.on('disconnect', () => {
  setStatus(false);
});

// Room creation
document.getElementById('btn-create').addEventListener('click', () => {
  setLobbyError('');
  const displayName = lobbyNameInput.value.trim();
  socket.emit('create_room', { displayName: displayName || undefined }, (res) => {
    if (res?.error) {
      setLobbyError(res.error);
      return;
    }
    myUserId = res.userId;
    showChat(res.roomId, res.displayName);
    appendMessage({ type: 'notify', content: 'You created this room. Share the room ID for others to join.' });
    messageInput.focus();
  });
});

// Join room by double-click
roomList.addEventListener('dblclick', (e) => {
  const item = e.target.closest('.room-list-item');
  if (!item) return;
  const roomId = item.dataset.roomId;
  if (!roomId) return;
  setLobbyError('');
  const displayName = lobbyNameInput.value.trim();
  socket.emit('join_room', { roomId, displayName: displayName || undefined }, (res) => {
    if (res?.error) {
      setLobbyError(res.error);
      return;
    }
    myUserId = res.userId;
    showChat(res.roomId, res.displayName);
    appendMessage({ type: 'notify', content: 'You joined the room.' });
    messageInput.focus();
  });
});

// Leave room
document.getElementById('btn-leave').addEventListener('click', () => {
  socket.emit('leave_room', () => {
    showLobby();
    fetchRooms();
  });
});

// Edit name
btnEditName.addEventListener('click', () => {
  nameDisplay.classList.add('hidden');
  nameInput.classList.remove('hidden');
  nameInput.value = myDisplayName;
  nameInput.focus();
});

nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const name = nameInput.value.trim();
    if (name) {
      myDisplayName = name;
      socket.emit('update_name', name);
      nameDisplay.textContent = name;
      nameDisplay.classList.remove('hidden');
      nameInput.classList.add('hidden');
    }
  } else if (e.key === 'Escape') {
    nameInput.value = myDisplayName;
    nameDisplay.classList.remove('hidden');
    nameInput.classList.add('hidden');
  }
});

nameInput.addEventListener('blur', () => {
  const name = nameInput.value.trim();
  if (name) {
    myDisplayName = name;
    socket.emit('update_name', name);
    nameDisplay.textContent = name;
  }
  nameDisplay.classList.remove('hidden');
  nameInput.classList.add('hidden');
});

// Send message
function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !currentRoomId) return;
  socket.emit('send_message', content);
  messageInput.value = '';
}

document.getElementById('btn-send').addEventListener('click', sendMessage);
messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Receive messages
socket.on('message', (data) => {
  const isMe = data.userId === myUserId;
  const displayName = data.displayName || data.userId;
  appendMessage({
    type: isMe ? 'user' : 'other',
    content: data.content,
    sender: isMe ? 'You' : displayName
  });
});

socket.on('user_joined', (data) => {
  const name = data.displayName || data.userId;
  appendMessage({
    type: 'notify',
    content: `${name} joined the room`
  });
});

socket.on('user_left', (data) => {
  const name = data.displayName || data.userId;
  appendMessage({
    type: 'notify',
    content: `${name} left the room`
  });
});

socket.on('name_changed', (data) => {
  appendMessage({
    type: 'notify',
    content: `${data.oldName} is now ${data.displayName}`
  });
});

socket.on('room_users', (users) => {
  userList.innerHTML = '';
  for (const { userId, displayName } of users) {
    const li = document.createElement('li');
    li.className = 'user-list-item' + (userId === myUserId ? ' user-list-item-me' : '');
    li.textContent = userId === myUserId ? `${displayName} (you)` : displayName;
    li.setAttribute('role', 'listitem');
    userList.appendChild(li);
  }
});
