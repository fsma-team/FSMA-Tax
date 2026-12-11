// v86: Home buddy - every animal in the "mochi" style (body + head = one round piece, big low eyes, pink cheeks, tiny feet).
// Original art (SVG, frame 140x140, ground y=134). Parts: tail / legs / body / head / arms; an action poses the arms, puts things in the hands,
// adds things around and moves the parts (CSS block "v86 buddy" in app.css, every class under .bdx).
// Every time Home opens the buddy does a random thing (24 things).
// ===== PubClub v86 buddies — mockup engine (frame 140x140, ground y=134) =====
const K = '#2b2b2b';
const limbL = (sx, sy, hx, hy, w, c) => `<path d="M${sx} ${sy}L${hx} ${hy}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const handC = (hx, hy, w, c) => `<circle cx="${hx}" cy="${hy}" r="${(w * 0.62).toFixed(1)}" fill="${c}"/>`;
const dotEyes = (cx, cy, dx, r, hl = true) => `<g class="eyes"><g class="blink" style="transform-origin:${cx}px ${cy}px">
  <circle cx="${cx - dx}" cy="${cy}" r="${r}" fill="${K}"/><circle cx="${cx + dx}" cy="${cy}" r="${r}" fill="${K}"/>
  ${hl ? `<circle cx="${cx - dx + r * .35}" cy="${cy - r * .38}" r="${r * .32}" fill="#fff"/><circle cx="${cx + dx + r * .35}" cy="${cy - r * .38}" r="${r * .32}" fill="#fff"/>` : ''}</g></g>`;
const blush = (x1, x2, y, r = 4.6, c = '#ff9fb2') => `<ellipse cx="${x1}" cy="${y}" rx="${r}" ry="${r * .7}" fill="${c}" opacity=".65"/><ellipse cx="${x2}" cy="${y}" rx="${r}" ry="${r * .7}" fill="${c}" opacity=".65"/>`;

// custom arms: eagle wing / penguin flipper (drawn hanging down from shoulder)
function armSvg(B, side) {
  const [sx, sy] = B.sh[side], [hx, hy] = B.hand[side], m = side === 'R' ? 1 : -1;
  if (B.wing) return `<path d="M${sx} ${sy - 3}q${14 * m} 5 ${12 * m} 27l${-3 * m} -4l${-2 * m} 6l${-3 * m} -6l${-3 * m} 4q${-3 * m} -14 ${-1 * m} -27z" fill="#4a2f1b"/><path d="M${sx + 2 * m} ${sy + 2}q${7 * m} 6 ${6 * m} 18" stroke="#6e4a2e" stroke-width="1.4" fill="none"/>`;
  if (B.flipper) return `<path d="M${sx} ${sy - 4}q${13 * m} 8 ${9 * m} 26q${-6 * m} -4 ${-10 * m} -14z" fill="#2f3e57"/>`;
  return limbL(sx, sy, hx, hy, B.w, B.c);
}

// ---------------- props ----------------
const pr = {
  broom: `<path d="M-1-20L2 14" stroke="#a0673f" stroke-width="3.2" stroke-linecap="round"/><path d="M-6 13h15l5 15H-10z" fill="#f2c14e"/><path d="M-5 17l-2 10M0 17v11M5 17l1 11M9 17l3 10" stroke="#c9952a" stroke-width="1.1"/><rect x="-6" y="11.5" width="15" height="3" rx="1.5" fill="#c0392b"/>`,
  incense: `<path d="M-4-22L0 3M0-25V3M4-22L0 3" stroke="#a0522d" stroke-width="1.6" stroke-linecap="round"/><circle cx="-4" cy="-22" r="1.6" fill="#ff5a36"/><circle cx="0" cy="-25" r="1.6" fill="#ff5a36"/><circle cx="4" cy="-22" r="1.6" fill="#ff5a36"/>
    <g class="smoke"><path class="sk k1" d="M-4-25q-4-4 0-8q4-4 0-8" stroke="#b9c2cc" stroke-width="1.6" fill="none" stroke-linecap="round"/><path class="sk k2" d="M0-28q4-4 0-8q-4-4 0-8" stroke="#b9c2cc" stroke-width="1.6" fill="none" stroke-linecap="round"/><path class="sk k3" d="M4-25q-4-4 0-8q4-4 0-8" stroke="#b9c2cc" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`,
  spark: `<path class="tw" d="M0-7l1.8 5 5 1.8-5 1.8L0 7l-1.8-5.4-5-1.8 5-1.8z" fill="#ffd34d"/>`,
  martini: `<path d="M-8-14h16L0-3z" fill="#bfe6ff" stroke="#7fb3e0" stroke-width="1"/><path d="M-5-11h10L0-6z" fill="#ffb3c7"/><path d="M0-3v10M-5 7h10" stroke="#7fb3e0" stroke-width="1.6" stroke-linecap="round"/><circle cx="3" cy="-13" r="2.2" fill="#7cb342"/><path d="M3-13l5-6" stroke="#8d6e63" stroke-width="1"/>`,
  brochure: `<g transform="rotate(-8)"><rect x="-9" y="-14" width="18" height="22" rx="2" fill="#fff" stroke="#9ec3e6" stroke-width="1.2"/><rect x="-9" y="-14" width="18" height="7" rx="2" fill="#1b6a9c"/><text x="0" y="-8.6" font-size="5.6" font-weight="800" fill="#fff" text-anchor="middle">LIFE</text><path d="M0 5c-3-3-7-1-6 2l6 5 6-5c1-3-3-5-6-2z" fill="#ff5a7e" transform="translate(0 -6) scale(.7)"/></g>`,
  pen: `<g transform="rotate(35)"><rect x="-2" y="-16" width="4" height="18" rx="1.2" fill="#2f6fd6"/><path d="M-2 2h4l-2 5z" fill="#f2c94c"/><rect x="-2" y="-16" width="4" height="3.5" fill="#1b3f7a"/></g>`,
  boba: `<path d="M-8-10h16l-2.4 20a3 3 0 01-3 2.6h-5.2a3 3 0 01-3-2.6z" fill="#f3e3cf" stroke="#c9a77f" stroke-width="1.2"/><rect x="-9.5" y="-13" width="19" height="4" rx="2" fill="#e48aa6"/><path d="M2-13L-10-30" stroke="#e48aa6" stroke-width="3" stroke-linecap="round"/>
    <circle cx="-4" cy="6" r="2" fill="#3b2a20"/><circle cx="0" cy="8" r="2" fill="#3b2a20"/><circle cx="3.5" cy="5" r="2" fill="#3b2a20"/><circle cx="-1" cy="3" r="2" fill="#3b2a20"/>
    <g class="pearls"><circle class="pl p1" cx="0" cy="-15" r="1.4" fill="#3b2a20"/><circle class="pl p2" cx="0" cy="-15" r="1.4" fill="#3b2a20"/></g>`,
  cafe: `<path d="M-8-14h16l-2 24a3 3 0 01-3 2.6h-6a3 3 0 01-3-2.6z" fill="#fff" fill-opacity=".55" stroke="#9fb6c8" stroke-width="1.2"/><path d="M-7.2-4h14.4l-1.2 14a3 3 0 01-3 2.4h-6a3 3 0 01-3-2.4z" fill="#8b5a2b"/><path d="M-7.6-9h15.2l-.4 5h-14.4z" fill="#e8cfa8"/>
    <rect x="-5" y="-12" width="5" height="5" rx="1" fill="#e9f6ff" stroke="#b5d6ee" stroke-width=".8"/><rect x="1" y="-10" width="5" height="5" rx="1" fill="#e9f6ff" stroke="#b5d6ee" stroke-width=".8"/><path d="M3-14l4-14" stroke="#2e7d32" stroke-width="2.4" stroke-linecap="round"/>`,
  palm: `<g class="glow"><circle r="7" fill="#fff4b8" opacity=".75"/><path class="tw" d="M0-6l1.5 4.5 4.5 1.5-4.5 1.5L0 6l-1.5-4.5L-6 0l4.5-1.5z" fill="#ffc83d"/></g>`,
};
let UID = 0;
// head-level overlays
const H = {
  sun: (B) => { const { cx, cy, dx } = B.eye; return `<g class="shades"><rect x="${cx - dx - 8.5}" y="${cy - 5.5}" width="17" height="11" rx="5" fill="#1f1f1f"/><rect x="${cx + dx - 8.5}" y="${cy - 5.5}" width="17" height="11" rx="5" fill="#1f1f1f"/><path d="M${cx - dx + 8.5} ${cy - 2}H${cx + dx - 8.5}" stroke="#1f1f1f" stroke-width="2.4"/><path d="M${cx - dx - 5} ${cy - 2.5}l4-1.5M${cx + dx - 5} ${cy - 2.5}l4-1.5" stroke="#fff" stroke-width="1.6" opacity=".6" stroke-linecap="round"/></g>`; },
  round: (B) => { const { cx, cy, dx } = B.eye; const r = Math.max(5.5, B.eye.r + 3.2); return `<circle cx="${cx - dx}" cy="${cy}" r="${r}" stroke="#3b3b3b" stroke-width="1.6" fill="#fff" fill-opacity=".15"/><circle cx="${cx + dx}" cy="${cy}" r="${r}" stroke="#3b3b3b" stroke-width="1.6" fill="#fff" fill-opacity=".15"/><path d="M${cx - dx + r} ${cy}H${cx + dx - r}" stroke="#3b3b3b" stroke-width="1.6"/>`; },
  closed: (B, happy) => { const { cx, cy, dx, r } = B.eye; const w = Math.max(3.4, r); const d = happy ? `q${w} ${-w * 1.3} ${w * 2} 0` : `q${w} ${w * 1.1} ${w * 2} 0`; return `<path d="M${cx - dx - w} ${cy}${d}M${cx + dx - w} ${cy}${d}" stroke="${K}" stroke-width="2" fill="none" stroke-linecap="round"/>`; },
  phone: (B) => { const [x, y] = B.ear; return `<g transform="translate(${x} ${y}) rotate(18)"><rect x="-4.5" y="-10" width="9" height="19" rx="2.4" fill="#2b2b2b"/><rect x="-3.2" y="-7.6" width="6.4" height="12.6" rx="1" fill="#7fb3e0"/></g>`; },
  lids: (B) => { const { cx, cy, dx, r } = B.eye; const R = r + 1.6; return `<rect x="${cx - dx - R}" y="${cy - R - 1}" width="${2 * R}" height="${R + .8}" fill="${B.ec}"/><rect x="${cx + dx - R}" y="${cy - R - 1}" width="${2 * R}" height="${R + .8}" fill="${B.ec}"/><path d="M${cx - dx - R} ${cy}h${2 * R}M${cx + dx - R} ${cy}h${2 * R}" stroke="${K}" stroke-width="1.6" stroke-linecap="round"/>`; },
  sweat: (B) => { const [x, y] = B.ear; return `<path class="sweat" d="M${x - 46} ${y - 12}q-4 6 0 8q4-2 0-8z" fill="#7cc4f2"/>`; },
  wide: (B) => { const { cx, cy, dx, r } = B.eye; const R = r + 2; return `<circle cx="${cx - dx}" cy="${cy}" r="${R}" fill="#fff" stroke="${K}" stroke-width="1.3"/><circle cx="${cx + dx}" cy="${cy}" r="${R}" fill="#fff" stroke="${K}" stroke-width="1.3"/><circle class="jit" cx="${cx - dx}" cy="${cy}" r="1.6" fill="${K}"/><circle class="jit" cx="${cx + dx}" cy="${cy}" r="1.6" fill="${K}"/>`; },
  bubble: (B) => { const [x, y] = B.nose; return `<circle class="snot" cx="${x + 5}" cy="${y + 3}" r="4" fill="#cfeaff" stroke="#9ccbee" stroke-width=".8" opacity=".9"/>`; },
  starEyes: (B) => { const { cx, cy, dx } = B.eye; const s = (x) => `<path d="M${x} ${cy - 5}l1.6 3.4 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#ffc83d" stroke="#e0a100" stroke-width=".6"/>`; return s(cx - dx) + s(cx + dx); },
};
const notes = (x, y) => `<g class="flo"><text class="f f1" x="${x}" y="${y}" font-size="13" fill="#6a3fb5">♪</text><text class="f f2" x="${x - 92}" y="${y + 10}" font-size="12" fill="#1b6a9c">♫</text><text class="f f3" x="${x + 8}" y="${y - 12}" font-size="11" fill="#c2185b">♪</text></g>`;
const hearts = (x, y) => `<g class="flo"><path class="f f1" d="M${x} ${y}c-3-4-9-1-7 4l7 7 7-7c2-5-4-8-7-4z" fill="#ff5a7e"/><path class="f f2" d="M${x - 84} ${y + 14}c-2.4-3-7-1-5.6 3l5.6 5.6 5.6-5.6c1.4-4-3.2-6-5.6-3z" fill="#ff8fab"/><path class="f f3" d="M${x + 6} ${y - 14}c-2-2.5-6-1-5 2.5l5 5 5-5c1-3.5-3-5-5-2.5z" fill="#ff8fab"/></g>`;
const zzz = (x, y) => `<g class="flo"><text class="f f1" x="${x}" y="${y}" font-size="11" font-weight="800" fill="#5b8fc0">z</text><text class="f f2" x="${x + 7}" y="${y - 8}" font-size="14" font-weight="800" fill="#5b8fc0">z</text><text class="f f3" x="${x + 15}" y="${y - 17}" font-size="17" font-weight="800" fill="#5b8fc0">Z</text></g>`;
const bubbleTxt = (x, y, w, txt, cls = '', fill = '#fff', col = '#33424f', tail = 'l') => `<g class="${cls}"><rect x="${x}" y="${y}" width="${w}" height="15" rx="7.5" fill="${fill}" stroke="#bcd3ea" stroke-width="1"/><path d="M${tail === 'l' ? x + 10 : x + w - 10} ${y + 14.5}l${tail === 'l' ? 2 : -2} 6 ${tail === 'l' ? 5 : -5}-6" fill="${fill}" stroke="#bcd3ea" stroke-width="1"/><rect x="${tail === 'l' ? x + 9 : x + w - 16}" y="${y + 12}" width="7" height="3" fill="${fill}"/><text x="${x + w / 2}" y="${y + 10.6}" font-size="8.6" font-weight="700" fill="${col}" text-anchor="middle">${txt}</text></g>`;

// ---------------- actions ----------------
const ACTIONS = [
  { k: 'read', t: 'đang đọc hồ sơ', how: 'Cầm hồ sơ 2 tay, đeo kính tròn, đầu dò qua dò lại, lật trang.',
    R: { pose: 48 }, L: { pose: -48 }, head: (B) => H.round(B),
    front: (B) => { const [x, y] = B.belly; return `<g transform="translate(${x} ${y - 4})"><path d="M-21-11q10-5 21 0v22q-11-5-21 0z" fill="#fff" stroke="#9db7cf" stroke-width="1.2"/><path d="M21-11q-10-5-21 0v22q11-5 21 0z" fill="#fff" stroke="#9db7cf" stroke-width="1.2"/>
      <path d="M-17-5q7-3 14 0M-17 0q7-3 14 0M-17 5q7-3 11 0M4-5q7-3 13 0M4 0q7-3 13 0" stroke="#a9bfd3" stroke-width="1.3" fill="none"/>
      <path class="page" d="M0-11q10-5 21 0v22q-11-5-21 0z" fill="#eef5fc" stroke="#9db7cf" stroke-width="1.2"/><rect x="-21" y="-16" width="10" height="5" rx="1" fill="#f2c94c"/></g>
      <text class="qm" x="${x + 26}" y="${B.top + 4}" font-size="14" font-weight="800" fill="#1b6a9c">?</text>`; } },

  { k: 'shoo', t: 'đang đuổi 103 về nhà', how: 'Cầm chổi quét lia lịa, cục "103" mếu máo bị hất văng ra ngoài, bụi bay.',
    R: { pose: 12, prop: pr.broom }, L: { pose: -40 }, head: (B) => { const { cx, cy, dx } = B.eye; return `<path d="M${cx - dx - 6} ${cy - 9}l9 4M${cx + dx + 6} ${cy - 9}l-9 4" stroke="#3b2a1a" stroke-width="2.4" stroke-linecap="round"/>`; },
    front: () => `<g class="p103"><rect x="112" y="112" width="22" height="18" rx="6" fill="#cfd8e3" stroke="#8fa1b5" stroke-width="1"/><text x="123" y="121.5" font-size="7.6" font-weight="900" fill="#c62828" text-anchor="middle">103</text><path d="M118 126q5-3 10 0" stroke="#33424f" stroke-width="1.2" fill="none"/><circle cx="118.5" cy="123.5" r=".9"/><circle cx="127.5" cy="123.5" r=".9"/><path class="tear" d="M117 124.5q-1 2 0 3" stroke="#5aa9e6" stroke-width="1" fill="none"/></g>
      <g class="dust"><circle class="ds d1" cx="108" cy="131" r="3.4" fill="#d8cfc0"/><circle class="ds d2" cx="113" cy="128" r="2.6" fill="#e2dbcf"/><circle class="ds d3" cx="104" cy="127" r="2.2" fill="#e2dbcf"/></g>` },

  { k: 'ward', t: 'đang xua đuổi tà khí', how: 'Giơ 3 cây nhang phẩy phẩy, khói lượn, con ma tím mặt quạu bay mất.',
    R: { pose: -135, prop: pr.incense }, L: { pose: 30 }, head: (B) => H.closed(B, false),
    back: (B) => `<g class="ghost"><path d="M14 ${B.top + 30}q0-16 13-16t13 16v14l-4.4-4-4.3 4-4.3-4-4.3 4-4.3-4-3.4 4z" fill="#8e7cc3" opacity=".9"/><circle cx="23" cy="${B.top + 28}" r="1.8" fill="#2b2140"/><circle cx="31" cy="${B.top + 28}" r="1.8" fill="#2b2140"/><path d="M21 ${B.top + 24}l4 2M33 ${B.top + 24}l-4 2" stroke="#2b2140" stroke-width="1.3"/><path d="M23 ${B.top + 35}q4-3 8 0" stroke="#2b2140" stroke-width="1.3" fill="none"/></g>`,
    front: (B) => `<g class="salt"><circle class="sl s1" cx="40" cy="${B.belly[1] - 6}" r="1.4" fill="#fff" stroke="#c7d5e2" stroke-width=".6"/><circle class="sl s2" cx="34" cy="${B.belly[1] - 12}" r="1.2" fill="#fff" stroke="#c7d5e2" stroke-width=".6"/><circle class="sl s3" cx="44" cy="${B.belly[1] - 16}" r="1.2" fill="#fff" stroke="#c7d5e2" stroke-width=".6"/></g>` },

  { k: 'manifest', t: 'đang manifest khách 102 dễ tính thơm tho', how: 'Nhắm mắt, bay lơ lửng, 2 tay giơ lên phát sáng; thẻ "102 ✓" lấp lánh có hoa, tim bay.',
    R: { pose: -140, prop: pr.palm }, L: { pose: 140, prop: pr.palm }, head: (B) => H.closed(B, true), all: 'lev',
    back: (B) => `<circle class="aura" cx="70" cy="${(B.top + 134) / 2}" r="56" fill="#fff1b8"/>`,
    front: (B) => `<g class="c102"><rect x="100" y="${B.top - 6}" width="36" height="20" rx="5" fill="#fff" stroke="#e2a50b" stroke-width="1.4"/><text x="114" y="${B.top + 8}" font-size="10" font-weight="900" fill="#e2a50b" text-anchor="middle">102</text><path d="M124 ${B.top + 3}l2.5 3 5-6" stroke="#2e7d32" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g transform="translate(99 ${B.top - 6})"><circle r="3" fill="#ff8fb1"/><circle cx="-3.4" cy="1" r="2.4" fill="#ffb3c7"/><circle cx="3.4" cy="1" r="2.4" fill="#ffb3c7"/><circle cx="0" cy="-3.4" r="2.4" fill="#ffb3c7"/><circle r="1.6" fill="#ffd34d"/></g>
      <path class="smell" d="M106 ${B.top + 20}q-3 4 0 8t0 8M114 ${B.top + 20}q3 4 0 8t0 8M122 ${B.top + 20}q-3 4 0 8t0 8" stroke="#ff9fc0" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>` + hearts(28, B.top + 18) },

  { k: 'life', t: 'đang đi chơi với khách để bán Life', how: 'Kính râm, ly cocktail cụng "cheers", tay kia kẹp tờ LIFE; nhún nhảy theo nhạc.',
    R: { pose: -125, prop: pr.martini }, L: { pose: 25, prop: pr.brochure }, head: (B) => H.sun(B),
    front: (B) => notes(118, B.top + 6) + `<g class="clink"><path d="M${B.hand.R[0] + 14} ${B.top + 32}l4-3M${B.hand.R[0] + 15} ${B.top + 38}h5M${B.hand.R[0] + 13} ${B.top + 26}l2-5" stroke="#f2b01e" stroke-width="1.8" stroke-linecap="round"/></g>` },

  { k: 'gossip', t: 'đang 8 với agent về 103', how: 'Mắt liếc ngang, nghiêng đầu thì thầm; bong bóng "103 nhà kia…" rồi "trời ơi!!" thay phiên.',
    R: { pose: -60 }, L: { pose: 120 }, eyesShift: true,
    front: (B) => bubbleTxt(78, B.top - 16, 58, '103 nhà kia…', 'g1', '#fff', '#33424f', 'l') + bubbleTxt(2, B.top - 6, 48, 'trời ơi!!', 'g2', '#fff4d6', '#b45309', 'r') },

  { k: 'cca', t: 'đang gọi Covered California để nghe disclosure', how: 'Điện thoại kề tai, mắt díp lại, gục gục rồi giật mình; bong bóng chữ disclosure chạy hoài không hết.',
    R: { pose: -150 }, L: { pose: 0 }, head: (B) => H.lids(B) + H.phone(B),
    front: (B) => { const id = 'c' + (++UID); const y = Math.max(2, B.top - 18); return `<defs><clipPath id="${id}"><rect x="3" y="${y}" width="58" height="16" rx="8"/></clipPath></defs>
      <rect x="3" y="${y}" width="58" height="16" rx="8" fill="#fff" stroke="#bcd3ea"/><g clip-path="url(#${id})"><text class="scroll" x="8" y="${y + 11}" font-size="8" fill="#5b6b7b">…this call may be recorded… disclosure… press 1… disclosure… please hold…</text></g>` + zzz(104, B.top + 2); } },

  { k: 'anthem', t: 'đang gọi Anthem hỏi khi nào mới nhận được tiền', how: 'Điện thoại kề tai, dậm chân sốt ruột, đổ mồ hôi; đồng hồ quay vèo vèo, "$??" nhấp nháy.',
    R: { pose: -150 }, L: { pose: -20 }, head: (B) => H.phone(B) + H.sweat(B), legTap: true,
    front: (B) => `<g transform="translate(18 ${B.belly[1] - 6})"><circle r="10" fill="#fff" stroke="#8fa1b5" stroke-width="1.5"/><path d="M0 0v-6" stroke="#33424f" stroke-width="1.6" stroke-linecap="round"/><path class="clk" d="M0 0h7" stroke="#c62828" stroke-width="1.4" stroke-linecap="round"/><circle r="1.3" fill="#33424f"/><path d="M-6-12l-3-3M6-12l3-3" stroke="#8fa1b5" stroke-width="2" stroke-linecap="round"/></g>
      <text class="money" x="${B.ear[0] + 8}" y="${B.top + 2}" font-size="15" font-weight="900" fill="#2e7d32">$??</text>` },

  { k: 'newapp', t: 'đang điền hồ sơ mới với niềm tin vững vàng vào ngày mai tươi sáng', how: 'Viết lia lịa lên clipboard, mắt long lanh ngôi sao; phía sau mặt trời mọc, cầu vồng, tia nắng xoay.',
    R: { pose: 40, prop: pr.pen }, L: { pose: -45 }, head: (B) => H.starEyes(B),
    back: () => `<g class="sunrise"><path d="M6 128a64 64 0 01128 0" stroke="#ffd1dc" stroke-width="5" fill="none"/><path d="M12 128a58 58 0 01116 0" stroke="#ffe7a3" stroke-width="5" fill="none"/><path d="M18 128a52 52 0 01104 0" stroke="#c9f0d8" stroke-width="5" fill="none"/><path d="M24 128a46 46 0 0192 0" stroke="#cfe3ff" stroke-width="5" fill="none"/></g>
      <g transform="translate(22 26)"><g class="rays"><path d="M0-17v6M0 11v6M-17 0h6M11 0h6M-12-12l4 4M8 8l4 4M12-12l-4 4M-8 8l-4 4" stroke="#ffb300" stroke-width="2.4" stroke-linecap="round"/></g><circle r="8" fill="#ffc83d"/></g>`,
    front: (B) => { const [x, y] = B.belly; return `<g transform="translate(${x - 4} ${y - 2})"><rect x="-14" y="-15" width="28" height="32" rx="2.5" fill="#b9874f"/><rect x="-11" y="-11" width="22" height="25" rx="1" fill="#fff"/><rect x="-5" y="-17" width="10" height="5" rx="1.5" fill="#8e9aa6"/>
      <path class="ln l1" d="M-8-6h16" stroke="#4a86c0" stroke-width="1.5" stroke-linecap="round" pathLength="1"/><path class="ln l2" d="M-8-1h16" stroke="#4a86c0" stroke-width="1.5" stroke-linecap="round" pathLength="1"/><path class="ln l3" d="M-8 4h11" stroke="#4a86c0" stroke-width="1.5" stroke-linecap="round" pathLength="1"/><path class="ln l4" d="M-8 9h6" stroke="#2e7d32" stroke-width="1.5" stroke-linecap="round" pathLength="1"/></g>`; } },

  { k: 'boba', t: 'đang nhâm nhi Boba', how: 'Đưa ly lên miệng hút rột rột, trân châu chạy lên ống hút, mắt híp, má phồng, tim bay.',
    R: { pose: 135, prop: pr.boba }, L: { pose: -25 }, head: (B) => H.closed(B, true), cheeks: true,
    front: (B) => hearts(118, B.top + 10) },

  { k: 'renew', t: 'đang renew cho khách một cách chậm chạp nhưng vui vẻ', how: 'Đi bộ chậm rì tại chỗ, cười híp mắt; con ốc cõng tờ RENEW bò từ từ; thanh tiến độ nhích từng chút.',
    R: { pose: -20 }, L: { pose: 20 }, head: (B) => H.closed(B, true), walk: true,
    front: (B) => `<g transform="translate(4 4)"><rect width="44" height="8" rx="4" fill="#e7eef5"/><rect class="prog" width="44" height="8" rx="4" fill="#7cc06a"/><text x="22" y="17" font-size="6.6" fill="#5b6b7b" text-anchor="middle" font-weight="700">renew…</text></g>
      <g class="snail"><path d="M-2 134h22q2-6-4-6h-12q-6 0-6 6z" fill="#cfe6a8"/><circle cx="8" cy="125" r="6.5" fill="#e3a868" stroke="#b97a45" stroke-width="1.2"/><path d="M8 125m-3 0a3 3 0 106 0" stroke="#b97a45" stroke-width="1" fill="none"/><path d="M17 128l3-6M19 129l4-4" stroke="#8fae5a" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M8 118v-10" stroke="#8d6e63" stroke-width="1.2"/><rect x="8" y="106" width="18" height="7" rx="1" fill="#fff" stroke="#7cc06a"/><text x="17" y="111.4" font-size="4.6" font-weight="900" fill="#2e7d32" text-anchor="middle">RENEW</text></g>` + notes(118, B.top + 8) },

  // ----- đề xuất thêm -----
  { k: 'coffee', t: 'đang nạp cà phê sữa đá để chiến mùa OEP', how: 'Cầm ly cà phê sữa đá, mắt mở thao láo, người run bần bật, tia sét nổ lách tách.', isNew: true,
    R: { pose: -135, prop: pr.cafe }, L: { pose: -15 }, head: (B) => H.wide(B), all: 'jit',
    front: (B) => `<g class="zap"><path class="zp z1" d="M20 ${B.top + 10}l-6 10h6l-4 10 10-13h-6l4-7z" fill="#ffd400" stroke="#e0a100" stroke-width=".8"/><path class="zp z2" d="M124 ${B.top + 24}l-5 8h5l-3 8 8-10h-5l3-6z" fill="#ffd400" stroke="#e0a100" stroke-width=".8"/></g><text class="oep" x="4" y="${B.belly[1] + 8}" font-size="11" font-weight="900" fill="#c62828">OEP!</text>` },

  { k: 'win', t: 'đang ăn mừng khách vừa approve', how: 'Nhảy cẫng, 2 tay giơ cao vẫy vẫy, pháo giấy rơi, con dấu "APPROVED" đập xuống.', isNew: true,
    R: { pose: -145 }, L: { pose: 145 }, head: (B) => H.closed(B, true), all: 'jump', armWave: true,
    front: (B) => `<g class="conf">${[[18, '#ff5a7e'], [34, '#ffc83d'], [52, '#4a86c0'], [88, '#7cc06a'], [106, '#b07ee8'], [122, '#ff8f3d']].map(([x, c], i) => `<rect class="cf cf${i}" x="${x}" y="0" width="4" height="6" rx="1" fill="${c}"/>`).join('')}</g>
      <g class="stamp"><g transform="translate(112 ${B.belly[1] + 2}) rotate(-14)"><rect x="-24" y="-8" width="48" height="16" rx="3" fill="#fff" fill-opacity=".85" stroke="#2e7d32" stroke-width="1.8"/><text y="4" font-size="9" font-weight="900" fill="#2e7d32" text-anchor="middle">APPROVED</text></g></g>` },

  { k: 'nap', t: 'đang chợp mắt 5 phút (đã 2 tiếng)', how: 'Đứng ngủ gật, đầu gục xuống, bong bóng mũi phồng xẹp, chữ Z bay.', isNew: true,
    R: { pose: 10 }, L: { pose: -10 }, head: (B) => H.closed(B, false) + H.bubble(B), all: 'breath', headDroop: true,
    front: (B) => zzz(104, B.top + 4) },
];

const HIDE_EYES = new Set(['ward', 'manifest', 'newapp', 'boba', 'renew', 'coffee', 'win', 'nap']);
function buildBuddy(B, A, opts = {}) {
  const pose = (s) => (A && A[s] ? A[s].pose : 0);
  const prop = (s) => (A && A[s] && A[s].prop) || '';
  const arm = (s) => { const [sx, sy] = B.sh[s], [hx, hy] = B.hand[s], p = pose(s);
    const custom = B.wing || B.flipper;
    return `<g class="arm${s}" style="transform-origin:${sx}px ${sy}px;transform:rotate(${p}deg)"><g class="arm${s}a" style="transform-origin:${sx}px ${sy}px">${armSvg(B, s)}${prop(s) ? `<g transform="translate(${hx} ${hy}) rotate(${-p})">${prop(s)}</g>` : ''}${custom ? '' : handC(hx, hy, B.w, B.handC || B.c)}</g></g>`; };
  const cls = ['bdx', 'b-' + B.k, A ? 'act-' + A.k : 'idle'];
  if (A && HIDE_EYES.has(A.k)) cls.push('noeyes');
  if (A && A.eyesShift) cls.push('side');
  if (A && A.all) cls.push('all-' + A.all);
  const [nx, ny] = B.neck;
  const cheeks = A && A.cheeks ? `<g class="puff">${blush(B.eye.cx - B.eye.dx - 6, B.eye.cx + B.eye.dx + 6, B.mouth[1] - 4, 5.6, '#ffb3c7')}</g>` : '';
  return `<svg class="${cls.join(' ')}" viewBox="0 0 140 140" style="--gx:70px;--gy:134px">
    ${A && A.back ? `<g class="back">${A.back(B)}</g>` : ''}
    <g class="per"><g class="all" style="transform-origin:70px 134px">
      <g class="tail" style="transform-origin:${B.tailBase[0]}px ${B.tailBase[1]}px">${B.tail}</g>
      <g class="legL" style="transform-origin:${B.k === 'monkey' ? '64px 96px' : '59px 122px'}">${B.legL}</g>
      <g class="legR" style="transform-origin:${B.k === 'monkey' ? '76px 96px' : '81px 122px'}">${B.legR}</g>
      <g class="bod">${B.bod}</g>
      <g class="hd" style="transform-origin:${nx}px ${ny}px">${B.head}${cheeks}${A && A.head ? `<g class="hp">${A.head(B)}</g>` : ''}</g>
      ${arm('L')}${arm('R')}
      ${B.k === 'dog' && (!A || opts.gau) ? `<g class="gau"><text x="104" y="${B.top + 4}" font-size="11" font-weight="900" fill="#c2410c">gâu!</text></g>` : ''}
    </g></g>
    ${A && A.front ? `<g class="front">${A.front(B)}</g>` : ''}
  </svg>`;
}

// ===== v86b: 3 kiểu heo mới (kawaii) =====
const PC = { base: '#ffc2cf', dark: '#f48fa8', belly: '#ffe4eb', snout: '#ff9db5', nos: '#c9587a', blush: '#ff7f9f' };
const pigEyes = (cx, cy, dx, rx = 4.3, ry = 5.2) => `<g class="eyes"><g class="blink" style="transform-origin:${cx}px ${cy}px">
  <ellipse cx="${cx - dx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3a2a2e"/><ellipse cx="${cx + dx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3a2a2e"/>
  <circle cx="${cx - dx + 1.5}" cy="${cy - 2}" r="1.9" fill="#fff"/><circle cx="${cx + dx + 1.5}" cy="${cy - 2}" r="1.9" fill="#fff"/>
  <circle cx="${cx - dx - 1.4}" cy="${cy + 2.3}" r=".9" fill="#fff"/><circle cx="${cx + dx - 1.4}" cy="${cy + 2.3}" r=".9" fill="#fff"/></g></g>`;
const snout = (x, y, rx = 10, ry = 7) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${PC.snout}"/><ellipse cx="${x}" cy="${y - ry * .45}" rx="${rx * .6}" ry="${ry * .3}" fill="#fff" opacity=".35"/>
  <ellipse cx="${x - rx * .38}" cy="${y + .5}" rx="1.8" ry="2.8" fill="${PC.nos}"/><ellipse cx="${x + rx * .38}" cy="${y + .5}" rx="1.8" ry="2.8" fill="${PC.nos}"/>`;
const wMouth = (x, y) => `<path d="M${x - 5} ${y}q2.5 2.8 5 0q2.5 2.8 5 0" stroke="#3a2a2e" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
const pBlush = (x1, x2, y) => `<ellipse cx="${x1}" cy="${y}" rx="6" ry="3.6" fill="${PC.blush}" opacity=".5"/><ellipse cx="${x2}" cy="${y}" rx="6" ry="3.6" fill="${PC.blush}" opacity=".5"/>
  <path d="M${x1 - 3} ${y - 1}l1.4-1.6M${x1} ${y - 1}l1.4-1.6M${x2 - 2} ${y - 1}l1.4-1.6M${x2 + 1} ${y - 1}l1.4-1.6" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
const curlTail = (x, y) => `<path d="M${x} ${y}q13-1 11-10q-2-6-7-2q-3 4 2 6" stroke="${PC.dark}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
const ear = (side, x, y) => { const m = side === 'L' ? 1 : -1;
  return `<g class="ear${side}" style="transform-origin:${x + 8 * m}px ${y}px"><path d="M${x} ${y}q${-7 * m}-19 ${6 * m}-23q${9 * m} 3 ${13 * m} 15z" fill="${PC.base}"/><path d="M${x + 3 * m} ${y - 4}q${-3 * m}-11 ${4 * m}-14q${5 * m} 2 ${7 * m} 9z" fill="${PC.dark}"/></g>`; };

const PIGS = [
  /* A — Mochi: thân + đầu là 1 cục tròn */
  { k: 'pig', v: 'A', n: 'Heo', tag: 'tròn như cục mochi, không cổ, chân tí hon', c: PC.base, ec: PC.base,
    eye: { cx: 70, cy: 80, dx: 15, r: 4.4 }, mouth: [70, 101], nose: [70, 91], ear: [107, 82], top: 44, belly: [70, 120], neck: [70, 112],
    sh: { R: [107, 100], L: [33, 100] }, hand: { R: [111, 108], L: [29, 108] }, w: 9.5, tailBase: [107, 114],
    tail: curlTail(107, 114),
    legL: `<ellipse cx="58" cy="132" rx="7.5" ry="3.8" fill="${PC.dark}"/>`, legR: `<ellipse cx="82" cy="132" rx="7.5" ry="3.8" fill="${PC.dark}"/>`,
    bod: `<ellipse cx="70" cy="94" rx="41" ry="38" fill="${PC.base}"/><ellipse cx="70" cy="116" rx="22" ry="13" fill="${PC.belly}"/><ellipse cx="56" cy="70" rx="10" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 56 70)"/>`,
    head: `${ear('L', 44, 64)}${ear('R', 96, 64)}<path d="M67 57q1-7 6-5" stroke="${PC.dark}" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${pigEyes(70, 80, 15)}${snout(70, 91)}${wMouth(70, 101)}${pBlush(46, 94, 92)}` },

];

// ===== v86c: cả dàn theo phong cách Mochi (thân + đầu 1 cục tròn, mắt to đặt thấp, má hồng, chân tí hon) =====
const mEyes = (cx, cy, dx, col = '#3a2a2e', rx = 4.3, ry = 5.2) => `<g class="eyes"><g class="blink" style="transform-origin:${cx}px ${cy}px">
  <ellipse cx="${cx - dx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${col}"/><ellipse cx="${cx + dx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${col}"/>
  <circle cx="${cx - dx + 1.5}" cy="${cy - 2}" r="1.9" fill="#fff"/><circle cx="${cx + dx + 1.5}" cy="${cy - 2}" r="1.9" fill="#fff"/>
  <circle cx="${cx - dx - 1.4}" cy="${cy + 2.3}" r=".9" fill="#fff"/><circle cx="${cx + dx - 1.4}" cy="${cy + 2.3}" r=".9" fill="#fff"/></g></g>`;
const mBlush = (x1, x2, y, c = '#ff7f9f') => `<ellipse cx="${x1}" cy="${y}" rx="6" ry="3.6" fill="${c}" opacity=".45"/><ellipse cx="${x2}" cy="${y}" rx="6" ry="3.6" fill="${c}" opacity=".45"/>
  <path d="M${x1 - 3} ${y - 1}l1.4-1.6M${x1} ${y - 1}l1.4-1.6M${x2 - 2} ${y - 1}l1.4-1.6M${x2 + 1} ${y - 1}l1.4-1.6" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
const shine = (x = 56, y = 70) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="5" fill="#fff" opacity=".3" transform="rotate(-25 ${x} ${y})"/>`;
const blob = (c, cy = 94, rx = 41, ry = 38) => `<ellipse cx="70" cy="${cy}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const feet = (c) => `<ellipse cx="58" cy="132" rx="7.5" ry="3.8" fill="${c}"/>`;
const feetR = (c) => `<ellipse cx="82" cy="132" rx="7.5" ry="3.8" fill="${c}"/>`;
const STD = { eye: { cx: 70, cy: 80, dx: 15, r: 4.4 }, mouth: [70, 101], nose: [70, 91], ear: [107, 82], top: 44, belly: [70, 120], neck: [70, 112],
  sh: { R: [107, 100], L: [33, 100] }, hand: { R: [111, 108], L: [29, 108] }, w: 9.5 };

const MOCHI = [
  PIGS[0],

  /* TRÂU mochi: ngầu — sừng to, mắt lim dim, mày rậm, khoen mũi vàng, khăn đỏ */
  { ...STD, k: 'buffalo', n: 'Trâu', tag: 'ngầu · lì · khăn đỏ', c: '#5b6573', ec: '#5b6573', tailBase: [108, 112],
    tail: `<path d="M108 112q13-2 12-17" stroke="#5b6573" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M120 97q-5-6 0-10q5 4 0 10z" fill="#2b3240"/>`,
    legL: feet('#2b3240'), legR: feetR('#2b3240'),
    bod: `${blob('#5b6573')}<ellipse cx="70" cy="118" rx="22" ry="12" fill="#717b89"/>${shine()}
      <path d="M44 112q26 12 52 0l-26 18z" fill="#d23a3a"/><circle cx="60" cy="117" r="1.4" fill="#fff"/><circle cx="72" cy="121" r="1.4" fill="#fff"/><circle cx="81" cy="116" r="1.4" fill="#fff"/>`,
    head: `<path d="M40 66q-28-4-30-30q11 15 33 18z" fill="#f1e7d1"/><path d="M10 36q3 8 9 12l3-5q-6-3-12-7z" fill="#a8977a"/>
      <path d="M100 66q28-4 30-30q-11 15-33 18z" fill="#f1e7d1"/><path d="M130 36q-3 8-9 12l-3-5q6-3 12-7z" fill="#a8977a"/>
      <ellipse cx="34" cy="76" rx="9" ry="4.6" fill="#5b6573" transform="rotate(-20 34 76)"/><ellipse cx="106" cy="76" rx="9" ry="4.6" fill="#5b6573" transform="rotate(20 106 76)"/>
      <path d="M58 58q4-8 8-1q4-8 8-1q4-7 7 1" stroke="#2b3240" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      ${mEyes(70, 80, 15)}<g class="eyes"><path d="M50 77.5h10M80 77.5h10" stroke="#5b6573" stroke-width="4.4"/></g>
      <path d="M48 71l13 3.5M92 71l-13 3.5" stroke="#1d2330" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="70" cy="95" rx="16" ry="9" fill="#b3a39b"/><ellipse cx="64" cy="94" rx="2" ry="2.8" fill="#4a3b36"/><ellipse cx="76" cy="94" rx="2" ry="2.8" fill="#4a3b36"/>
      <circle cx="70" cy="99" r="3.8" stroke="#f2b01e" stroke-width="2.1" fill="none"/>
      <path d="M62 103q7 2.5 12-1.5" stroke="#3b2f2b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <g class="steam"><circle class="sm1" cx="60" cy="100" r="3" fill="#e5e7eb"/><circle class="sm2" cx="80" cy="100" r="3" fill="#e5e7eb"/></g>` },

  /* ĐẠI BÀNG mochi: fashion — mũ lông trắng, mào pompadour + highlight, dây chuyền vàng */
  { ...STD, k: 'eagle', n: 'Đại bàng', tag: 'ngầu lòi · fashion · dây chuyền vàng', c: '#6b4528', ec: '#fbfaf6', nose: [70, 90], mouth: [70, 96], wing: true, tailBase: [70, 126],
    sh: { R: [106, 96], L: [34, 96] }, hand: { R: [112, 118], L: [28, 118] },
    tail: `<path d="M56 120L46 136 58 130 64 138 70 128 76 138 82 130 94 136 84 120z" fill="#4a2f1b"/>`,
    legL: `<path d="M60 128v4" stroke="#f2b01e" stroke-width="4" stroke-linecap="round"/><path d="M60 132l-5 2.5M60 132v3M60 132l5 2.5" stroke="#d99a0c" stroke-width="2.2" stroke-linecap="round"/>`,
    legR: `<path d="M80 128v4" stroke="#f2b01e" stroke-width="4" stroke-linecap="round"/><path d="M80 132l-5 2.5M80 132v3M80 132l5 2.5" stroke="#d99a0c" stroke-width="2.2" stroke-linecap="round"/>`,
    bod: `${blob('#6b4528')}<ellipse cx="70" cy="119" rx="20" ry="11" fill="#8a6040"/>
      <path d="M33 86q0-30 37-30t37 30q-8 10-14 6l-6 7-6-6-6 7-5-7-5 7-6-7-6 6-6-7q-6 4-14-6z" fill="#fbfaf6"/>
      <path d="M48 106q22 16 44 0" stroke="#f2c94c" stroke-width="2.8" fill="none" stroke-dasharray="3.4 1.6"/><path d="M70 114l2.6 4.2-2.6 4.2-2.6-4.2z" fill="#f2c94c" stroke="#c99a10" stroke-width=".8"/>`,
    head: `<g class="crest" style="transform-origin:62px 58px"><path d="M47 64q0-22 22-27q-4 6-2 10q9-11 25-9q-9 5-9 11q9-4 15 2q-12 1-17 10z" fill="#fbfaf6" stroke="#e3dccd" stroke-width="1"/><path d="M70 43q8-6 18-4q-8 3-10 8z" fill="#2bb5a6"/></g>
      ${mEyes(70, 78, 14)}
      <path d="M49 69l14 4.5M91 69l-14 4.5" stroke="#3b2a1a" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M62 84q8-6 16 0q2 8-6 13q1-5-2-7q-4-3-8-6z" fill="#f2b01e"/><path d="M70 90q3 3.5 0 7" stroke="#c98a0a" stroke-width="1.3" fill="none"/>
      ${mBlush(46, 94, 88, '#ffa07a')}` },

  /* MÈO mochi: lanh chanh, cute — tai nhọn, sọc, nơ hồng, đuôi dựng */
  { ...STD, k: 'cat', n: 'Mèo', tag: 'lanh chanh · cute · nơ hồng', c: '#f6a95b', ec: '#f6a95b', tailBase: [104, 118],
    tail: `<path d="M104 118q22-4 19-32q-1-9-7-7" stroke="#f6a95b" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M122 96q1-7-2-11" stroke="#e0883a" stroke-width="7" fill="none" stroke-linecap="round" opacity=".55"/>`,
    legL: `<ellipse cx="58" cy="132" rx="7.5" ry="3.8" fill="#fff1df"/>`, legR: `<ellipse cx="82" cy="132" rx="7.5" ry="3.8" fill="#fff1df"/>`,
    bod: `${blob('#f6a95b')}<ellipse cx="70" cy="117" rx="22" ry="13" fill="#fff1df"/>${shine()}
      <path d="M31 96h7M30 103h7M102 96h7M103 103h7" stroke="#e0883a" stroke-width="2.4" stroke-linecap="round"/>`,
    head: `<g class="earL" style="transform-origin:48px 62px"><path d="M38 70 40 38 62 58Z" fill="#f6a95b"/><path d="M43 62 44 46 55 57Z" fill="#ffb3c3"/></g>
      <g class="earR" style="transform-origin:92px 62px"><path d="M102 70 100 38 78 58Z" fill="#f6a95b"/><path d="M97 62 96 46 85 57Z" fill="#ffb3c3"/></g>
      <path d="M63 58v6M70 57v7M77 58v6" stroke="#e0883a" stroke-width="2.6" stroke-linecap="round"/>
      ${mEyes(70, 80, 15, '#2b2b2b', 5, 6)}
      <path d="M67 89.5h6l-3 3z" fill="#e2687a"/><path d="M64 94q3 3 6 0q3 3 6 0" stroke="#2b2b2b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M42 90l-11 1M42 94l-10 4M98 90l11 1M98 94l10 4" stroke="#b86a2a" stroke-width="1" stroke-linecap="round" opacity=".55"/>
      ${mBlush(46, 94, 92)}
      <g transform="translate(94 54) rotate(18)"><path d="M0 0l-9-5v10zM0 0l9-5v10z" fill="#ff6f9a"/><circle r="2.6" fill="#ff4f86"/></g>` },

  /* CORGI mochi: chân ngắn ngủn, mập, gâu gâu */
  { ...STD, k: 'dog', n: 'Chó Corgi', tag: 'chân ngắn ngủn · mập · gâu gâu', c: '#ec9a4e', ec: '#ec9a4e', top: 34, tailBase: [109, 108],
    tail: `<ellipse cx="112" cy="106" rx="8" ry="6.5" fill="#ec9a4e"/><ellipse cx="115" cy="105" rx="4" ry="3.5" fill="#fff7ec"/>`,
    legL: `<ellipse cx="56" cy="132" rx="8" ry="3.6" fill="#fff7ec"/>`, legR: `<ellipse cx="84" cy="132" rx="8" ry="3.6" fill="#fff7ec"/>`,
    bod: `${blob('#ec9a4e', 94, 43, 38)}<path d="M70 66q-8 10-20 16q-10 14 0 30q10 16 20 16t20-16q10-16 0-30q-12-6-20-16z" fill="#fff7ec"/>${shine(52, 72)}`,
    head: `<g class="earL" style="transform-origin:48px 62px"><path d="M38 70 32 30 62 56Z" fill="#ec9a4e"/><path d="M41 62 38 40 54 55Z" fill="#f8c9a0"/></g>
      <g class="earR" style="transform-origin:92px 62px"><path d="M102 70 108 30 78 56Z" fill="#ec9a4e"/><path d="M99 62 102 40 86 55Z" fill="#f8c9a0"/></g>
      ${mEyes(70, 80, 15)}
      <ellipse cx="70" cy="89" rx="5.2" ry="3.7" fill="#2b2b2b"/><circle cx="68.4" cy="88" r="1.1" fill="#fff"/>
      <path d="M62 93q4 4.5 8 0q4 4.5 8 0" stroke="#2b2b2b" stroke-width="1.6" fill="none" stroke-linecap="round"/><path class="tongue" d="M67 95h6v5a3 3 0 01-6 0z" fill="#f2738a"/>
      ${mBlush(46, 94, 92)}` },

  /* KHỈ mochi: hạt đậu cao ốm, tay chân dài, lanh lẹ */
  { k: 'monkey', n: 'Khỉ', tag: 'ốm cao · lanh lẹ · giỏi', c: '#a0673f', ec: '#f1d3ae', handC: '#f1d3ae',
    eye: { cx: 70, cy: 64, dx: 9, r: 3.8 }, mouth: [70, 80], nose: [70, 74], ear: [99, 62], top: 26, belly: [70, 100], neck: [70, 92],
    sh: { R: [94, 86], L: [46, 86] }, hand: { R: [104, 116], L: [36, 116] }, w: 5.5, tailBase: [86, 112],
    tail: `<path d="M86 112q30 6 34-22q2-15-11-12q-8 3-3 11" stroke="#a0673f" stroke-width="4.2" fill="none" stroke-linecap="round"/>`,
    legL: `<path d="M62 112L60 131" stroke="#a0673f" stroke-width="6.5" stroke-linecap="round"/><ellipse cx="57" cy="133" rx="6.5" ry="2.6" fill="#f1d3ae"/>`,
    legR: `<path d="M78 112L80 131" stroke="#a0673f" stroke-width="6.5" stroke-linecap="round"/><ellipse cx="83" cy="133" rx="6.5" ry="2.6" fill="#f1d3ae"/>`,
    bod: `<ellipse cx="70" cy="78" rx="28" ry="40" fill="#a0673f"/><ellipse cx="70" cy="102" rx="15" ry="13" fill="#f1d3ae"/>${shine(56, 52)}`,
    head: `<circle cx="41" cy="64" r="8" fill="#a0673f"/><circle cx="41" cy="64" r="4.4" fill="#f1d3ae"/><circle cx="99" cy="64" r="8" fill="#a0673f"/><circle cx="99" cy="64" r="4.4" fill="#f1d3ae"/>
      <path d="M62 40q4-8 8-1q3-7 7 0" stroke="#7a4626" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M70 54q-6-7-14-4q-8 4-6 14q2 9 10 13q4 6 10 6t10-6q8-4 10-13q2-10-6-14q-8-3-14 4z" fill="#f1d3ae"/>
      ${mEyes(70, 64, 9, '#3a2a2e', 3.6, 4.4)}
      <path d="M57 55l7 1.2M77 54.5l6-2.5" stroke="#5a3218" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="68" cy="74" r="1" fill="#2b2b2b"/><circle cx="72" cy="74" r="1" fill="#2b2b2b"/>
      <path d="M64 79q5 4 11-1" stroke="#2b2b2b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${mBlush(55, 85, 74, '#ff8f8f')}` },

  /* CÁNH CỤT mochi */
  { ...STD, k: 'penguin', n: 'Cánh cụt', tag: 'tròn vo · lạch bạch', c: '#2f3e57', ec: '#f7f7f2', flipper: true, tailBase: [70, 126],
    sh: { R: [107, 92], L: [33, 92] }, hand: { R: [113, 112], L: [27, 112] }, tail: '',
    legL: `<ellipse cx="58" cy="132" rx="9" ry="3.8" fill="#f39a2b"/>`, legR: `<ellipse cx="82" cy="132" rx="9" ry="3.8" fill="#f39a2b"/>`,
    bod: `${blob('#2f3e57')}<path d="M70 70q-10-8-20-4q-12 6-10 24q0 30 30 40q30-10 30-40q2-18-10-24q-10-4-20 4z" fill="#f7f7f2"/>${shine(54, 68)}`,
    head: `${mEyes(70, 82, 13)}<path d="M64 89h12l-6 6z" fill="#f39a2b"/>${mBlush(48, 92, 94)}` },
];
// arms for mochi pig = tiny nubs (already). Flipper/wing handled by armSvg.

// ===== v86d: đổi Mèo / Chó / Khỉ / Cánh cụt + thêm Bé Nấm; 10 việc mới =====
const lashes = (cx, cy, dx) => `<path d="M${cx - dx - 4} ${cy - 4}l-3-2.4M${cx - dx - 2} ${cy - 5.6}l-1.6-3M${cx + dx + 4} ${cy - 4}l3-2.4M${cx + dx + 2} ${cy - 5.6}l1.6-3" stroke="#3a2a2e" stroke-width="1.4" stroke-linecap="round"/>`;
const NEW = {
  /* MÈO sang chảnh: lông xù kem, bờm lông cổ, đuôi bông, vòng ngọc trai, mi cong */
  cat: { ...STD, k: 'cat', n: 'Mèo', tag: 'lông xù sang chảnh · vòng ngọc trai', c: '#f5ead9', ec: '#f5ead9', tailBase: [104, 116],
    tail: `<path d="M104 116q24-2 22-30q-1-12-9-10" stroke="#e8d6bd" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M104 116q24-2 22-30q-1-12-9-10" stroke="#f5ead9" stroke-width="8" fill="none" stroke-linecap="round"/>`,
    legL: `<ellipse cx="58" cy="132" rx="7.5" ry="3.8" fill="#fffaf2"/>`, legR: `<ellipse cx="82" cy="132" rx="7.5" ry="3.8" fill="#fffaf2"/>`,
    bod: `<path d="M70 56c14 0 24 4 30 10c6-1 8 4 6 8c6 3 6 9 3 12c5 4 4 10 0 13c4 5 1 11-4 12c2 6-3 10-8 9c-1 6-8 8-12 5c-4 4-11 4-15 0c-4 3-11 1-12-5c-5 1-10-3-8-9c-5-1-8-7-4-12c-4-3-5-9 0-13c-3-3-3-9 3-12c-2-4 0-9 6-8c6-6 16-10 30-10z" fill="#f5ead9"/>
      <path d="M44 100q6 8 13 3q5 8 13 3q8 5 13-3q7 5 13-3q-2 18-26 22q-24-4-26-22z" fill="#fffaf2"/>${shine()}
      <g fill="#fff" stroke="#e6dccb" stroke-width=".6">${[48, 55, 62.5, 70, 77.5, 85, 92].map((x, i) => `<circle cx="${x}" cy="${100 + Math.abs(i - 3) * -1.3 + 4}" r="2.6"/>`).join('')}</g>`,
    head: `<g class="earL" style="transform-origin:48px 62px"><path d="M40 68 43 42 60 58Z" fill="#e8d6bd"/><path d="M44 62 46 49 54 57Z" fill="#ffc4cf"/><path d="M45 52l3 4M47 50l2 4" stroke="#fff" stroke-width="1.2"/></g>
      <g class="earR" style="transform-origin:92px 62px"><path d="M100 68 97 42 80 58Z" fill="#e8d6bd"/><path d="M96 62 94 49 86 57Z" fill="#ffc4cf"/><path d="M95 52l-3 4M93 50l-2 4" stroke="#fff" stroke-width="1.2"/></g>
      <path d="M33 86l-6-2 5-2M32 92l-7 1 6 3M107 86l6-2-5-2M108 92l7 1-6 3" fill="#f5ead9" stroke="#e8d6bd" stroke-width="1"/>
      ${mEyes(70, 80, 15, '#3a2f4a', 5, 6)}${lashes(70, 80, 15)}
      <path d="M67 89.5h6l-3 3z" fill="#e88a9a"/><path d="M64 94q3 3 6 0q3 3 6 0" stroke="#3a2a2e" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <path d="M42 90l-11 1M42 94l-10 4M98 90l11 1M98 94l10 4" stroke="#c9b496" stroke-width="1" stroke-linecap="round"/>
      ${mBlush(46, 94, 92)}
      <g transform="translate(70 57)"><path d="M-9 0l2-8 4 5 3-7 3 7 4-5 2 8z" fill="#f2c94c" stroke="#d4a62a" stroke-width=".8"/><circle cy="-4" r="1.3" fill="#ff6f9a"/></g>` },

  /* CHÓ tai dài rớt xuống */
  dog: { ...STD, k: 'dog', n: 'Chó', tag: 'tai dài rủ xuống · chân ngắn · gâu gâu', c: '#ecc39a', ec: '#ecc39a', tailBase: [108, 108],
    tail: `<path d="M108 108q14-4 14-18" stroke="#ecc39a" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    legL: `<ellipse cx="56" cy="132" rx="8" ry="3.8" fill="#c88d5a"/>`, legR: `<ellipse cx="84" cy="132" rx="8" ry="3.8" fill="#c88d5a"/>`,
    bod: `${blob('#ecc39a')}<ellipse cx="70" cy="116" rx="22" ry="14" fill="#fbecd9"/>${shine()}
      <ellipse cx="88" cy="70" rx="9" ry="7" fill="#d9a674" opacity=".6"/>`,
    head: `<g class="earL" style="transform-origin:38px 64px"><path d="M40 60q-14 2-14 26q0 22 8 26q8 2 10-12q2-18-4-40z" fill="#a86b3c"/></g>
      <g class="earR" style="transform-origin:102px 64px"><path d="M100 60q14 2 14 26q0 22-8 26q-8 2-10-12q-2-18 4-40z" fill="#a86b3c"/></g>
      ${mEyes(70, 80, 14)}
      <ellipse cx="70" cy="92" rx="11" ry="7.5" fill="#fbecd9"/><ellipse cx="70" cy="89" rx="5.2" ry="3.7" fill="#2b2b2b"/><circle cx="68.4" cy="88" r="1.1" fill="#fff"/>
      <path d="M63 94q3.5 4 7 0q3.5 4 7 0" stroke="#2b2b2b" stroke-width="1.5" fill="none" stroke-linecap="round"/><path class="tongue" d="M67.2 96h5.6v4.4a2.8 2.8 0 01-5.6 0z" fill="#f2738a"/>
      ${mBlush(50, 90, 93)}` },

  /* KHỈ nữ hiền dịu */
  monkey: { ...MOCHI.find((b) => b.k === 'monkey'), n: 'Khỉ', tag: 'nữ · hiền dịu · cao ốm', c: '#c08a63', ec: '#f6dcc0', handC: '#f6dcc0',
    tail: `<path d="M86 112q30 6 34-22q2-15-11-12q-8 3-3 11" stroke="#c08a63" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    legL: `<path d="M62 112L60 131" stroke="#c08a63" stroke-width="6" stroke-linecap="round"/><ellipse cx="57" cy="133" rx="6.5" ry="2.6" fill="#f6dcc0"/>`,
    legR: `<path d="M78 112L80 131" stroke="#c08a63" stroke-width="6" stroke-linecap="round"/><ellipse cx="83" cy="133" rx="6.5" ry="2.6" fill="#f6dcc0"/>`,
    bod: `<ellipse cx="70" cy="78" rx="28" ry="40" fill="#c08a63"/><ellipse cx="70" cy="102" rx="15" ry="13" fill="#f6dcc0"/>${shine(56, 52)}
      <path d="M56 116q14 6 28 0l-3 6q-11 4-22 0z" fill="#f4a6bd"/>`,
    head: `<circle cx="41" cy="64" r="8" fill="#c08a63"/><circle cx="41" cy="64" r="4.4" fill="#f6dcc0"/><circle cx="99" cy="64" r="8" fill="#c08a63"/><circle cx="99" cy="64" r="4.4" fill="#f6dcc0"/>
      <circle cx="70" cy="38" r="7" fill="#a8734e"/><path d="M63 40q7 4 14 0" stroke="#f4a6bd" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M70 54q-6-7-14-4q-8 4-6 14q2 9 10 13q4 6 10 6t10-6q8-4 10-13q2-10-6-14q-8-3-14 4z" fill="#f6dcc0"/>
      ${mEyes(70, 64, 9, '#3a2a2e', 3.6, 4.4)}${lashes(70, 64, 9)}
      <path d="M58 55.5q4-2 8 0M74 55.5q4-2 8 0" stroke="#8a5a3a" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <circle cx="68" cy="74" r=".9" fill="#2b2b2b"/><circle cx="72" cy="74" r=".9" fill="#2b2b2b"/>
      <path d="M65 79q5 3 10 0" stroke="#c0566f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${mBlush(55, 85, 74, '#ff8fab')}
      <g transform="translate(99 54)"><circle cx="0" cy="-4" r="3.4" fill="#ffb3c7"/><circle cx="3.8" cy="-1" r="3.4" fill="#ffb3c7"/><circle cx="2.4" cy="3.4" r="3.4" fill="#ffb3c7"/><circle cx="-2.4" cy="3.4" r="3.4" fill="#ffb3c7"/><circle cx="-3.8" cy="-1" r="3.4" fill="#ffb3c7"/><circle r="2.2" fill="#ffd34d"/></g>` },

  /* CÁNH CỤT mang giày bata */
  penguin: { ...MOCHI.find((b) => b.k === 'penguin'), tag: 'tròn vo · mang giày bata',
    legL: `<path d="M48 134q-2-8 6-9l7 1q4 1 4 5v3z" fill="#fff" stroke="#c9d3dd" stroke-width="1"/><path d="M47 134h19" stroke="#e53935" stroke-width="2.2"/><path d="M53 127.5l3 2M56 126.5l3 2" stroke="#e53935" stroke-width="1.1"/>`,
    legR: `<path d="M92 134q2-8-6-9l-7 1q-4 1-4 5v3z" fill="#fff" stroke="#c9d3dd" stroke-width="1"/><path d="M93 134H74" stroke="#e53935" stroke-width="2.2"/><path d="M87 127.5l-3 2M84 126.5l-3 2" stroke="#e53935" stroke-width="1.1"/>` },

  /* BÉ NẤM — nhân vật mới (tự thiết kế): cục mochi đội mũ nấm chấm bi, kẹp hoa */
  mush: { ...STD, k: 'mush', n: 'Bé Nấm', tag: 'nữ · điệu đà · mũ nấm', c: '#fff1e2', ec: '#fff1e2',
    eye: { cx: 70, cy: 86, dx: 14, r: 4.4 }, mouth: [70, 104], nose: [70, 97], ear: [108, 86], top: 30, belly: [70, 122], tailBase: [70, 126],
    tail: '', legL: `<ellipse cx="58" cy="132" rx="7.5" ry="3.8" fill="#f7c9a6"/>`, legR: `<ellipse cx="82" cy="132" rx="7.5" ry="3.8" fill="#f7c9a6"/>`,
    bod: `${blob('#fff1e2', 96, 39, 36)}<path d="M50 116q20 10 40 0l2 10q-22 8-44 0z" fill="#ffb3c7"/>`,
    head: `<g class="cap" style="transform-origin:70px 74px"><path d="M24 74q2-44 46-44t46 44q-46 10-92 0z" fill="#ff7f8f"/><path d="M24 74q46 10 92 0q0 5-4 6q-42 9-84 0q-4-1-4-6z" fill="#e85d70"/>
      <circle cx="48" cy="55" r="6" fill="#fff"/><circle cx="74" cy="42" r="5" fill="#fff"/><circle cx="94" cy="58" r="7" fill="#fff"/><circle cx="62" cy="64" r="3.4" fill="#fff"/><circle cx="34" cy="68" r="3" fill="#fff"/><circle cx="106" cy="70" r="2.6" fill="#fff"/>
      <ellipse cx="52" cy="44" rx="9" ry="3.5" fill="#fff" opacity=".35" transform="rotate(-25 52 44)"/></g>
      ${mEyes(70, 86, 14)}${lashes(70, 86, 14)}
      <path d="M66 103q4 3.4 8 0" stroke="#c0566f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${mBlush(48, 92, 97)}
      <g transform="translate(100 82)"><circle cx="0" cy="-3.6" r="3" fill="#a5d8ff"/><circle cx="3.4" cy="-1" r="3" fill="#a5d8ff"/><circle cx="2.2" cy="3" r="3" fill="#a5d8ff"/><circle cx="-2.2" cy="3" r="3" fill="#a5d8ff"/><circle cx="-3.4" cy="-1" r="3" fill="#a5d8ff"/><circle r="2" fill="#fff3a0"/></g>` },
};
const MOCHI2 = MOCHI.map((b) => NEW[b.k] || b);
MOCHI2.push(NEW.mush);

// ---------- 10 việc mới ----------
ACTIONS.forEach((a) => { a.isNew = false; });
['depr', 'rain', 'snow', 'tips', 'stand'].forEach((k) => HIDE_EYES.add(k));
const pr2 = {
  water: `<rect x="-5" y="-16" width="10" height="24" rx="3" fill="#bfe3ff" stroke="#6fb3e6" stroke-width="1.2"/><rect x="-3.4" y="-20" width="6.8" height="5" rx="1.2" fill="#2f80c4"/><path d="M-5-6h10M-5 0h10" stroke="#fff" stroke-width="1" opacity=".7"/><rect x="-5" y="-2" width="10" height="10" rx="2" fill="#7cc4f2" opacity=".6"/>`,
  calc: `<rect x="-9" y="-12" width="18" height="24" rx="2.5" fill="#455a64"/><rect x="-6.5" y="-9.5" width="13" height="5" rx="1" fill="#c8e6c9"/><g fill="#cfd8dc">${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${-6.5 + c * 4.6}" y="${-2 + r * 4.4}" width="3.6" height="3.2" rx=".6"/>`).join('')).join('')}</g>`,
  ticket: `<g transform="rotate(-10)"><rect x="-13" y="-8" width="26" height="16" rx="2" fill="#fff3c4" stroke="#e2a50b" stroke-width="1.1"/><path d="M-4-8v16" stroke="#e2a50b" stroke-width=".8" stroke-dasharray="1.5 1.5"/><text x="4.5" y="-1.4" font-size="4.4" font-weight="900" fill="#b45309" text-anchor="middle">CA</text><text x="4.5" y="4" font-size="3.6" font-weight="800" fill="#b45309" text-anchor="middle">RESIDENT</text><text x="-8.5" y="2.4" font-size="6" font-weight="900" fill="#c62828" text-anchor="middle">%</text></g>`,
  mag: `<circle cx="-2" cy="-10" r="8" fill="#e8f4ff" fill-opacity=".6" stroke="#455a64" stroke-width="2.4"/><path d="M3-4l6 10" stroke="#8d6e63" stroke-width="3.4" stroke-linecap="round"/><path d="M-6-13q3-3 6-2" stroke="#fff" stroke-width="1.4" fill="none"/>`,
  blurdoc: `<g transform="rotate(8)"><rect x="-10" y="-13" width="20" height="26" rx="1.5" fill="#fff" stroke="#b9c7d6" stroke-width="1"/><g opacity=".55"><path d="M-7-7h14M-7-3h14M-7 1h10M-7 5h12" stroke="#9fb0c2" stroke-width="2.6" stroke-linecap="round"/><path d="M-6-6h13M-6-2h12M-6 2h9" stroke="#b9c7d6" stroke-width="2" stroke-linecap="round" transform="translate(1 .8)"/></g></g>`,
  umbrella: `<path d="M0 10V-14" stroke="#6d4c41" stroke-width="1.8"/><path d="M0 10q0 4-3 4" stroke="#6d4c41" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M-14-12q14-14 28 0q-3.5-3-7 0q-3.5-3-7 0q-3.5-3-7 0q-3.5-3-7 0z" fill="#ffb74d"/>`,
};
const think = (x, y, w, h, inner) => `<g class="think"><circle cx="${x - 8}" cy="${y + h + 9}" r="2" fill="#fff" stroke="#bcd3ea"/><circle cx="${x - 3}" cy="${y + h + 4}" r="3" fill="#fff" stroke="#bcd3ea"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff" stroke="#bcd3ea"/>${inner}</g>`;
const NEWACTS = [
  { k: 'water', t: 'đang uống nước lấy hơi giải thích Medicare', how: 'Tu chai nước ừng ực, thở hổn hển; bong bóng "Part A, B, C, D…" chạy tiếp.', isNew: true,
    R: { pose: 135, prop: pr2.water }, L: { pose: -30 }, head: (B) => H.sweat(B),
    front: (B) => bubbleTxt(2, B.top - 10, 66, 'Part A, B, C, D…', 'g1') + `<g class="pant"><path d="M${B.mouth[0] - 22} ${B.mouth[1]}h-6M${B.mouth[0] - 22} ${B.mouth[1] + 4}h-5" stroke="#9fb6c8" stroke-width="1.6" stroke-linecap="round"/></g>` },
  { k: 'depr', t: 'đang nhức não tính depreciation cho 2 căn rental', how: 'Mắt xoắn ốc, vòng xoáy quay trên đầu, tay cầm máy tính; 2 căn nhà nhỏ + "27.5 năm??".', isNew: true,
    R: { pose: 30 }, L: { pose: -40, prop: pr2.calc }, all: 'jit',
    head: (B) => { const { cx, cy, dx } = B.eye; const sp = (x) => `<path d="M${x} ${cy}m-1 0a1 1 0 112 0a2.4 2.4 0 11-4.8 0a3.6 3.6 0 117.2 0" stroke="#3a2a2e" stroke-width="1.4" fill="none"/>`; return sp(cx - dx) + sp(cx + dx); },
    front: (B) => `<g transform="translate(70 ${B.top - 4})"><g class="swirl"><path d="M0 0m-2 0a2 2 0 114 0a4 4 0 11-8 0a6 6 0 1112 0a8 8 0 11-16 0" stroke="#8e7cc3" stroke-width="1.8" fill="none"/></g></g>
      <g transform="translate(112 112)"><path d="M-8 6V-2l8-7 8 7v8z" fill="#ffe0b2" stroke="#c98a4a"/><rect x="-2" y="1" width="4" height="5" fill="#c98a4a"/></g><g transform="translate(126 116) scale(.8)"><path d="M-8 6V-2l8-7 8 7v8z" fill="#c5e1a5" stroke="#7cb342"/><rect x="-2" y="1" width="4" height="5" fill="#7cb342"/></g>
      <text class="money" x="98" y="${B.top + 8}" font-size="9" font-weight="900" fill="#6a3fb5">27.5 năm??</text>` },
  { k: 'stand', t: 'đang mỏi chân nhưng vẫn thích đứng', how: 'Đứng ở bàn standing desk gõ laptop, 2 chân run run, mồ hôi rịn, nhưng cười híp mắt.', isNew: true,
    R: { pose: 60 }, L: { pose: -60 }, head: (B) => H.closed(B, true) + H.sweat(B), legShake: true,
    back: (B) => `<g><rect x="16" y="${B.belly[1] - 14}" width="108" height="5" rx="2" fill="#a1887f"/><path d="M30 ${B.belly[1] - 9}V134M110 ${B.belly[1] - 9}V134" stroke="#8d6e63" stroke-width="3"/></g>`,
    front: (B) => `<g transform="translate(70 ${B.belly[1] - 14})"><path d="M-14 0l3-12h22l3 12z" fill="#90a4ae"/><rect x="-11" y="-12" width="22" height="2" fill="#cfd8dc"/><rect x="-16" y="-1" width="32" height="3" rx="1" fill="#607d8b"/></g>
      <g class="trem"><path d="M44 128l-4 2M96 128l4 2M44 132l-4 1M96 132l4 1" stroke="#9fb6c8" stroke-width="1.4" stroke-linecap="round"/></g>` },
  { k: 'rain', t: 'đang mong cho trời mưa', how: 'Ngửa mặt nhắm mắt, 2 tay đưa lên trời; đám mây nhỏ nhỏ từng giọt mưa xuống, lá cây khô kế bên.', isNew: true,
    R: { pose: -140 }, L: { pose: 140 }, head: (B) => H.closed(B, true),
    back: (B) => `<g transform="translate(70 ${Math.max(14, B.top - 18)})"><path d="M-26 6q-8 0-8-7t8-7q2-9 12-8q6-7 15-2q9-3 13 5q9 0 9 8t-9 8z" fill="#cfd8e3"/>
      <g class="drops">${[-18, -8, 2, 12, 22].map((x, i) => `<path class="dr dr${i}" d="M${x} 12q-2.4 4 0 6q2.4-2 0-6z" fill="#5aa9e6"/>`).join('')}</g></g>` },
  { k: 'snow', t: 'đang mong ngày mai có tuyết rơi ở Santa Ana', how: 'Quàng khăn len, mắt ngôi sao, bông tuyết bay quanh cây dừa; bảng "Santa Ana".', isNew: true,
    R: { pose: -120 }, L: { pose: 30 }, head: (B) => H.starEyes(B),
    back: () => `<g transform="translate(18 100)"><path d="M0 34q2-20 0-34" stroke="#8d6e63" stroke-width="3" fill="none"/><path d="M0 0q-12-4-18 4q8-2 18-4zM0 0q12-4 18 4q-8-2-18-4zM0 0q-6-10-14-10q6 4 14 10zM0 0q6-10 14-10q-6 4-14 10z" fill="#66bb6a"/></g>
      <g transform="translate(118 112)"><rect x="-17" y="-8" width="34" height="11" rx="2" fill="#2e7d32"/><text y="0" font-size="6" font-weight="800" fill="#fff" text-anchor="middle">Santa Ana</text><path d="M0 3v19" stroke="#8d6e63" stroke-width="2"/></g>`,
    front: (B) => `<path d="M${B.neck[0] - 24} ${B.neck[1] - 6}q24 10 48 0v6q-24 10-48 0z" fill="#e53935"/><path d="M${B.neck[0] + 12} ${B.neck[1]}l4 16h6l-4-16z" fill="#c62828"/>
      <g class="snowf">${[[20, 0], [46, 1], [96, 2], [120, 3], [70, 4], [8, 5]].map(([x, i]) => `<text class="sf sf${i}" x="${x}" y="0" font-size="10" fill="#90caf9">❄</text>`).join('')}</g>` },
  { k: 'disney', t: 'đang mong Disneyland giảm giá cho California Resident chứ đâu chỉ Anaheim', how: 'Ôm vé "CA RESIDENT %", chắp tay cầu, lâu đài cổ tích nhỏ phía sau; bong bóng "cả CA đi mà!".', isNew: true,
    R: { pose: 40 }, L: { pose: -55, prop: pr2.ticket }, head: (B) => H.starEyes(B),
    back: (B) => `<g transform="translate(116 ${B.belly[1] - 20})" opacity=".8"><rect x="-12" y="-6" width="24" height="22" fill="#e1bee7"/><rect x="-16" y="-14" width="7" height="30" fill="#ce93d8"/><rect x="9" y="-14" width="7" height="30" fill="#ce93d8"/><path d="M-17-14l4.5-9 4.5 9zM8-14l4.5-9 4.5 9zM-5-6l5-12 5 12z" fill="#7e57c2"/><path d="M0-18v-6l5 2-5 2" stroke="#7e57c2" fill="#ff8a80"/><path d="M-4 16v-8a4 4 0 018 0v8z" fill="#9575cd"/></g>`,
    front: (B) => bubbleTxt(2, B.top - 12, 58, 'cả CA đi mà!', 'g1', '#fff4d6', '#b45309', 'r') },
  { k: 'tips', t: 'đang mong mùa thuế nhiều tips để dành cúng cái mỏ', how: 'Hũ TIPS đầy dần, đồng xu rơi leng keng; mơ tới tô phở bốc khói, chảy nước miếng.', isNew: true,
    R: { pose: 25 }, L: { pose: -25 }, head: (B) => H.closed(B, true) + `<path class="drool" d="M${B.mouth[0] + 5} ${B.mouth[1] + 1}q-1.6 4 0 6q1.6-2 0-6z" fill="#9ccbee"/>`,
    front: (B) => `<g transform="translate(116 118)"><path d="M-11-10h22v20a3 3 0 01-3 3h-16a3 3 0 01-3-3z" fill="#e3f2fd" fill-opacity=".8" stroke="#90a4ae" stroke-width="1.2"/><rect x="-12" y="-13" width="24" height="4" rx="2" fill="#90a4ae"/><text y="1" font-size="6" font-weight="900" fill="#2e7d32" text-anchor="middle">TIPS</text>
      <g fill="#f2c94c" stroke="#c99a10" stroke-width=".6"><ellipse cx="-5" cy="8" rx="4" ry="1.6"/><ellipse cx="3" cy="9" rx="4" ry="1.6"/><ellipse cx="-1" cy="6.4" rx="4" ry="1.6"/></g><circle class="coin" cx="0" cy="-26" r="3" fill="#f2c94c" stroke="#c99a10"/></g>` +
      think(76, Math.max(0, B.top - 26), 46, 22, `<g transform="translate(99 ${Math.max(0, B.top - 26) + 13})"><path d="M-11-2h22q0 9-11 9t-11-9z" fill="#fff" stroke="#c9a77f"/><path d="M-8-2q4-3 8 0t8 0" stroke="#f2c94c" stroke-width="1.6" fill="none"/><path class="stm" d="M-4-5q-2-3 0-6M2-5q2-3 0-6" stroke="#b0bec5" stroke-width="1.2" fill="none"/></g>`) },
  // --- mình nghĩ thêm 3 ---
  { k: 'blurry', t: 'đang soi giấy tờ khách chụp bị mờ', how: 'Mắt nheo lại, cầm kính lúp soi tờ giấy nhòe nhoẹt; dấu "???" nhảy nhảy.', isNew: true,
    R: { pose: -110, prop: pr2.mag }, L: { pose: -40, prop: pr2.blurdoc }, head: (B) => H.lids(B),
    front: (B) => `<text class="qm" x="${B.ear[0] + 2}" y="${B.top + 4}" font-size="12" font-weight="900" fill="#1b6a9c">???</text>` },
  { k: 'pwreset', t: 'đang reset password Covered California lần thứ 5', how: 'Gõ phím lia lịa, mắt mở thao láo; ổ khóa đỏ lắc lắc "×5", dòng "Forgot password?" nhấp nháy.', isNew: true,
    R: { pose: 60 }, L: { pose: -60 }, head: (B) => H.wide(B), typing: true,
    front: (B) => `<g transform="translate(70 ${B.belly[1] - 6})"><path d="M-16 0l4-14h24l4 14z" fill="#90a4ae"/><rect x="-12" y="-14" width="24" height="2" fill="#cfd8dc"/><rect x="-18" y="-1" width="36" height="3" rx="1" fill="#607d8b"/></g>
      <g class="lock" transform="translate(116 ${B.top + 10})"><path d="M-5-4v-4a5 5 0 0110 0v4" stroke="#c62828" stroke-width="2.2" fill="none"/><rect x="-7" y="-4" width="14" height="11" rx="2" fill="#e53935"/><circle cy="1.5" r="1.6" fill="#fff"/><text x="10" y="10" font-size="8" font-weight="900" fill="#c62828">×5</text></g>
      <text class="oep" x="4" y="${B.top - 2}" font-size="7.4" font-weight="800" fill="#1b5fae">Forgot password?</text>` },
  { k: 'pen', t: 'đang đi tìm cây bút đang kẹp trên tai', how: 'Đầu quay qua quay lại, 2 tay xòe ra, dấu "?" bay; cây bút nằm ngay trên tai.', isNew: true,
    R: { pose: -100 }, L: { pose: 100 }, eyesShift: true,
    head: (B) => `<g transform="translate(${B.ear[0] - 4} ${B.ear[1] - 18}) rotate(-60)"><rect x="-2" y="-14" width="4" height="22" rx="1.2" fill="#2f6fd6"/><path d="M-2 8h4l-2 5z" fill="#f2c94c"/></g>`,
    front: (B) => `<g class="flo"><text class="f f1" x="14" y="${B.top + 20}" font-size="14" font-weight="900" fill="#1b6a9c">?</text><text class="f f2" x="118" y="${B.top + 26}" font-size="12" font-weight="900" fill="#c2185b">?</text><text class="f f3" x="30" y="${B.top}" font-size="11" font-weight="900" fill="#6a3fb5">?</text></g>` },
];
ACTIONS.push(...NEWACTS);


export const BUDDIES = MOCHI2;
export { ACTIONS };
export const buddyOf = (k) => BUDDIES.find((b) => b.k === k) || BUDDIES.find((b) => b.k === 'cat');
export const buddySvg = (k, ak) => buildBuddy(buddyOf(k), ak ? ACTIONS.find((a) => a.k === ak) : null);
// a random thing each time (not the same as last time)
let lastAct = '';
export function randomAction() {
  const list = ACTIONS.filter((a) => a.k !== lastAct);
  const a = list[Math.floor(Math.random() * list.length)]; lastAct = a.k; return a;
}
export function buddyHtml(k, say = true, act = null) {
  const b = buddyOf(k); const a = act || randomAction();
  return { act: a, cls: 'hm-cat bdy', title: `${b.n} ${a.t} · bấm để chọn bạn khác`,
    html: buildBuddy(b, a) + (say ? `<div class="bdy-say">${b.n} ${a.t}</div>` : '') };
}
export function buddyPicker(anchor, cur, onPick) {
  document.querySelectorAll('.pk').forEach((x) => x.remove());
  const r = anchor.getBoundingClientRect();
  const pk = document.createElement('div'); pk.className = 'pk';
  pk.style.left = (r.left + window.scrollX) + 'px'; pk.style.top = (r.bottom + window.scrollY + 8) + 'px';
  pk.innerHTML = `<h4>Chọn bạn đồng hành của bạn</h4><div class="grid">${BUDDIES.map((b) => `<button type="button" class="bo ${b.k === cur ? 'on' : ''}" data-bk="${b.k}" title="${b.tag}">${buildBuddy(b, null)}${b.n}</button>`).join('')}</div>
    <div class="note">Mỗi lần mở Home bạn ấy làm một việc khác. Chỉ mình bạn thấy.</div>`;
  document.body.appendChild(pk);
  const off = (e) => { if (!pk.contains(e.target) && !anchor.contains(e.target)) { pk.remove(); document.removeEventListener('click', off, true); } };
  setTimeout(() => document.addEventListener('click', off, true));
  pk.onclick = (e) => { const bo = e.target.closest('[data-bk]'); if (!bo) return; pk.querySelectorAll('.bo').forEach((x) => x.classList.toggle('on', x === bo)); onPick(bo.dataset.bk); };
}
// ---------- menu color ----------
export const THEMES = [['blue', 'Xanh dương (như cũ)', '#1b6a9c', 'block'], ['pill', 'Pill sáng', '#f1f6fb', '#1d5d92'], ['mint', 'Xanh lá', '#eef7e6', '#3f7d1c'], ['rose', 'Hồng nhạt', '#fdf0f4', '#b0306a'], ['sand', 'Kem', '#faf5ea', '#8a5a1c']];
export const applyTheme = (t) => { if (!t || t === 'pill') delete document.body.dataset.th; else document.body.dataset.th = t; };
export function themePicker(anchor, cur, onPick) {
  document.querySelectorAll('.pk').forEach((x) => x.remove());
  const r = anchor.getBoundingClientRect();
  const pk = document.createElement('div'); pk.className = 'pk';
  pk.style.top = (r.bottom + window.scrollY + 8) + 'px'; pk.style.left = Math.max(10, r.right + window.scrollX - 330) + 'px';
  const sw = (bg, fg, kind) => (kind === 'block'
    ? `<i style="background:${bg}"><b style="background:rgba(0,0,0,.22);height:22px;border-radius:0;width:30px"></b><b style="background:#fff;opacity:.85;width:18px"></b><b style="background:#fff;opacity:.85;width:22px"></b></i>`
    : `<i style="background:${bg}"><b style="background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15)"></b><b style="background:${fg};opacity:.45;width:18px"></b><b style="background:${fg};opacity:.45;width:22px"></b></i>`);
  pk.innerHTML = `<h4>Màu menu của bạn</h4><div class="sw">${THEMES.map(([k, n, bg, fg]) => `<button type="button" class="so ${k === cur ? 'on' : ''}" data-th="${k}">${sw(bg, fg, fg)}${n}</button>`).join('')}</div>`;
  document.body.appendChild(pk);
  const off = (e) => { if (!pk.contains(e.target) && !anchor.contains(e.target)) { pk.remove(); document.removeEventListener('click', off, true); } };
  setTimeout(() => document.addEventListener('click', off, true));
  pk.onclick = (e) => { const so = e.target.closest('[data-th]'); if (!so) return; pk.querySelectorAll('.so').forEach((x) => x.classList.toggle('on', x === so)); onPick(so.dataset.th); };
}
