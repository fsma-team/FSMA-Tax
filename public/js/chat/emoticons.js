// Pub Club Chat emoticons: Yahoo-style typing shortcuts (=)) :)) :D ...), ORIGINAL art drawn here in SVG.
// Typing a shortcut in a message shows the drawn face. The message itself keeps the plain text (so search works).
// v79: redrawn - shaded 3D faces (gradients, gloss, soft shadow), shiny eyes, and each face has its OWN animation
// (blinking, tears running, hearts beating, hand waving, Zzz floating ...) instead of all bouncing the same way.

// ---------- shared paints (one hidden <svg> with the gradients, put in the page once) ----------
const SKIN = { // fill key -> [light, mid, dark, rim]
  y: ['#fff7c7', '#ffd83d', '#f2a51f', '#c47f0c'],
  r: ['#ffd9c7', '#ff8f62', '#e2512b', '#a8361a'],
  p: ['#f1ddff', '#b97af2', '#7b3fb8', '#56258c'],
  g: ['#f1fad0', '#c3df73', '#86ad3c', '#5b7d20'],
};
const KEY = { '#ffd23f': 'y', '#ff8a65': 'r', '#b46cf0': 'p', '#b8d86b': 'g' };
const DEFS = `<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false"><defs>
${Object.entries(SKIN).map(([k, [a, b, c]]) => `<radialGradient id="pce-${k}" cx="38%" cy="30%" r="78%"><stop offset="0" stop-color="${a}"/><stop offset=".48" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`).join('')}
<radialGradient id="pce-blush" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6f8e" stop-opacity=".75"/><stop offset="1" stop-color="#ff6f8e" stop-opacity="0"/></radialGradient>
<linearGradient id="pce-tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="1" stop-color="#2b8be6"/></linearGradient>
<linearGradient id="pce-heart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a93"/><stop offset="1" stop-color="#e01e4b"/></linearGradient>
<linearGradient id="pce-mouth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a1a0b"/><stop offset="1" stop-color="#8e2f17"/></linearGradient>
<linearGradient id="pce-hand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2bd"/><stop offset="1" stop-color="#f3b878"/></linearGradient>
<linearGradient id="pce-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset="1" stop-color="#f2b705"/></linearGradient>
</defs></svg>`;
let defsDone = false;
export function ensureDefs() {
  if (defsDone || typeof document === 'undefined' || !document.body) return;
  defsDone = true;
  if (!document.getElementById('pce-y')) document.body.insertAdjacentHTML('afterbegin', DEFS);
}

const K = '#4a2a0e';           // line colour (dark brown, softer than black)
const Y = '#ffd23f';
const sk = (w = 1.7) => `stroke="${K}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
const HAND = 'fill="url(#pce-hand)" stroke="#b9772f" stroke-width=".9" stroke-linejoin="round"';
// the face: soft shadow below, shaded ball, thin rim, gloss on top
const face = (fill = Y) => {
  const k = KEY[fill] || 'y'; const rim = SKIN[k][3];
  return `<ellipse cx="16" cy="30.2" rx="9.5" ry="1.6" fill="#000" opacity=".12"/>`
    + `<circle cx="16" cy="16.5" r="13" fill="url(#pce-${k})" stroke="${rim}" stroke-width="1"/>`
    + `<path d="M6.2 12.2q2.6-6.4 9.8-7.2q-6.8 2.4-8.6 8.6z" fill="#fff" opacity=".6"/>`
    + `<ellipse cx="10.4" cy="8.6" rx="1.3" ry=".9" fill="#fff" opacity=".85"/>`;
};
const heart = (x, y, s = 1, cls = '') => `<g class="${cls}"><path transform="translate(${x} ${y}) scale(${s})" d="M3 5.4C.6 3.9 0 2.6 0 1.6A1.6 1.6 0 0 1 3 .9A1.6 1.6 0 0 1 6 1.6C6 2.6 5.4 3.9 3 5.4z" fill="url(#pce-heart)" stroke="#b0123a" stroke-width=".35"/></g>`;
const drop = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0q-2.1 3.5 0 4.8q2.1-1.3 0-4.8z" fill="url(#pce-tear)" stroke="#1f6fbf" stroke-width=".3"/>`;
// shiny eye: dark oval + white glint
const eye = (x, y, rx = 1.65, ry = 2.15) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${K}"/><circle cx="${x + 0.55}" cy="${y - 0.75}" r=".6" fill="#fff"/>`;
const bigEye = (x, y, px = 0, py = 0.4) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="3.3" fill="#fff" stroke="${K}" stroke-width=".9"/><circle cx="${x + px}" cy="${y + py}" r="1.55" fill="${K}"/><circle cx="${x + px + 0.5}" cy="${y + py - 0.6}" r=".5" fill="#fff"/>`;
const g = (cls, inner) => `<g class="${cls}">${inner}</g>`;

// eyes
const E = {
  dot: g('em-eyes', eye(11.4, 13.8) + eye(20.6, 13.8)),
  happy: g('em-eyes', `<path d="M9.2 14.6q2.2-3.2 4.4 0M18.4 14.6q2.2-3.2 4.4 0" ${sk(1.8)}/>`),
  squint: g('em-eyes', `<path d="M9.2 11.8l3.9 2.3l-3.9 2.3M22.8 11.8l-3.9 2.3l3.9 2.3" ${sk(1.8)}/>`),
  wink: g('em-eyes', eye(11.4, 13.8) + `<path d="M18.4 14.4q2.2-2.8 4.4 0" ${sk(1.8)}/>`),
  closed: g('em-eyes', `<path d="M9.3 14.3q2.2 1.6 4.4 0M18.3 14.3q2.2 1.6 4.4 0" ${sk(1.7)}/>`),
  sleepy: g('em-eyes', `<path d="M9.2 13.4h4.6M18.2 13.4h4.6" ${sk(1.4)}/><path d="M9.7 13.5q1.8 2.3 3.6 0zM18.7 13.5q1.8 2.3 3.6 0z" fill="${K}"/>`),
  big: g('em-eyes', bigEye(11.4, 13.4) + bigEye(20.6, 13.4)),
  up: g('em-eyes', bigEye(11.4, 13.4, 0, -1.4) + bigEye(20.6, 13.4, 0, -1.4)),
  side: g('em-eyes', bigEye(11.4, 13.6, 1.2, 0.2) + bigEye(20.6, 13.6, 1.2, 0.2)),
  hearts: g('em-eyes', heart(7.9, 11.2, 1.15, 'em-hl') + heart(17.1, 11.2, 1.15, 'em-hr')),
  x: g('em-eyes', `<path d="M9.8 12.2l3.2 3.2M13 12.2l-3.2 3.2M19 12.2l3.2 3.2M22.2 12.2l-3.2 3.2" ${sk(1.8)}/>`),
  dollar: g('em-eyes', '<g font-family="Arial Black,Arial" font-weight="900" font-size="8" fill="#1f8a3a" stroke="#0d5a22" stroke-width=".35" text-anchor="middle"><text x="11.4" y="16.8">$</text><text x="20.6" y="16.8">$</text></g>'),
  spiral: g('em-eyes', `<g class="em-sp"><path d="M11.4 14m-2.7 0a2.7 2.7 0 1 0 2.7-2.7a1.6 1.6 0 1 0 1.6 1.6" stroke="${K}" stroke-width="1.1" fill="none"/></g><g class="em-sp"><path d="M20.6 14m-2.7 0a2.7 2.7 0 1 0 2.7-2.7a1.6 1.6 0 1 0 1.6 1.6" stroke="${K}" stroke-width="1.1" fill="none"/></g>`),
  sad: g('em-eyes', eye(11.4, 14.6, 1.5, 1.9) + eye(20.6, 14.6, 1.5, 1.9) + `<path d="M9 11.2l4-1.5M23 11.2l-4-1.5" ${sk(1.4)}/>`),
  angry: g('em-eyes', eye(11.8, 14.8, 1.5, 1.8) + eye(20.2, 14.8, 1.5, 1.8) + `<path d="M8.4 10.2l4.8 2.6M23.6 10.2l-4.8 2.6" ${sk(2)}/>`),
  brow: g('em-eyes', eye(11.4, 14.2, 1.5, 1.9) + eye(20.6, 14, 1.7, 2.1) + `<path d="M9.2 11.4h4.4M18.2 10.4q2.3-2.6 4.8-.8" ${sk(1.4)}/>`),
  cool: g('em-eyes em-glasses', '<path d="M7 12.2h18" stroke="#111" stroke-width="1.2"/><rect x="7.6" y="11.4" width="7.2" height="5" rx="2" fill="#141414"/><rect x="17.2" y="11.4" width="7.2" height="5" rx="2" fill="#141414"/><path d="M8.9 12.6l2.4 2.4M18.5 12.6l2.4 2.4" stroke="#fff" stroke-width=".9" opacity=".7"/>'),
  nerd: g('em-eyes', `<circle cx="11.2" cy="14" r="3.4" fill="#fff" fill-opacity=".6" stroke="#2b2b2b" stroke-width="1.2"/><circle cx="20.8" cy="14" r="3.4" fill="#fff" fill-opacity=".6" stroke="#2b2b2b" stroke-width="1.2"/><path d="M14.6 14h2.8" stroke="#2b2b2b" stroke-width="1.2"/>${eye(11.2, 14.2, 1.2, 1.5)}${eye(20.8, 14.2, 1.2, 1.5)}`),
  lashes: g('em-eyes', `<path d="M9.2 14.6q2.2-3.2 4.4 0M18.4 14.6q2.2-3.2 4.4 0M9.5 12.6l-1.2-1.5M11.4 11.8v-1.9M13.3 12.6l1.2-1.5M18.7 12.6l-1.2-1.5M20.6 11.8v-1.9M22.5 12.6l1.2-1.5" ${sk(1.3)}/>`),
  worried: g('em-eyes', eye(11.4, 14.4, 1.5, 1.9) + eye(20.6, 14.4, 1.5, 1.9) + `<path d="M8.8 10.8q2.3-1.8 4.6-.4M23.2 10.8q-2.3-1.8-4.6-.4" ${sk(1.3)}/>`),
};
// mouths
const open = (d) => `<path d="${d}" fill="url(#pce-mouth)" stroke="${K}" stroke-width="1.1" stroke-linejoin="round"/>`;
const M = {
  smile: g('em-mouth', `<path d="M10.4 19.4q5.6 5.6 11.2 0" ${sk(1.8)}/>`),
  grin: g('em-mouth', open('M9.6 18.6h12.8q-.6 7.6-6.4 7.6t-6.4-7.6z') + '<path d="M10.1 19.1h11.8l-.3 1.7H10.4z" fill="#fff"/><path d="M12.8 24.5q3.2 2 6.4 0q-1.1-1.8-3.2-1.8t-3.2 1.8" fill="#ff7d8c"/>'),
  laugh: g('em-mouth', open('M8.4 17.6h15.2q-.6 9.6-7.6 9.6t-7.6-9.6z') + '<path d="M8.9 18.1h14.2l-.3 2.1H9.2z" fill="#fff"/><path d="M12.2 25.2q3.8 2.4 7.6 0q-1.3-2.2-3.8-2.2t-3.8 2.2" fill="#ff7d8c"/>'),
  cheeky: g('em-mouth', open('M9.2 18.4q7.2 1.2 14-1.6q-.4 7.8-7.2 8.6q-5.8.4-6.8-7z') + '<path d="M9.8 18.9q6.6 1 12.8-1.3l-.1 1.9q-6.2 2.3-12.6 1.3z" fill="#fff"/>'),
  sad: g('em-mouth', `<path d="M10.8 23.8q5.2-4.8 10.4 0" ${sk(1.8)}/>`),
  flat: g('em-mouth', `<path d="M11.4 21.6h9.2" ${sk(1.8)}/>`),
  o: g('em-mouth', `<ellipse cx="16" cy="22.3" rx="2.7" ry="3.4" fill="url(#pce-mouth)" stroke="${K}" stroke-width="1"/>`),
  yawn: g('em-mouth', `<ellipse cx="16" cy="22.4" rx="3.8" ry="4.6" fill="url(#pce-mouth)" stroke="${K}" stroke-width="1"/><path d="M13.5 24.8q2.5 1.5 5 0q-.9-1.5-2.5-1.5t-2.5 1.5" fill="#ff7d8c"/>`),
  tongue: g('em-mouth', `<path d="M10.4 19.4q5.6 5.4 11.2 0" ${sk(1.8)}/>`) + g('em-tongue', `<path d="M15 21.8q-.2 4.6 2.7 4.2q2.5-.4 1.5-4.8z" fill="#ff5c72" stroke="${K}" stroke-width=".9"/><path d="M17.3 22.6v2" stroke="#c23048" stroke-width=".6"/>`),
  kiss: g('em-mouth', `<path d="M15 19.1q3.2.8.5 2.3q3.2 1-.5 2.5" ${sk(1.6)}/>`),
  smug: g('em-mouth', `<path d="M11.8 21.8q5.2 2.3 9.8-1.9" ${sk(1.8)}/>`),
  wavy: g('em-mouth', `<path d="M10.4 22.2q1.45-1.7 2.9 0t2.9 0t2.9 0t2.9 0" ${sk(1.6)}/>`),
  zip: g('em-mouth', `<path d="M10.4 21.5h11.2" ${sk(1.8)}/><path d="M12.4 20.1v2.8M15 20.1v2.8M17.6 20.1v2.8M20.2 20.1v2.8" stroke="${K}" stroke-width="1"/><rect x="20.8" y="20.3" width="2.4" height="2.4" rx=".5" fill="#c9c9c9" stroke="#7a7a7a" stroke-width=".5"/>`),
  whistle: g('em-mouth', `<circle cx="19.2" cy="21.6" r="1.8" fill="url(#pce-mouth)" stroke="${K}" stroke-width="1.3"/>`),
  teeth: g('em-mouth', `<rect x="10.2" y="19.3" width="11.6" height="5" rx="2.2" fill="#fff" stroke="${K}" stroke-width="1.2"/><path d="M13.1 19.3v5M16 19.3v5M18.9 19.3v5M10.2 21.8h11.6" stroke="${K}" stroke-width=".7"/>`),
  side: g('em-mouth', `<path d="M14 22.4h6.6" ${sk(1.8)}/>`),
  buck: g('em-mouth', `<path d="M10.4 19.4q5.6 5.4 11.2 0" ${sk(1.8)}/><path d="M14.3 21.4h3.4v2.8h-3.4z" fill="#fff" stroke="${K}" stroke-width=".9"/><path d="M16 21.4v2.8" stroke="${K}" stroke-width=".7"/>`),
  drool: g('em-mouth', open('M10 19.3q6 6.2 12 0')) + g('em-drool', drop(20.2, 22.4, 1.2)),
  sigh: g('em-mouth', `<path d="M11.8 23q4.2-2.6 8.4 0" ${sk(1.7)}/>`),
  clown: g('em-mouth', `<path d="M9.8 19q6.2 6.6 12.4 0" stroke="#d81b60" stroke-width="2.2" fill="none" stroke-linecap="round"/>`),
};
// extras (each in its own group so it can move by itself)
const X = {
  blush: g('em-blush', '<ellipse cx="8.4" cy="19.2" rx="3" ry="1.8" fill="url(#pce-blush)"/><ellipse cx="23.6" cy="19.2" rx="3" ry="1.8" fill="url(#pce-blush)"/>'),
  joy: g('em-tear', drop(7.4, 15.2, 1.15) + drop(24.6, 15.2, 1.15)),
  cry: g('em-tear', '<path d="M10.4 16.2v8.8M21.6 16.2v8.8" stroke="url(#pce-tear)" stroke-width="2.6" stroke-linecap="round"/>'),
  tear: g('em-tear', drop(9.4, 16.6, 0.95)),
  sweat: g('em-sweat', drop(25.4, 5.8, 1.3)),
  halo: g('em-halo', '<ellipse cx="16" cy="1.4" rx="7.4" ry="2.1" fill="none" stroke="url(#pce-gold)" stroke-width="2"/><ellipse cx="16" cy="1.4" rx="7.4" ry="2.1" fill="none" stroke="#fff" stroke-width=".5" opacity=".6"/>'),
  horns: g('em-horns', '<path d="M6.8 7.6l-2.2-5.8l5.8 3.4zM25.2 7.6l2.2-5.8l-5.8 3.4z" fill="#d32f2f" stroke="#8e1414" stroke-width=".6" stroke-linejoin="round"/>'),
  heart: heart(24, 2.2, 1.15, 'em-heart'),
  broken: g('em-heart', '<g transform="translate(23.6 1.2)"><path d="M0 1.7c0-2.7 3.7-2.7 3.7 0l-.8 2.3l1.4 1.4l-.6 2.7c-.6-.6-3.7-2.9-3.7-6.4z" fill="url(#pce-heart)"/><path d="M4.5 1.7c0-2.7 3.7-2.7 3.7 0c0 3.5-3.1 5.8-3.7 6.4l.6-2.7l-1.4-1.4z" fill="url(#pce-heart)"/></g>'),
  zzz: g('em-zzz', '<g fill="#5b7fa6" font-family="Arial Black,Arial" font-weight="900"><text x="22.6" y="7.4" font-size="7.2">Z</text><text x="28.4" y="2.6" font-size="5">z</text></g>'),
  q: g('em-q', '<text x="24.6" y="8.4" font-size="10.5" font-weight="900" font-family="Arial Black,Arial" fill="#1a5fb4" stroke="#fff" stroke-width=".6" paint-order="stroke">?</text>'),
  notes: g('em-notes', '<text x="23.6" y="9.6" font-size="9.5" fill="#6a3fd0" font-family="Arial">♪</text><text x="28" y="5" font-size="6.5" fill="#6a3fd0" font-family="Arial">♫</text>'),
  hand: g('em-hand', `<path d="M26.6 17.5v-6.2q0-1.3 1.2-1.3t1.2 1.3v-1.6q0-1.3 1.2-1.3t1.2 1.3v8.4q0 4-3.6 4.4q-3.4.3-4.8-2.6l-1.6-2.8q-.6-1.2.6-1.6q1-.4 1.8.8z" ${HAND}/>`),
  clap: `<g class="em-clapl"><path d="M5 31l3.4-7.6q.8-1.6 2.2-1l.6.4l-1 7.4z" ${HAND}/></g><g class="em-clapr"><path d="M27 31l-3.4-7.6q-.8-1.6-2.2-1l-.6.4l1 7.4z" ${HAND}/></g>` + g('em-spark', '<path d="M3 22.4l-1.6-1.4M2.6 25.4H.6M29 22.4l1.6-1.4M29.4 25.4h2" stroke="#f2b705" stroke-width="1.1" stroke-linecap="round"/>'),
  pray: g('em-pray', `<path d="M16 21.4l-2.7 7.7q-.4 1.4 1.2 1.6h3q1.6-.2 1.2-1.6z" ${HAND}/><path d="M16 22v8.5" stroke="#b9772f" stroke-width=".8"/>`),
  phone: g('em-phone', '<g transform="translate(23.4 12.6) rotate(18)"><rect width="5.2" height="9.8" rx="1.3" fill="#2d2d2d"/><rect x=".8" y="1.3" width="3.6" height="5.9" rx=".4" fill="#8fd0ff"/><circle cx="2.6" cy="8.4" r=".5" fill="#777"/></g>'),
  peace: g('em-hand', `<path d="M26 21.5l-1.4-6.4q-.2-1.2.8-1.4t1.3 1l1 4.6l.8-5q.2-1.2 1.2-1t.9 1.3l-.9 6.4q.6 3-2.4 3.2q-1.4 0-1.3-2.7z" ${HAND}/>`),
  party: g('em-party', '<path d="M10.8 5.4l5.2-8.8l5.2 8.8z" fill="#8e5bd8" stroke="#4527a0" stroke-width=".8" stroke-linejoin="round"/><path d="M12.6 2.4h6.8M14.2-.2h3.6" stroke="#ffd23f" stroke-width="1.3"/><circle cx="16" cy="-3.4" r="1.4" fill="#ff5c8a"/>'),
  cowboy: g('em-hat', '<path d="M4 6.4q12 4 24 0q-1 2.6-3.4 2.4l-.6-5.2q-.4-3-3-2.4l-2.6.8q-2.4.6-4.8 0l-2.6-.8q-2.6-.6-3 2.4l-.6 5.2q-2.4.2-3.4-2.4z" fill="#a8672e" stroke="#6b3d14" stroke-width=".9" stroke-linejoin="round"/><path d="M9.4 6.4q6.6 1.6 13.2 0" stroke="#6b3d14" stroke-width="1.2" fill="none"/>'),
  pirate: g('em-hat', '<path d="M4.4 9.4q11.6-9 23.2 0q-2-6.8-11.6-7q-9.6.2-11.6 7z" fill="#d32f2f" stroke="#8e1414" stroke-width=".6"/><circle cx="24.6" cy="7.4" r="1.2" fill="#fff"/><path d="M6 10.6l20 2" stroke="#111" stroke-width=".9"/><ellipse cx="20.6" cy="14" rx="3.2" ry="2.8" fill="#141414"/>'),
  speech: g('em-q', '<path d="M24.4 4.2h7v4.8h-3.8l-2.1 1.9v-1.9h-1.1z" fill="#fff" stroke="#566" stroke-width=".8" stroke-linejoin="round"/><path d="M25.6 5.8h4.6M25.6 7.4h3.2" stroke="#566" stroke-width=".7"/>'),
  dream: g('em-q', '<circle cx="26" cy="3.2" r="3.6" fill="#fff" stroke="#9aa" stroke-width=".8"/><circle cx="22.8" cy="8.6" r="1.3" fill="#fff" stroke="#9aa" stroke-width=".7"/><path d="M26 1.2l.7 1.4l1.5.2l-1.1 1l.3 1.5l-1.4-.7l-1.4.7l.3-1.5l-1.1-1l1.5-.2z" fill="#f2b705"/>'),
  chin: g('em-hand', `<path d="M18.6 26.8l3.6-3.2q1-.8 1.8 0l3 3.2q.8 1-.2 2l-1.8 1.6" ${HAND}/>`),
  forehead: g('em-hand', `<path d="M6.4 9.6q3.4-4.6 9-4.6l1.4 1.4q-4.6.8-6.8 4.4z" ${HAND}/>`),
  fists: `<g class="em-clapl"><rect x="1" y="21.4" width="5.6" height="5.2" rx="1.7" ${HAND}/></g><g class="em-clapr"><rect x="25.4" y="21.4" width="5.6" height="5.2" rx="1.7" ${HAND}/></g>`,
  nose: '<circle cx="16" cy="18.2" r="2.5" fill="#e53935"/><circle cx="15.2" cy="17.4" r=".7" fill="#fff" opacity=".8"/>' + g('em-hat', '<path d="M7 7.6q-3-4 1-6M25 7.6q3-4-1-6" stroke="#ff7043" stroke-width="2.2" fill="none" stroke-linecap="round"/>'),
  arms: `<g class="em-clapl"><path d="M4.6 14l-3.4-6.4" stroke="#b9772f" stroke-width="1.7" stroke-linecap="round"/><circle cx="1" cy="7" r="1.6" fill="url(#pce-hand)"/></g><g class="em-clapr"><path d="M27.4 14l3.4-6.4" stroke="#b9772f" stroke-width="1.7" stroke-linecap="round"/><circle cx="31" cy="7" r="1.6" fill="url(#pce-hand)"/></g>`,
  bow: '<path d="M3.6 13q-2-4 .2-7M28.4 13q2-4-.2-7" stroke="#b9772f" stroke-width="1.7" stroke-linecap="round" fill="none"/>',
  time: g('em-q', '<circle cx="27" cy="25.4" r="4.2" fill="#fff" stroke="#566" stroke-width="1"/><path class="em-tick" d="M27 25.4v-2.7M27 25.4l1.8 1" stroke="#c62828" stroke-width="1" stroke-linecap="round"/>'),
  money: g('em-money', '<g transform="translate(23 22.6) rotate(-12)"><rect width="8.6" height="5" rx=".8" fill="#86cf8a" stroke="#2e7d32" stroke-width=".8"/><text x="4.3" y="4" font-size="4.2" font-weight="900" text-anchor="middle" fill="#1b5e20" font-family="Arial">$</text></g>'),
  nail: g('em-hand', `<path d="M14.2 22.8q1.8-3.2 3.6 0l.4 6.4h-4.4z" ${HAND}/>`),
  stars: g('em-spark', '<g fill="#f9ca24"><path d="M3 4l.9 2l2 .9l-2 .9l-.9 2l-.9-2l-2-.9l2-.9z"/><path d="M28 18l.7 1.5l1.5.7l-1.5.7l-.7 1.5l-.7-1.5l-1.5-.7l1.5-.7z"/></g>'),
  finger: g('em-hand', `<path d="M25.2 15.6v-6.8q0-1.2 1.1-1.2t1.1 1.2v6.2l1.8.4q1.4.4 1.2 2l-.6 4q-.4 2.6-3.4 2.6t-3.2-2.6z" ${HAND}/>`),
  steam: g('em-steam', '<path d="M5 4q-1.2-1.6 0-3.2M8 3q-1.2-1.6 0-3.2M27 4q1.2-1.6 0-3.2M24 3q1.2-1.6 0-3.2" stroke="#9aa5ad" stroke-width="1.2" fill="none" stroke-linecap="round"/>'),
  flush: g('em-flush', '<circle cx="16" cy="16.5" r="12.6" fill="#ff3b1f" opacity=".0"/>'),
};
// [id, Vietnamese name, shortcuts (first = shown), fill, parts, animation(s)]
// animations: blink bounce shake rock beat tears sweat floatx wave bob glow pop wag spin slide clap flip rage tilt bow kiss
const LIST = [
  ['smile', 'Cười', [':)', ':-)', '=)'], Y, E.dot + M.smile + X.blush, 'blink'],
  ['laugh', 'Cười tráo trơ', [':))', ':-))'], Y, E.squint + M.cheeky + X.blush, 'shake'],
  ['rofl', 'Cười lăn lộn', ['=))'], Y, E.squint + M.laugh, 'rock tears'],
  ['grin', 'Cười toe', [':D', ':-D'], Y, E.happy + M.grin + X.blush, 'bounce'],
  ['hehe', 'Hí hí', [';))'], Y, E.happy + M.smug + X.blush + X.notes, 'shake floatx'],
  ['wink', 'Nháy mắt', [';)', ';-)'], Y, E.wink + M.smile + X.blush, 'wink'],
  ['lash', 'Chớp chớp mắt', [';;)'], Y, E.lashes + M.smile + X.blush, 'blink glow'],
  ['sad', 'Buồn', [':(', ':-('], Y, E.sad + M.sad, 'droop'],
  ['cry', 'Khóc', [':((', ':-(('], Y, E.closed + M.sad + X.cry, 'tears shake'],
  ['broken', 'Tan nát', ['=(('], Y, E.sad + M.sad + X.broken + X.tear, 'beat tears'],
  ['love', 'Mê quá', [':x', ':X', ':-x'], Y, E.hearts + M.smile + X.blush, 'beat'],
  ['blush', 'Mắc cỡ', [':">'], Y, E.happy + M.smile + X.blush + X.blush, 'glow tilt'],
  ['tongue', 'Lè lưỡi', [':P', ':p', ':-P'], Y, E.dot + M.tongue, 'wag'],
  ['phbt', 'Lêu lêu', ['>:P'], Y, E.closed + M.tongue + X.blush, 'wag shake'],
  ['kiss', 'Hôn gió', [':-*', ':*'], Y, E.closed + M.kiss + X.blush + heart(23, 15.6, 0.95, 'em-kiss'), 'kiss'],
  ['wow', 'Ngạc nhiên', [':O', ':-O', ':o'], Y, E.big + M.o, 'pop'],
  ['angry', 'Tức', ['X(', 'x(', 'X-('], '#ff8a65', X.flush + E.angry + M.sad + X.steam, 'rage'],
  ['smug', 'Đắc ý', [':>', ':->'], Y, E.happy + M.smug, 'tilt'],
  ['cool', 'Ngầu', ['B-)'], Y, E.cool + M.smug, 'slide'],
  ['worried', 'Lo lắng', [':-S', ':s'], Y, E.worried + M.wavy, 'shiver'],
  ['whew', 'Hú hồn', ['#:-S'], Y, E.closed + M.wavy + X.sweat, 'sweat'],
  ['devil', 'Quỷ sứ', ['>:)'], '#b46cf0', E.angry + M.smug + X.horns, 'bob'],
  ['angel', 'Thiên thần', ['O:-)', 'O:)'], Y, E.happy + M.smile + X.halo, 'bob float'],
  ['flat', 'Không nói gì', [':|', ':-|'], Y, E.dot + M.flat, 'blink'],
  ['brow', 'Nhướng mày', ['/:)'], Y, E.brow + M.smug, 'tilt'],
  ['confused', 'Bối rối', [':-/'], Y, E.worried + g('em-mouth', `<path d="M11.4 22.6l9.2-2" ${sk(1.8)}/>`) + X.q, 'tilt floatx'],
  ['think', 'Suy nghĩ', [':-?'], Y, E.side + M.side + X.chin + X.q, 'look floatx'],
  ['nerd', 'Mọt sách', [':-B'], Y, E.nerd + M.buck, 'bounce'],
  ['sleepy', 'Buồn ngủ', ['I-)', '|-)'], Y, E.sleepy + M.flat + X.zzz, 'nod floatx'],
  ['eyes', 'Trợn mắt', ['8-|'], Y, E.up + M.flat, 'roll'],
  ['dizzy', 'Chóng mặt', ['@-)'], Y, E.spiral + M.wavy, 'spin rock'],
  ['sick', 'Mệt', [':-&'], '#b8d86b', E.closed + M.wavy + X.sweat, 'shiver sweat'],
  ['secret', 'Bí mật nha', [':-$'], Y, E.side + M.zip, 'look'],
  ['doh', 'Chết rồi', ['#-o'], Y, E.closed + M.o + X.forehead, 'droop'],
  ['clap', 'Vỗ tay', ['=D>'], Y, E.happy + M.grin + X.clap, 'clap bounce'],
  ['nail', 'Cắn móng tay', [':-SS'], Y, E.big + M.teeth + X.nail + X.sweat, 'shiver sweat'],
  ['wait', 'Chờ hoài', [':-w'], Y, E.side + M.side + X.time, 'tick'],
  ['sigh', 'Thở dài', [':-<'], Y, E.closed + M.sigh, 'droop'],
  ['callme', 'Gọi nha', [':-c'], Y, E.wink + M.smile + X.phone, 'ring'],
  ['wave', 'Chào nha', [':-h'], Y, E.happy + M.smile + X.hand, 'wave'],
  ['pray', 'Cầu mong', ['[-o<'], Y, E.closed + M.flat + X.pray, 'bow'],
  ['money', 'Mê tiền', ['$-)'], Y, E.dollar + M.grin + X.money, 'flip bounce'],
  ['whistle', 'Huýt sáo', [':-"'], Y, E.side + M.whistle + X.notes, 'floatx look'],
  ['peace', 'Hòa bình', [':)>-'], Y, E.wink + M.smile + X.peace, 'wave'],
  ['dance', 'Nhảy múa', ['\\:D/'], Y, E.happy + M.grin + X.arms, 'clap rock'],
  ['bow', 'Bái phục', ['^:)^'], Y, E.closed + M.smile + X.bow, 'bow'],
  ['drool', 'Thèm quá', ['=P~'], Y, E.happy + M.drool, 'drool'],
  ['yawn', 'Ngáp', ['(:|'], Y, E.closed + M.yawn, 'yawn'],
  ['party', 'Quẩy', ['<:-P'], Y, E.happy + M.tongue + X.party + X.stars, 'bounce bob spark'],
  ['cowboy', 'Cao bồi', ['<):)'], Y, E.dot + M.smile + X.cowboy, 'tip'],
  ['pirate', 'Hải tặc', [':ar!'], Y, g('em-eyes', eye(11.4, 14)) + M.smug + X.pirate, 'rock'],
  ['clown', 'Hề', [':o)'], Y, E.happy + M.clown + X.nose, 'bounce'],
  ['chatter', 'Nói nhiều', [':-@'], Y, E.dot + M.o + X.speech, 'talk floatx'],
  ['dream', 'Mơ mộng', ['8->'], Y, E.up + M.smile + X.dream, 'float floatx'],
  ['bring', 'Ngon thì vô', ['>:/'], '#ff8a65', E.angry + M.teeth + X.fists, 'clap shake'],
  ['shame', 'Không được nha', ['[-X'], Y, E.angry + M.flat + X.finger, 'wave'],
  // reaction only (no shortcut): Like
  ['like', 'Like', [], Y, E.happy + M.smile + g('em-hand', `<g transform="translate(-2 0)"><path d="M24.6 23v-6.4h3.2V23zM27.8 23.4l3.2-6q2.6 0 2 3.8l-.6 2h4.4q2 .6 1.3 2.6l-1.9 4.4q-.6 1.3-1.9 1.3h-6.5z" ${HAND}/></g>`), 'bounce'],
];
const BY = new Map(); for (const e of LIST) for (const c of e[2]) BY.set(c, e);
export const EMOTICONS = LIST.filter((e) => e[2].length).map((e) => ({ id: e[0], name: e[1], code: e[2][0], codes: e[2] }));
const cls = (anims) => anims.split(/\s+/).filter(Boolean).map((a) => 'ea-' + a).join(' ');
export function emoSvg(id, extra = '') {
  ensureDefs();
  const e = LIST.find((x) => x[0] === id); if (!e) return '';
  // Cười lăn lộn: lying on its back on the floor, laughing with tears; it rocks side to side
  if (id === 'rofl') return `<svg class="emo-svg ${cls(e[5])} ${extra}" viewBox="-3 -5 38 38" xmlns="http://www.w3.org/2000/svg"><path d="M-1 31.4h34" stroke="#c9a46a" stroke-width="1.5" stroke-linecap="round"/><g class="em-body"><g transform="translate(0 1.6) rotate(-78 16 16.5)">${face(e[3])}${e[4]}</g><g class="em-tear">${drop(1.6, -0.6, 1.35)}${drop(6.4, -3.4, 1.15)}</g></g></svg>`;
  return `<svg class="emo-svg ${cls(e[5])} ${extra}" viewBox="-3 -5 38 38" xmlns="http://www.w3.org/2000/svg"><g class="em-body">${face(e[3])}${e[4]}</g></svg>`;
}

// ---------- finding shortcuts in text ----------
// Exact codes only (like Yahoo): "=))))" shows the =)) face followed by "))". Codes starting with a letter need a space before.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const RE = new RegExp([...BY.keys()].sort((a, b) => b.length - a.length).map(esc).join('|'), 'g');
const lookup = (code) => BY.get(code);
// returns [{t:'text'|'emo', v}] ; rules keep URLs ("http://"), times ("10:30") and words ("xin") safe
export function splitEmo(text) {
  const out = []; let last = 0; const s = String(text || '');
  s.replace(RE, (m, i) => {
    const before = s[i - 1]; const after = s[i + m.length];
    if (/^[A-Za-z0-9]/.test(m) && before && !/\s/.test(before)) return m;
    if (before && /[:/=\\A-Za-z0-9]/.test(before) && !/^[:=;]/.test(m)) return m;
    if (before && /[:/\\]/.test(before)) return m;
    if (after && /[A-Za-z0-9]/.test(after)) return m;
    const e = lookup(m); if (!e) return m;
    if (i > last) out.push({ t: 'text', v: s.slice(last, i) });
    out.push({ t: 'emo', v: e[0], code: m, name: e[1] });
    last = i + m.length; return m;
  });
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}
export const onlyEmo = (text) => { const p = splitEmo(String(text || '').trim()); return p.length > 0 && p.length <= 4 && p.every((x) => x.t === 'emo' || !x.v.trim()); };
