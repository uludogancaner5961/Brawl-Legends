import { getToken } from './api.js';
let sock = null;
const handlers = {};
export const net = {
  rtt: 60,
  connect() {
    return new Promise((resolve, reject) => {
      if (sock) { sock.removeAllListeners(); sock.disconnect(); }
      sock = io({ auth: cb => cb({ token: getToken() }), transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 3000 });
      let first = true;
      sock.on('connect', () => { if (first) { first = false; resolve(); } emitLocal('connected'); });
      sock.on('disconnect', r => emitLocal('disconnected', r));
      sock.on('connect_error', e => { if (first && (e.message === 'auth' || e.message === 'banned')) { first = false; reject(e); } emitLocal('connect_error', e); });
      for (const evt of ['ready', 'kicked', 'banned', 'announcement', 'notify', 'invite', 'queue:status', 'queue:error', 'match:start', 'match:result', 'match:aborted', 'room:update', 'room:closed', 'spectate:start', 'spectate:end', 'g:s', 'clan:msg', 'clan:del', 'clan:react', 'clan:pin', 'clan:announce'])
        sock.on(evt, d => emitLocal(evt, d));
      setInterval(() => { if (sock && sock.connected) { const t = performance.now(); sock.volatile.emit('g:ping', t, () => { net.rtt = net.rtt * 0.7 + (performance.now() - t) * 0.3; }); } }, 1500);
    });
  },
  on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); },
  off(evt, fn) { handlers[evt] = (handlers[evt] || []).filter(f => f !== fn); },
  emit(evt, data) {
    return new Promise((resolve, reject) => {
      if (!sock || !sock.connected) return reject(new Error('Sunucuya bağlı değilsin.'));
      sock.timeout(8000).emit(evt, data || {}, (err, res) => { if (err) return reject(new Error('Zaman aşımı')); if (res && res.ok === false) return reject(new Error(res.error)); resolve(res || {}); });
    });
  },
  send(evt, data) { if (sock && sock.connected) sock.volatile.emit(evt, data); },
  sendReliable(evt, data) { if (sock && sock.connected) sock.emit(evt, data); },
  get connected() { return !!(sock && sock.connected); },
  disconnect() { if (sock) { sock.removeAllListeners(); sock.disconnect(); sock = null; } }
};
function emitLocal(evt, d) { (handlers[evt] || []).slice().forEach(f => { try { f(d); } catch (e) { console.error(evt, e); } }); }
