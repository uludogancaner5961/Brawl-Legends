/* Özgün sesler: WebAudio ile sentezlenir (telif sorunu yok). */
let ctx = null, master = null, musicGain = null, musicTimer = null;
export const settings = Object.assign({ sound: true, music: true, volume: 0.7, quality: (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high') }, JSON.parse(localStorage.getItem('bl_settings') || '{}'));
export function saveSettings() { localStorage.setItem('bl_settings', JSON.stringify(settings)); document.body && document.body.classList.toggle('q-low', settings.quality === 'low'); window.dispatchEvent(new CustomEvent('bl-quality')); if (master) master.gain.value = settings.sound ? settings.volume : 0; applyMusic(); }
function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = settings.sound ? settings.volume : 0; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.12; musicGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, dest) {
  const c = ensure(); if (!c || !settings.sound) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2, fq = 1200, delay = 0) {
  const c = ensure(); if (!c || !settings.sound) return;
  const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = buf; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = fq;
  const g = c.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + delay);
}
const last = {};
export function sfx(name) {
  const now = performance.now(); if (last[name] && now - last[name] < 45) return; last[name] = now;
  switch (name) {
    case 'click': tone(520, .07, 'square', .12, 160); break;
    case 'open': tone(330, .08, 'triangle', .15, 330); tone(660, .1, 'triangle', .12, 0, .07); break;
    case 'back': tone(400, .09, 'triangle', .13, -200); break;
    case 'error': tone(160, .18, 'sawtooth', .15, -60); break;
    case 'coin': tone(988, .06, 'square', .12); tone(1319, .14, 'square', .12, 0, .06); break;
    case 'shoot': tone(520, .09, 'square', .1, -300); noise(.05, .06, 3000); break;
    case 'shoot2': tone(300, .12, 'sawtooth', .1, -200); noise(.08, .08, 1500); break;
    case 'melee': noise(.12, .18, 900); tone(200, .1, 'triangle', .12, -100); break;
    case 'lob': tone(180, .2, 'triangle', .15, 220); break;
    case 'hit': tone(220, .08, 'square', .12, -120); noise(.05, .1, 2000); break;
    case 'boom': noise(.35, .3, 700); tone(90, .3, 'sawtooth', .2, -50); break;
    case 'super': tone(220, .4, 'sawtooth', .2, 660); tone(440, .35, 'square', .1, 880, .1); noise(.3, .12, 4000); break;
    case 'kill': tone(600, .1, 'square', .15, -400); tone(300, .25, 'sawtooth', .14, -200, .08); break;
    case 'pickup': tone(700, .06, 'triangle', .15); tone(1000, .08, 'triangle', .15, 0, .05); break;
    case 'gem': tone(1200, .07, 'sine', .18); tone(1800, .12, 'sine', .15, 0, .06); break;
    case 'cdtick': tone(880, .05, 'square', .12); break;
    case 'cdwarn': tone(1200, .09, 'square', .16); tone(900, .09, 'square', .12, 0, .1); break;
    case 'kick': noise(.1, .25, 600); tone(130, .12, 'sine', .3, -60); break;
    case 'wall': tone(260, .06, 'triangle', .12, -80); break;
    case 'goal': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, .22, 'square', .17, 0, i * .12)); noise(.8, .15, 3000, .1); break;
    case 'start': tone(440, .3, 'square', .18); tone(440, .3, 'square', .18, 0, .5); tone(880, .6, 'square', .2, 0, 1.0); break;
    case 'beep': tone(660, .12, 'square', .15); break;
    case 'end': tone(660, .25, 'triangle', .2); tone(440, .25, 'triangle', .2, 0, .25); tone(330, .5, 'triangle', .2, 0, .5); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, 'square', .16, 0, i * .13)); break;
    case 'lose': [440, 392, 349, 262].forEach((f, i) => tone(f, .35, 'triangle', .18, 0, i * .2)); break;
    case 'chest': tone(200, .5, 'sawtooth', .1, 400); [784, 988, 1175, 1568].forEach((f, i) => tone(f, .2, 'square', .13, 0, .5 + i * .1)); break;
    case 'rumble': noise(.7, .18, 300); tone(70, .7, 'sawtooth', .12, 40); tone(90, .6, 'square', .06, 30, .1); break;
    case 'flash': noise(.25, .25, 5000); tone(400, .3, 'sawtooth', .12, 1200); break;
    case 'reveal': tone(660, .12, 'triangle', .16); tone(990, .16, 'triangle', .14, 0, .07); break;
    case 'reveal_epic': [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, 'square', .14, 0, i * .08)); tone(130, .5, 'sine', .25, -30); break;
    case 'reveal_legend': [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, .3, 'square', .15, 0, i * .09)); noise(.6, .12, 5000, .2); tone(110, .8, 'sine', .3, -40); break;
    case 'claim': tone(880, .12, 'triangle', .16); tone(1320, .2, 'triangle', .16, 0, .09); break;
    case 'respawn': tone(300, .25, 'triangle', .15, 400); break;
  }
}
// Basit prosedürel menü müziği
const SEQ = [262, 330, 392, 330, 294, 370, 440, 370, 262, 330, 392, 523, 392, 330, 294, 220];
let step = 0;
export function applyMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (!settings.music || !settings.sound || !ctx) return;
  musicTimer = setInterval(() => {
    const f = SEQ[step++ % SEQ.length]; tone(f, .28, 'triangle', .5, 0, 0, musicGain);
    if (step % 4 === 1) tone(f / 2, .5, 'sine', .7, 0, 0, musicGain);
  }, 300);
}
export function unlockAudio() { ensure(); applyMusic(); }
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

/* Karaktere özel saldırı / süper sesleri: kimlikten türetilen sabit parametreler (her karakter farklı tınlar), sınıfa göre karakter. */
const CLS_SND = { 'Tank': ['square', 150, -60, .16], 'Keskin Nişancı': ['sawtooth', 520, -300, .11], 'Destek': ['sine', 640, 160, .14], 'Suikastçı': ['triangle', 420, -200, .12], 'Savaşçı': ['sawtooth', 300, -140, .14] };
function hashId(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
export function sfxAttack(bid, cls, kind) {
  const key = 'atk' + bid; const now = performance.now(); if (last[key] && now - last[key] < 70) return; last[key] = now;
  const [w, f, sl, v] = CLS_SND[cls] || CLS_SND['Savaşçı'], h = hashId(bid), k = 0.8 + (h % 40) / 100, wave = ['square', 'sawtooth', 'triangle'][h % 3];
  if (kind === 'melee') { noise(.1 + (h % 5) / 100, .16, 700 + (h % 7) * 200); tone(f * k * .6, .1, wave, v, sl * .5); }
  else if (kind === 'lob') { tone(f * k * .5, .22, 'triangle', v, 260); noise(.05, .08, 1500); }
  else { tone(f * k, .1 + (h % 4) / 60, wave === 'square' ? w : wave, v, sl * k); if (h % 2) noise(.05, .06, 2500 + (h % 9) * 200); }
}
export function sfxSuper(bid, cls) {
  const h = hashId(bid + 's'), base = 200 + (h % 8) * 40;
  tone(base, .45, ['sawtooth', 'square', 'triangle'][h % 3], .2, 500 + (h % 5) * 120); tone(base * 2, .35, 'square', .1, 900, .1); noise(.3, .12, 3000 + (h % 6) * 500);
  if (h % 3 === 0) tone(base * 3, .25, 'sine', .1, -300, .2);
}
