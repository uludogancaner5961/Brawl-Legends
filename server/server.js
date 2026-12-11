'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const db = require('./db');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');

const ctx = require('./context');
const CH = require('../shared/characters');
const C = require('../shared/constants');

function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'ws:', 'wss:'], mediaSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], objectSrc: ["'none'"], frameAncestors: ["'none'"]
    } }
  }));
  app.use(express.json({ limit: '20kb' }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, max: Number(process.env.API_RATE_MAX) || 600, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (req, res) => res.json({ ok: true, db: db.isConnected(), dbMode: db.mode(), dbPending: (db.stats() || {}).pending, dbFails: (db.stats() || {}).fails, online: ctx.presence.size, uptime: Math.round(process.uptime()) }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/profile', require('./routes/profile'));
  app.use('/api/economy', require('./routes/economy'));
  app.use('/api/pass', require('./routes/pass'));
  app.use('/api/friends', require('./routes/friends'));
  app.use('/api/clans', require('./routes/clans'));
  app.use('/api/leaderboard', require('./routes/leaderboard'));
  app.use('/api/maps', require('./routes/maps'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Bulunamadı.' }));

  const root = path.join(__dirname, '..');
  app.use('/shared', express.static(path.join(root, 'shared'), { maxAge: '1h' }));
  app.use('/assets', express.static(path.join(root, 'assets'), { maxAge: '1d' }));
  app.use(express.static(path.join(root, 'client'), { maxAge: 0, extensions: ['html'] }));

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: false }, maxHttpBufferSize: 1e4, pingInterval: 5000, pingTimeout: 8000, transports: ['websocket', 'polling'] });
  ctx.io = io;
  const GameManager = require('./game/manager');
  const Matchmaking = require('./socket/matchmaking');
  const Rooms = require('./socket/rooms');
  ctx.manager = new GameManager(io);
  ctx.matchmaking = new Matchmaking(ctx.manager);
  ctx.rooms = new Rooms(io, ctx.manager);
  require('./socket/connection')(io);
  return { app, server, io };
}

async function connectDb(opts = {}) {
  const info = await db.connect({ dataDir: opts.dataDir, dbName: opts.dbName, databaseUrl: opts.databaseUrl });
  const Character = require('./models/Character');
  await Promise.all(CH.CHARACTERS.map(c => Character.updateOne({ charId: c.id }, { $set: { charId: c.id, name: c.name, cls: c.cls, rarity: c.rarity, hp: c.hp, speed: c.speed, attack: c.attack, super: c.super, desc: c.desc } }, { upsert: true })));
  return info;
}
async function bootstrapAdmin() {
  const User = require('./models/User');
  const { ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_EMAIL } = process.env;
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD) return;
  let u = await User.findOne({ usernameLower: ADMIN_USERNAME.toLowerCase() });
  if (!u) {
    u = new User({ username: ADMIN_USERNAME, usernameLower: ADMIN_USERNAME.toLowerCase(), email: (ADMIN_EMAIL || ADMIN_USERNAME + '@brawl.local').toLowerCase(), passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10), role: 'admin', brawlers: C.START.brawlers.map(id => ({ id })), selectedBrawler: C.START.brawlers[0], ownedIcons: CH.PROFILE_ICONS.filter(i => !i.price).map(i => i.id) });
    await u.save(); console.log('[admin] yönetici hesabı oluşturuldu:', ADMIN_USERNAME);
  } else if (u.role !== 'admin') { u.role = 'admin'; await u.save(); console.log('[admin] hesap yöneticiye yükseltildi:', ADMIN_USERNAME); }
}

async function start(opts = {}) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) throw new Error('JWT_SECRET tanımlı değil veya çok kısa (en az 16 karakter).');
  const dbInfo = await connectDb(opts);
  await require('./migrations').runMigrations(opts.quiet ? () => {} : console.log);
  await bootstrapAdmin();
  const s = createServer();
  ctx.manager.start(); ctx.matchmaking.start();
  const port = opts.port !== undefined ? opts.port : (Number(process.env.PORT) || 3000);
  await new Promise(r => s.server.listen(port, r));
  s.port = s.server.address().port; s.dbInfo = dbInfo;
  s.stop = async () => {
    ctx.manager.stop(); ctx.matchmaking.stop();
    s.io.close(); await new Promise(r => s.server.close(r)); await db.disconnect();
    ctx.presence.clear();
  };
  return s;
}
module.exports = { start, createServer };

if (require.main === module) {
  start().then(s => {
    const dbLine = s.dbInfo.mode === 'postgres' ? `Supabase/PostgreSQL → ${s.dbInfo.host} (${s.dbInfo.loaded} kayıt yüklendi)` : `SQLite (${s.dbInfo.driver}) → ${s.dbInfo.file}  ⚠ Barındırıcınızın diski kalıcı değilse DATABASE_URL (Supabase) kullanın`;
    console.log(`\n  BRAWL LEGENDS sunucusu hazır → http://localhost:${s.port}\n  Veritabanı            → ${dbLine}\n  Yönetici paneli       → http://localhost:${s.port}/admin.html\n`);
    const down = () => { console.log('Kapatılıyor...'); s.stop().then(() => process.exit(0)); };
    process.on('SIGINT', down); process.on('SIGTERM', down);
  }).catch(err => {
    console.error('\n[HATA] Sunucu başlatılamadı:', err.message);
    process.exit(1);
  });
}
