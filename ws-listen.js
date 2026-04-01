/**
 * WebSocket listener — run this in a terminal to verify real-time events.
 *
 * Usage:
 *   node ws-listen.js
 *
 */

const { io } = require('socket.io-client');

const SERVER = process.env.SERVER_URL || 'http://localhost:3021';

console.log(`Connecting to ${SERVER} ...`);

const socket = io(SERVER, { transports: ['websocket'] });

socket.on('connect', () => {
  console.log(`Connected  (socket id: ${socket.id})`);
  console.log('Listening for task-update events. Fire a POST /tasks or PATCH /tasks/:id now.\n');
});

socket.on('task-update', (payload) => {
  console.log('─'.repeat(50));
  console.log(`EVENT : ${payload.event}`);
  console.log(`TIME  : ${new Date().toISOString()}`);
  console.log(`TASK  :`);
  console.log(JSON.stringify(payload.data, null, 2));
  console.log('─'.repeat(50) + '\n');
});

socket.on('disconnect', (reason) => {
  console.log(`Disconnected: ${reason}`);
});

socket.on('connect_error', (err) => {
  console.error(`Connection error: ${err.message}`);
  console.error('Is the server running?');
});
