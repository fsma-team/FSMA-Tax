// v79: NEW sticker sets (original characters), drawn in SVG with shading; some move (CSS classes sa-*, see chat.css).
//   Đậu Hũ  - a tofu cube, office life, dry humour
//   Hồ Sơ   - a manila folder, insurance / tax work
//   Mây Mập - a chubby cloud, weather + mood
//   Cục Than - a black blob that says very little
// The old sets stay in stickers.js (old messages still show them) but are no longer in the picker.

// ---------- paints (one hidden <svg>, put in the page once) ----------
const DEFS = `<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false"><defs>
<radialGradient id="pcs-tofu" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#fffdf3"/><stop offset=".6" stop-color="#fbefc9"/><stop offset="1" stop-color="#e9cf8e"/></radialGradient>
<linearGradient id="pcs-folder" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#f0b24a"/></linearGradient>
<radialGradient id="pcs-cloud" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#eef6ff"/><stop offset="1" stop-color="#c9ddf2"/></radialGradient>
<radialGradient id="pcs-grey" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#d6dde6"/><stop offset="1" stop-color="#8d99a8"/></radialGradient>
<radialGradient id="pcs-coal" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#5c5f66"/><stop offset=".55" stop-color="#2c2e33"/><stop offset="1" stop-color="#141518"/></radialGradient>
<linearGradient id="pcs-cup" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe6ee"/></linearGradient>
<linearGradient id="pcs-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a6"/><stop offset="1" stop-color="#f2b705"/></linearGradient>
<linearGradient id="pcs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#2f8be6"/></linearGradient>
<radialGradient id="pcs-blush" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff7d96" stop-opacity=".8"/><stop offset="1" stop-color="#ff7d96" stop-opacity="0"/></radialGradient>
</defs></svg>`;
let defsDone = false;
export function ensureStickerDefs() {
  if (defsDone || typeof document === 'undefined' || !document.body) return;
  defsDone = true;
  if (!document.getElementById('pcs-tofu')) document.body.insertAdjacentHTML('afterbegin', DEFS);
}

const INK = '#2b1d14';
const sk = (c, w = 2.6) => `stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
const g = (cls, inner, extra = '') => `<g class="${cls}" ${extra}>${inner}</g>`;

// ---------- faces (cx, cy = middle between the eyes; d = dark body -> white features) ----------
function face(kind, cx, cy, d = false) {
  const c = d ? '#fff' : INK; const L = cx - 9; const R = cx + 9; const my = cy + 11;
  const dot = (x, y, r = 2.6) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="${c}"/>${d ? '' : `<circle cx="${x + 0.9}" cy="${y - 1.1}" r=".9" fill="#fff"/>`}`;
  const blush = d ? '' : `<ellipse cx="${L - 6}" cy="${cy + 7}" rx="5" ry="3" fill="url(#pcs-blush)"/><ellipse cx="${R + 6}" cy="${cy + 7}" rx="5" ry="3" fill="url(#pcs-blush)"/>`;
  const big = (x, y, px = 0, py = 0) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="5.6" fill="#fff" stroke="${INK}" stroke-width="1.6"/><circle cx="${x + px}" cy="${y + py}" r="2.4" fill="${INK}"/><circle cx="${x + px + 0.9}" cy="${y + py - 1}" r=".8" fill="#fff"/>`;
  const F = {
    meh: `<path d="M${L - 4} ${cy - 1}h8M${R - 4} ${cy - 1}h8" ${sk(c, 2.4)}/>${dot(L, cy + 1.4, 2)}${dot(R, cy + 1.4, 2)}<path d="M${cx - 5} ${my}h10" ${sk(c, 2.4)}/>`,
    blank: `${dot(L, cy, 1.9)}${dot(R, cy, 1.9)}<path d="M${cx - 4} ${my}h8" ${sk(c, 2.2)}/>`,
    smile: `${dot(L, cy)}${dot(R, cy)}<path d="M${cx - 7} ${my - 2}q7 7 14 0" ${sk(c)}/>${blush}`,
    grin: `<path d="M${L - 4} ${cy + 1}q4-5 8 0M${R - 4} ${cy + 1}q4-5 8 0" ${sk(c)}/><path d="M${cx - 9} ${my - 3}h18q-1 10-9 10t-9-10z" fill="#7a2614" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><path d="M${cx - 8} ${my - 2.4}h16v2.6h-16z" fill="#fff"/>${blush}`,
    shock: `${big(L, cy)}${big(R, cy)}<ellipse cx="${cx}" cy="${my + 2}" rx="3.6" ry="4.6" fill="#7a2614" stroke="${c}" stroke-width="1.8"/>`,
    side: `${big(L, cy, 2.2)}${big(R, cy, 2.2)}<path d="M${cx - 3} ${my + 1}q5 1.6 9-2" ${sk(c)}/>`,
    sus: `<path d="M${L - 5} ${cy - 3}l9 1.5M${R - 4} ${cy - 6}q4-3 9 0" ${sk(c, 2.2)}/><path d="M${L - 4} ${cy + 1}h8" ${sk(c, 2.6)}/>${dot(R, cy + 1, 2.3)}<path d="M${cx - 4} ${my}q5 1.6 9-1" ${sk(c)}/>`,
    cry: `<path d="M${L - 4} ${cy}q4 3 8 0M${R - 4} ${cy}q4 3 8 0" ${sk(c)}/><path d="M${cx - 6} ${my + 3}q6-6 12 0" ${sk(c)}/>` + g('sa-tear', `<path d="M${L} ${cy + 3}v12M${R} ${cy + 3}v12" stroke="#5ab8ff" stroke-width="4" stroke-linecap="round" opacity=".9"/>`),
    dead: `<path d="M${L - 3} ${cy - 3}l6 6M${L + 3} ${cy - 3}l-6 6M${R - 3} ${cy - 3}l6 6M${R + 3} ${cy - 3}l-6 6" ${sk(c, 2.4)}/><path d="M${cx - 6} ${my}h12" ${sk(c)}/><path d="M${cx + 1} ${my}q0 6 4 5q3-1 1-5" fill="#ff6f86" stroke="${c}" stroke-width="1.4"/>`,
    sleep: `<path d="M${L - 4} ${cy + 1}q4 3 8 0M${R - 4} ${cy + 1}q4 3 8 0" ${sk(c)}/><ellipse cx="${cx}" cy="${my + 1}" rx="2.6" ry="2" fill="${c}"/>`,
    love: `<path transform="translate(${L - 5} ${cy - 5}) scale(1.6)" d="M3 5.6C.6 4 0 2.7 0 1.7A1.7 1.7 0 0 1 3 .9A1.7 1.7 0 0 1 6 1.7C6 2.7 5.4 4 3 5.6z" fill="#ff4d6d"/><path transform="translate(${R - 5} ${cy - 5}) scale(1.6)" d="M3 5.6C.6 4 0 2.7 0 1.7A1.7 1.7 0 0 1 3 .9A1.7 1.7 0 0 1 6 1.7C6 2.7 5.4 4 3 5.6z" fill="#ff4d6d"/><path d="M${cx - 7} ${my - 2}q7 7 14 0" ${sk(c)}/>${blush}`,
    angry: `<path d="M${L - 5} ${cy - 6}l9 4M${R + 5} ${cy - 6}l-9 4" ${sk(c, 3)}/>${dot(L, cy + 1, 2.3)}${dot(R, cy + 1, 2.3)}<path d="M${cx - 6} ${my + 3}q6-5 12 0" ${sk(c)}/>`,
    star: `<path transform="translate(${L} ${cy})" d="M0-6l1.8 4.2 4.4.4-3.4 2.9 1 4.3L0 3.5l-3.8 2.3 1-4.3-3.4-2.9 4.4-.4z" fill="#ffc400" stroke="${INK}" stroke-width=".8"/><path transform="translate(${R} ${cy})" d="M0-6l1.8 4.2 4.4.4-3.4 2.9 1 4.3L0 3.5l-3.8 2.3 1-4.3-3.4-2.9 4.4-.4z" fill="#ffc400" stroke="${INK}" stroke-width=".8"/><path d="M${cx - 8} ${my - 3}h16q-1 9-8 9t-8-9z" fill="#7a2614" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>${blush}`,
    panic: `${big(L, cy, 0, -1)}${big(R, cy, 0, -1)}<path d="M${cx - 9} ${my + 1}q2.25-3 4.5 0t4.5 0t4.5 0t4.5 0" ${sk(c, 2.2)}/>`,
    proud: `<path d="M${L - 4} ${cy + 1}q4-4 8 0M${R - 4} ${cy + 1}q4-4 8 0" ${sk(c)}/><path d="M${cx - 6} ${my - 1}q6 5 12 0" ${sk(c)}/>${blush}`,
    weary: `<path d="M${L - 4} ${cy - 2}l8 2M${R + 4} ${cy - 2}l-8 2" ${sk(c, 2.2)}/>${dot(L, cy + 2.4, 2)}${dot(R, cy + 2.4, 2)}<path d="M${cx - 6} ${my + 2}q6-3 12 0" ${sk(c)}/>`,
    smirk: `<path d="M${L - 4} ${cy}h8M${R - 4} ${cy}h8" ${sk(c, 2.6)}/><path d="M${cx - 4} ${my}q6 2 10-3" ${sk(c)}/>`,
  };
  return F[kind] || F.blank;
}

// ---------- bodies (each returns { body, cx, cy (face), arm points L/R, feet y, d } ) ----------
const BODY = {
  tofu: { cx: 50, cy: 52, l: 24, r: 76, ay: 62, fy: 84, d: false, draw: () => `<path d="M26 30q0-6 6-6h36q6 0 6 6v46q0 6-6 6H32q-6 0-6-6z" fill="url(#pcs-tofu)" stroke="#b9975a" stroke-width="2.4"/><path d="M31 31q0-3 3-3h18q-15 3-17 18h-4z" fill="#fff" opacity=".7"/><circle cx="64" cy="70" r="1.3" fill="#d9bd7d"/><circle cx="36" cy="74" r="1" fill="#d9bd7d"/>` },
  folder: { cx: 50, cy: 56, l: 20, r: 80, ay: 64, fy: 86, d: false, draw: () => `<path d="M30 22h28l-2 10H30z" fill="#fff" stroke="#9aa6b2" stroke-width="1.4"/><path d="M36 18h30v16H36z" fill="#fff" stroke="#9aa6b2" stroke-width="1.4" transform="rotate(6 51 26)"/><path d="M40 21h20M40 25h16" stroke="#b6c2ce" stroke-width="1.4" transform="rotate(6 51 26)"/><path d="M20 32q0-4 4-4h16l5 5h31q4 0 4 4v42q0 4-4 4H24q-4 0-4-4z" fill="url(#pcs-folder)" stroke="#b67718" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 36h52" stroke="#fff" stroke-width="1.6" opacity=".55"/>` },
  cloud: { cx: 50, cy: 54, l: 18, r: 82, ay: 64, fy: 80, d: false, draw: (o = {}) => `<path d="M26 78q-14 0-14-13t13-13q0-17 17-17q11 0 16 9q4-3 9-3q14 0 14 14q11 2 11 12q0 11-13 11z" fill="${o.grey ? 'url(#pcs-grey)' : 'url(#pcs-cloud)'}" stroke="${o.grey ? '#6b7786' : '#8fb0d0'}" stroke-width="2.4" stroke-linejoin="round"/><path d="M33 42q4-6 11-5" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85" fill="none"/>` },
  coal: { cx: 50, cy: 52, l: 22, r: 78, ay: 62, fy: 84, d: true, draw: () => `<path d="M50 24q26 0 28 26q2 18-8 26q-8 6-20 6t-20-6q-10-8-8-26q2-26 28-26z" fill="url(#pcs-coal)" stroke="#0c0d10" stroke-width="2"/><path d="M34 34q6-7 15-7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".35" fill="none"/>` },
};

// ---------- arms + legs ----------
function arms(kind, B) {
  const col = B.d ? '#141518' : '#8a6a3a'; const L = B.l; const R = B.r; const y = B.ay;
  const s = `stroke="${col}" stroke-width="3.6" fill="none" stroke-linecap="round"`;
  const hand = (x, yy) => `<circle cx="${x}" cy="${yy}" r="3.4" fill="${B.d ? '#2c2e33' : '#fff3d6'}" stroke="${col}" stroke-width="2"/>`;
  const A = {
    down: `<path d="M${L + 2} ${y}q-7 4-8 12M${R - 2} ${y}q7 4 8 12" ${s}/>`,
    up: `<path d="M${L + 2} ${y}q-9-5-9-17M${R - 2} ${y}q9-5 9-17" ${s}/>${hand(L - 7, y - 18)}${hand(R + 7, y - 18)}`,
    shrug: `<path d="M${L + 2} ${y}q-9-2-10-9M${R - 2} ${y}q9-2 10-9" ${s}/>${hand(L - 8, y - 10)}${hand(R + 8, y - 10)}`,
    hold: `<path d="M${L + 2} ${y}q2 9 10 11M${R - 2} ${y}q-2 9-10 11" ${s}/>`,
    face: `<path d="M${L + 2} ${y}q-2-6 6-10M${R - 2} ${y}q2-6-6-10" ${s}/>`,
    wave: `<path d="M${L + 2} ${y}q-7 4-8 12" ${s}/>` + g('sa-wave', `<path d="M${R - 2} ${y}q9-4 10-16" ${s}/>${hand(R + 8, y - 17)}`),
    point: `<path d="M${L + 2} ${y}q-7 4-8 12M${R - 2} ${y}q8-1 15-4" ${s}/>${hand(R + 14, y - 4)}`,
    hips: `<path d="M${L + 2} ${y}q-8 0-6 8q2 4 6 2M${R - 2} ${y}q8 0 6 8q-2 4-6 2" ${s}/>`,
    type: `<path d="M${L + 2} ${y}q2 10 12 12M${R - 2} ${y}q-2 10-12 12" ${s}/>`,
    none: '',
  };
  return A[kind] ?? A.down;
}
const legs = (B, pose = 'stand') => {
  const col = B.d ? '#141518' : '#8a6a3a'; const y = B.fy; const s = `stroke="${col}" stroke-width="3.6" fill="none" stroke-linecap="round"`;
  if (pose === 'none') return '';
  if (pose === 'run') return `<path d="M42 ${y - 2}l-6 8M58 ${y - 2}l8 5" ${s}/>`;
  if (pose === 'melt') return '';
  return `<path d="M42 ${y - 2}v6M58 ${y - 2}v6" ${s}/><path d="M38 ${y + 4}h6M56 ${y + 4}h6" ${s}/>`;
};

// ---------- props / effects (behind = b, front = f) ----------
const FX = {
  sweat: { f: g('sa-drip', '<path d="M76 30q-4 6 0 9q4-3 0-9z" fill="#7cc8ff" stroke="#2b7fd0" stroke-width="1"/>') },
  zzz: { f: g('sa-rise', '<g fill="#6b8fb8" font-family="Arial Black,Arial" font-weight="900"><text x="72" y="26" font-size="13">Z</text><text x="83" y="15" font-size="9">z</text><text x="90" y="8" font-size="6">z</text></g>') },
  hearts: { f: g('sa-rise', '<path transform="translate(72 14) scale(2.2)" d="M3 5.6C.6 4 0 2.7 0 1.7A1.7 1.7 0 0 1 3 .9A1.7 1.7 0 0 1 6 1.7C6 2.7 5.4 4 3 5.6z" fill="#ff4d6d"/><path transform="translate(14 20) scale(1.5)" d="M3 5.6C.6 4 0 2.7 0 1.7A1.7 1.7 0 0 1 3 .9A1.7 1.7 0 0 1 6 1.7C6 2.7 5.4 4 3 5.6z" fill="#ff7a93"/>') },
  steam: { f: g('sa-rise', `<path d="M24 22q-4-5 0-10q4-5 0-10M76 22q4-5 0-10q-4-5 0-10" ${sk('#9aa5ad', 3)}/>`) },
  spark: { f: g('sa-twinkle', '<g fill="#ffc400" stroke="#c48e00" stroke-width=".6"><path d="M14 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M86 18l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z"/><path d="M84 44l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z"/></g>') },
  q: { f: g('sa-bob', '<text x="76" y="28" font-size="22" font-weight="900" font-family="Arial Black,Arial" fill="#2f6fd6" stroke="#fff" stroke-width="2" paint-order="stroke">?</text>') },
  bang: { f: g('sa-shake', '<text x="78" y="30" font-size="24" font-weight="900" font-family="Arial Black,Arial" fill="#e53935" stroke="#fff" stroke-width="2" paint-order="stroke">!</text>') },
  dots: { f: `<g transform="translate(66 12)"><rect width="28" height="16" rx="8" fill="#fff" stroke="#9aa6b2" stroke-width="1.6"/><g class="sa-dots"><circle cx="8" cy="8" r="2.2" fill="#6b7785"/><circle cx="14" cy="8" r="2.2" fill="#6b7785"/><circle cx="20" cy="8" r="2.2" fill="#6b7785"/></g></g>` },
  coffee: { f: `<g transform="translate(58 66)"><path d="M0 0h16v12q0 6-6 6H6q-6 0-6-6z" fill="url(#pcs-cup)" stroke="#6b7785" stroke-width="1.6"/><path d="M16 3q6 0 6 4.5T16 11" ${sk('#6b7785', 1.6)}/><path d="M2 3h12" stroke="#7b4a26" stroke-width="2.4"/>${g('sa-rise', `<path d="M5-3q-2-3 0-6M10-3q-2-3 0-6" ${sk('#b5bec8', 1.6)}/>`)}</g>` },
  tea: { f: `<g transform="translate(60 68)"><path d="M0 0h18l-2 12q-1 4-5 4H7q-4 0-5-4z" fill="#d7f0d0" stroke="#4f8f45" stroke-width="1.6"/><path d="M9 0v-5" stroke="#4f8f45" stroke-width="1.2"/><rect x="7" y="-9" width="5" height="4" fill="#fff" stroke="#4f8f45" stroke-width=".8"/>${g('sa-rise', `<path d="M5-3q-2-3 0-6M12-3q-2-3 0-6" ${sk('#b5bec8', 1.6)}/>`)}</g>` },
  laptop: { f: '<g transform="translate(30 66)"><path d="M4 0h32v18H4z" fill="#3a4250" stroke="#20252e" stroke-width="1.6"/><path d="M7 3h26v12H7z" fill="#8fd3ff"/><path d="M0 18h40l-3 4H3z" fill="#c9d1db" stroke="#7d8896" stroke-width="1.2"/><g class="sa-blink"><path d="M10 7h12M10 11h8" stroke="#fff" stroke-width="1.6"/></g></g>' },
  phone: { f: g('sa-ring', '<g transform="translate(70 30) rotate(14)"><rect width="13" height="22" rx="3" fill="#2d2d2d"/><rect x="2" y="3" width="9" height="14" rx="1" fill="#8fd3ff"/></g><path d="M66 30q-3-4 0-8M90 34q3-4 0-8" stroke="#e53935" stroke-width="2" fill="none" stroke-linecap="round"/>') },
  papers: { b: '<g transform="translate(64 40)"><rect width="22" height="28" rx="2" fill="#fff" stroke="#9aa6b2" stroke-width="1.4" transform="rotate(8 11 14)"/><rect x="-3" y="2" width="22" height="28" rx="2" fill="#fff" stroke="#9aa6b2" stroke-width="1.4"/><path d="M1 9h14M1 14h14M1 19h9" stroke="#c3ccd6" stroke-width="1.4"/></g>' },
  tower: { b: '<g transform="translate(64 8)">' + Array.from({ length: 7 }, (_, i) => `<rect x="${(i % 2) * 2}" y="${i * 9}" width="24" height="9" rx="1.5" fill="#fff" stroke="#9aa6b2" stroke-width="1.3"/>`).join('') + '</g>' },
  check: { f: g('sa-pop', '<g transform="translate(70 12)"><circle cx="12" cy="12" r="12" fill="#2e9d4a" stroke="#1b6b30" stroke-width="1.4"/><path d="M6 12l4 4 8-9" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>') },
  stamp: { f: g('sa-pop', '<g transform="translate(60 10) rotate(-14)"><rect width="34" height="14" rx="2" fill="none" stroke="#2e9d4a" stroke-width="2.6"/><text x="17" y="10.6" font-size="9" font-weight="900" text-anchor="middle" fill="#2e9d4a" font-family="Arial Black,Arial">APPROVED</text></g>') },
  deny: { f: g('sa-pop', '<g transform="translate(58 10) rotate(-12)"><rect width="36" height="14" rx="2" fill="none" stroke="#e53935" stroke-width="2.6"/><text x="18" y="10.6" font-size="9" font-weight="900" text-anchor="middle" fill="#e53935" font-family="Arial Black,Arial">MISSING</text></g>') },
  money: { f: g('sa-rise', '<g transform="translate(70 10) rotate(-12)"><rect width="22" height="12" rx="1.6" fill="#8fd694" stroke="#2e7d32" stroke-width="1.2"/><circle cx="11" cy="6" r="3.2" fill="#c8eec9" stroke="#2e7d32" stroke-width=".8"/><text x="11" y="8.4" font-size="6" font-weight="900" text-anchor="middle" fill="#1b5e20" font-family="Arial">$</text></g><g transform="translate(10 24) rotate(14)"><rect width="18" height="10" rx="1.4" fill="#8fd694" stroke="#2e7d32" stroke-width="1.1"/></g>') },
  mail: { f: g('sa-fly', '<g transform="translate(68 16) rotate(-10)"><rect width="22" height="15" rx="2" fill="#fff" stroke="#5b7fa6" stroke-width="1.6"/><path d="M1 2l10 7 10-7" stroke="#5b7fa6" stroke-width="1.6" fill="none"/></g>') },
  mails: { b: g('sa-rain', Array.from({ length: 5 }, (_, i) => `<g transform="translate(${8 + i * 19} ${4 + (i % 2) * 10}) rotate(${i * 13 - 20})"><rect width="14" height="10" rx="1.4" fill="#fff" stroke="#5b7fa6" stroke-width="1.3"/><path d="M1 1.5l6 4.5 6-4.5" stroke="#5b7fa6" stroke-width="1.2" fill="none"/></g>`).join('')) },
  clock: { f: '<g transform="translate(70 10)"><circle cx="12" cy="12" r="11" fill="#fff" stroke="#e53935" stroke-width="2.6"/><g class="sa-tick" style="transform-origin:12px 12px"><path d="M12 12V5" stroke="#333" stroke-width="2.2" stroke-linecap="round"/></g><path d="M12 12h5" stroke="#333" stroke-width="2.2" stroke-linecap="round"/></g>' },
  cal: { f: '<g transform="translate(66 10)"><rect width="26" height="26" rx="3" fill="#fff" stroke="#6b7785" stroke-width="1.6"/><path d="M0 8h26" stroke="#e53935" stroke-width="6"/><text x="13" y="22.5" font-size="11" font-weight="900" text-anchor="middle" fill="#2b1d14" font-family="Arial Black,Arial">T2</text></g>' },
  flag: { f: g('sa-wave', '<path d="M80 74V30" stroke="#8a6a3a" stroke-width="2.4"/><path d="M80 31q8-3 14 0t0 12q-6-3-14 0z" fill="#fff" stroke="#9aa6b2" stroke-width="1.4"/>') },
  ghost: { f: g('sa-soul', '<path d="M50 24q-9 0-9 10v12l3-3 3 3 3-3 3 3 3-3 3 3V34q0-10-9-10z" fill="#fff" stroke="#b3c2d1" stroke-width="1.4" opacity=".92"/><circle cx="46.5" cy="33" r="1.4" fill="#6b7785"/><circle cx="53.5" cy="33" r="1.4" fill="#6b7785"/>') },
  fire: { b: g('sa-flicker', '<path d="M20 86q-8-14 4-26q0 10 8 12q-2-14 10-24q-2 14 10 18q4-10 0-18q16 10 12 30q6-4 6-12q10 14 0 20z" fill="#ff7a29" opacity=".9"/><path d="M34 86q-4-8 4-14q2 6 8 6q0-8 6-12q2 10 10 12q4-4 4-10q8 10 0 18z" fill="#ffcf3f"/>') },
  sun: { b: `<g transform="translate(78 18)"><g class="sa-spin">${Array.from({ length: 8 }, (_, i) => `<path d="M0-16v-6" transform="rotate(${i * 45})" stroke="#ffb300" stroke-width="3" stroke-linecap="round"/>`).join('')}</g><circle r="11" fill="url(#pcs-gold)" stroke="#e09400" stroke-width="1.6"/></g>` },
  heat: { b: g('sa-wavy', `<path d="M14 40q4-4 0-8t0-8M86 40q4-4 0-8t0-8" ${sk('#ff8a3d', 2.4)}/>`) },
  rain: { f: g('sa-rain', Array.from({ length: 7 }, (_, i) => `<path d="M${24 + i * 8.5} ${69 + (i % 3) * 3}l-2 6" stroke="#4aa3f0" stroke-width="2.4" stroke-linecap="round"/>`).join('')) },
  bolt: { f: g('sa-flash', '<path d="M54 62l-8 10h6l-4 10 12-14h-6l4-6z" fill="#ffd23f" stroke="#c48e00" stroke-width="1.4" stroke-linejoin="round"/>') },
  snow: { f: g('sa-rain', Array.from({ length: 6 }, (_, i) => `<text x="${22 + i * 11}" y="${74 + (i % 2) * 4}" font-size="8" fill="#9ccaf0">❄</text>`).join('')) },
  rainbow: { b: '<g transform="translate(50 92)"><path d="M-46 0a46 46 0 0 1 92 0" stroke="#ff6b6b" stroke-width="5" fill="none"/><path d="M-41 0a41 41 0 0 1 82 0" stroke="#ffd166" stroke-width="5" fill="none"/><path d="M-36 0a36 36 0 0 1 72 0" stroke="#6ee7a8" stroke-width="5" fill="none"/><path d="M-31 0a31 31 0 0 1 62 0" stroke="#74c0fc" stroke-width="5" fill="none"/></g>' },
  wind: { f: g('sa-blow', `<path d="M4 40h16q5 0 5-4M2 50h20M6 60h14q5 0 5 4" ${sk('#9ab3c9', 2.4)}/>`) },
  trophy: { f: g('sa-pop', '<g transform="translate(66 8)"><path d="M4 0h18v8q0 9-9 9T4 8z" fill="url(#pcs-gold)" stroke="#b07e00" stroke-width="1.4"/><path d="M4 3H0q0 7 5 7M22 3h4q0 7-5 7" stroke="#b07e00" stroke-width="1.4" fill="none"/><path d="M11 17h4v5h-4zM7 22h12v4H7z" fill="#c48e00"/></g>') },
  bed: { b: '<g transform="translate(8 74)"><rect width="84" height="12" rx="4" fill="#b7c7ff" stroke="#5b6fb8" stroke-width="1.6"/><rect x="2" y="-6" width="20" height="8" rx="4" fill="#fff" stroke="#9aa6b2" stroke-width="1.2"/></g>' },
  dots3: { f: '' },
  crack: { f: g('sa-shake', '<path d="M38 26l6 10-4 6 8 10" stroke="#5a3d1e" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>') },
  pen: { f: g('sa-write', '<g transform="translate(64 64) rotate(30)"><rect width="5" height="22" rx="1" fill="#2f6fd6" stroke="#1b4c9a" stroke-width="1"/><path d="M0 22l2.5 5 2.5-5z" fill="#2b1d14"/></g>') },
  sign: { f: '<g transform="translate(14 64)"><rect width="30" height="20" rx="1.6" fill="#fff" stroke="#9aa6b2" stroke-width="1.4"/><path d="M4 6h22M4 10h14" stroke="#c3ccd6" stroke-width="1.4"/><path d="M5 16q3-4 5 0t5-1 5 1" stroke="#2f6fd6" stroke-width="1.4" fill="none"/></g>' },
  magnify: { f: g('sa-look', '<g transform="translate(66 52)"><circle cx="9" cy="9" r="8" fill="#dff2ff" fill-opacity=".6" stroke="#2b1d14" stroke-width="2.6"/><path d="M15 15l9 9" stroke="#2b1d14" stroke-width="3.6" stroke-linecap="round"/></g>') },
  shield: { f: g('sa-pop', '<g transform="translate(68 10)"><path d="M12 0l12 4v8q0 10-12 15Q0 22 0 12V4z" fill="#3d8bfd" stroke="#1b4c9a" stroke-width="1.6"/><path d="M6 12l4 4 8-8" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>') },
  card: { f: '<g transform="translate(64 66) rotate(-8)"><rect width="30" height="19" rx="2.4" fill="#e9f3ff" stroke="#2f6fd6" stroke-width="1.6"/><path d="M0 5h30" stroke="#2f6fd6" stroke-width="3"/><path d="M4 11h12M4 15h8" stroke="#9fb6d3" stroke-width="1.4"/></g>' },
  irs: { f: g('sa-shake', '<g transform="translate(62 10) rotate(8)"><rect width="30" height="21" rx="2" fill="#fff" stroke="#6b7785" stroke-width="1.6"/><path d="M1 2l14 9 14-9" stroke="#6b7785" stroke-width="1.4" fill="none"/><text x="15" y="18" font-size="7" font-weight="900" text-anchor="middle" fill="#e53935" font-family="Arial Black,Arial">IRS</text></g>') },
  boom: { b: g('sa-pop', '<path d="M50 8l6 14 15-6-6 14 15 6-15 6 6 14-15-6-6 14-6-14-15 6 6-14-15-6 15-6-6-14 15 6z" fill="#ffe066" stroke="#ff8a00" stroke-width="2" opacity=".85"/>') },
  sofa: { b: '<g transform="translate(6 62)"><rect width="88" height="22" rx="8" fill="#ff9e7a" stroke="#c4532e" stroke-width="1.8"/><rect x="-2" y="-12" width="14" height="30" rx="6" fill="#ff8a63" stroke="#c4532e" stroke-width="1.8"/><rect x="76" y="-12" width="14" height="30" rx="6" fill="#ff8a63" stroke="#c4532e" stroke-width="1.8"/></g>' },
  shades: { f: '' },
};
const SHADES = (B) => `<g class="sa-slide"><path d="M${B.cx - 18} ${B.cy - 2}h36" stroke="#111" stroke-width="2"/><rect x="${B.cx - 16}" y="${B.cy - 4}" width="13" height="9" rx="3" fill="#111"/><rect x="${B.cx + 3}" y="${B.cy - 4}" width="13" height="9" rx="3" fill="#111"/><path d="M${B.cx - 13} ${B.cy - 2}l3 3M${B.cx + 6} ${B.cy - 2}l3 3" stroke="#fff" stroke-width="1.2" opacity=".7"/></g>`;

// ---------- one sticker ----------
// e = { n: caption, c: character, f: face, a: arms, fx: [..], anim: body animation, legs, grey, shades, rot }
function caption(t, d) {
  const n = [...t].length; const fs = n > 14 ? (11 * 14 / n).toFixed(2) : 11; const w = Math.min(97, n * (fs * 0.6) + 14);
  return `<g transform="rotate(-3 50 88)"><rect x="${50 - w / 2}" y="80" width="${w}" height="17" rx="8.5" fill="${d ? '#ffe14d' : '#fff'}" stroke="#2b1d14" stroke-width="2"/><text x="50" y="92.4" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="900" text-anchor="middle" fill="#2b1d14">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></g>`;
}
export function drawSticker(e) {
  ensureStickerDefs();
  const B = BODY[e.c];
  const fx = (e.fx || []).map((k) => FX[k] || {});
  const back = fx.map((x) => x.b || '').join('');
  const front = fx.map((x) => x.f || '').join('');
  const ground = e.legs === 'none' || e.legs === 'melt' ? '' : '<ellipse cx="50" cy="91" rx="24" ry="3.4" fill="#000" opacity=".1"/>';
  const melt = e.legs === 'melt' ? `<path d="M22 84q28 8 56 0q4 6-4 8H26q-8-2-4-8z" fill="${B.d ? '#141518' : '#efd9a0'}" opacity=".9"/>` : '';
  const char = `${legs(B, e.legs)}${B.draw(e)}${melt}${arms(e.a || 'down', B)}${face(e.f, B.cx, B.cy, B.d)}${e.shades ? SHADES(B) : ''}`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="stk2">${back}${ground}<g transform="translate(4 -5) scale(.92)${e.rot ? ` rotate(${e.rot} 50 60)` : ''}"><g class="sa-body sa-${e.anim || 'still'}">${char}</g></g>${front}${e.n ? caption(e.n, B.d) : ''}</svg>`;
}

// ---------- the sets ----------
const T = (n, f, a, fx = [], anim = 'bob', more = {}) => ({ n, c: 'tofu', f, a, fx, anim, ...more });
const H = (n, f, a, fx = [], anim = 'bob', more = {}) => ({ n, c: 'folder', f, a, fx, anim, ...more });
const C = (n, f, a, fx = [], anim = 'float', more = {}) => ({ n, c: 'cloud', f, a, fx, anim, legs: 'none', ...more });
const K = (n, f, a, fx = [], anim = 'still', more = {}) => ({ n, c: 'coal', f, a, fx, anim, ...more });

export const NEW_SETS = [
  { k: 'dauhu', name: 'Đậu Hũ', items: [
    T('Đã xem. Không làm.', 'meh', 'down', [], 'still'),
    T('Đang làm (đang lướt)', 'side', 'type', ['laptop'], 'bob'),
    T('Cà phê là sự sống', 'proud', 'hold', ['coffee'], 'bob'),
    T('Thứ Hai lại tới', 'weary', 'down', ['cal'], 'melt', { legs: 'melt' }),
    T('Họp tiếp hả?', 'dead', 'down', ['ghost'], 'still'),
    T('Ok sếp (gượng)', 'grin', 'down', ['sweat'], 'shiver'),
    T('Deadline tới rồi', 'panic', 'up', ['clock', 'fire'], 'shake', { legs: 'run' }),
    T('Bình tĩnh. Thở.', 'sleep', 'hold', ['tea'], 'breathe'),
    T('Tan làm!!!', 'star', 'up', ['spark'], 'jump', { legs: 'run' }),
    T('Để em check lại', 'sus', 'point', ['magnify'], 'bob'),
    T('Email gửi rồi (trong đầu)', 'smirk', 'shrug', ['mail'], 'bob'),
    T('Ai cứu với', 'cry', 'up', ['flag'], 'shake'),
    T('Ngủ 5 phút thôi', 'sleep', 'none', ['zzz', 'bed'], 'breathe', { legs: 'none', rot: -80 }),
    T('Xong hết rồi nha', 'proud', 'hips', ['check'], 'bob'),
    T('Lương về…', 'love', 'up', ['money'], 'jump'),
    T('…lương đi', 'dead', 'down', ['ghost'], 'melt', { legs: 'melt' }),
  ] },
  { k: 'hoso', name: 'Hồ Sơ', items: [
    H('Thiếu giấy tờ', 'weary', 'shrug', ['deny'], 'bob'),
    H('Ký chỗ này nè', 'smile', 'point', ['sign', 'pen'], 'bob'),
    H('Duyệt rồi!', 'star', 'up', ['stamp', 'spark'], 'jump'),
    H('Medicare tới!', 'grin', 'wave', ['card'], 'bob'),
    H('Có bảo hiểm rồi', 'proud', 'hips', ['shield'], 'bob'),
    H('Khách hỏi lần 3', 'meh', 'down', ['phone'], 'still'),
    H('IRS gửi thư…', 'panic', 'face', ['irs', 'sweat'], 'shiver'),
    H('Refund về!!', 'love', 'up', ['money', 'spark'], 'jump'),
    H('1099 đâu rồi?', 'side', 'shrug', ['q'], 'bob'),
    H('Đã nộp ✓', 'proud', 'down', ['check'], 'bob'),
    H('Chờ carrier…', 'sleep', 'down', ['clock', 'dots'], 'breathe'),
    H('Hồ sơ dày quá', 'dead', 'up', ['tower'], 'shiver'),
    H('Để em coi lại', 'sus', 'hold', ['magnify'], 'bob'),
    H('Gọi lại 5 phút', 'smirk', 'wave', ['phone', 'clock'], 'bob'),
  ] },
  { k: 'maymap', name: 'Mây Mập', items: [
    C('Chào buổi sáng', 'smile', 'wave', ['sun'], 'float'),
    C('Nóng chảy mỡ', 'weary', 'face', ['sun', 'heat', 'sweat'], 'melt'),
    C('Mưa tâm trạng', 'cry', 'down', ['rain'], 'float', { grey: true }),
    C('Sếp gọi kìa', 'panic', 'up', ['bolt'], 'shake', { grey: true }),
    C('Bão email', 'dead', 'up', ['mails'], 'shake', { grey: true }),
    C('Lạnh lòng', 'weary', 'hold', ['snow'], 'shiver'),
    C('Sau mưa là deadline', 'smirk', 'shrug', ['rainbow'], 'float'),
    C('Gió đưa em đi', 'side', 'down', ['wind'], 'blow'),
    C('Ngầu như mây', 'smirk', 'hips', ['spark'], 'float', { shades: true }),
    C('Thương nè', 'love', 'hold', ['hearts'], 'float'),
    C('Buồn ngủ ghê', 'sleep', 'down', ['zzz'], 'breathe'),
    C('Hết giận rồi nha', 'proud', 'up', ['sun', 'spark'], 'jump'),
  ] },
  { k: 'cucthan', name: 'Cục Than', items: [
    K('…', 'blank', 'down'),
    K('Ừ.', 'meh', 'down'),
    K('Hay.', 'blank', 'shrug'),
    K('Kệ.', 'smirk', 'hips'),
    K('Thôi.', 'meh', 'none', [], 'still'),
    K('Hiểu.', 'blank', 'point'),
    K('Vâng ạ.', 'proud', 'down', [], 'bow'),
    K('Rồi sao?', 'sus', 'shrug', ['q'], 'still'),
    K('Wow. (không wow)', 'meh', 'up', [], 'still'),
    K('Tôi ổn', 'grin', 'down', ['fire'], 'still'),
    K('Không ổn', 'cry', 'down', [], 'shiver'),
    K('Đang suy nghĩ', 'side', 'none', ['dots'], 'still'),
    K('Ngầu chưa', 'smirk', 'hips', [], 'still', { shades: true }),
    K('Biến.', 'angry', 'point', [], 'still'),
    K('Ngủ.', 'sleep', 'none', ['zzz'], 'breathe'),
    K('Chuyện nhỏ', 'smirk', 'wave', ['spark'], 'bob'),
  ] },
];
