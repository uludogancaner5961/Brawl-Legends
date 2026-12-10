'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/constants');
const CH = require('../shared/characters');
const PH = require('../shared/physics');
const MAPS = require('../shared/maps');
const { Match } = require('../server/game/simulation');

let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const T = PH.T;

test('tüm yerleşik haritalar doğrulamadan geçer (spawn, bağlantı, kapalı alan, top/kale)', () => {
  assert.ok(MAPS.MAPS.length >= 15);
  for (const m of MAPS.MAPS) { const v = MAPS.validate(m); assert.ok(v.ok, m.id + ': ' + v.errors.join(' | ')); }
});

test('doğrulayıcı bozuk haritaları reddeder (kapalı alan, engelli spawn, bölünmüş harita)', () => {
  const base = { id: 'x', name: 'x', kind: 'arena', mirror: 'x' };
  const empty = () => Array.from({ length: 20 }, () => '.'.repeat(15));
  // üst şerit tamamen duvarla ayrılmış (merkez ve spawn cepleri otomatik açılır, bu yüzden yatay bölme kullanıyoruz)
  const rows = empty(); rows[4] = '#'.repeat(15);
  let v = MAPS.validate(MAPS.fromDef(Object.assign({}, base, { rows })));
  assert.equal(v.ok, false); assert.ok(v.errors.some(e => /Kapalı/.test(e)), v.errors.join());
  // kapalı oda
  const r2 = empty(); r2[2] = '..####.........'; r2[3] = '..#..#.........'; r2[4] = '..####.........';
  v = MAPS.validate(MAPS.fromDef(Object.assign({}, base, { rows: r2 })));
  assert.equal(v.ok, false); assert.ok(v.errors.some(e => /Kapalı/.test(e)), v.errors.join());
  // çok engel
  const r3 = empty().map(r => '#'.repeat(15));
  v = MAPS.validate(MAPS.fromDef(Object.assign({}, base, { rows: r3 })));
  assert.equal(v.ok, false);
  // boş harita geçerli
  v = MAPS.validate(MAPS.fromDef(Object.assign({}, base, { rows: empty() })));
  assert.ok(v.ok, v.errors.join());
});

function inBlocked(map, x, y, r) {
  // dairenin merkez karesi engelli mi
  return PH.blocksPlayer(PH.tileAt(map, Math.floor(x / T), Math.floor(y / T)));
}

test('fuzz: tüm haritalar × tüm karakterler — oyuncu/mermi/top harita dışına veya duvara girmez', () => {
  const ids = CH.CHARACTERS.map(c => c.id);
  let steps = 0;
  for (const map of MAPS.MAPS) {
    const mode = map.kind === 'ball' ? 'brawlball' : 'teambattle';
    const players = [];
    for (let i = 0; i < 6; i++) players.push({ uid: 'u' + i, name: 'p' + i, team: i % 2 ? 'B' : 'A', bid: ids[(i * 5 + map.id.length) % ids.length], level: 5 });
    const m = new Match({ id: 'f', mode, players, mapId: map.id, practice: true });
    let g = 0; while (m.phase !== 'play' && g++ < 2000) m.step();
    for (let t = 0; t < 700; t++) {
      for (const p of m.players) {
        if (t % 10 === 0) m.setInput(p, { mx: rnd() * 2 - 1, my: rnd() * 2 - 1, aim: rnd() * 6.28, dist: rnd() * 600, fire: rnd() < 0.7, seq: t });
        if (rnd() < 0.02) m.action(p, 'super', { aim: rnd() * 6.28, dist: rnd() * 600 });
        if (rnd() < 0.02) m.action(p, 'kick', { aim: rnd() * 6.28 });
      }
      m.step(); steps++;
      for (const p of m.players) {
        if (!p.alive) continue;
        assert.ok(p.x > 0 && p.y > 0 && p.x < map.w * T && p.y < map.h * T, `${map.id}: ${p.bid} dışarı çıktı (${p.x | 0},${p.y | 0})`);
        assert.ok(!inBlocked(map, p.x, p.y), `${map.id}: ${p.bid} duvarın içinde (${p.x | 0},${p.y | 0}) t=${t}`);
      }
      for (const pr of m.projs) assert.ok(Number.isFinite(pr.x) && Number.isFinite(pr.y) && pr.x > -T && pr.y > -T && pr.x < (map.w + 1) * T && pr.y < (map.h + 1) * T, `${map.id}: mermi haritadan çıktı`);
      if (m.ball) {
        assert.ok(Number.isFinite(m.ball.x) && m.ball.x > 0 && m.ball.y > 0 && m.ball.x < map.w * T && m.ball.y < map.h * T, `${map.id}: top dışarı çıktı (${m.ball.x | 0},${m.ball.y | 0})`);
        assert.ok(!PH.blocksBall(PH.tileAt(map, Math.floor(m.ball.x / T), Math.floor(m.ball.y / T))), `${map.id}: top duvarın içinde`);
      }
    }
  }
  assert.ok(steps > 10000);
});

test('mermi duvardan geçmez: duvara doğru ateş edilen mermi duvarın ötesine ulaşmaz', () => {
  const map = MAPS.MAPS.find(x => x.kind === 'arena');
  // ilk yatay duvar parçasını bul
  let found = null;
  for (let y = 2; y < map.h - 2 && !found; y++) for (let x = 3; x < map.w - 6; x++) {
    if (PH.tileAt(map, x, y) === 1 && !PH.blocksBullet(PH.tileAt(map, x - 1, y)) && !PH.blocksBullet(PH.tileAt(map, x - 2, y)) && !PH.blocksBullet(PH.tileAt(map, x - 3, y))) { found = [x, y]; break; }
  }
  assert.ok(found);
  const m = new Match({ id: 'w', mode: 'teambattle', players: [{ uid: 'a', name: 'a', team: 'A', bid: 'nisan', level: 1 }, { uid: 'b', name: 'b', team: 'B', bid: 'nisan', level: 1 }], mapId: map.id, practice: true });
  let g = 0; while (m.phase !== 'play' && g++ < 2000) m.step();
  const [wx, wy] = found; const a = m.players[0];
  a.x = (wx - 2) * T + T / 2; a.y = wy * T + T / 2;
  m.players[1].x = (wx + 4) * T; m.players[1].y = (wy + 0.5) * T; m.players[1].alive = true;
  const hp = m.players[1].hp;
  for (let i = 0; i < 100; i++) { m.setInput(a, { mx: 0, my: 0, aim: 0, dist: 400, fire: true, seq: i }); m.step(); for (const pr of m.projs) if (pr.owner === a.id || pr.o === a.id) assert.ok(pr.x < wx * T + T + 1, 'mermi duvarı geçti'); }
  assert.equal(m.players[1].hp, hp, 'duvarın arkasındaki hedef hasar aldı');
});
