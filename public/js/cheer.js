// v77: a little party when a Reminder is cleared or a Trang case is marked Done.
// 10 flat animals (inline SVG, no emoji) that move, a short English + Vietnamese line, flat confetti.
// Shuffled turns: all 10 show once (random order) before any comes back. Nothing to click; it goes away by itself.
const K = '#2b2b2b';
const eyes = (x1, x2, y, r = 3.4) => `<g class="blink"><circle cx="${x1}" cy="${y}" r="${r}" fill="${K}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${K}"/></g>`;
const ART = {
  cat: `<svg viewBox="0 0 120 120"><path class="tail" d="M86 98q26-4 20-34" stroke="#d9843a" stroke-width="9" fill="none" stroke-linecap="round"/>
    <ellipse cx="60" cy="98" rx="30" ry="21" fill="#f2a65a"/><ellipse cx="60" cy="103" rx="15" ry="13" fill="#fbe3c8"/>
    <path d="M31 42 37 13 54 31ZM89 42 83 13 66 31Z" fill="#f2a65a"/><path d="M36 35 39 21 47 31ZM84 35 81 21 73 31Z" fill="#f4a7b6"/>
    <circle cx="60" cy="52" r="30" fill="#f2a65a"/>${eyes(49, 71, 50)}<path d="M57 57h6l-3 3.4z" fill="#e2687a"/>
    <path d="M54 62q3 3 6 0q3 3 6 0" stroke="${K}" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="42" cy="60" r="4.5" fill="#f4a7b6" opacity=".7"/><circle cx="78" cy="60" r="4.5" fill="#f4a7b6" opacity=".7"/>
    <rect class="paw" x="85" y="64" width="12" height="28" rx="6" fill="#f2a65a"/></svg>`,
  dog: `<svg viewBox="0 0 130 110"><path class="tail" d="M30 62q-14-6-12-22" stroke="#c98d55" stroke-width="7" fill="none" stroke-linecap="round"/>
    <rect class="lega" x="38" y="72" width="8" height="24" rx="4" fill="#c98d55"/><rect class="legb" x="50" y="72" width="8" height="24" rx="4" fill="#d9a066"/>
    <rect class="legb" x="70" y="72" width="8" height="24" rx="4" fill="#c98d55"/><rect class="lega" x="82" y="72" width="8" height="24" rx="4" fill="#d9a066"/>
    <ellipse cx="62" cy="66" rx="34" ry="18" fill="#d9a066"/><circle cx="96" cy="44" r="19" fill="#d9a066"/>
    <ellipse class="ear" cx="88" cy="40" rx="7" ry="14" fill="#8a5a3b" transform="rotate(20 88 40)"/><ellipse cx="111" cy="51" rx="10" ry="8" fill="#f0d2a8"/>
    <circle cx="119" cy="48" r="3.4" fill="${K}"/><g class="blink"><circle cx="101" cy="40" r="3" fill="${K}"/></g><path d="M108 57q4 4 8 0" stroke="${K}" stroke-width="1.6" fill="none"/></svg>`,
  duck: `<svg viewBox="0 0 120 110"><rect class="lega" x="52" y="86" width="5" height="16" fill="#f08a24"/><rect class="legb" x="66" y="86" width="5" height="16" fill="#f08a24"/>
    <ellipse cx="64" cy="74" rx="34" ry="20" fill="#f6c945"/><path class="wing" d="M62 66q22-4 28 12q-16 8-28-2z" fill="#e7b02a"/>
    <circle cx="40" cy="44" r="18" fill="#f6c945"/><path d="M24 46l-16 3 16 6z" fill="#f08a24"/>${eyes(36, 36, 40, 3.2)}<circle cx="44" cy="52" r="3.6" fill="#f4a7b6" opacity=".6"/></svg>`,
  bear: `<svg viewBox="0 0 120 120"><circle cx="34" cy="28" r="12" fill="#9b6b45"/><circle cx="86" cy="28" r="12" fill="#9b6b45"/><circle cx="34" cy="28" r="6" fill="#d9b48f"/><circle cx="86" cy="28" r="6" fill="#d9b48f"/>
    <ellipse cx="60" cy="98" rx="32" ry="22" fill="#9b6b45"/><circle cx="60" cy="52" r="32" fill="#9b6b45"/><ellipse cx="60" cy="63" rx="14" ry="11" fill="#d9b48f"/>
    <ellipse cx="60" cy="57" rx="5" ry="3.6" fill="${K}"/>${eyes(47, 73, 47)}<path d="M55 66q5 4 10 0" stroke="${K}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <ellipse class="clapl" cx="34" cy="92" rx="9" ry="15" fill="#875a38"/><ellipse class="clapr" cx="86" cy="92" rx="9" ry="15" fill="#875a38"/></svg>`,
  bunny: `<svg viewBox="0 0 110 130"><ellipse class="earl" cx="40" cy="30" rx="9" ry="27" fill="#f1ede8" stroke="#ddd5cc" stroke-width="2"/><ellipse class="earr" cx="68" cy="30" rx="9" ry="27" fill="#f1ede8" stroke="#ddd5cc" stroke-width="2"/>
    <ellipse cx="40" cy="32" rx="4" ry="18" fill="#f4b3c4"/><ellipse cx="68" cy="32" rx="4" ry="18" fill="#f4b3c4"/>
    <ellipse cx="54" cy="104" rx="28" ry="22" fill="#f1ede8" stroke="#ddd5cc" stroke-width="2"/><circle cx="82" cy="110" r="8" fill="#fff"/><circle cx="54" cy="70" r="25" fill="#f1ede8" stroke="#ddd5cc" stroke-width="2"/>
    ${eyes(45, 63, 67, 3)}<ellipse cx="54" cy="76" rx="3.4" ry="2.6" fill="#e2687a"/><circle cx="38" cy="78" r="4" fill="#f4b3c4" opacity=".7"/><circle cx="70" cy="78" r="4" fill="#f4b3c4" opacity=".7"/></svg>`,
  penguin: `<svg viewBox="0 0 110 130"><ellipse cx="42" cy="122" rx="10" ry="5" fill="#f08a24"/><ellipse cx="68" cy="122" rx="10" ry="5" fill="#f08a24"/>
    <ellipse class="wingl" cx="20" cy="76" rx="9" ry="24" fill="#2f3a4a"/><ellipse class="wingr" cx="90" cy="76" rx="9" ry="24" fill="#2f3a4a"/>
    <ellipse cx="55" cy="72" rx="36" ry="50" fill="#2f3a4a"/><ellipse cx="55" cy="84" rx="25" ry="36" fill="#fff"/><ellipse cx="55" cy="44" rx="22" ry="18" fill="#fff"/>
    ${eyes(46, 64, 42, 3.2)}<path d="M49 52h12l-6 7z" fill="#f08a24"/><circle cx="38" cy="54" r="4" fill="#f4a7b6" opacity=".7"/><circle cx="72" cy="54" r="4" fill="#f4a7b6" opacity=".7"/></svg>`,
  frog: `<svg viewBox="0 0 120 110"><ellipse cx="26" cy="96" rx="16" ry="8" fill="#4f9e55"/><ellipse cx="94" cy="96" rx="16" ry="8" fill="#4f9e55"/>
    <ellipse cx="60" cy="72" rx="42" ry="30" fill="#6cc070"/><ellipse cx="60" cy="84" rx="26" ry="16" fill="#bfe6b0"/>
    <circle cx="38" cy="40" r="15" fill="#6cc070"/><circle cx="82" cy="40" r="15" fill="#6cc070"/><circle cx="38" cy="40" r="9" fill="#fff"/><circle cx="82" cy="40" r="9" fill="#fff"/>
    ${eyes(39, 81, 41, 4.4)}<path d="M40 64q20 16 40 0" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="30" cy="62" r="5" fill="#f4a7b6" opacity=".6"/><circle cx="90" cy="62" r="5" fill="#f4a7b6" opacity=".6"/></svg>`,
  fox: `<svg viewBox="0 0 140 110"><g class="tail"><path d="M36 62q-30 4-32-26q18 10 34 14z" fill="#e8743b"/><path d="M4 36q4 10 12 14l-10 2z" fill="#fff"/></g>
    <rect class="lega" x="44" y="70" width="7" height="24" rx="3.5" fill="#3b2f2a"/><rect class="legb" x="56" y="70" width="7" height="24" rx="3.5" fill="#3b2f2a"/>
    <rect class="legb" x="78" y="70" width="7" height="24" rx="3.5" fill="#3b2f2a"/><rect class="lega" x="90" y="70" width="7" height="24" rx="3.5" fill="#3b2f2a"/>
    <ellipse cx="70" cy="62" rx="34" ry="16" fill="#e8743b"/><path d="M92 26l6 20-14-6zM110 26l-2 20 12-8z" fill="#e8743b"/>
    <path d="M86 40q16-10 34 6l14 10q-14 10-30 6q-14-2-18-22z" fill="#e8743b"/><path d="M104 54l30 2q-14 10-30 6z" fill="#fff"/>
    <circle cx="133" cy="55" r="3" fill="${K}"/><g class="blink"><circle cx="110" cy="44" r="3" fill="${K}"/></g></svg>`,
  owl: `<svg viewBox="0 0 130 120"><ellipse class="wingl" cx="26" cy="66" rx="14" ry="28" fill="#6f5440"/><ellipse class="wingr" cx="104" cy="66" rx="14" ry="28" fill="#6f5440"/>
    <path d="M38 26l6 18-14-4zM92 26l-6 18 14-4z" fill="#8a6a4f"/><ellipse cx="65" cy="68" rx="36" ry="42" fill="#8a6a4f"/><ellipse cx="65" cy="82" rx="22" ry="24" fill="#e8d3b5"/>
    <circle cx="50" cy="52" r="13" fill="#fff"/><circle cx="80" cy="52" r="13" fill="#fff"/>${eyes(50, 80, 53, 5.5)}<path d="M60 62h10l-5 8z" fill="#f2a63a"/></svg>`,
  panda: `<svg viewBox="0 0 120 130"><ellipse cx="60" cy="108" rx="30" ry="20" fill="#fff" stroke="#d8dde3" stroke-width="2"/><ellipse cx="34" cy="104" rx="10" ry="15" fill="${K}"/><ellipse cx="86" cy="104" rx="10" ry="15" fill="${K}"/>
    <circle cx="30" cy="30" r="13" fill="${K}"/><circle cx="90" cy="30" r="13" fill="${K}"/>
    <circle cx="60" cy="62" r="40" fill="#fff" stroke="#d8dde3" stroke-width="2"/><ellipse cx="44" cy="56" rx="10" ry="13" fill="${K}" transform="rotate(-25 44 56)"/><ellipse cx="76" cy="56" rx="10" ry="13" fill="${K}" transform="rotate(25 76 56)"/>
    <g class="blink"><circle cx="45" cy="55" r="3.4" fill="#fff"/><circle cx="75" cy="55" r="3.4" fill="#fff"/></g><ellipse cx="60" cy="70" rx="5" ry="3.6" fill="${K}"/>
    <path d="M55 77q5 4 10 0" stroke="${K}" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="36" cy="74" r="5" fill="#f4a7b6" opacity=".7"/><circle cx="84" cy="74" r="5" fill="#f4a7b6" opacity=".7"/></svg>`,
};
// v77b: each animal says ONE line (English or Vietnamese, picked at random), in a speech bubble that moves with it
const LIST = [
  { k: 'cat', say: ['Nice work!', 'Xong rồi nè~', 'Purr-fect.'] },
  { k: 'dog', say: ['Gâu! Xong!', 'Good human!', 'Đi chơi thôi!'] },
  { k: 'duck', say: ['One down!', 'Cạp cạp, xong!', 'Quack yeah.'] },
  { k: 'bear', say: ['Crushed it!', 'Đỉnh thật sự!', 'Bear-y good.'] },
  { k: 'bunny', say: ['Way to go!', 'Nhanh như thỏ!', 'Hop hop, done!'] },
  { k: 'penguin', say: ['Smooth.', 'Mượt ghê!', 'Chill, xong rồi.'] },
  { k: 'frog', say: ['Nailed it!', 'Ộp! Chuẩn luôn!', 'Toad-ally done.'] },
  { k: 'fox', say: ['On fire today!', 'Sung quá ta!', 'Khôn như cáo.'] },
  { k: 'owl', say: ['Wise move.', 'Chất lừ!', "Hoo's the best? You."] },
  { k: 'panda', say: ['Keep it up!', 'Cứ thế phát huy!', 'Lăn vào việc tiếp!'] },
];
const CONF = ['#2f86c9', '#e2a50b', '#2fa36b', '#d6537a', '#8e7cc3', '#f08a24'];
let bag = []; let last = -1;
let busy = 0;

function ting() {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ac = (ting.ac ||= new A()); const t0 = ac.currentTime;
    [784, 988, 1319].forEach((f, i) => {
      const o = ac.createOscillator(); const g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.09); g.gain.exponentialRampToValueAtTime(0.045, t0 + i * 0.09 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.09 + 0.28);
      o.connect(g).connect(ac.destination); o.start(t0 + i * 0.09); o.stop(t0 + i * 0.09 + 0.3);
    });
  } catch { /* no sound */ }
}

export function cheer(pick) {
  if (Date.now() - busy < 900) return; busy = Date.now();
  if (!bag.length) { bag = LIST.map((_, n) => n).sort(() => Math.random() - 0.5); if (bag[0] === last) bag.push(bag.shift()); }
  const i = typeof pick === 'number' ? pick : bag.shift(); last = i;
  const c = LIST[i];
  document.querySelector('.chr')?.remove();
  const box = document.createElement('div'); box.className = `chr chr-${c.k}`; box.setAttribute('aria-hidden', 'true');
  let bits = '';
  for (let n = 0; n < 34; n++) {
    const w = 6 + Math.random() * 6 | 0; const round = n % 3 === 0;
    bits += `<i class="chr-bit" style="left:${(Math.random() * 100).toFixed(1)}%;width:${w}px;height:${round ? w : w * 1.8 | 0}px;border-radius:${round ? '50%' : '2px'};background:${CONF[n % CONF.length]};animation-delay:${(Math.random() * 0.6).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.2).toFixed(2)}s;--sw:${(Math.random() * 60 - 30).toFixed(0)}px"></i>`;
  }
  const line = c.say[Math.floor(Math.random() * c.say.length)];
  box.innerHTML = `${bits}<div class="chr-act"><div class="chr-bub"><span>${line}</span></div><div class="chr-a">${ART[c.k]}</div>${c.k === 'duck' ? `<div class="chr-a chr-kid">${ART.duck}</div><div class="chr-a chr-kid">${ART.duck}</div>` : ''}</div>`;
  document.body.appendChild(box);
  ting();
  // v78: it stops in the middle for ~2 seconds to say its line, then goes on
  setTimeout(() => box.classList.add('rest'), 1100);
  setTimeout(() => box.classList.remove('rest'), 3100);
  setTimeout(() => box.remove(), 4300);
}
