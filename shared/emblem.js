/* Klan amblemi: şekil + sembol + desen + çerçeve + renkler. Sunucu doğrular, istemci SVG olarak çizer (yeni sembol eklemek için diziye eklemek yeterli). */
(function () {
  const SHAPES = ['shield', 'circle', 'hex', 'diamond', 'square', 'badge'];
  const SYMBOLS = { shield: '🛡️', star: '⭐', flame: '🔥', skull: '💀', crown: '👑', eagle: '🦅', wolf: '🐺', dragon: '🐉', bolt: '⚡', sword: '⚔️', gem: '💎', lion: '🦁' };
  const PATTERNS = ['none', 'stripes', 'dots', 'diag', 'rays'];
  const FRAMES = ['none', 'thin', 'thick', 'double', 'glow'];
  const DEFAULT = { shape: 'shield', symbol: 'shield', pattern: 'none', frame: 'thin', bg: '#3b2f8f', fg: '#ffd23f', bg2: '#1b1240' };
  const HEX = /^#[0-9a-fA-F]{6}$/;
  function sanitize(e) {
    e = e && typeof e === 'object' ? e : {};
    const out = { ...DEFAULT };
    if (SHAPES.includes(e.shape)) out.shape = e.shape;
    if (SYMBOLS[e.symbol]) out.symbol = e.symbol;
    if (PATTERNS.includes(e.pattern)) out.pattern = e.pattern;
    if (FRAMES.includes(e.frame)) out.frame = e.frame;
    for (const k of ['bg', 'fg', 'bg2']) if (typeof e[k] === 'string' && HEX.test(e[k])) out[k] = e[k];
    return out;
  }
  const PATH = { shield: 'M50 4 L92 18 V52 C92 76 72 90 50 98 C28 90 8 76 8 52 V18 Z', circle: 'M50 4 a46 46 0 1 0 .01 0 Z', hex: 'M50 3 L90 26 V74 L50 97 L10 74 V26 Z', diamond: 'M50 2 L96 50 L50 98 L4 50 Z', square: 'M8 8 H92 V92 H8 Z', badge: 'M50 3 L62 14 L78 12 L82 28 L96 36 L88 50 L96 64 L82 72 L78 88 L62 86 L50 97 L38 86 L22 88 L18 72 L4 64 L12 50 L4 36 L18 28 L22 12 L38 14 Z' };
  function svg(e, size = 48, id = 'e' + Math.floor(Math.random() * 1e6)) {
    e = sanitize(e); const d = PATH[e.shape];
    const pat = { none: '', stripes: `<g stroke="${e.bg2}" stroke-width="7" opacity=".55">${[0, 1, 2, 3, 4].map(i => `<line x1="${i * 24 - 6}" y1="0" x2="${i * 24 - 6}" y2="100"/>`).join('')}</g>`, dots: `<g fill="${e.bg2}" opacity=".55">${[20, 50, 80].flatMap(x => [20, 50, 80].map(y => `<circle cx="${x}" cy="${y}" r="6"/>`)).join('')}</g>`, diag: `<g stroke="${e.bg2}" stroke-width="8" opacity=".55">${[-2, -1, 0, 1, 2, 3].map(i => `<line x1="${i * 30}" y1="0" x2="${i * 30 + 100}" y2="100"/>`).join('')}</g>`, rays: `<g stroke="${e.bg2}" stroke-width="6" opacity=".5">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<line x1="50" y1="50" x2="${50 + 80 * Math.cos(i * Math.PI / 4)}" y2="${50 + 80 * Math.sin(i * Math.PI / 4)}"/>`).join('')}</g>` }[e.pattern];
    const fw = { none: 0, thin: 3, thick: 6, double: 3, glow: 4 }[e.frame];
    const frame = e.frame === 'none' ? '' : `<path d="${d}" fill="none" stroke="${e.fg}" stroke-width="${fw}" ${e.frame === 'glow' ? `style="filter:drop-shadow(0 0 4px ${e.fg})"` : ''}/>${e.frame === 'double' ? `<path d="${d}" fill="none" stroke="${e.fg}" stroke-width="1.5" transform="translate(50 50) scale(.84) translate(-50 -50)"/>` : ''}`;
    return `<svg class="emblem" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img"><defs><clipPath id="${id}"><path d="${d}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${e.bg}"/><stop offset="1" stop-color="${e.bg2}"/></linearGradient></defs><path d="${d}" fill="url(#${id}g)"/><g clip-path="url(#${id})">${pat}</g>${frame}<text x="50" y="64" text-anchor="middle" font-size="44">${SYMBOLS[e.symbol]}</text></svg>`;
  }
  const API = { SHAPES, SYMBOLS, PATTERNS, FRAMES, DEFAULT, sanitize, svg };
  if (typeof module !== 'undefined') module.exports = API; else (window.BL = window.BL || {}).EMB = API;
})();
