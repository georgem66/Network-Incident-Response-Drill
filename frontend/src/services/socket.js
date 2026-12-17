import { io } from 'socket.io-client';
import { apiBaseUrl } from './api';

let socket = null;

// Single authenticated Socket.IO client (the access cookie is sent with the handshake).
export function getSocket() {
  if (!socket) {
    socket = io(apiBaseUrl || window.location.origin, {
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function closeSocket() {
  if (socket) {
    socket.disconnect();
  }
}
