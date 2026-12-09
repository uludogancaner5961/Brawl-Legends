// Kullanım: npm run make-admin -- kullaniciadi
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const db = require('../server/db');
const User = require('../server/models/User');
(async () => {
  const name = (process.argv[2] || '').toLowerCase();
  if (!name) { console.error('Kullanım: npm run make-admin -- <kullanıcı_adı>'); process.exit(1); }
  const info = await db.connect();
  const r = await User.updateOne({ usernameLower: name }, { role: 'admin' });
  console.log(r.matchedCount ? `${name} artık yönetici. (${info.mode})` : 'Kullanıcı bulunamadı.');
  await db.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
