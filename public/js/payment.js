// Detects payment info inside note text (shared by browser + server).
// An OTC / order number is never payment info. Payment info = (16-digit card + expiry m/yy or mm/yy) OR (9 digits in a row = routing #) OR the word rout / routing.
// "acc / acct / account" is NOT a trigger (it is often an online login account).

export function luhn(digits) {
  let sum = 0, dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

// a number right after Ref# / Conf# / Confirmation # is a reference number, never a card or bank number
const afterRef = (text, idx) => /\b(?:ref(?:erence)?|conf(?:irmation)?)\s*(?:no\.?|number|num)?\s*[#:.-]*\s*$/i.test(text.slice(Math.max(0, idx - 30), idx));

// a number in an OTC / order note (OTC order #, order ID, placed OTC ...) is an order number from the plan's OTC catalog, not a bank number
const otcContext = (text, idx) => {
  const lineStart = Math.max(text.lastIndexOf('\n', idx - 1) + 1, idx - 60);
  const before = text.slice(lineStart, idx);
  return /\b(?:otc|order(?:ed)?|oder)\b/i.test(before) && !/\brout(?:ing)?\b/i.test(before);
};

export function findPayment(text) {
  const out = [];
  if (!text) return out;
  let m;
  // 1) card: exactly 16 digits (spaces / dashes allowed) followed shortly by an expiry m/yy, mm/yy, m/yyyy or mm/yyyy
  const cardRe = /(?<![\d])(?:\d[ -]?){15}\d(?![\d])/g;
  while ((m = cardRe.exec(text))) {
    if (afterRef(text, m.index)) continue;
    const tail = text.slice(m.index + m[0].length, m.index + m[0].length + 40);
    const ex = /(?<![\d/])(0?[1-9]|1[0-2])\s*\/\s*(\d{4}|\d{2})(?![\d/])/.exec(tail);
    if (!ex) continue;
    out.push({ start: m.index, end: m.index + m[0].length, kind: 'card' });
    const st = m.index + m[0].length + ex.index;
    out.push({ start: st, end: st + ex[0].length, kind: 'exp' });
  }
  // 2) routing number: 9 digits in a row (not part of a longer number)
  const nineRe = /(?<![\d])\d{9}(?![\d])/g;
  while ((m = nineRe.exec(text))) if (!afterRef(text, m.index) && !otcContext(text, m.index)) out.push({ start: m.index, end: m.index + 9, kind: 'routing' });
  // 3) the word "rout" / "routing"
  const wordRe = /\brout(?:ing)?\b/gi;
  while ((m = wordRe.exec(text))) out.push({ start: m.index, end: m.index + m[0].length, kind: 'routing' });
  out.sort((a, b) => a.start - b.start);
  const res = [];
  for (const r of out) {
    if (res.length && r.start < res[res.length - 1].end) continue;
    res.push(r);
  }
  return res;
}

export function hasPayment(text) { return findPayment(text).length > 0; }
