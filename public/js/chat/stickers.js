import { NEW_SETS, drawSticker } from './stickers2.js';
// Pub Club Chat stickers: original SVG art (blob + face + prop + caption). A sticker message stores only (set, index).
const FACE = {
  happy: '<path d="M35 52q4-6 8 0M57 52q4-6 8 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 63q10 10 20 0" stroke="#333" stroke-width="3" fill="#fff" stroke-linejoin="round"/>',
  smile: '<circle cx="39" cy="52" r="3.5" fill="#333"/><circle cx="61" cy="52" r="3.5" fill="#333"/><path d="M41 63q9 7 18 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  tired: '<path d="M34 53h9M57 53h9" stroke="#333" stroke-width="3" stroke-linecap="round"/><path d="M43 66q7-3 14 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  wow: '<circle cx="39" cy="51" r="4.5" fill="#333"/><circle cx="61" cy="51" r="4.5" fill="#333"/><ellipse cx="50" cy="66" rx="5" ry="6" fill="#333"/>',
  sad: '<circle cx="39" cy="53" r="3.5" fill="#333"/><circle cx="61" cy="53" r="3.5" fill="#333"/><path d="M42 68q8-7 16 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M64 58q3 6 0 8q-3-2 0-8" fill="#5aa9e6"/>',
  wink: '<path d="M34 53q5-5 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="61" cy="52" r="3.5" fill="#333"/><path d="M41 62q9 8 18 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  love: '<path d="M35 49c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6zM57 49c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z" fill="#e63946"/><path d="M41 63q9 8 18 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  cool: '<rect x="31" y="46" width="15" height="9" rx="3" fill="#222"/><rect x="54" y="46" width="15" height="9" rx="3" fill="#222"/><path d="M46 50h8" stroke="#222" stroke-width="2"/><path d="M42 64q8 5 16 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  derp: '<circle cx="38" cy="51" r="7" fill="#fff" stroke="#333" stroke-width="2.5"/><circle cx="40" cy="53" r="3" fill="#333"/><circle cx="62" cy="52" r="3" fill="#333"/><path d="M42 65q8 6 16-2" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M52 66q2 7 6 3" fill="#ff6b81" stroke="#333" stroke-width="2"/>',
  spiral: '<path d="M39 52m-5 0a5 5 0 1 0 5-5a3 3 0 1 0 3 3" stroke="#333" stroke-width="2.2" fill="none"/><path d="M61 52m-5 0a5 5 0 1 0 5-5a3 3 0 1 0 3 3" stroke="#333" stroke-width="2.2" fill="none"/><path d="M42 67q4-4 8 0t8 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  scream: '<circle cx="39" cy="50" r="5" fill="#fff" stroke="#333" stroke-width="2.5"/><circle cx="61" cy="50" r="5" fill="#fff" stroke="#333" stroke-width="2.5"/><circle cx="39" cy="50" r="1.6" fill="#333"/><circle cx="61" cy="50" r="1.6" fill="#333"/><ellipse cx="50" cy="68" rx="7" ry="9" fill="#5a1d1d" stroke="#333" stroke-width="2"/>',
  smug: '<path d="M34 51h9M57 51h9" stroke="#333" stroke-width="3" stroke-linecap="round"/><path d="M44 65q8 3 14-4" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
};
Object.assign(FACE, {
  angry: '<path d="M32 46l10 5M68 46l-10 5" stroke="#333" stroke-width="3" stroke-linecap="round"/><circle cx="39" cy="55" r="3.5" fill="#333"/><circle cx="61" cy="55" r="3.5" fill="#333"/><path d="M42 69q8-6 16 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  cry: '<path d="M34 53q5-4 9 0M57 53q5-4 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M38 57v13M62 57v13" stroke="#5aa9e6" stroke-width="4" stroke-linecap="round"/><path d="M43 70q7-6 14 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  xd: '<path d="M33 48l9 5l-9 5M67 48l-9 5l9 5" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 62h20q-2 11-10 11t-10-11z" fill="#7a2e12" stroke="#333" stroke-width="2" stroke-linejoin="round"/><path d="M44 70q6 3 12 0q-2-3-6-3t-6 3" fill="#ff7a8a"/>',
  shy: '<path d="M34 54q5-4 9 0M57 54q5-4 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="62" rx="6.5" ry="3.6" fill="#ff8fa3" opacity=".85"/><ellipse cx="67" cy="62" rx="6.5" ry="3.6" fill="#ff8fa3" opacity=".85"/><path d="M46 66q4 3 8 0" stroke="#333" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  dead: '<path d="M34 48l8 8M42 48l-8 8M58 48l8 8M66 48l-8 8" stroke="#333" stroke-width="3" stroke-linecap="round"/><path d="M43 67q3.5-2 7 0t7 0" stroke="#333" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
});
const PROP = {
  coffee: '<g transform="translate(66 18)"><rect x="0" y="6" width="20" height="20" rx="3" fill="#fff" stroke="#6b4226" stroke-width="2.5"/><path d="M20 11q7 0 7 6t-7 5" fill="none" stroke="#6b4226" stroke-width="2.5"/><rect x="2" y="9" width="16" height="5" fill="#8b5a2b"/></g>',
  check: '<g transform="translate(68 14)"><circle cx="12" cy="12" r="12" fill="#2e9d4a"/><path d="M6 12l4 4 8-9" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>',
  thumb: '<g transform="translate(68 12)"><path d="M4 12h5v14H4zM9 13l6-10q4 0 3 6l-1 4h7q3 1 2 4l-3 8q-1 2-3 2H9z" fill="#f4b942" stroke="#a66b00" stroke-width="1.8" stroke-linejoin="round"/></g>',
  clock: '<g transform="translate(66 12)"><circle cx="13" cy="14" r="13" fill="#fff" stroke="#c0392b" stroke-width="3"/><path d="M13 7v7l5 3" stroke="#333" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>',
  run: '<g transform="translate(8 20)" stroke="#888" stroke-width="3" stroke-linecap="round"><path d="M0 0h14M4 9h12M0 18h10"/></g>',
  mail: '<g transform="translate(64 16)"><rect width="28" height="20" rx="2" fill="#fff" stroke="#1b6a9c" stroke-width="2.5"/><path d="M0 1l14 11 14-11" fill="none" stroke="#1b6a9c" stroke-width="2.5"/></g>',
  zzz: '<g fill="#5b6c7d" font-family="Arial" font-weight="900"><text x="66" y="28" font-size="15">Z</text><text x="78" y="18" font-size="11">z</text><text x="86" y="10" font-size="8">z</text></g>',
  home: '<g transform="translate(66 12)"><path d="M0 12L13 1l13 11v14H0z" fill="#fff" stroke="#6b4226" stroke-width="2.5" stroke-linejoin="round"/><rect x="9" y="16" width="8" height="10" fill="#8b5a2b"/></g>',
  calc: '<g transform="translate(66 10)"><rect width="24" height="30" rx="3" fill="#34495e"/><rect x="3" y="3" width="18" height="7" fill="#b8e994"/><g fill="#ecf0f1"><rect x="3" y="13" width="5" height="4"/><rect x="10" y="13" width="5" height="4"/><rect x="3" y="20" width="5" height="4"/><rect x="10" y="20" width="5" height="4"/><rect x="17" y="13" width="4" height="16" fill="#e67e22"/></g></g>',
  papers: '<g transform="translate(64 8)"><rect x="6" y="0" width="22" height="28" fill="#fff" stroke="#999" stroke-width="1.5" transform="rotate(8 17 14)"/><rect x="3" y="2" width="22" height="28" fill="#fff" stroke="#999" stroke-width="1.5"/><text x="6" y="14" font-size="8" font-family="Arial" font-weight="900" fill="#c0392b">W-2</text></g>',
  money: '<g transform="translate(62 14)"><rect width="32" height="18" rx="3" fill="#7bc47f" stroke="#2e7d32" stroke-width="2"/><text x="12" y="13" font-size="11" font-family="Arial" font-weight="900" fill="#1b5e20">$</text></g>',
  pen: '<g transform="translate(70 8) rotate(30)"><rect width="7" height="26" rx="2" fill="#1a5fb4"/><path d="M0 26l3.5 7 3.5-7z" fill="#333"/></g>',
  warn: '<g transform="translate(66 10)"><path d="M13 0l13 24H0z" fill="#f1c40f" stroke="#b7950b" stroke-width="2" stroke-linejoin="round"/><text x="10.5" y="20" font-size="14" font-family="Arial" font-weight="900" fill="#333">!</text></g>',
  shield: '<g transform="translate(66 8)"><path d="M13 0l13 5v9q0 12-13 18Q0 26 0 14V5z" fill="#4a90d9" stroke="#1f5c99" stroke-width="2"/><path d="M7 15l4 4 8-9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></g>',
  card: '<g transform="translate(62 14)"><rect width="32" height="21" rx="3" fill="#fff" stroke="#1b6a9c" stroke-width="2"/><rect y="4" width="32" height="5" fill="#1b6a9c"/><circle cx="25" cy="15" r="3.5" fill="#e74c3c"/></g>',
  phone: '<g transform="translate(70 8)"><rect width="18" height="30" rx="3" fill="#333"/><rect x="2" y="4" width="14" height="20" fill="#9fd3ff"/></g>',
  heart: '<path d="M70 18c0-8 10-8 10 0c0-8 10-8 10 0c0 8-10 12-10 15c0-3-10-7-10-15z" fill="#e63946"/>',
  steth: '<g transform="translate(64 8)" fill="none" stroke="#555" stroke-width="2.5" stroke-linecap="round"><path d="M4 0v10q0 8 8 8t8-8V0"/><path d="M12 18v6q0 6 7 6t7-6v-3"/><circle cx="26" cy="19" r="3.5" fill="#bbb"/></g>',
  star: '<path d="M80 6l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#f9ca24" stroke="#c49a00" stroke-width="1.5"/>',
  hand: '<g transform="translate(66 6)"><path d="M6 30V12q0-3 3-3t3 3V4q0-3 3-3t3 3v8V6q0-3 3-3t3 3v16q0 9-10 9z" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.8" stroke-linejoin="round"/></g>',
  sweat: '<path d="M70 30q4 8 0 11q-4-3 0-11" fill="#5aa9e6"/>',
  spark: '<g fill="#f9ca24"><path d="M78 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M90 26l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></g>',
  cane: '<g transform="translate(14 14)"><path d="M6 60V8q0-8-6-8" stroke="#8b5a2b" stroke-width="4" fill="none" stroke-linecap="round"/></g>',
  siren: '<g transform="translate(60 2)"><rect x="4" y="22" width="30" height="6" rx="2" fill="#555"/><path d="M8 22v-8a11 11 0 0122 0v8z" fill="#ff3b3b" stroke="#a30000" stroke-width="2"/><path d="M14 13a5 5 0 015-5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M0 8l5 4M38 8l-5 4M19 0v4" stroke="#ff3b3b" stroke-width="2.5" stroke-linecap="round"/></g>',
  b103: '<g transform="translate(58 6)"><rect width="38" height="22" rx="11" fill="#ff3b3b" stroke="#a30000" stroke-width="2"/><text x="19" y="16" font-size="13" font-family="Arial Black,Arial" font-weight="900" text-anchor="middle" fill="#fff">103</text></g>',
  b103x2: '<g transform="translate(54 2)"><rect x="6" y="10" width="38" height="22" rx="11" fill="#ffb3b3" stroke="#a30000" stroke-width="2"/><rect width="38" height="22" rx="11" fill="#ff3b3b" stroke="#a30000" stroke-width="2"/><text x="19" y="16" font-size="13" font-family="Arial Black,Arial" font-weight="900" text-anchor="middle" fill="#fff">103</text><text x="40" y="32" font-size="12" font-family="Arial" font-weight="900" fill="#a30000">??</text></g>',
  fire: '<path d="M78 34q-12-4-8-16q3 6 6 5q-4-12 8-19q-2 9 5 14q4-5 2-9q9 8 4 19q-3 6-17 6z" fill="#ff7a00" stroke="#c43c00" stroke-width="1.6"/>',
  float: '<g transform="translate(62 10)"><circle cx="16" cy="16" r="15" fill="none" stroke="#ff4d4d" stroke-width="7"/><circle cx="16" cy="16" r="15" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="11 12.5"/></g>',
  skull: '<g transform="translate(66 8)"><path d="M13 0q13 0 13 13q0 6-4 8v5H4v-5q-4-2-4-8Q0 0 13 0z" fill="#fff" stroke="#333" stroke-width="2"/><circle cx="8" cy="12" r="3.2" fill="#333"/><circle cx="18" cy="12" r="3.2" fill="#333"/><path d="M9 26v-4M13 26v-4M17 26v-4" stroke="#333" stroke-width="1.6"/></g>',
  popcorn: '<g transform="translate(66 6)"><path d="M2 12h22l-3 22H5z" fill="#fff" stroke="#c0392b" stroke-width="2"/><path d="M7 12l1 22M13 12v22M19 12l-1 22" stroke="#e74c3c" stroke-width="2.5"/><g fill="#fff6c9" stroke="#d4a017" stroke-width="1.2"><circle cx="6" cy="9" r="4"/><circle cx="13" cy="6" r="4.5"/><circle cx="20" cy="9" r="4"/></g></g>',
  bed: '<g transform="translate(60 14)"><rect y="10" width="36" height="9" rx="2" fill="#8fb8de" stroke="#3d6c99" stroke-width="2"/><rect x="2" y="4" width="11" height="7" rx="3" fill="#fff" stroke="#3d6c99" stroke-width="1.6"/><path d="M0 19v6M36 19v6" stroke="#3d6c99" stroke-width="2.5"/></g>',
  tea: '<g transform="translate(64 14)"><rect x="2" y="6" width="22" height="18" rx="4" fill="#d9f0d3" stroke="#3a7d44" stroke-width="2"/><path d="M24 11q6 0 6 5t-6 5" fill="none" stroke="#3a7d44" stroke-width="2"/><path d="M13 6V0" stroke="#999" stroke-width="1.5"/><rect x="10" y="-4" width="6" height="5" fill="#f4d03f"/></g>',
};
// v48: more props (office life)
Object.assign(PROP, {
  tie: '<g transform="translate(72 6)"><path d="M6 0h8l-2 5l4 18l-6 7l-6-7l4-18z" fill="#c62828" stroke="#7f0000" stroke-width="1.5" stroke-linejoin="round"/></g>',
  battery: '<g transform="translate(64 12)"><rect width="26" height="14" rx="2.5" fill="#fff" stroke="#333" stroke-width="2.2"/><rect x="26" y="4" width="3.5" height="6" rx="1" fill="#333"/><rect x="2.5" y="2.5" width="5" height="9" fill="#e53935"/></g>',
  printer: '<g transform="translate(62 8)"><rect x="6" y="0" width="20" height="9" fill="#fff" stroke="#555" stroke-width="1.6"/><rect y="8" width="32" height="13" rx="2.5" fill="#9e9e9e" stroke="#555" stroke-width="1.6"/><rect x="6" y="17" width="20" height="12" fill="#fff" stroke="#555" stroke-width="1.6"/><path d="M9 21h14M9 25h10" stroke="#999" stroke-width="1.4"/></g>',
  bowl: '<g transform="translate(62 12)"><path d="M22 0l8 10M26-1l6 11" stroke="#6b4226" stroke-width="1.8"/><path d="M0 10h32q-2 14-16 14T0 10z" fill="#f4b183" stroke="#8b4a1c" stroke-width="1.8"/><path d="M6 10q2-6 4 0M12 10q2-8 4 0M18 10q2-6 4 0" stroke="#e8c26a" stroke-width="2" fill="none"/></g>',
  boba: '<g transform="translate(70 3)"><path d="M14 5l4-8" stroke="#e53935" stroke-width="2.6" stroke-linecap="round"/><path d="M2 8h20l-3 26H5z" fill="#e8c9a4" stroke="#6b4226" stroke-width="1.8" stroke-linejoin="round"/><rect x="0" y="5" width="24" height="4" rx="2" fill="#fff" stroke="#6b4226" stroke-width="1.6"/><g fill="#3e2723"><circle cx="8" cy="29" r="2"/><circle cx="13" cy="30" r="2"/><circle cx="17" cy="27.5" r="2"/><circle cx="10" cy="24.5" r="2"/></g></g>',
  calendar: '<g transform="translate(64 6)"><rect width="28" height="26" rx="3" fill="#fff" stroke="#333" stroke-width="2"/><path d="M3 0h22a3 3 0 013 3v5H0V3a3 3 0 013-3z" fill="#e53935"/><text x="14" y="22" font-size="11" font-family="Arial" font-weight="900" text-anchor="middle" fill="#333">T2</text></g>',
  calfri: '<g transform="translate(64 6)"><rect width="28" height="26" rx="3" fill="#fff" stroke="#333" stroke-width="2"/><path d="M3 0h22a3 3 0 013 3v5H0V3a3 3 0 013-3z" fill="#43a047"/><text x="14" y="22" font-size="11" font-family="Arial" font-weight="900" text-anchor="middle" fill="#2e7d32">T6</text></g>',
  sun: '<g transform="translate(80 18)"><circle r="8" fill="#ffca28" stroke="#f57f17" stroke-width="1.5"/><path d="M0-14v4M0 10v4M-14 0h4M10 0h4M-10-10l3 3M7 7l3 3M-10 10l3-3M7-7l3-3" stroke="#f57f17" stroke-width="2" stroke-linecap="round"/></g>',
  bulb: '<g transform="translate(72 3)"><circle cx="10" cy="11" r="10" fill="#fff59d" stroke="#f9a825" stroke-width="2"/><rect x="5" y="20" width="10" height="7" rx="1.5" fill="#bdbdbd" stroke="#757575" stroke-width="1.4"/><path d="M6 10q4 5 8 0" stroke="#f9a825" stroke-width="1.6" fill="none"/></g>',
  popper: '<g transform="translate(64 5)"><path d="M2 30l10-22l12 12z" fill="#ab47bc" stroke="#6a1b9a" stroke-width="1.6" stroke-linejoin="round"/><g fill="none" stroke-width="2.2" stroke-linecap="round"><path d="M16 4q4-4 8 0" stroke="#e53935"/><path d="M24 12q6-2 8 3" stroke="#1e88e5"/></g><g fill="#fdd835"><circle cx="20" cy="2" r="1.8"/><circle cx="30" cy="6" r="1.8"/><circle cx="31" cy="20" r="1.8"/></g></g>',
  trophy: '<g transform="translate(66 5)"><path d="M6 3h-5q0 8 6 8M22 3h5q0 8-6 8" fill="none" stroke="#c49000" stroke-width="1.8"/><path d="M6 0h16v10q0 9-8 10q-8-1-8-10z" fill="#ffca28" stroke="#c49000" stroke-width="1.8"/><rect x="11" y="20" width="6" height="6" fill="#ffca28"/><rect x="6" y="26" width="16" height="4" rx="1" fill="#8d6e63"/></g>',
  cloud: '<g transform="translate(62 5)"><path d="M6 18a7 7 0 010-14a9 9 0 0117-2a7 7 0 016 16z" fill="#90a4ae" stroke="#546e7a" stroke-width="1.6"/><path d="M8 22l-2 6M16 22l-2 6M24 22l-2 6" stroke="#42a5f5" stroke-width="2.2" stroke-linecap="round"/></g>',
  steam: '<g transform="translate(74 9)" stroke="#e53935" stroke-width="3" stroke-linecap="round" fill="none"><path d="M0 5q5 0 5-5M9 0q0 5 5 5M14 9q-5 0-5 5M5 14q0-5-5-5"/></g>',
  salary: '<g transform="translate(62 10)"><rect width="30" height="20" rx="2" fill="#fff8e1" stroke="#8d6e63" stroke-width="2"/><path d="M0 1l15 10l15-10" fill="none" stroke="#8d6e63" stroke-width="2"/><circle cx="25" cy="17" r="6.5" fill="#43a047"/><text x="25" y="20.5" font-size="9.5" text-anchor="middle" font-family="Arial" font-weight="900" fill="#fff">$</text></g>',
  okhand: '<g transform="translate(70 5)"><circle cx="8" cy="18" r="6" fill="none" stroke="#b07a3a" stroke-width="5.2"/><circle cx="8" cy="18" r="6" fill="none" stroke="#ffd8a8" stroke-width="3"/><path d="M14 16l2-12q1-3 3.2-1l-1.2 13M18 16l4-10q1.5-2.5 3 0l-3 12M22 19l5-7q2-2 3 1l-4.5 8.5" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.6" stroke-linejoin="round"/></g>',
  laptop: '<g transform="translate(62 10)"><rect x="4" width="24" height="16" rx="2" fill="#37474f"/><rect x="6.5" y="2.5" width="19" height="11" fill="#80deea"/><path d="M0 18h32l-3 4H3z" fill="#90a4ae"/></g>',
  ghost: '<g transform="translate(70 1)"><path d="M0 30V12a11 11 0 0122 0v18l-3.7-3l-3.6 3l-3.7-3l-3.6 3l-3.7-3z" fill="#fff" stroke="#9e9e9e" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7" cy="12" r="1.8" fill="#333"/><circle cx="15" cy="12" r="1.8" fill="#333"/><ellipse cx="11" cy="18" rx="2" ry="2.6" fill="#333"/></g>',
  flag: '<g transform="translate(72 3)"><path d="M2 0v32" stroke="#6b4226" stroke-width="2.4" stroke-linecap="round"/><path d="M3 2h20l-4 6l4 6H3z" fill="#fff" stroke="#999" stroke-width="1.4" stroke-linejoin="round"/></g>',
});
export const SETS = [
  { k: 'lay', name: 'Lầy lội 🤪', color: '#ff9f68', items: [['scream', 'b103', '103 kìa!'], ['derp', 'b103x2', '103 nữa sao?'], ['spiral', 'siren', 'Cứu tui với'], ['sad', 'float', 'Phao đâu?'], ['scream', 'fire', 'Cháy nhà rồi'], ['smug', 'popcorn', 'Hóng drama'], ['spiral', 'skull', 'Toang rồi'], ['smug', 'tea', 'Ngồi im uống trà'], ['tired', 'bed', 'Nằm im 5 phút'], ['derp', 'run', 'Chạy deadline'], ['cool', 'star', 'Gánh team'], ['wink', 'money', 'Ủa lương đâu']] },
  { k: 'office', name: 'Văn phòng', color: '#f4a261', items: [['smile', 'coffee', 'Cà phê thôi'], ['happy', 'thumb', 'OK sếp'], ['cool', 'check', 'Done!'], ['wow', 'run', 'Đang tới'], ['tired', 'zzz', 'Mệt xỉu'], ['smile', 'mail', 'Gửi rồi nha'], ['wink', 'clock', 'Chờ xíu'], ['happy', 'home', 'Về thôi!']] },
  { k: 'tax', hidden: true, name: 'Tax season', color: '#6aa9d8', items: [['smile', 'calc', 'Tính lại nè'], ['wow', 'papers', 'W-2 nè'], ['wow', 'clock', 'Deadline!'], ['love', 'money', 'Refund $$'], ['smile', 'pen', 'Ký 8879'], ['sad', 'warn', 'Thiếu giấy'], ['tired', 'zzz', 'Extension'], ['cool', 'check', 'Xong thuế!']] },
  { k: 'med', hidden: true, name: 'Medicare / Insurance', color: '#7cc6a4', items: [['happy', 'shield', 'Có bảo hiểm'], ['love', 'cane', 'Bà vui lắm'], ['smile', 'card', 'Thẻ mới tới'], ['wow', 'star', 'AEP rồi!'], ['smile', 'phone', 'Gọi lại nha'], ['wink', 'check', 'Approved'], ['smile', 'steth', 'Đi bác sĩ'], ['sad', 'warn', 'Bị deny']] },
  { k: 'feel', name: 'Cảm xúc', color: '#f6c453', items: [['happy', 'spark', 'Vui quá'], ['tired', 'sweat', 'Mệt quá'], ['love', 'heart', 'Cảm ơn!'], ['happy', 'hand', 'High five'], ['wow', 'spark', 'Wow'], ['sad', 'sweat', 'Buồn xíu'], ['wink', 'heart', 'Thương'], ['cool', 'star', 'Đỉnh!']] },
  { k: 'bunny', name: 'Thỏ Bunny 🐰', color: '#fff', char: 'bunny', items: [['happy', 'sun', 'Chào buổi sáng'], ['smile', 'coffee', 'Cà phê nè'], ['cool', 'thumb', 'Cố lên!'], ['love', 'heart', 'Cảm ơn nha'], ['sad', 'sweat', 'Xin lỗi mà'], ['tired', 'zzz', 'Ngủ ngon'], ['angry', 'steam', 'Giận đó'], ['smug', 'popcorn', 'Hóng hớt'], ['shy', 'heart', 'Thương nè'], ['sad', 'bowl', 'Đói quá'], ['wink', 'check', 'OK nè'], ['xd', 'popper', 'Yay!'], ['cry', 'cloud', 'Khóc ròng'], ['derp', 'boba', 'Trà sữa đi'], ['wow', 'tie', 'Đi làm thôi'], ['happy', 'calfri', 'Thứ 6 vui vẻ']] },
];
// v48: more stickers at the END of each list (old messages keep their numbers)
SETS.find((x) => x.k === 'lay').items.push(['xd', 'tie', 'Sếp tới kìa!'], ['dead', 'ghost', 'Xỉu ngang'], ['tired', 'battery', 'Hết pin rồi'], ['wow', 'calendar', 'Thứ 2 nữa hả'], ['happy', 'calfri', 'Thứ 6 rồi!'], ['cry', 'cloud', 'Trời ơi…'], ['angry', 'steam', 'Hông chịu đâu'], ['sad', 'flag', 'Bó tay'], ['love', 'salary', 'Lương về!'], ['spiral', 'laptop', 'OT nữa hả?'], ['smug', 'bulb', 'Có ý tưởng!'], ['scream', 'phone', 'Khách gọi hoài'], ['derp', 'boba', 'Trà sữa hông?'], ['xd', 'popper', 'Quẩy lên!'], ['cool', 'trophy', 'Đỉnh nóc'], ['shy', 'heart', 'Ngại ghê']);
SETS.find((x) => x.k === 'office').items.push(['tired', 'printer', 'In giùm cái'], ['smile', 'laptop', 'Check mail nha'], ['wink', 'bowl', 'Ăn trưa chưa?'], ['wow', 'tie', 'Họp 5 phút'], ['happy', 'check', 'Đã nhận'], ['smile', 'money', 'Đi bank nè'], ['cool', 'okhand', 'Okela'], ['happy', 'sun', 'Tan ca!']);
SETS.find((x) => x.k === 'feel').items.push(['shy', 'spark', 'Hihi'], ['angry', 'steam', 'Giận rồi'], ['sad', 'flag', 'Xin lỗi nha'], ['love', 'heart', 'Yêu cả nhà'], ['cry', 'sweat', 'Khóc ròng'], ['xd', 'popper', 'Chúc mừng!'], ['dead', 'ghost', 'Hú hồn'], ['wow', 'star', 'Tuyệt vời']);
// picker order: Lầy lội, Văn phòng, Cảm xúc, Thỏ Bunny (Tax / Medicare hidden; old messages still show)
// v48: "Dữ dằn" set (funny, no words). Arms are part of some props.
const ARMS_UP = '<path d="M22 57q-11-6-13-19M78 57q11-6 13-19" stroke="#333" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
const SPEED = (x, y) => `<path d="M${x} ${y}l-7 3M${x + 2} ${y + 8}l-8-1" stroke="#555" stroke-width="2.2" stroke-linecap="round"/>`;
Object.assign(PROP, {
  broom: '<g transform="translate(64 0) rotate(28 15 20)"><path d="M14 0v24" stroke="#8b5a2b" stroke-width="3.5" stroke-linecap="round"/><path d="M6 24h16l4 14H2z" fill="#f4c542" stroke="#a07a10" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 28v9M14 28v9M20 28v9" stroke="#a07a10" stroke-width="1.2"/></g><g fill="#cfcfcf"><circle cx="8" cy="80" r="5"/><circle cx="15" cy="84" r="4"/><circle cx="4" cy="86" r="3"/></g>',
  exitdoor: '<g transform="translate(62 2)"><rect width="22" height="32" rx="2" fill="#8d6e63" stroke="#4e342e" stroke-width="1.8"/><circle cx="17" cy="17" r="1.8" fill="#ffd54f"/><path d="M25 16h10m-4-5l5 5l-5 5" stroke="#2e7d32" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>' + ARMS_UP,
  emptywallet: '<g transform="translate(62 14)"><rect width="30" height="20" rx="3" fill="#795548" stroke="#3e2723" stroke-width="1.8"/><rect x="17" y="6" width="13" height="8" rx="2" fill="#a1887f" stroke="#3e2723" stroke-width="1.4"/><circle cx="23" cy="10" r="1.6" fill="#ffd54f"/></g><g transform="translate(80 7)" fill="#bdbdbd" stroke="#888" stroke-width=".8"><path d="M0 4q-5-6-1-7q3 0 1 7zM0 4q5-6 1-7q-3 0-1 7z"/></g><g transform="translate(90 0)" fill="#bdbdbd" stroke="#888" stroke-width=".8"><path d="M0 4q-4-5-1-6q2 0 1 6zM0 4q4-5 1-6q-2 0-1 6z"/></g>',
  handout: '<g transform="translate(60 18)"><path d="M0 12q8-3 15 1h10q4 0 4 3t-4 3H13M0 12v13h9q10 2 18-3l7-6q2-3-1-4l-7 3" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.6" stroke-linejoin="round"/></g><g transform="translate(83 9)"><circle r="7.5" fill="#ffca28" stroke="#c49000" stroke-width="1.6"/><text y="3.6" font-size="10.5" text-anchor="middle" font-family="Arial" font-weight="900" fill="#8d6e00">$</text></g><text x="68" y="14" font-size="14" font-family="Arial" font-weight="900" fill="#e53935">?</text>',
  tableflip: '<g transform="translate(56 0) rotate(-28 18 14)"><rect x="0" y="9" width="36" height="5" rx="1.5" fill="#a1887f" stroke="#4e342e" stroke-width="1.6"/><path d="M4 14v13M32 14v13" stroke="#4e342e" stroke-width="3" stroke-linecap="round"/></g><g fill="#fff" stroke="#999" stroke-width="1"><rect x="88" y="34" width="6" height="7" transform="rotate(20 91 37)"/><rect x="58" y="2" width="7" height="5" transform="rotate(-25 61 4)"/></g>' + ARMS_UP,
  hammer: '<g transform="translate(64 0) rotate(-35 14 20)"><rect x="12" y="10" width="5" height="27" rx="2" fill="#8b5a2b" stroke="#4e342e" stroke-width="1.4"/><rect x="2" y="2" width="25" height="11" rx="2" fill="#90a4ae" stroke="#455a64" stroke-width="1.8"/></g><g stroke="#f9a825" stroke-width="2.6" stroke-linecap="round"><path d="M58 30l-7-3M60 37l-8 1M64 42l-4 6"/></g>',
  punch: '<g transform="translate(66 8)"><path d="M4 6q0-4 4-4h14q6 0 6 6v10q0 6-6 6H8q-4 0-4-4z" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.8"/><path d="M10 2v10M16 2v10M22 3v9M4 12h10" stroke="#b07a3a" stroke-width="1.4"/></g><path d="M62 16l-6-5l1 7l-7 1l6 4l-3 6l7-3l2 6l2-7" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.4" stroke-linejoin="round"/>',
  slipper: '<g transform="translate(66 2) rotate(-32 12 16)"><ellipse cx="12" cy="16" rx="9" ry="16" fill="#ff7043" stroke="#bf360c" stroke-width="1.8"/><path d="M4 10q8-5 16 0" stroke="#4e342e" stroke-width="3.6" fill="none" stroke-linecap="round"/></g>' + SPEED(64, 30),
  chair: '<g transform="translate(66 0) rotate(22 14 16)"><rect x="2" y="12" width="22" height="4" fill="#8d6e63" stroke="#4e342e" stroke-width="1.4"/><rect x="18" y="0" width="4" height="16" fill="#8d6e63" stroke="#4e342e" stroke-width="1.4"/><path d="M4 16v14M20 16v14" stroke="#4e342e" stroke-width="2.6" stroke-linecap="round"/></g>' + ARMS_UP,
  stophand: '<g transform="translate(68 3)"><path d="M4 30V12q0-2.5 2.4-2.5T8.8 12V4q0-2.5 2.4-2.5T13.6 4v8V2.5q0-2.5 2.4-2.5t2.4 2.5V12V5q0-2.5 2.4-2.5T23.2 5v16q0 10-10 10z" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.6" stroke-linejoin="round"/></g>',
  bomb: '<g transform="translate(66 8)"><circle cx="12" cy="17" r="11" fill="#333"/><rect x="9" y="4" width="6" height="4" fill="#555"/><path d="M12 4q2-6 8-5" stroke="#8d6e63" stroke-width="2" fill="none"/><path d="M21-4l2 2l2-3l1 4l3 0l-3 2l2 3l-3-1l-1 3l-1-3l-3 1l2-3z" fill="#ffca28"/></g>',
  rage: '<g transform="translate(74 9)" stroke="#e53935" stroke-width="3" stroke-linecap="round" fill="none"><path d="M0 5q5 0 5-5M9 0q0 5 5 5M14 9q-5 0-5 5M5 14q0-5-5-5"/></g><g fill="#bdbdbd"><circle cx="16" cy="22" r="5"/><circle cx="9" cy="15" r="4"/><circle cx="4" cy="8" r="3"/></g>' + ARMS_UP,
  boot: '<g transform="translate(64 8) rotate(-18 14 14)"><path d="M6 0h11v15h9q7 0 7 7v5H6z" fill="#6d4c41" stroke="#3e2723" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 27h27" stroke="#3e2723" stroke-width="3"/></g>' + SPEED(62, 36),
});
SETS.push({ k: 'fierce', name: 'Dữ dằn 😤', color: '#ff7a5c', noText: true, items: [['angry', 'broom', 'Về hết đi!'], ['angry', 'exitdoor', 'Đóng cửa, về!'], ['scream', 'emptywallet', 'Tiền đâu?'], ['smug', 'handout', 'Đưa tiền đây'], ['xd', 'tableflip', 'Lật bàn'], ['angry', 'hammer', 'Quýnh nè'], ['angry', 'punch', 'Đấm phát'], ['xd', 'slipper', 'Dép bay'], ['angry', 'chair', 'Ném ghế'], ['angry', 'stophand', 'Đủ rồi nha'], ['spiral', 'bomb', 'Nổ tung'], ['angry', 'rage', 'Điên lắm rồi'], ['angry', 'boot', 'Đá văng'], ['angry', 'fire', 'Bốc hỏa']] });
// v49: Cảm xúc has words again
// v48 picker: Văn phòng merged into Lầy lội; a few removed from the picker ("sếp", "lương về"); old messages still show
const HIDE = new Set(['lay:12', 'lay:20', 'office:1']);
const all = (k) => SETS.find((x) => x.k === k).items.map((_, i) => `${k}:${i}`).filter((v) => !HIDE.has(v));
export const PICKER = [
  { k: 'lay', name: 'Lầy lội 🤪', list: [...all('lay'), ...all('office')] },
  { k: 'feel', name: 'Cảm xúc', list: all('feel') },
  { k: 'bunny', name: 'Thỏ Bunny 🐰', list: all('bunny') },
  { k: 'fierce', name: 'Dữ dằn 😤', list: all('fierce') },
];
// ================= v48b: character sets with arms, legs and effects (ORIGINAL characters) =================
// Bánh Bao (steamed bun), Mèo Mập (chubby tabby cat), Vịt Vàng (duckling). No words.
const OUT = '#3a2a22';
const limb = (d, c) => `<path d="${d}" stroke="${OUT}" stroke-width="8.5" stroke-linecap="round" fill="none"/><path d="${d}" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
const ARMS = {
  down: ['M24 68q-9 4-9 13', 'M76 68q9 4 9 13'],
  up: ['M24 63q-11-7-13-20', 'M76 63q11-7 13-20'],
  wave: ['M24 68q-9 4-9 13', 'M76 63q12-5 15-19'],
  hug: ['M25 72q4 9 15 9', 'M75 72q-4 9-15 9'],
  face: ['M25 72q1-9 13-11', 'M75 72q-1-9-13-11'],
  run: ['M24 66q-11-2-15 6', 'M76 70q8 6 14 3'],
  scratch: ['M24 68q-9 4-9 13', 'M76 62q10-12-4-24'],
  hips: ['M24 64q-12 4-6 14', 'M76 64q12 4 6 14'],
};
const FEET = { stand: [[40, 89], [60, 89]], run: [[34, 88], [66, 86]], sit: [[34, 90], [66, 90]] };
const EFX = {
  none: {},
  sparkle: { f: '<g fill="#ffc83d"><path d="M14 30l2 5l5 2l-5 2l-2 5l-2-5l-5-2l5-2z"/><path d="M86 22l1.6 4l4 1.6l-4 1.6l-1.6 4l-1.6-4l-4-1.6l4-1.6z"/></g>' },
  notes: { f: '<g fill="#5c6bc0" font-family="Arial" font-weight="900"><text x="80" y="26" font-size="15">♪</text><text x="8" y="34" font-size="13">♫</text></g>' },
  hearts: { f: `<g fill="#ef476f"><path transform="translate(12 22) scale(1.1)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/><path transform="translate(80 14) scale(1.3)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/><path transform="translate(86 38) scale(.8)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/></g>` },
  bigheart: { f: '<path d="M38 76c0-9 12-9 12 0c0-9 12-9 12 0c0 8-12 13-12 16c0-3-12-8-12-16z" fill="#ef476f" stroke="#a3153c" stroke-width="2"/>' },
  tears: { f: '<path d="M37 57q-7 13-16 30M63 57q7 13 16 30" stroke="#4fb3f6" stroke-width="5.5" fill="none" stroke-linecap="round" opacity=".9"/><g fill="#4fb3f6"><circle cx="16" cy="90" r="2.5"/><circle cx="84" cy="90" r="2.5"/></g>' },
  steam: { f: '<g fill="#d0d0d0" stroke="#999" stroke-width="1.2"><circle cx="16" cy="26" r="6"/><circle cx="9" cy="18" r="4"/><circle cx="84" cy="26" r="6"/><circle cx="91" cy="18" r="4"/></g><g transform="translate(66 30)" stroke="#e53935" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M0 4q4 0 4-4M8 0q0 4 4 4M12 8q-4 0-4 4M4 12q0-4-4-4"/></g>' },
  fire: { b: '<path d="M12 90q-10-30 6-48q-1 12 7 13q-5-22 12-34q-1 13 9 17q4-20 18-23q-5 14 3 21q9-8 14-3q-8 11 2 20q9 12 2 37z" fill="#ff7043" opacity=".9"/><path d="M22 90q-6-20 6-32q1 9 7 9q-2-14 10-22q0 9 7 12q4-12 13-14q-3 9 3 15q7-4 9 0q-5 8 2 15q4 9 0 17z" fill="#ffca28"/>' },
  gloom: { b: '<path d="M14 90q-8-28 4-48q10-18 32-18t32 18q12 20 4 48z" fill="#d6c8f0" opacity=".85"/>', f: '<g transform="translate(60 2)"><path d="M6 16a6 6 0 010-12a8 8 0 0115-2a6 6 0 015 14z" fill="#7e8a97" stroke="#4f5b66" stroke-width="1.4"/><path d="M9 20l-2 5M15 20l-2 5M21 20l-2 5" stroke="#4fb3f6" stroke-width="2" stroke-linecap="round"/></g>' },
  shock: { f: '<g stroke="#333" stroke-width="2.4" stroke-linecap="round"><path d="M10 40l7 3M8 52h8M10 64l7-3M90 40l-7 3M92 52h-8M90 64l-7-3"/></g><text x="74" y="22" font-size="18" font-weight="900" font-family="Arial" fill="#e53935">!!</text>' },
  zzz: { f: '<g fill="#6b7c8f" font-family="Arial" font-weight="900"><text x="70" y="26" font-size="15">Z</text><text x="82" y="16" font-size="11">z</text><text x="90" y="8" font-size="8">z</text></g>' },
  q: { f: '<text x="12" y="30" font-size="20" font-weight="900" font-family="Arial" fill="#1a73e8">?</text><text x="84" y="22" font-size="14" font-weight="900" font-family="Arial" fill="#1a73e8">?</text>' },
  speed: { f: '<g stroke="#999" stroke-width="2.6" stroke-linecap="round"><path d="M2 46h12M4 56h10M2 66h12"/></g><g fill="#ddd"><circle cx="86" cy="92" r="4"/><circle cx="93" cy="88" r="3"/></g>' },
  bowl: { f: '<g transform="translate(34 70)"><path d="M22 -10l7 10M26 -11l6 11" stroke="#6b4226" stroke-width="2"/><path d="M0 2h32q-2 14-16 14T0 2z" fill="#f4b183" stroke="#8b4a1c" stroke-width="2"/><path d="M5 2q2-6 4 0M12 2q2-8 4 0M19 2q2-6 4 0" stroke="#e8c26a" stroke-width="2.2" fill="none"/></g>' },
  coffee: { f: '<g transform="translate(40 68)"><path d="M3 -4q2-4 0-8M9 -4q2-4 0-8" stroke="#bbb" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="0" y="0" width="18" height="17" rx="3" fill="#fff" stroke="#6b4226" stroke-width="2"/><path d="M18 4q6 0 6 5t-6 5" fill="none" stroke="#6b4226" stroke-width="2"/><rect x="2" y="3" width="14" height="4" fill="#8b5a2b"/></g>' },
  phone: { f: '<g transform="translate(66 46) rotate(15)"><rect width="11" height="19" rx="2" fill="#333"/><rect x="1.5" y="2.5" width="8" height="12" fill="#9fd3ff"/></g><g stroke="#1a73e8" stroke-width="1.8" fill="none" stroke-linecap="round"><path d="M84 40q4 4 0 8M88 37q7 7 0 14"/></g>' },
  thumb: { f: '<g transform="translate(78 26)"><path d="M3 10h5v13H3zM8 11l5-9q4 0 3 6l-1 3h7q3 1 2 4l-3 7q-1 2-3 2H8z" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.6" stroke-linejoin="round"/></g>' },
  gift: { f: '<g transform="translate(38 70)"><rect y="5" width="24" height="16" rx="2" fill="#ef476f" stroke="#a3153c" stroke-width="1.8"/><rect x="-1" y="1" width="26" height="6" rx="1.5" fill="#ff8fab" stroke="#a3153c" stroke-width="1.6"/><path d="M12 1v20" stroke="#ffd166" stroke-width="3"/><path d="M12 1q-8-8-10-1q4 3 10 1q8-8 10-1q-4 3-10 1" fill="#ffd166" stroke="#c49000" stroke-width="1.2"/></g>' },
  flower: { f: '<g transform="translate(44 64)"><path d="M6 10v16" stroke="#43a047" stroke-width="2.4"/><g fill="#ff8fab" stroke="#d81b60" stroke-width="1"><circle cx="6" cy="2" r="4"/><circle cx="12" cy="7" r="4"/><circle cx="0" cy="7" r="4"/><circle cx="3" cy="13" r="4"/><circle cx="9" cy="13" r="4"/></g><circle cx="6" cy="8" r="3" fill="#ffd166"/></g>' },
};
// [face, arms, effect, tilt, feet, name]
const POSES = [
  ['smile', 'wave', 'sparkle', 0, 'stand', 'Chào nè'],
  ['love', 'hug', 'bigheart', 0, 'stand', 'Thương lắm'],
  ['shy', 'face', 'hearts', 0, 'stand', 'Ngại ghê'],
  ['xd', 'up', 'sparkle', -8, 'stand', 'Cười xỉu'],
  ['cry', 'down', 'tears', 0, 'sit', 'Khóc ròng'],
  ['angry', 'hips', 'steam', 0, 'stand', 'Giận á'],
  ['angry', 'up', 'fire', 0, 'stand', 'Bốc hỏa'],
  ['tired', 'down', 'gloom', 0, 'sit', 'Buồn thiu'],
  ['wow', 'up', 'shock', 0, 'stand', 'Hết hồn'],
  ['tired', 'hug', 'zzz', 12, 'sit', 'Buồn ngủ'],
  ['happy', 'hug', 'bowl', 0, 'sit', 'Ăn thôi'],
  ['smile', 'hug', 'coffee', 0, 'stand', 'Cà phê nè'],
  ['cool', 'down', 'thumb', 0, 'stand', 'OK luôn'],
  ['derp', 'run', 'speed', -6, 'run', 'Chạy deadline'],
  ['spiral', 'scratch', 'q', 0, 'stand', 'Hả?'],
  ['wink', 'up', 'notes', 10, 'run', 'Quẩy'],
  ['smile', 'hug', 'phone', 0, 'stand', 'Gọi nha'],
  ['happy', 'hug', 'gift', 0, 'stand', 'Quà nè'],
  ['love', 'hug', 'flower', 0, 'stand', 'Tặng nè'],
];
const CHARS = {
  bun: { fill: '#fff6e3', name: 'Bánh Bao',
    back: '',
    head: '<path d="M18 64q0-34 32-34t32 34q0 24-32 24T18 64z" fill="#fff6e3" stroke="' + OUT + '" stroke-width="2.6"/><path d="M38 36q6-3 12-1M44 33q6-4 12 0M52 33q6 0 10 4" stroke="#d9b98c" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M46 31q4-6 9-1" stroke="#c49a63" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="31" cy="65" rx="6" ry="3.6" fill="#ffab91" opacity=".7"/><ellipse cx="69" cy="65" rx="6" ry="3.6" fill="#ffab91" opacity=".7"/>' },
  cat: { fill: '#ffb74d', name: 'Mèo Mập',
    back: '<path d="M78 80q18-2 14-20q-2-8-8-6" stroke="' + OUT + '" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M78 80q18-2 14-20q-2-8-8-6" stroke="#ffb74d" stroke-width="5.5" fill="none" stroke-linecap="round"/>',
    head: '<path d="M24 46L21 22L41 35z" fill="#ffb74d" stroke="' + OUT + '" stroke-width="2.6" stroke-linejoin="round"/><path d="M27 41L25 28L36 35z" fill="#ffccbc"/><path d="M76 46L79 22L59 35z" fill="#ffb74d" stroke="' + OUT + '" stroke-width="2.6" stroke-linejoin="round"/><path d="M73 41L75 28L64 35z" fill="#ffccbc"/><path d="M18 64q0-34 32-34t32 34q0 24-32 24T18 64z" fill="#ffb74d" stroke="' + OUT + '" stroke-width="2.6"/><path d="M44 33v7M50 32v8M56 33v7" stroke="#e08a1e" stroke-width="2.6" stroke-linecap="round"/><path d="M24 74q14 12 52 0q-6 12-26 12t-26-12z" fill="#ffe0b2"/><path d="M14 60l10 2M13 66l11 0M86 60l-10 2M87 66l-11 0" stroke="' + OUT + '" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="31" cy="66" rx="5" ry="3" fill="#ff8a80" opacity=".6"/><ellipse cx="69" cy="66" rx="5" ry="3" fill="#ff8a80" opacity=".6"/>' },
  duck: { fill: '#ffd54f', name: 'Vịt Vàng', beak: true,
    back: '',
    head: '<path d="M18 64q0-34 32-34t32 34q0 24-32 24T18 64z" fill="#ffd54f" stroke="' + OUT + '" stroke-width="2.6"/><path d="M47 31q-2-9 4-10q-1 5 3 4q-1 5-4 7" fill="#ffd54f" stroke="' + OUT + '" stroke-width="2" stroke-linejoin="round"/><path d="M66 70q8 2 12 10q-10 0-14-6z" fill="#ffca28" stroke="' + OUT + '" stroke-width="1.6"/><ellipse cx="30" cy="62" rx="5" ry="3" fill="#ff8a65" opacity=".55"/><ellipse cx="70" cy="62" rx="5" ry="3" fill="#ff8a65" opacity=".55"/>' },
};
const OPEN = new Set(['wow', 'xd', 'scream']);
// v49: each character has its OWN activities (not the same poses), some with words, each set with its own caption style
Object.assign(EFX, {
  hot: { f: '<g stroke="#bbb" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M38 24q-4-6 0-12t0-12M50 22q-4-6 0-12t0-12M62 24q-4-6 0-12t0-12"/></g>' },
  chop: { f: '<g transform="rotate(28 80 20)"><rect x="70" y="-6" width="3.2" height="40" rx="1.4" fill="#8d6e63" stroke="#4e342e" stroke-width="1"/><rect x="78" y="-6" width="3.2" height="40" rx="1.4" fill="#8d6e63" stroke="#4e342e" stroke-width="1"/></g><g stroke="#e53935" stroke-width="2.4" stroke-linecap="round"><path d="M12 34l6 3M10 44h7"/></g>' },
  bite: { f: '<path d="M74 36a7 7 0 0 0 7 9a6 6 0 0 0 1 9a7 7 0 0 0 4 4" fill="none" stroke="#3a2a22" stroke-width="2.4" stroke-linecap="round"/><path d="M74 36a7 7 0 0 0 7 9a6 6 0 0 0 1 9a7 7 0 0 0 4 4L92 58V30z" fill="#fff" stroke="none"/>' },
  blanket: { f: '<path d="M6 72q44-10 88 0v20q-44 6-88 0z" fill="#90caf9" stroke="#3a2a22" stroke-width="2.4" stroke-linejoin="round"/><g fill="#fff" opacity=".7"><circle cx="24" cy="80" r="2.4"/><circle cx="44" cy="84" r="2.4"/><circle cx="64" cy="80" r="2.4"/><circle cx="82" cy="85" r="2.4"/></g>' },
  roll: { f: '<g stroke="#999" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M90 50q6 10 0 22M84 44q12 16 0 34"/></g><g fill="#ddd"><circle cx="10" cy="90" r="4"/><circle cx="4" cy="85" r="3"/></g>' },
  beg: { f: '<g transform="translate(34 4)"><path d="M0 8h32q-2 12-16 12T0 8z" fill="#fff" stroke="#3a2a22" stroke-width="2"/><path d="M2 8q14 4 28 0" stroke="#90caf9" stroke-width="2.4" fill="none"/></g>' },
  dizzy: { f: '<ellipse cx="50" cy="24" rx="20" ry="5" fill="none" stroke="#ffc83d" stroke-width="1.6" stroke-dasharray="3 3"/><g fill="#ffc83d"><path d="M30 24l1.4 3l3 1.4l-3 1.4l-1.4 3l-1.4-3l-3-1.4l3-1.4z"/><path d="M66 20l1.4 3l3 1.4l-3 1.4l-1.4 3l-1.4-3l-3-1.4l3-1.4z"/><path d="M50 16l1.2 2.6l2.6 1.2l-2.6 1.2l-1.2 2.6l-1.2-2.6l-2.6-1.2l2.6-1.2z"/></g>' },
  chill: { f: '<g transform="translate(70 18)"><rect width="16" height="13" rx="2" fill="#ff8a65" stroke="#3a2a22" stroke-width="1.6"/><path d="M8 0v-8l6-4" stroke="#43a047" stroke-width="2" fill="none"/><circle cx="12" cy="-12" r="3" fill="#ffd54f"/></g><g fill="none" stroke="#333" stroke-width="2.4"><rect x="30" y="49" width="15" height="8" rx="3" fill="#222"/><rect x="55" y="49" width="15" height="8" rx="3" fill="#222"/><path d="M45 52h10"/></g>' },
  box: { f: '<path d="M14 72h72v24H14z" fill="#d7a86e" stroke="#3a2a22" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 72l-8-12h24l6 12M86 72l8-12H70l-6 12" fill="#e8c08a" stroke="#3a2a22" stroke-width="2.2" stroke-linejoin="round"/><path d="M40 82h20" stroke="#a87b45" stroke-width="2"/>' },
  yarn: { f: '<g transform="translate(66 74)"><circle r="10" fill="#ef5f8f" stroke="#a3153c" stroke-width="1.8"/><path d="M-8-5q8 4 16-2M-9 3q9 5 18-1M-4-9q2 10-2 17" stroke="#a3153c" stroke-width="1.2" fill="none"/></g><path d="M58 76q-10 6-26 2" stroke="#ef5f8f" stroke-width="1.6" fill="none"/>' },
  dots: { f: '<g fill="#333"><circle cx="72" cy="22" r="2.6"/><circle cx="80" cy="22" r="2.6"/><circle cx="88" cy="22" r="2.6"/></g>' },
  fur: { b: '<path d="M50 14l6 10l10-6l1 11l11-2l-4 10l10 4l-8 7l8 7l-10 4l3 10l-11-1l-2 11l-9-7l-5 10l-5-10l-9 7l-2-11l-11 1l3-10l-10-4l8-7l-8-7l10-4l-4-10l11 2l1-11l10 6z" fill="#ffcc80" stroke="#3a2a22" stroke-width="2" stroke-linejoin="round"/>' },
  pushcup: { f: '<path d="M68 70h30" stroke="#8d6e63" stroke-width="4" stroke-linecap="round"/><g transform="translate(84 74) rotate(35)"><path d="M0 0h10l-1.4 12H1.4z" fill="#fff" stroke="#3a2a22" stroke-width="1.6"/></g><g fill="#4fb3f6"><circle cx="86" cy="92" r="2"/><circle cx="92" cy="89" r="1.6"/></g>' },
  fish: { f: '<g transform="translate(36 70)"><path d="M0 6q10-10 22 0q-12 10-22 0z" fill="#80cbc4" stroke="#00695c" stroke-width="1.6"/><path d="M22 6l7-6v12z" fill="#80cbc4" stroke="#00695c" stroke-width="1.6" stroke-linejoin="round"/><circle cx="6" cy="5" r="1.4" fill="#333"/></g>' },
  laptop: { f: '<g transform="translate(30 70)"><path d="M4 0h32v18H4z" fill="#37474f"/><rect x="6.5" y="2.5" width="27" height="13" fill="#80deea"/><path d="M0 18h40l-4 5H4z" fill="#90a4ae" stroke="#3a2a22" stroke-width="1"/></g>' },
  claws: { f: '<g stroke="#e53935" stroke-width="2.6" stroke-linecap="round"><path d="M76 20l8 22M82 18l8 22M88 17l7 20"/></g>' },
  quack: { f: '<g stroke="#ff9800" stroke-width="2.8" stroke-linecap="round"><path d="M70 60l12-4M72 68h13M70 76l12 4"/></g>' },
  ring: { b: '<path d="M0 86q12-6 25 0t25 0t25 0t25 0v14H0z" fill="#81d4fa" opacity=".8"/>', f: '<ellipse cx="50" cy="80" rx="36" ry="10" fill="none" stroke="#e53935" stroke-width="9"/><ellipse cx="50" cy="80" rx="36" ry="10" fill="none" stroke="#fff" stroke-width="9" stroke-dasharray="14 14"/><path d="M4 92q11-5 23 0t23 0t23 0t23 0" stroke="#29b6f6" stroke-width="2.4" fill="none"/>' },
  umbrella: { f: '<path d="M14 26q36-30 72 0q-6-4-12 0q-6-4-12 0q-6-4-12 0q-6-4-12 0q-6-4-12 0q-6-4-12 0z" fill="#ab47bc" stroke="#4a148c" stroke-width="2" stroke-linejoin="round"/><path d="M50 22v46q0 6-6 6" stroke="#4a148c" stroke-width="2.6" fill="none" stroke-linecap="round"/><g stroke="#4fb3f6" stroke-width="2" stroke-linecap="round"><path d="M8 34l-3 7M92 34l-3 7M6 52l-3 7M94 52l-3 7M10 70l-3 7M92 70l-3 7"/></g>' },
  cold: { f: '<path d="M22 72q28 10 56 0v7q-28 10-56 0z" fill="#e53935" stroke="#3a2a22" stroke-width="2"/><path d="M66 78l4 12h6l-2-12" fill="#e53935" stroke="#3a2a22" stroke-width="1.8" stroke-linejoin="round"/><g stroke="#90caf9" stroke-width="1.8" stroke-linecap="round"><path d="M14 20v10M9 25h10M10.5 21.5l7 7M17.5 21.5l-7 7M86 34v8M82 38h8M83 35l6 6M89 35l-6 6"/></g><g stroke="#999" stroke-width="2" stroke-linecap="round"><path d="M10 54l-5-2M10 62l-6 1M90 54l5-2M90 62l6 1"/></g>' },
  water: { f: '<g transform="translate(66 50)"><path d="M0 8h18v14H0z" fill="#4db6ac" stroke="#00695c" stroke-width="1.8"/><path d="M18 11l12-7" stroke="#00695c" stroke-width="3" stroke-linecap="round"/><path d="M4 8q5-10 10 0" fill="none" stroke="#00695c" stroke-width="2"/></g><g fill="#4fb3f6"><circle cx="98" cy="62" r="1.6"/><circle cx="95" cy="68" r="1.6"/><circle cx="99" cy="73" r="1.6"/></g><g transform="translate(88 78)"><path d="M3 4v12" stroke="#43a047" stroke-width="2"/><circle cx="3" cy="3" r="4" fill="#ff8fab"/><circle cx="3" cy="3" r="1.6" fill="#ffd166"/></g>' },
  party: { f: '<path d="M38 32l12-28l12 28z" fill="#7e57c2" stroke="#3a2a22" stroke-width="2" stroke-linejoin="round"/><path d="M42 24h16M46 14h8" stroke="#ffd54f" stroke-width="2.4"/><circle cx="50" cy="4" r="3" fill="#ff7043"/><g fill="#ef5f8f"><rect x="12" y="20" width="4" height="4" transform="rotate(20 14 22)"/><rect x="84" y="28" width="4" height="4" transform="rotate(-20 86 30)"/></g><g fill="#4fb3f6"><rect x="20" y="40" width="4" height="4" transform="rotate(45 22 42)"/><rect x="78" y="12" width="4" height="4"/></g><g fill="#ffd54f"><circle cx="90" cy="46" r="2"/><circle cx="8" cy="34" r="2"/></g>' },
});
// caption styles: 'pill' (bottom), 'bubble' (speech bubble top-left), 'tag' (yellow sign bottom-right)
function caption(style, t) {
  if (!t) return '';
  const n = [...t].length; const fs = n > 11 ? (11.5 * 11 / n).toFixed(2) : 11.5; const w = Math.min(70, n * fs * 0.62 + 12);
  if (style === 'bubble') return `<g><path d="M2 4h${w}a6 6 0 016 6v10a6 6 0 01-6 6H22l-8 8l1-8H8a6 6 0 01-6-6V10a6 6 0 016-6z" fill="#fff" stroke="#3a2a22" stroke-width="2" stroke-linejoin="round"/><text x="${2 + (w + 6) / 2}" y="20" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="900" text-anchor="middle" fill="#222">${t}</text></g>`;
  if (style === 'tag') { const x = 98 - w; return `<g transform="rotate(-6 ${x + w / 2} 86)"><rect x="${x}" y="78" width="${w}" height="17" rx="3" fill="#ffeb3b" stroke="#3a2a22" stroke-width="2"/><text x="${x + w / 2}" y="90.5" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="900" text-anchor="middle" fill="#3a2a22">${t}</text></g>`; }
  const w2 = Math.min(96, n * fs * 0.62 + 14);
  return `<rect x="${50 - w2 / 2}" y="80" width="${w2}" height="17" rx="8.5" fill="#fff" stroke="#3a2a22" stroke-width="2"/><text x="50" y="92.5" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="900" text-anchor="middle" fill="#222">${t}</text>`;
}
// [face, arms, effects, tilt, feet, name, caption?]
const SETPOSES = {
  bun: { cap: 'pill', poses: [
    ['smile', 'wave', ['sparkle'], 0, 'stand', 'Chào buổi sáng', 'Chào buổi sáng'],
    ['xd', 'up', ['hot'], 0, 'stand', 'Nóng hổi', 'Nóng hổi nè!'],
    ['scream', 'up', ['chop'], 0, 'run', 'Bị gắp', ''],
    ['cry', 'face', ['bite'], 0, 'sit', 'Ai cắn tui?', 'Ai cắn tui?'],
    ['tired', 'down', ['blanket', 'zzz'], 0, 'sit', 'Ngủ nướng', ''],
    ['happy', 'hug', ['bowl'], 0, 'sit', 'Ăn thôi', ''],
    ['love', 'hug', ['bigheart'], 0, 'stand', 'Thương nè', 'Thương nè'],
    ['derp', 'up', ['roll'], -35, 'run', 'Lăn lăn', ''],
    ['sad', 'up', ['beg'], 0, 'stand', 'Cho xin miếng', 'Cho xin miếng'],
    ['angry', 'hips', ['steam'], 0, 'stand', 'Giận', ''],
    ['wow', 'up', ['shock'], 0, 'stand', 'Hả?', 'Hả???'],
    ['smug', 'down', ['chill'], 6, 'sit', 'Chill', ''],
    ['shy', 'face', ['hearts'], 0, 'stand', 'Ngại', ''],
    ['cool', 'down', ['thumb'], 0, 'stand', 'Okela', 'Okela'],
    ['spiral', 'down', ['dizzy'], 8, 'sit', 'Chóng mặt', ''],
    ['wink', 'up', ['notes'], 10, 'run', 'Quẩy lên', 'Quẩy lên!'],
  ] },
  cat: { cap: 'bubble', poses: [
    ['smug', 'down', ['box'], 0, 'sit', 'Hộp của tui', ''],
    ['happy', 'up', ['yarn'], -8, 'run', 'Vờn len', ''],
    ['smug', 'down', ['dots'], 0, 'sit', 'Phán xét', 'Hừm…'],
    ['angry', 'up', ['claws'], 0, 'stand', 'Xù lông', 'Xù lông!'],
    ['derp', 'wave', ['pushcup'], 0, 'stand', 'Lỡ tay', 'Ý lộn tay'],
    ['love', 'hug', ['fish'], 0, 'sit', 'Cá nè', ''],
    ['tired', 'hug', ['laptop', 'zzz'], 0, 'sit', 'Ngủ trên laptop', ''],
    ['xd', 'up', ['sparkle'], 0, 'stand', 'Meo meo', 'Meo meo!'],
    ['sad', 'down', ['gloom'], 0, 'sit', 'Buồn', ''],
    ['wow', 'up', ['shock'], 0, 'stand', 'Giật mình', ''],
    ['smile', 'hug', ['coffee'], 0, 'stand', 'Cà phê không?', 'Cà phê hông?'],
    ['shy', 'face', ['hearts'], 0, 'stand', 'Mắc cỡ', ''],
    ['angry', 'hips', ['fire'], 0, 'stand', 'Bốc hỏa', 'Đừng chọc!'],
    ['wink', 'down', ['thumb'], 0, 'stand', 'Được đó', 'Được đó'],
    ['cry', 'face', ['tears'], 0, 'sit', 'Hu hu', 'Hu hu'],
    ['happy', 'up', ['notes'], 10, 'run', 'Nhảy', ''],
  ] },
  duck: { cap: 'tag', poses: [
    ['xd', 'up', ['quack'], 0, 'stand', 'Quạc', 'QUẠC!'],
    ['happy', 'run', ['speed'], -6, 'run', 'Lạch bạch', ''],
    ['smile', 'down', ['ring'], 0, 'stand', 'Đi bơi', ''],
    ['sad', 'hug', ['umbrella'], 0, 'stand', 'Mưa quá', 'Mưa quá'],
    ['tired', 'hug', ['cold'], 0, 'stand', 'Lạnh', ''],
    ['cool', 'hug', ['laptop'], 0, 'sit', 'Đang làm', 'Đang làm nè'],
    ['happy', 'hug', ['water'], 0, 'stand', 'Tưới hoa', ''],
    ['wink', 'up', ['party'], 0, 'stand', 'Sinh nhật', 'Sinh nhật vui!'],
    ['angry', 'hips', ['steam'], 0, 'stand', 'Bực', 'Bực nha'],
    ['tired', 'down', ['zzz'], 10, 'sit', 'Buồn ngủ', ''],
    ['love', 'hug', ['flower'], 0, 'stand', 'Tặng hoa', ''],
    ['derp', 'run', ['speed'], -10, 'run', 'Trễ rồi', 'Trễ rồi!'],
    ['wow', 'up', ['shock'], 0, 'stand', 'Hết hồn', ''],
    ['shy', 'face', ['hearts'], 0, 'stand', 'Hihi', 'Hihi'],
    ['smile', 'hug', ['gift'], 0, 'stand', 'Quà nè', ''],
    ['cool', 'wave', ['thumb'], 0, 'stand', 'Tuyệt', 'Tuyệt!'],
  ] },
};
function charSticker(ch, pose, capStyle) {
  const C = CHARS[ch]; const [f, arms, efs, tilt, feet, name, cap] = pose;
  const ef = (Array.isArray(efs) ? efs : [efs]).map((k) => EFX[k] || {});
  const [la, ra] = ARMS[arms] || ARMS.down;
  const legs = (FEET[feet] || FEET.stand).map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7.5" ry="4.5" fill="${ch === 'duck' ? '#ff9800' : C.fill}" stroke="${OUT}" stroke-width="2.4"/>`).join('');
  const beak = C.beak ? (OPEN.has(f)
    ? '<path d="M36 63q14-9 28 0q-14 4-28 0z" fill="#ff9800" stroke="' + OUT + '" stroke-width="2"/><path d="M38 66q12 3 24 0q-2 9-12 9t-12-9z" fill="#7a2e12" stroke="' + OUT + '" stroke-width="2"/><path d="M40 67q10 2 20 0q-1 6-10 6t-10-6z" fill="#ff7043"/>'
    : '<path d="M35 64q15-10 30 0q-15 11-30 0z" fill="#ff9800" stroke="' + OUT + '" stroke-width="2"/><path d="M37 64.4h26" stroke="#c66900" stroke-width="1.4"/>') : '';
  const body = `${C.back}${limb(la, C.fill)}${limb(ra, C.fill)}${legs}${C.head}${FACE[f]}${beak}`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><title>${name}</title><ellipse cx="50" cy="95" rx="26" ry="3.6" fill="#000" opacity=".1"/>${ef.map((e) => e.b || '').join('')}<g transform="rotate(${tilt} 50 70)">${body}</g>${ef.map((e) => e.f || '').join('')}${caption(capStyle, cap)}</svg>`;
}
for (const [k, title] of [['bun', 'Bánh Bao 🥟'], ['cat', 'Mèo Mập 🐱'], ['duck', 'Vịt Vàng 🐥']]) { const P = SETPOSES[k]; SETS.push({ k, name: title, char: k, noText: true, cap: P.cap, items: P.poses.map((p) => [p[0], '', p[5]]), poses: P.poses }); }
PICKER.push({ k: 'bun', name: 'Bánh Bao 🥟', list: all('bun') }, { k: 'cat', name: 'Mèo Mập 🐱', list: all('cat') }, { k: 'duck', name: 'Vịt Vàng 🐥', list: all('duck') });

// ================= v70: "Bựa" sets - big comic words (NOOOO, YESSS, PLEASE...) + a small blob with arms =================
// entry: [text, face, arms, shape, bg, fg, tilt, fx]   shape: burst | bubble | sign
const BUA_FX = {
  none: '',
  spark: '<g fill="#ffc83d" stroke="#c49000" stroke-width=".8"><path d="M8 62l2 5l5 2l-5 2l-2 5l-2-5l-5-2l5-2z"/><path d="M90 60l1.6 4l4 1.6l-4 1.6l-1.6 4l-1.6-4l-4-1.6l4-1.6z"/></g>',
  sweat: '<path d="M72 64q4 7 0 10q-4-3 0-10" fill="#4fb3f6"/><path d="M27 66q3 5 0 7q-3-2 0-7" fill="#4fb3f6"/>',
  shake: '<g stroke="#333" stroke-width="2.2" stroke-linecap="round"><path d="M6 66l7 2M5 75h8M6 84l7-2M94 66l-7 2M95 75h-8M94 84l-7-2"/></g>',
  hearts: '<g fill="#ef476f"><path transform="translate(8 64) scale(1.2)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/><path transform="translate(84 62)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/></g>',
  tears: '<path d="M42.5 79q-4 6-8 14M57.5 79q4 6 8 14" stroke="#4fb3f6" stroke-width="3" fill="none" stroke-linecap="round"/>',
  steam: '<g fill="#d0d0d0" stroke="#999" stroke-width="1"><circle cx="20" cy="66" r="4.5"/><circle cx="14" cy="60" r="3"/><circle cx="80" cy="66" r="4.5"/><circle cx="86" cy="60" r="3"/></g>',
  zzz: '<g fill="#6b7c8f" font-family="Arial" font-weight="900"><text x="72" y="72" font-size="11">Z</text><text x="81" y="65" font-size="8">z</text></g>',
  money: '<g transform="translate(76 66)"><rect width="18" height="11" rx="2" fill="#7bc47f" stroke="#2e7d32" stroke-width="1.4"/><text x="9" y="8.6" font-size="8" text-anchor="middle" font-family="Arial" font-weight="900" fill="#1b5e20">$</text></g>',
};
function buaShape(shape, bg) {
  const st = 'stroke="#222" stroke-width="2.4" stroke-linejoin="round"';
  if (shape === 'burst') {
    let d = ''; const N = 16;
    for (let i = 0; i < N * 2; i++) {
      const a = (Math.PI * i) / N - Math.PI / 2; const big = i % 2 === 0;
      const rx = big ? 48 : 37; const ry = big ? 30 : 22;
      d += `${i ? 'L' : 'M'}${(50 + rx * Math.cos(a)).toFixed(1)} ${(31 + ry * Math.sin(a)).toFixed(1)}`;
    }
    return `<path d="${d}Z" fill="${bg}" ${st}/>`;
  }
  if (shape === 'sign') {
    return `<path d="M30 52v14M70 52v14" stroke="#8b5a2b" stroke-width="3.4" stroke-linecap="round"/><rect x="5" y="6" width="90" height="46" rx="4" fill="${bg}" ${st}/><rect x="9" y="10" width="82" height="38" rx="2" fill="none" stroke="#222" stroke-width="1" opacity=".25"/>`;
  }
  return `<path d="M20 6h60q16 0 16 16v12q0 16-16 16H60l-8 10l-2-10H20q-16 0-16-16V22Q4 6 20 6z" fill="${bg}" ${st}/>`;
}
const BUA_ARMS = { up: ARMS.up, hips: ARMS.hips, face: ARMS.face, down: ARMS.down, wave: ARMS.wave, scratch: ARMS.scratch, hug: ARMS.hug,
  sign: ['M24 62q-4-6 6-10', 'M76 62q4-6-6-10'] };
function buaSticker(set, e) {
  const [text, face, arms, shape, bg, fg, tilt, fx] = e;
  const body = set.body || '#ffd166';
  const n = [...text].length;
  const fs = Math.min(27, (shape === 'sign' ? 80 : 78) / (n * 0.74)).toFixed(1);
  const a = BUA_ARMS[arms] || ARMS.down;
  const ch = `<g transform="translate(50 79) scale(.42) translate(-50 -60)">${a.map((d) => limb(d, body)).join('')}<path d="M18 60q0-34 32-34t32 34q0 26-32 26T18 60z" fill="${body}" stroke="${OUT}" stroke-width="3.2"/><ellipse cx="32" cy="64" rx="5" ry="3" fill="#ff8fa3" opacity=".6"/><ellipse cx="68" cy="64" rx="5" ry="3" fill="#ff8fa3" opacity=".6"/>${FACE[face] || FACE.smile}</g>`;
  const ty = shape === 'sign' ? 29 : 28;
  const txt = `<g transform="rotate(${tilt} 50 ${ty})"><text x="50" y="${ty}" dy=".36em" font-size="${fs}" font-family="Arial Black,Impact,Arial,sans-serif" font-weight="900" text-anchor="middle" fill="${fg}" stroke="#222" stroke-width="${(fs / 7).toFixed(2)}" stroke-linejoin="round" paint-order="stroke" letter-spacing=".3">${text}</text></g>`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><title>${text}</title><ellipse cx="50" cy="96" rx="18" ry="2.6" fill="#000" opacity=".1"/>${shape === 'sign' ? '' : ch}${buaShape(shape, bg)}${txt}${shape === 'sign' ? ch : ''}${BUA_FX[fx] || ''}</svg>`;
}
const Y = '#ffe14d', R = '#ff5a5a', G = '#5ee07a', B = '#5ab8ff', P = '#ff8fc8', W = '#fff', O = '#ffa94d', V = '#c9a7ff';
const BUA = [
  { k: 'buatay', name: 'Bựa Tây', body: '#ffd166', list: [
    ['NOOOO!', 'scream', 'face', 'burst', Y, R, -5, 'shake'],
    ['YESSS!', 'xd', 'up', 'burst', G, W, 4, 'spark'],
    ['PLEASE', 'shy', 'sign', 'sign', W, '#ef476f', -3, 'hearts'],
    ['OMG!!', 'wow', 'face', 'burst', V, Y, 3, 'shake'],
    ['WHY??', 'cry', 'up', 'bubble', B, W, -4, 'tears'],
    ['LOL', 'xd', 'hips', 'burst', Y, '#1a73e8', -6, 'spark'],
    ['NO WAY', 'angry', 'hips', 'bubble', R, W, 3, 'steam'],
    ['SORRY', 'sad', 'sign', 'sign', '#e3f2fd', '#1a73e8', 2, 'sweat'],
    ['THANKS!', 'love', 'wave', 'bubble', P, W, -3, 'hearts'],
    ['HELLO?', 'derp', 'scratch', 'bubble', W, '#ff7a00', 4, 'none'],
    ['WAIT!', 'wow', 'wave', 'burst', O, W, -4, 'shake'],
    ['STOP!', 'angry', 'up', 'sign', R, W, 0, 'steam'],
    ['DONE!', 'cool', 'hips', 'burst', G, '#145a2a', 5, 'spark'],
    ['BYE!', 'wink', 'wave', 'bubble', '#b8f1ff', '#0b6f8a', -5, 'none'],
    ['HUH?', 'spiral', 'scratch', 'bubble', W, '#7b1fa2', 6, 'none'],
    ['OK!!', 'happy', 'up', 'burst', B, W, -3, 'spark'],
  ] },
  { k: 'buata', name: 'Bựa Ta', body: '#ffb3c7', list: [
    ['HÔNG!!!', 'angry', 'hips', 'burst', Y, R, -5, 'steam'],
    ['DẠAA', 'shy', 'face', 'bubble', P, W, 3, 'hearts'],
    ['ỦA?!', 'derp', 'scratch', 'bubble', W, '#1a73e8', -4, 'none'],
    ['LẸ LÊN!', 'scream', 'up', 'burst', O, W, 4, 'shake'],
    ['CHỊU!', 'tired', 'down', 'bubble', '#e0e0e0', '#444', -3, 'sweat'],
    ['XIN ĐÓ', 'cry', 'sign', 'sign', W, '#ef476f', -2, 'tears'],
    ['ĐỈNH!', 'cool', 'up', 'burst', Y, '#d81b60', 5, 'spark'],
    ['THÔI XONG', 'spiral', 'face', 'bubble', '#cfd8dc', '#37474f', 3, 'sweat'],
    ['GÌ DỢ?', 'wow', 'scratch', 'bubble', B, W, -5, 'none'],
    ['QUÁ ĐÃ!', 'xd', 'up', 'burst', G, W, -4, 'spark'],
    ['VÔ LÝ!', 'angry', 'up', 'burst', R, Y, 4, 'shake'],
    ['CHỐT!', 'smug', 'hips', 'sign', Y, '#c62828', 3, 'money'],
    ['HEHE', 'wink', 'face', 'bubble', V, W, -3, 'none'],
    ['ĐÓI QUÁ', 'sad', 'hug', 'bubble', O, W, 2, 'sweat'],
    ['NGỦ ĐÂY', 'tired', 'hug', 'bubble', '#b3c7ff', '#283593', -4, 'zzz'],
    ['YÊU!!!', 'love', 'hug', 'burst', P, '#c2185b', 5, 'hearts'],
  ] },
  { k: 'buavp', name: 'Bựa Văn phòng', body: '#9ee6c4', list: [
    ['ASAP!!', 'scream', 'up', 'burst', R, Y, -5, 'shake'],
    ['PAID!', 'love', 'up', 'burst', G, W, 4, 'money'],
    ['SIGN IT!', 'smug', 'sign', 'sign', W, '#1a5fb4', -2, 'none'],
    ['CALL ME', 'wink', 'wave', 'bubble', B, W, 3, 'none'],
    ['BRB', 'smile', 'wave', 'bubble', W, '#ff7a00', -4, 'none'],
    ['MONDAY…', 'dead', 'down', 'bubble', '#cfd8dc', '#455a64', 3, 'sweat'],
    ['TGIF!!', 'xd', 'up', 'burst', Y, '#2e7d32', -4, 'spark'],
    ['APPROVED', 'cool', 'hips', 'sign', '#d6f5dc', '#2e7d32', -3, 'spark'],
    ['DENIED', 'angry', 'face', 'sign', '#ffd6d6', '#c62828', 4, 'steam'],
    ['NO $$$', 'cry', 'down', 'bubble', '#e0e0e0', '#c62828', -3, 'tears'],
    ['OMW!', 'derp', 'wave', 'burst', O, W, 5, 'shake'],
    ['HELP!!', 'scream', 'up', 'bubble', R, W, -5, 'sweat'],
    ['ON IT!', 'happy', 'hips', 'burst', B, W, 3, 'spark'],
    ['AEP!!!', 'spiral', 'face', 'burst', V, Y, -4, 'shake'],
  ] },
];
for (const b of BUA) {
  SETS.push({ k: b.k, name: b.name, body: b.body, noText: true, bua: b.list, items: b.list.map((x) => ['', '', x[0]]) });
  PICKER.push({ k: b.k, name: b.name, list: all(b.k) });
}
// ================= v71: "Thời tiết" - a round little office worker (shirt + tie) and the weather around him =================
// entry: [caption, face, skin, scene list, accessory list, arms]
const WX_SKIN = { n: '#ffd59e', hot: '#ffb08a', cold: '#d6ecff', wet: '#ffd59e' };
const WXB = {   // behind the body
  sun: '<g transform="translate(83 15)"><g stroke="#f9a825" stroke-width="2.4" stroke-linecap="round"><path d="M0-14v-4M0 14v4M-14 0h-4M14 0h4M-10-10l-3-3M10 10l3 3M-10 10l-3 3M10-10l3-3"/></g><circle r="9" fill="#ffd54f" stroke="#f9a825" stroke-width="2"/></g>',
  bigsun: '<g transform="translate(80 15)"><g stroke="#ff7043" stroke-width="3" stroke-linecap="round"><path d="M0-17v-5M0 17v5M-17 0h-5M17 0h5M-12-12l-4-4M12 12l4 4M-12 12l-4 4M12-12l4-4"/></g><circle r="12" fill="#ffb300" stroke="#ef6c00" stroke-width="2.2"/></g><g stroke="#ff8a65" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"><path d="M10 40q3-4 0-8t0-8M18 34q3-4 0-8t0-8"/></g>',
  cloud: '<path d="M10 22a8 8 0 010-16a11 11 0 0121-3a8 8 0 018 15z" fill="#eceff1" stroke="#90a4ae" stroke-width="1.8"/>',
  darkcloud: '<path d="M14 24a9 9 0 010-18a13 13 0 0125-3a9 9 0 019 17z" fill="#78909c" stroke="#455a64" stroke-width="1.8"/><path d="M58 22a8 8 0 010-16a11 11 0 0121-3a8 8 0 018 15z" fill="#90a4ae" stroke="#546e7a" stroke-width="1.8"/>',
  rain: '<g stroke="#42a5f5" stroke-width="2.4" stroke-linecap="round"><path d="M14 30l-3 7M26 30l-3 7M38 28l-3 7M66 28l-3 7M78 28l-3 7M90 30l-3 7M8 46l-3 7M92 46l-3 7M10 64l-3 7M93 64l-3 7"/></g>',
  snow: '<g stroke="#64b5f6" stroke-width="1.6" stroke-linecap="round"><path d="M12 12v8M8 16h8M9 13l6 6M15 13l-6 6M86 34v8M82 38h8M83 35l6 6M89 35l-6 6M90 8v6M87 11h6M8 50v6M5 53h6M92 62v6M89 65h6M30 6v6M27 9h6"/></g>',
  bolt: '<path d="M50 22l-7 12h6l-5 11l12-15h-7l5-8z" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.4" stroke-linejoin="round" transform="translate(-30 -6)"/><path d="M50 22l-7 12h6l-5 11l12-15h-7l5-8z" fill="#ffeb3b" stroke="#f57f17" stroke-width="1.4" stroke-linejoin="round" transform="translate(30 -8)"/>',
  rainbow: '<g fill="none" stroke-width="5"><path d="M4 80a46 46 0 0192 0" stroke="#ef5350"/><path d="M9 80a41 41 0 0182 0" stroke="#ffa726"/><path d="M14 80a36 36 0 0172 0" stroke="#ffee58"/><path d="M19 80a31 31 0 0162 0" stroke="#66bb6a"/><path d="M24 80a26 26 0 0152 0" stroke="#42a5f5"/></g>',
  wind: '<g stroke="#90a4ae" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M2 38h16q6 0 6-5t-5-4M4 50h22M2 62h14q6 0 6 5t-5 4"/></g><g fill="#fff" stroke="#9e9e9e" stroke-width="1"><rect x="80" y="20" width="10" height="13" transform="rotate(25 85 26)"/><rect x="86" y="44" width="9" height="11" transform="rotate(-20 90 50)"/></g>',
  moon: '<path d="M84 6a11 11 0 1 0 8 18a9 9 0 1 1-8-18z" fill="#fff59d" stroke="#f9a825" stroke-width="1.6"/><g fill="#ffe082"><path d="M14 10l1.4 3l3 1.4l-3 1.4l-1.4 3l-1.4-3l-3-1.4l3-1.4z"/><path d="M30 4l1 2l2 1l-2 1l-1 2l-1-2l-2-1l2-1z"/><path d="M72 30l1 2l2 1l-2 1l-1 2l-1-2l-2-1l2-1z"/></g>',
  leaves: '<g><path d="M10 30q8-6 14 2q-8 6-14-2z" fill="#81c784" stroke="#388e3c" stroke-width="1.2"/><path d="M80 20q8-6 14 2q-8 6-14-2z" fill="#ffb74d" stroke="#ef6c00" stroke-width="1.2"/><path d="M86 52q8-6 14 2q-8 6-14-2z" fill="#a5d6a7" stroke="#388e3c" stroke-width="1.2"/></g><g stroke="#b0bec5" stroke-width="2" fill="none" stroke-linecap="round"><path d="M4 46h12M6 56h9"/></g>',
};
const WXF = {   // in front of the body
  sweat: '<g fill="#4fb3f6"><path d="M24 34q4 7 0 10q-4-3 0-10"/><path d="M77 40q3 5 0 8q-3-2 0-8"/><path d="M70 22q3 5 0 8q-3-2 0-8"/></g>',
  drips: '<g fill="#4fb3f6"><path d="M30 30q3 5 0 8q-3-2 0-8"/><path d="M70 32q3 5 0 8q-3-2 0-8"/><path d="M50 12q3 5 0 8q-3-2 0-8"/></g><ellipse cx="50" cy="86" rx="24" ry="3.5" fill="#90caf9" opacity=".8"/>',
  shiver: '<g stroke="#5c6bc0" stroke-width="2.2" stroke-linecap="round"><path d="M14 44l5 2M12 54h6M14 64l5-2M86 44l-5 2M88 54h-6M86 64l-5-2"/></g>',
  fog: '<g fill="#fff" opacity=".78"><rect x="0" y="40" width="100" height="7" rx="3.5"/><rect x="8" y="56" width="84" height="6" rx="3"/><rect x="0" y="70" width="100" height="6" rx="3"/></g>',
  flood: '<path d="M0 70q8-5 16 0t17 0t17 0t17 0t17 0t16 0V84H0z" fill="#64b5f6" opacity=".85"/><path d="M0 70q8-5 16 0t17 0t17 0t17 0t17 0t16 0" stroke="#1e88e5" stroke-width="2" fill="none"/>',
  melt: '<path d="M34 76q2 9 6 7q3 5 6 0q4 6 8 1q4 5 7 0q3 4 6-3q3 2 4-6z" fill="#fff" stroke="#3a2a22" stroke-width="2" stroke-linejoin="round"/><ellipse cx="50" cy="86" rx="28" ry="3.5" fill="#ffccbc"/>',
  steam: '<g fill="#e0e0e0" stroke="#9e9e9e" stroke-width="1"><circle cx="18" cy="26" r="4"/><circle cx="12" cy="20" r="2.6"/></g>',
};
const WXA = {   // accessories on the body
  umbrella: '<path d="M60 12L70 58" stroke="#5d4037" stroke-width="2.6" stroke-linecap="round"/><path d="M70 58q1 5-3 5" stroke="#5d4037" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M26 16q34-30 68 0q-6-5-11 0q-6-5-11 0q-6-5-12 0q-6-5-11 0q-6-5-11 0q-6-5-12 0z" transform="rotate(10 60 12)" fill="#ef5350" stroke="#b71c1c" stroke-width="1.8" stroke-linejoin="round"/>',
  beanie: '<path d="M28 34q0-17 22-17t22 17z" fill="#e53935" stroke="#3a2a22" stroke-width="2"/><rect x="26" y="31" width="48" height="7" rx="3.5" fill="#fff" stroke="#3a2a22" stroke-width="1.8"/><circle cx="50" cy="15" r="4.5" fill="#fff" stroke="#3a2a22" stroke-width="1.8"/>',
  scarf: '<path d="M33 60q17 6 34 0l1 6q-18 6-36 0z" fill="#42a5f5" stroke="#3a2a22" stroke-width="1.8"/><path d="M58 64l3 14l6-1l-3-13z" fill="#42a5f5" stroke="#3a2a22" stroke-width="1.8"/><path d="M39 62l1 5M46 64v5M53 64v5" stroke="#fff" stroke-width="2"/>',
  sunhat: '<ellipse cx="50" cy="26" rx="30" ry="5" fill="#ffe082" stroke="#3a2a22" stroke-width="2"/><path d="M35 26q0-13 15-13t15 13z" fill="#ffe082" stroke="#3a2a22" stroke-width="2"/><path d="M35 23q15 3 30 0" stroke="#e53935" stroke-width="3" fill="none"/>',
  ring: '<g><ellipse cx="50" cy="72" rx="24" ry="7" fill="none" stroke="#ff5252" stroke-width="7"/><ellipse cx="50" cy="72" rx="24" ry="7" rx="30" ry="8" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="14 14"/></g>',
  fan: '<g transform="translate(24 76) rotate(-20)"><path d="M0 0l-12-14a16 16 0 0124 0z" fill="#ffcc80" stroke="#3a2a22" stroke-width="1.6"/><path d="M0 0v10" stroke="#3a2a22" stroke-width="2.4"/></g>',
  coffee: '<g transform="translate(66 52)"><path d="M3-4q2-4 0-8M9-4q2-4 0-8" stroke="#bbb" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect width="16" height="15" rx="3" fill="#fff" stroke="#6b4226" stroke-width="2"/><path d="M16 4q5 0 5 4t-5 4" fill="none" stroke="#6b4226" stroke-width="2"/></g>',
  blown: '<path d="M50 68l-2 4l14 6l2-4z" fill="#e53935" stroke="#7f0000" stroke-width="1.2"/>',
};
// ================= v72: chubby office people (men / women / groups) for "Thời tiết" + more "Cảm xúc" =================
// one person is drawn in a 100x100 box (ground at y 88) and can be moved / scaled for groups.
Object.assign(FACE, {
  kiss: '<path d="M34 52q5-5 9 0M57 52q5-5 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M48 62q5-2 5 2q-1 2-2 2q3 1 1 4q-3 2-5-1" fill="none" stroke="#333" stroke-width="2.6" stroke-linecap="round"/><path d="M66 62c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z" fill="#e63946"/>',
  starry: '<path d="M39 45l2.2 4.6l5 .7l-3.6 3.5l.9 5l-4.5-2.4l-4.5 2.4l.9-5l-3.6-3.5l5-.7z" fill="#ffc107" stroke="#333" stroke-width="1.4"/><path d="M61 45l2.2 4.6l5 .7l-3.6 3.5l.9 5l-4.5-2.4l-4.5 2.4l.9-5l-3.6-3.5l5-.7z" fill="#ffc107" stroke="#333" stroke-width="1.4"/><path d="M41 63q9 9 18 0z" fill="#7a2e12" stroke="#333" stroke-width="2.4" stroke-linejoin="round"/>',
  pout: '<circle cx="39" cy="52" r="3.5" fill="#333"/><circle cx="61" cy="52" r="3.5" fill="#333"/><path d="M33 45l9 3M67 45l-9 3" stroke="#333" stroke-width="2.6" stroke-linecap="round"/><path d="M45 67q5-5 10 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>',
  sleep: '<path d="M33 53q5 3 9 0M58 53q5 3 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="66" rx="3" ry="2.5" fill="#333"/><circle cx="58" cy="66" r="4" fill="#bfe6ff" stroke="#5aa9e6" stroke-width="1.2"/>',
  grin: '<path d="M34 53q5-6 9 0M57 53q5-6 9 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M38 60h24q-2 12-12 12t-12-12z" fill="#fff" stroke="#333" stroke-width="2.4" stroke-linejoin="round"/><path d="M38 60h24" stroke="#333" stroke-width="2.4"/>',
});
const SKIN = { n: '#ffd9a8', tan: '#e8b48a', hot: '#ffab8a', cold: '#d3e9ff' };
const SHIRT = { m: '#ffffff', f: '#ffc1d6', f2: '#cfe3ff', m2: '#d9f2d9' };
const PARM = {
  down: ['M37 67q-7 4-8 10', 'M63 67q7 4 8 10'], up: ['M37 66q-10-5-12-15', 'M63 66q10-5 12-15'],
  wave: ['M37 67q-7 4-8 10', 'M63 66q10-5 12-15'], hold: ['M37 67q-7 4-8 10', 'M63 67q7 0 6-7'],
  hug: ['M37 68q3 7 11 6', 'M63 68q-3 7-11 6'], cheeks: ['M37 66q-3-9 3-13', 'M63 66q3-9-3-13'],
  fist: ['M37 67q-7 4-8 10', 'M63 66q11-3 10-14'], point: ['M37 67q-7 4-8 10', 'M63 67q9-1 15-6'],
  throw: ['M37 67q-9 2-11 9', 'M63 66q12-6 9-19'], both: ['M37 67q-9 0-11-7', 'M63 67q9 0 11-7'],
  head: ['M37 64q-10-8-4-20', 'M63 64q10-8 4-20'],
};
const LEGS = { stand: ['M44 80v6', 'M56 80v6'], run: ['M44 80l-5 6', 'M56 80l6 4'], jump: ['M44 80q-4 3-2 6', 'M56 80q4 3 2 6'] };
const HAIRC = { m: '#3b2a20', f: '#5b3a28' };
const HAIR = {
  m: '<path d="M29 43q-2-23 21-23q23 0 21 22q-5-9-12-9q-4-4-9-1q-5-3-10 1q-7 0-11 10z" fill="#3b2a20"/>',
  fBack: '<path d="M28 47q-4-29 22-29t22 29v13q-5 4-9 0v-10H37v10q-4 4-9 0z" fill="#5b3a28"/>',
  f: '<path d="M29 42q2-21 21-21q19 0 21 21q-9-11-21-11q-6 0-10 3q-6 1-11 8z" fill="#5b3a28"/><circle cx="66" cy="27" r="4" fill="#ff6fa1" stroke="#3a2a22" stroke-width="1.2"/><circle cx="72" cy="30" r="3.4" fill="#ff6fa1" stroke="#3a2a22" stroke-width="1.2"/>',
  frizz: '<path d="M27 42l-6-9l8 1l-3-11l9 5l2-11l7 8l6-10l4 10l8-7l0 11l9-4l-4 10l8 1l-7 7z" fill="#555"/>',
};
const PACC = {
  beanie: '<path d="M29 39q0-19 21-19t21 19z" fill="#e53935" stroke="#3a2a22" stroke-width="2"/><rect x="27" y="35" width="46" height="7" rx="3.5" fill="#fff" stroke="#3a2a22" stroke-width="1.8"/><circle cx="50" cy="18" r="4.5" fill="#fff" stroke="#3a2a22" stroke-width="1.8"/>',
  scarf: '<path d="M35 62q15 6 30 0l1 6q-16 6-32 0z" fill="#42a5f5" stroke="#3a2a22" stroke-width="1.8"/><path d="M57 66l3 12l6-1l-3-12z" fill="#42a5f5" stroke="#3a2a22" stroke-width="1.8"/>',
  sunhat: '<ellipse cx="50" cy="28" rx="29" ry="5" fill="#ffe082" stroke="#3a2a22" stroke-width="2"/><path d="M36 28q0-13 14-13t14 13z" fill="#ffe082" stroke="#3a2a22" stroke-width="2"/><path d="M36 25q14 3 28 0" stroke="#e53935" stroke-width="3" fill="none"/>',
  umbrella: '<path d="M60 8L70 60" stroke="#5d4037" stroke-width="2.4" stroke-linecap="round"/><path d="M26 14q34-30 68 0q-6-5-11 0q-6-5-11 0q-6-5-12 0q-6-5-11 0q-6-5-11 0q-6-5-12 0z" transform="rotate(10 60 10)" fill="#ef5350" stroke="#b71c1c" stroke-width="1.8" stroke-linejoin="round"/>',
  ring: '<ellipse cx="50" cy="75" rx="22" ry="6" fill="none" stroke="#ff5252" stroke-width="6"/><ellipse cx="50" cy="75" rx="22" ry="6" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="12 12"/>',
  fan: '<g transform="translate(28 78) rotate(-25)"><path d="M0 0l-11-13a15 15 0 0122 0z" fill="#ffcc80" stroke="#3a2a22" stroke-width="1.5"/><path d="M0 0v9" stroke="#3a2a22" stroke-width="2.4"/></g>',
  mug: '<g transform="translate(43 69)"><path d="M3-3q2-4 0-8M9-3q2-4 0-8" stroke="#bbb" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect width="14" height="12" rx="2.5" fill="#fff" stroke="#6b4226" stroke-width="1.8"/><path d="M14 3q5 0 5 3.5t-5 3.5" fill="none" stroke="#6b4226" stroke-width="1.8"/></g>',
  icecream: '<path d="M65 56l5 14l5-14z" fill="#e0b070" stroke="#8b5a2b" stroke-width="1.4" stroke-linejoin="round"/><circle cx="70" cy="52" r="6" fill="#ff9ec4" stroke="#c2185b" stroke-width="1.4"/><path d="M66 56q0 5 2 5" stroke="#ff9ec4" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  paper: '<g transform="rotate(-8 50 14)"><rect x="22" y="8" width="56" height="12" rx="1" fill="#fafafa" stroke="#757575" stroke-width="1.6"/><path d="M26 12h20M26 16h14M52 12h22M52 16h18" stroke="#9e9e9e" stroke-width="1.4"/></g>',
  tissue: '<path d="M40 50q-6 2-5 8q5 4 10 0q2-6-5-8z" fill="#fff" stroke="#9e9e9e" stroke-width="1.4"/>',
  snowball: '<circle cx="76" cy="44" r="6" fill="#fff" stroke="#90a4ae" stroke-width="1.6"/>',
  bowl: '<g transform="translate(36 70)"><path d="M22-10l7 10M26-11l6 11" stroke="#6b4226" stroke-width="1.8"/><path d="M0 2h28q-2 12-14 12T0 2z" fill="#f4b183" stroke="#8b4a1c" stroke-width="1.8"/><path d="M5 2q2-6 4 0M12 2q2-7 4 0M19 2q2-6 4 0" stroke="#e8c26a" stroke-width="2" fill="none"/></g>',
  trophy: '<g transform="translate(68 30)"><path d="M3 3h-4q0 6 5 6M17 3h4q0 6-5 6" fill="none" stroke="#c49000" stroke-width="1.6"/><path d="M3 0h14v8q0 7-7 8q-7-1-7-8z" fill="#ffca28" stroke="#c49000" stroke-width="1.6"/><rect x="6" y="18" width="8" height="3" fill="#ffca28" stroke="#c49000" stroke-width="1.2"/></g>',
  thumb: '<g transform="translate(66 34)"><path d="M3 10h5v13H3zM8 11l5-9q4 0 3 6l-1 3h7q3 1 2 4l-3 7q-1 2-3 2H8z" fill="#ffd8a8" stroke="#b07a3a" stroke-width="1.6" stroke-linejoin="round"/></g>',
  heart: '<path d="M40 70c0-8 10-8 10 0c0-8 10-8 10 0c0 7-10 11-10 14c0-3-10-7-10-14z" fill="#ef476f" stroke="#a3153c" stroke-width="1.6"/>',
  kite: '<path d="M70 60Q82 40 84 22" stroke="#777" stroke-width="1.2" fill="none"/><path d="M84 4l9 10l-9 12l-9-12z" fill="#ffca28" stroke="#e65100" stroke-width="1.6"/><path d="M84 4v22M75 14h18" stroke="#e65100" stroke-width="1"/><path d="M84 26q-3 4 1 7q-4 3 0 6" stroke="#e65100" stroke-width="1.4" fill="none"/>',
  popper: '<g transform="translate(64 42)"><path d="M0 18l8-16l9 10z" fill="#ab47bc" stroke="#6a1b9a" stroke-width="1.4" stroke-linejoin="round"/></g>',
  phone: '<g transform="translate(64 50) rotate(15)"><rect width="10" height="17" rx="2" fill="#333"/><rect x="1.5" y="2.5" width="7" height="11" fill="#9fd3ff"/></g>',
  bow: '<path d="M50 62l-6-3v6zM50 62l6-3v6z" fill="#e53935" stroke="#7f0000" stroke-width="1"/>',
};
function person(o) {
  const g = o.g === 'f' ? 'f' : 'm';
  const sk = SKIN[o.skin] || SKIN.n; const sh = SHIRT[o.shirt || (g === 'f' ? 'f' : 'm')] || SHIRT.m;
  const acc = o.acc || []; const hatted = acc.includes('beanie') || acc.includes('sunhat');
  const arms = (PARM[o.arms] || PARM.down).map((d) => limb(d, sk)).join('');
  const legs = (LEGS[o.legs] || LEGS.stand).map((d) => `<path d="${d}" stroke="${OUT}" stroke-width="5.5" stroke-linecap="round" fill="none"/>`).join('');
  const hairBack = g === 'f' && !hatted && o.hair !== 'frizz' ? HAIR.fBack : '';
  const hairTop = hatted ? '' : o.hair === 'frizz' ? HAIR.frizz : g === 'f' ? HAIR.f : HAIR.m;
  const blow = o.hair === 'blown' ? ' transform="skewX(-18) translate(14 0)"' : '';
  const neck = g === 'f' ? PACC.bow : '<path d="M44 61l6 4l6-4" fill="none" stroke="#3a2a22" stroke-width="1.5" stroke-linejoin="round"/><path d="M50 64l-2.4 3l2.4 9l2.4-9z" fill="#e53935" stroke="#7f0000" stroke-width="1.1" stroke-linejoin="round"/>';
  const ch = o.skin === 'cold' ? '.25' : '.65';
  const body = `<g${blow}>${hairBack}</g>${legs}${arms}<ellipse cx="50" cy="73" rx="16" ry="11" fill="${sh}" stroke="${OUT}" stroke-width="2.2"/>${neck}
   <circle cx="50" cy="44" r="21" fill="${sk}" stroke="${OUT}" stroke-width="2.4"/><g${blow}>${hairTop}</g>
   <ellipse cx="36" cy="50" rx="4.3" ry="2.6" fill="#ff8fa3" opacity="${ch}"/><ellipse cx="64" cy="50" rx="4.3" ry="2.6" fill="#ff8fa3" opacity="${ch}"/>
   <g transform="translate(50 46) scale(.8) translate(-50 -57)">${FACE[o.face] || FACE.smile}</g>${acc.map((k) => PACC[k] || '').join('')}`;
  const s = o.s || 1; const x = o.x || 0; const y = o.y || 0; const r = o.rot || 0;
  return `<g transform="translate(${50 + x} ${88 + y}) scale(${s}) translate(-50 -88) rotate(${r} 50 70)">${body}</g>`;
}
const PFX = {   // more scenes (b = behind, f = in front)
  puddle: { f: '<ellipse cx="50" cy="88" rx="30" ry="4" fill="#64b5f6" opacity=".8"/><g fill="#64b5f6"><circle cx="20" cy="78" r="2.5"/><circle cx="14" cy="70" r="2"/><circle cx="80" cy="78" r="2.5"/><circle cx="87" cy="70" r="2"/><circle cx="26" cy="68" r="1.6"/><circle cx="74" cy="66" r="1.6"/></g>' },
  snowballs: { f: '<circle cx="50" cy="30" r="5" fill="#fff" stroke="#90a4ae" stroke-width="1.6"/><path d="M40 33h-8M41 28h-6" stroke="#b0bec5" stroke-width="1.6" stroke-linecap="round"/>' },
  snowman: { b: '<g transform="translate(80 54)"><circle cy="20" r="12" fill="#fff" stroke="#90a4ae" stroke-width="1.8"/><circle r="9" fill="#fff" stroke="#90a4ae" stroke-width="1.8"/><circle cx="-3" cy="-2" r="1.3" fill="#333"/><circle cx="3" cy="-2" r="1.3" fill="#333"/><path d="M0 1l7 2l-7 1z" fill="#ff7043"/><rect x="-7" y="-15" width="14" height="7" fill="#333"/><rect x="-10" y="-9" width="20" height="2.5" fill="#333"/></g>' },
  sunset: { b: '<rect x="0" y="12" width="100" height="62" rx="12" fill="#ffe0b2"/><circle cx="50" cy="58" r="26" fill="#ff8a65"/><rect x="0" y="58" width="100" height="16" fill="#7986cb"/><path d="M8 62h20M60 66h28M30 70h24" stroke="#c5cae9" stroke-width="2" stroke-linecap="round"/>' },
  hail: { b: '<g fill="#fff" stroke="#90a4ae" stroke-width="1.2"><circle cx="14" cy="18" r="3.4"/><circle cx="30" cy="8" r="3"/><circle cx="80" cy="12" r="3.4"/><circle cx="90" cy="34" r="3"/><circle cx="10" cy="44" r="3"/><circle cx="70" cy="4" r="2.6"/></g>', f: '<g fill="#ffab91" stroke="#3a2a22" stroke-width="1.2"><circle cx="42" cy="24" r="3"/><circle cx="57" cy="23" r="2.6"/></g><g stroke="#ffca28" stroke-width="1.6" stroke-linecap="round"><path d="M36 16l-3-3M64 15l3-3"/></g>' },
  leafpile: { b: '<g><path d="M10 26q8-6 14 2q-8 6-14-2z" fill="#ff8a65" stroke="#d84315" stroke-width="1.1"/><path d="M78 16q8-6 14 2q-8 6-14-2z" fill="#ffb74d" stroke="#ef6c00" stroke-width="1.1"/><path d="M84 44q8-6 14 2q-8 6-14-2z" fill="#e57373" stroke="#c62828" stroke-width="1.1"/><path d="M6 52q8-6 14 2q-8 6-14-2z" fill="#ffd54f" stroke="#f9a825" stroke-width="1.1"/></g>', f: '<path d="M14 88q4-10 12-8q4-8 12-4q6-6 12 0q8-5 12 2q8-3 12 6q6 0 8 4z" fill="#ff8a65" stroke="#bf360c" stroke-width="1.6"/><path d="M24 84l4-3M40 82l3-4M58 82l4-3M72 84l3-3" stroke="#ffd54f" stroke-width="2" stroke-linecap="round"/>' },
  deskfan: { b: '<g transform="translate(86 46)"><circle r="11" fill="#e3f2fd" stroke="#546e7a" stroke-width="2"/><path d="M0 0l-2-9h4zM0 0l8 4l-2 3zM0 0l-8 4l2 3z" fill="#90a4ae"/><path d="M0 11v20M-8 31h16" stroke="#546e7a" stroke-width="3" stroke-linecap="round"/></g><g stroke="#90caf9" stroke-width="2" stroke-linecap="round"><path d="M72 40h-8M72 48h-10M72 56h-8"/></g>' },
  tornado: { b: '<path d="M70 8h28q-2 8-8 10q2 8-6 12q2 8-6 12q0 6-4 8q-2-5 0-10q-6-4-2-10q-8-4-2-12q-6-4 0-10z" fill="#b0bec5" stroke="#607d8b" stroke-width="1.6"/><g stroke="#78909c" stroke-width="1.4" fill="none"><path d="M74 14h20M78 24h14M80 34h10"/></g>' },
  smoke: { f: '<g fill="#9e9e9e" opacity=".85"><circle cx="38" cy="12" r="4.5"/><circle cx="46" cy="7" r="3.5"/><circle cx="60" cy="10" r="4"/></g>' },
  sneeze: { f: '<g fill="#bfe6ff" stroke="#5aa9e6" stroke-width="1"><circle cx="20" cy="50" r="2.4"/><circle cx="14" cy="44" r="1.8"/><circle cx="12" cy="56" r="2"/><circle cx="18" cy="60" r="1.5"/></g><text x="8" y="28" font-size="10" font-weight="900" font-family="Arial" fill="#e53935" transform="rotate(-12 24 24)">HẮT XÌ!</text>' },
  sparkle: { f: '<g fill="#ffc83d"><path d="M14 22l2 5l5 2l-5 2l-2 5l-2-5l-5-2l5-2z"/><path d="M86 18l1.6 4l4 1.6l-4 1.6l-1.6 4l-1.6-4l-4-1.6l4-1.6z"/><path d="M90 52l1.2 3l3 1.2l-3 1.2l-1.2 3l-1.2-3l-3-1.2l3-1.2z"/></g>' },
  hearts: { f: '<g fill="#ef476f"><path transform="translate(10 18) scale(1.3)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/><path transform="translate(82 10) scale(1.6)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/><path transform="translate(86 44)" d="M0 0c0-3 4-3 4 0c0-3 4-3 4 0c0 3-4 5-4 6c0-1-4-3-4-6z"/></g>' },
  steamx: { f: '<g fill="#e0e0e0" stroke="#9e9e9e" stroke-width="1.1"><circle cx="20" cy="20" r="5"/><circle cx="13" cy="13" r="3.4"/><circle cx="80" cy="20" r="5"/><circle cx="87" cy="13" r="3.4"/></g><g transform="translate(64 22)" stroke="#e53935" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M0 4q4 0 4-4M8 0q0 4 4 4M12 8q-4 0-4 4M4 12q0-4-4-4"/></g>' },
  shock: { f: '<g stroke="#333" stroke-width="2.2" stroke-linecap="round"><path d="M14 34l6 3M12 44h7M14 54l6-3M86 34l-6 3M88 44h-7M86 54l-6-3"/></g><text x="74" y="16" font-size="16" font-weight="900" font-family="Arial" fill="#e53935">!!</text>' },
  zzz: { f: '<g fill="#6b7c8f" font-family="Arial" font-weight="900"><text x="72" y="24" font-size="14">Z</text><text x="83" y="15" font-size="10">z</text><text x="90" y="8" font-size="7">z</text></g>' },
  think: { f: '<text x="76" y="26" font-size="20" font-weight="900" font-family="Arial" fill="#1a73e8">?</text><text x="86" y="14" font-size="13" font-weight="900" font-family="Arial" fill="#1a73e8">?</text><g fill="#fff" stroke="#9e9e9e" stroke-width="1"><circle cx="72" cy="32" r="2"/><circle cx="76" cy="36" r="1.4"/></g>' },
  gloom: { b: '<g transform="translate(34 2)"><path d="M6 16a6 6 0 010-12a8 8 0 0115-2a6 6 0 015 14z" fill="#7e8a97" stroke="#4f5b66" stroke-width="1.4"/><path d="M9 20l-2 5M15 20l-2 5M21 20l-2 5" stroke="#4fb3f6" stroke-width="2" stroke-linecap="round"/></g>' },
  confetti: { f: '<g><rect x="12" y="14" width="4" height="7" fill="#e53935" transform="rotate(30 14 17)"/><rect x="26" y="6" width="4" height="7" fill="#1e88e5" transform="rotate(-20 28 9)"/><rect x="78" y="10" width="4" height="7" fill="#43a047" transform="rotate(15 80 13)"/><rect x="88" y="26" width="4" height="7" fill="#fdd835" transform="rotate(-35 90 29)"/><circle cx="20" cy="34" r="2" fill="#ab47bc"/><circle cx="84" cy="44" r="2" fill="#e53935"/><circle cx="70" cy="22" r="2" fill="#fdd835"/></g>' },
  tears: { f: '<path d="M38 50q-8 12-14 24M62 50q8 12 14 24" stroke="#4fb3f6" stroke-width="4.5" fill="none" stroke-linecap="round" opacity=".9"/><g fill="#4fb3f6"><circle cx="21" cy="78" r="2.4"/><circle cx="79" cy="78" r="2.4"/></g>' },
  sweat: { f: '<g fill="#4fb3f6"><path d="M24 34q4 7 0 10q-4-3 0-10"/><path d="M76 38q3 5 0 8q-3-2 0-8"/><path d="M70 20q3 5 0 8q-3-2 0-8"/></g>' },
  drips: { f: '<g fill="#4fb3f6"><path d="M30 30q3 5 0 8q-3-2 0-8"/><path d="M70 32q3 5 0 8q-3-2 0-8"/><path d="M50 14q3 5 0 8q-3-2 0-8"/></g><ellipse cx="50" cy="89" rx="24" ry="3.5" fill="#90caf9" opacity=".8"/>' },
  melt: { f: '<path d="M33 79q2 9 6 7q3 5 6 0q4 6 8 1q4 5 7 0q3 4 6-3q3 2 4-6z" fill="#ffc1d6" stroke="#3a2a22" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="50" cy="89" rx="26" ry="3.5" fill="#ffccbc"/>' },
  shiver: { f: '<g stroke="#5c6bc0" stroke-width="2.2" stroke-linecap="round"><path d="M14 40l5 2M12 50h6M14 60l5-2M86 40l-5 2M88 50h-6M86 60l-5-2"/></g>' },
  speed: { b: '<g stroke="#b0bec5" stroke-width="2.4" stroke-linecap="round"><path d="M4 50h12M2 60h14M6 70h10"/></g>' },
  bounce: { b: '<path d="M30 92q20-6 40 0" stroke="#b0bec5" stroke-width="2" fill="none" stroke-linecap="round"/>' },
};
for (const k of Object.keys(WXB)) PFX[k] ||= { b: WXB[k] };
for (const k of ['fog', 'flood']) PFX[k] = { f: WXF[k] };
// entry: { n: name (title + caption), cap: show caption, sc: [scenes], p: [person, ...] }
function pplSticker(e) {
  const sc = (e.sc || []).map((k) => PFX[k] || {});
  const t = e.n; let capH = '';
  if (e.cap !== false) {
    const n = [...t].length; const fs = n > 11 ? (11 * 11 / n).toFixed(2) : 11; const w = Math.min(92, n * fs * 0.62 + 14);
    capH = `<rect x="${50 - w / 2}" y="86" width="${w}" height="13" rx="6.5" fill="#fff" stroke="${OUT}" stroke-width="1.8"/><text x="50" y="96" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="800" text-anchor="middle" fill="#222">${t}</text>`;
  }
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><title>${t}</title><ellipse cx="50" cy="90" rx="${e.p.length > 1 ? 40 : 24}" ry="3" fill="#000" opacity=".08"/>${sc.map((x) => x.b || '').join('')}${e.p.map(person).join('')}${sc.map((x) => x.f || '').join('')}${capH}</svg>`;
}
const M = (face, arms, more = {}) => ({ g: 'm', face, arms, ...more });
const F = (face, arms, more = {}) => ({ g: 'f', face, arms, ...more });
// Thời tiết: the first 16 keep their place (old messages keep their sticker)
const WX = [
  { n: 'Nắng đẹp', sc: ['sun', 'sparkle'], p: [M('cool', 'up', { legs: 'jump' })] },
  { n: 'Nóng quá', sc: ['bigsun', 'sweat'], p: [F('tired', 'hold', { skin: 'hot', acc: ['fan'] })] },
  { n: 'Tan chảy', sc: ['bigsun', 'melt'], p: [F('dead', 'down', { skin: 'hot', y: 6, s: 0.92 })] },
  { n: 'Mưa rồi', sc: ['cloud', 'rain'], p: [F('smile', 'hold', { acc: ['umbrella'] })] },
  { n: 'Ướt hết', sc: ['darkcloud', 'rain', 'drips'], p: [M('cry', 'down')] },
  { n: 'Lạnh run', sc: ['snow', 'shiver'], p: [F('tired', 'hug', { skin: 'cold', acc: ['beanie', 'scarf'] })] },
  { n: 'Tuyết rơi', sc: ['snow'], p: [M('xd', 'up', { skin: 'cold', acc: ['beanie', 'scarf'], legs: 'jump' })] },
  { n: 'Gió bay', sc: ['wind'], p: [F('scream', 'up', { hair: 'blown', rot: 8 })] },
  { n: 'Bão tới!', sc: ['darkcloud', 'bolt', 'rain', 'shiver'], p: [M('scream', 'head', { x: -15, s: 0.86 }), F('scream', 'up', { x: 16, s: 0.86 })] },
  { n: 'Âm u', sc: ['darkcloud'], p: [M('sad', 'down')] },
  { n: 'Cầu vồng', sc: ['rainbow'], p: [F('happy', 'up', { x: -15, s: 0.86 }), M('xd', 'up', { x: 16, s: 0.86, legs: 'jump' })] },
  { n: 'Sương mù', sc: ['fog'], p: [M('derp', 'point')] },
  { n: 'Mát mẻ', sc: ['leaves'], p: [F('wink', 'hug', { acc: ['mug'] })] },
  { n: 'Ngập rồi', sc: ['darkcloud', 'rain', 'flood'], p: [M('wow', 'up', { acc: ['ring'] })] },
  { n: 'Đi biển', sc: ['sun'], p: [F('happy', 'wave', { acc: ['sunhat'] })] },
  { n: 'Ngủ ngon', sc: ['moon', 'zzz'], p: [M('sleep', 'hug')] },
  // v72: 14 more (some without words)
  { n: 'Lội nước', cap: false, sc: ['rain', 'puddle'], p: [M('xd', 'up', { legs: 'jump', y: -4 })] },
  { n: 'Ném tuyết', cap: false, sc: ['snow', 'snowballs'], p: [F('xd', 'throw', { x: -16, s: 0.84, acc: ['beanie'], skin: 'cold' }), M('wow', 'cheeks', { x: 18, s: 0.84, acc: ['scarf'], skin: 'cold', rot: 8 })] },
  { n: 'Người tuyết', sc: ['snow', 'snowman'], p: [F('happy', 'point', { x: -10, acc: ['beanie', 'scarf'], skin: 'cold' })] },
  { n: 'Kem nè', cap: false, sc: ['bigsun', 'sweat'], p: [F('love', 'hold', { acc: ['icecream'], skin: 'hot' })] },
  { n: 'Thả diều', sc: ['wind'], p: [M('happy', 'hold', { x: -8, acc: ['kite'], legs: 'run' })] },
  { n: 'Chạy mưa', cap: false, sc: ['rain', 'speed'], p: [M('scream', 'up', { acc: ['paper'], legs: 'run', rot: -6 })] },
  { n: 'Sét đánh!', sc: ['bolt', 'smoke'], p: [M('dead', 'down', { hair: 'frizz', skin: 'tan' })] },
  { n: 'Ấm áp', sc: ['snow'], p: [F('smile', 'hug', { acc: ['mug', 'scarf'] })] },
  { n: 'Hoàng hôn', cap: false, sc: ['sunset'], p: [F('love', 'hug', { x: -14, s: 0.86 }), M('smile', 'down', { x: 15, s: 0.86 })] },
  { n: 'Mưa đá', cap: false, sc: ['hail'], p: [M('angry', 'head')] },
  { n: 'Mùa thu', sc: ['leafpile'], p: [F('xd', 'up', { legs: 'jump', y: -3 })] },
  { n: 'Quạt mát', cap: false, sc: ['deskfan'], p: [M('love', 'down', { hair: 'blown', x: -10 })] },
  { n: 'Hắt xì!', cap: false, sc: ['sneeze'], p: [F('tired', 'cheeks', { acc: ['tissue', 'scarf'], skin: 'cold', x: 6 })] },
  { n: 'Lốc xoáy', cap: false, sc: ['tornado', 'wind'], p: [M('spiral', 'up', { rot: -14, x: -4, s: 0.92 })] },
];
SETS.push({ k: 'wx', name: 'Thời tiết', noText: true, ppl: WX, items: WX.map((x) => ['', '', x.n]) });
// Cảm xúc: 20 more with the office people (added at the END: old ones keep their number)
const FEEL2 = [
  { n: 'Cảm ơn nha', sc: ['hearts'], p: [F('love', 'hug', { acc: ['heart'] })] },
  { n: 'Xin lỗi mà', sc: ['sweat'], p: [M('sad', 'down', { rot: 14, y: 2 })] },
  { n: 'Yêu cả nhà', sc: ['hearts'], p: [F('happy', 'up', { x: -24, s: 0.72 }), M('love', 'up', { s: 0.78 }), F('xd', 'up', { x: 24, s: 0.72, shirt: 'f2' })] },
  { n: 'Cố lên!', sc: ['sparkle'], p: [F('grin', 'fist')] },
  { n: 'Vui quá', cap: false, sc: ['sparkle', 'bounce'], p: [M('xd', 'up', { legs: 'jump', y: -5 })] },
  { n: 'Buồn thiu', sc: ['gloom'], p: [F('sad', 'down')] },
  { n: 'Khóc ròng', cap: false, sc: ['tears'], p: [M('cry', 'down')] },
  { n: 'Giận á', sc: ['steamx'], p: [F('angry', 'hug')] },
  { n: 'Hết hồn', cap: false, sc: ['shock'], p: [M('scream', 'head')] },
  { n: 'Ngại ghê', cap: false, sc: ['hearts'], p: [F('shy', 'cheeks')] },
  { n: 'Ôm cái nè', cap: false, sc: ['hearts'], p: [F('love', 'hug', { x: -12, s: 0.86, rot: 10 }), M('happy', 'hug', { x: 12, s: 0.86, rot: -10 })] },
  { n: 'High five', sc: ['sparkle'], p: [M('xd', 'fist', { x: -15, s: 0.84 }), F('grin', 'up', { x: 16, s: 0.84 })] },
  { n: 'Chúc mừng!', sc: ['confetti'], p: [M('grin', 'hold', { acc: ['popper'] })] },
  { n: 'Ngủ gật', cap: false, sc: ['zzz'], p: [F('sleep', 'down', { rot: 12 })] },
  { n: 'Đói bụng', sc: [], p: [M('sad', 'hug', { acc: ['bowl'] })] },
  { n: 'Suy nghĩ…', cap: false, sc: ['think'], p: [F('derp', 'cheeks')] },
  { n: 'Tự hào', sc: ['sparkle'], p: [M('cool', 'fist', { acc: ['trophy'] })] },
  { n: 'OK luôn', sc: [], p: [F('wink', 'fist', { acc: ['thumb'] })] },
  { n: 'Hông chịu', cap: false, sc: [], p: [F('pout', 'hug')] },
  { n: 'Thương lắm', cap: false, sc: ['hearts'], p: [M('kiss', 'hug', { acc: ['heart'] })] },
];
{
  const fs = SETS.find((x) => x.k === 'feel'); const base = fs.items.length; fs.ext = {};
  FEEL2.forEach((e, j) => { fs.ext[base + j] = e; fs.items.push(['', '', e.n]); });
  const pk = PICKER.find((x) => x.k === 'feel'); pk.list.push(...FEEL2.map((_, j) => `feel:${base + j}`));
}
// v71: picker tabs - "Bựa Văn phòng" sits at the TOP of Lầy lội; "Bựa Tây" + "Bựa Ta" = one tab "Bựa"; new "Thời tiết"
{
  const lay = PICKER.find((x) => x.k === 'lay'); lay.list = [...all('buavp'), ...lay.list];
  const bt = PICKER.find((x) => x.k === 'buatay'); bt.name = 'Bựa'; bt.list = [...all('buatay'), ...all('buata')];
  for (const k of ['buata', 'buavp']) PICKER.splice(PICKER.findIndex((x) => x.k === k), 1);
  PICKER.splice(PICKER.indexOf(bt), 1); PICKER.splice(1, 0, bt, { k: 'wx', name: 'Thời tiết', list: all('wx') });
}
// v70: tab names without sample icons (all the same look)
for (const x of [...SETS, ...PICKER]) x.name = String(x.name).replace(/[\p{Extended_Pictographic}️‍]/gu, '').trim();

// v79: new sets (stickers2.js). Picker = Vịt Vàng + Mèo Mập first (kept), then the new ones. Every old set stays in SETS
// (hidden from the picker) so old messages still show their sticker.
for (const ns of NEW_SETS) SETS.push({ k: ns.k, name: ns.name, noText: true, s2: ns.items, items: ns.items.map((e) => ['', '', e.n || ns.name]) });
{
  const keep = ['duck', 'cat'].map((k) => PICKER.find((x) => x.k === k)).filter(Boolean);
  PICKER.splice(0, PICKER.length, ...keep, ...NEW_SETS.map((ns) => ({ k: ns.k, name: ns.name, list: ns.items.map((_, i) => `${ns.k}:${i}`) })));
}

export function stickerName(set, i) { const s = SETS.find((x) => x.k === set); return s?.items[i]?.[2] || 'Sticker'; }
export function sticker(set, i) {
  const s = SETS.find((x) => x.k === set); const it = s?.items[i];
  if (!it) return '<svg viewBox="0 0 100 100"><text x="50" y="55" text-anchor="middle" font-size="12">?</text></svg>';
  if (s.s2) return drawSticker(s.s2[i]);
  if (s.poses) return charSticker(s.k, s.poses[i], s.cap);
  if (s.bua) return buaSticker(s, s.bua[i]);
  if (s.ppl) return pplSticker(s.ppl[i]);
  if (s.ext && s.ext[i]) return pplSticker(s.ext[i]);
  const [f, p, t] = it;
  const body = s.char === 'bunny'
    ? `<path d="M31 37Q17 7 28 3.5Q39 5 39 33z" fill="#fff" stroke="#333" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 32Q24 11 29 9Q35 11 35.5 31z" fill="#ffc1d3"/>
 <path d="M46 32Q45 3 56 3.5Q66 8 56 36z" fill="#fff" stroke="#333" stroke-width="2.5" stroke-linejoin="round"/><path d="M49 29Q49 9 55 9Q60 12 54 31z" fill="#ffc1d3"/>
 <path d="M18 61q0-31 32-31t32 31q0 25-32 25T18 61z" fill="#fff" stroke="#333" stroke-width="2.5"/>
 <ellipse cx="32" cy="64" rx="6" ry="3.6" fill="#ff8fa3" opacity=".6"/><ellipse cx="68" cy="64" rx="6" ry="3.6" fill="#ff8fa3" opacity=".6"/><path d="M47.6 59.4h4.8l-2.4 2.8z" fill="#ff8fa3"/>`
    : `<path d="M18 60q0-34 32-34t32 34q0 26-32 26T18 60z" fill="${s.color}" stroke="#333" stroke-width="2.5"/>
 <ellipse cx="32" cy="64" rx="5" ry="3" fill="#ff8fa3" opacity=".55"/><ellipse cx="68" cy="64" rx="5" ry="3" fill="#ff8fa3" opacity=".55"/>`;
  const n = [...t].length; const fs = n > 13 ? (10.5 * 13 / n).toFixed(2) : 10.5; const w = Math.min(97, n * (fs * 0.61) + 12);
  const cap = s.noText ? '' : `<rect x="${50 - w / 2}" y="78" width="${w}" height="17" rx="8.5" fill="#fff" stroke="#333" stroke-width="2"/><text x="50" y="90.5" font-size="${fs}" font-family="Segoe UI,Arial" font-weight="800" text-anchor="middle" fill="#222">${t}</text>`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><ellipse cx="50" cy="93" rx="28" ry="4" fill="#000" opacity=".08"/>
 ${body}
 ${FACE[f]}${PROP[p]}
 ${cap}</svg>`;
}
