// Pub Club - Medicare folder tool (browser part). Everything runs on this computer.
(function () {
  'use strict';
  const P = window.PBT;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let stepText = '';
  const setStep = (x) => { stepText = x; const el = $('#progtxt'); if (el && S.running && S.cur) el.textContent = `${S.cur} - ${x}${S.eta || ''}`; };
  const S = { web: null, disk: [], recs: [], db: 'new', aliases: { ...P.DEFAULT_ALIASES }, authorPick: {}, running: false, stop: false, ocrReady: null, done: false };

  // ---------- embedded libraries ----------
  const embedded = (id) => document.getElementById(id).textContent;
  const blobUrl = (text, type = 'application/javascript') => URL.createObjectURL(new Blob([text], { type }));
  let pdfReady = false;
  function initPdf() {
    if (pdfReady) return;
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = blobUrl(embedded('lib-pdf-worker'));
    pdfReady = true;
  }
  const b64ToBytes = (b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  async function getOcr() {
    if (S.ocrReady) return S.ocrReady;
    S.ocrReady = (async () => {
      // the worker gets the OCR engine and the English data from this page (no download, nothing leaves the computer)
      const prefix = `self.__CORE_TEXT__ = ${JSON.stringify(embedded('lib-ocr-core'))}; self.__ENG_B64__ = ${JSON.stringify(embedded('lib-ocr-eng').trim())};
        (function () { const oi = self.importScripts.bind(self); self.importScripts = function (u) { if (String(u).indexOf('pb-core.js') >= 0) { return oi(URL.createObjectURL(new Blob([self.__CORE_TEXT__], { type: 'application/javascript' }))); } return oi.apply(null, arguments); };
          const of = self.fetch.bind(self); self.fetch = function (u) { if (String(u).indexOf('eng.traineddata') >= 0) { const b = atob(self.__ENG_B64__); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return Promise.resolve(new Response(a)); } return of.apply(null, arguments); }; })();\n`;
      const workerUrl = URL.createObjectURL(new Blob([prefix, embedded('lib-ocr-worker')], { type: 'application/javascript' }));
      const w = await window.Tesseract.createWorker('eng', 1, { workerPath: workerUrl, workerBlobURL: false, corePath: 'https://pb.local/pb-core.js', langPath: 'https://pb.local/lang', cacheMethod: 'none', gzip: true });
      return w;
    })();
    return S.ocrReady;
  }

  // ---------- reading files ----------
  const readText = (file) => file.text();
  async function readDocx(file) {
    const z = await window.JSZip.loadAsync(await file.arrayBuffer());
    const f = z.file('word/document.xml'); if (!f) throw new Error('not a Word file');
    return P.parseDocxXml(await f.async('string'));
  }
  async function pdfOpen(file) { initPdf(); return window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
  async function pdfLines(pdf, maxPages) {
    const all = []; let chars = 0;
    for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
      const page = await pdf.getPage(n); const tc = await page.getTextContent();
      const items = tc.items.map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5] - (n - 1) * 5000, w: it.width }));
      chars += items.reduce((a, b) => a + (b.str || '').trim().length, 0);
      all.push(...P.linesFromItems(items));
    }
    return { lines: all, chars };
  }
  // where is the ink on the page? 12px blocks; scanner dust and edge lines are ignored
  function inkGrid(c) {
    const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const B = 12;
    const bw = Math.ceil(c.width / B), bh = Math.ceil(c.height / B); const ink = new Uint8Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      if (bx < bw * 0.03 || bx > bw * 0.97 || by < bh * 0.02 || by > bh * 0.98) continue;   // scanner edge lines
      let dark = 0, n = 0;
      for (let y = by * B; y < Math.min(c.height, by * B + B); y += 2) for (let x = bx * B; x < Math.min(c.width, bx * B + B); x += 2) { const i = (y * c.width + x) * 4; n++; const R = g[i], G = g[i + 1], Bl = g[i + 2]; if (R + G + Bl < 3 * 225 || Math.max(R, G, Bl) - Math.min(R, G, Bl) > 30) dark++; }
      ink[by * bw + bx] = n && dark / n > 0.12 ? 1 : 0;
    }
    return { bw, bh, B, ink, W: c.width, H: c.height };
  }
  // separate objects on the page = groups of ink blocks (joined across small gaps)
  function inkRegions(grid) {
    const { bw, bh, B, ink, W, H } = grid; const D = 3;
    const dil = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (ink[y * bw + x]) for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) dil[yy * bw + xx] = 1; }
    const lab = new Int32Array(bw * bh); const out = []; let id = 0;
    for (let s = 0; s < bw * bh; s++) {
      if (!dil[s] || lab[s]) continue; id++; const st = [s]; lab[s] = id; let x0 = bw, y0 = bh, x1 = -1, y1 = -1, n = 0;
      while (st.length) {
        const p = st.pop(); const py = Math.floor(p / bw), px = p % bw;
        if (ink[p]) { n++; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = py + dy, xx = px + dx; if (yy < 0 || yy >= bh || xx < 0 || xx >= bw) continue; const q = yy * bw + xx; if (dil[q] && !lab[q]) { lab[q] = id; st.push(q); } }
      }
      if (x1 < 0 || n < 25) continue;
      const box = { x0: Math.max(0, x0 * B / W - 0.015), y0: Math.max(0, y0 * B / H - 0.015), x1: Math.min(1, (x1 + 1) * B / W + 0.015), y1: Math.min(1, (y1 + 1) * B / H + 0.015) };
      if ((box.x1 - box.x0) * (box.y1 - box.y0) < 0.025) continue;      // too small to be a card
      out.push({ box, n });
    }
    return out.sort((a, b) => b.n - a.n).slice(0, 3);
  }
  // a page of a PDF -> one canvas per object on the page, each drawn large (a card in a corner of a letter page is read on its own)
  async function pdfCanvases(pdf, n) {
    const page = await pdf.getPage(n); const base = page.getViewport({ scale: 1 });
    const draw = async (scale, box) => {
      const vp = page.getViewport({ scale }); const c = document.createElement('canvas');
      const bx = box ? box.x0 * vp.width : 0, by = box ? box.y0 * vp.height : 0;
      c.width = Math.max(50, Math.round(box ? (box.x1 - box.x0) * vp.width : vp.width)); c.height = Math.max(50, Math.round(box ? (box.y1 - box.y0) * vp.height : vp.height));
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: [1, 0, 0, 1, -bx, -by], background: 'rgb(255,255,255)' }).promise; return c;
    };
    const small = await draw(800 / base.width);
    const regions = inkRegions(inkGrid(small)); const out = [];
    for (const r of regions) {
      const longest = Math.max((r.box.x1 - r.box.x0) * base.width, (r.box.y1 - r.box.y0) * base.height);
      const full = (r.box.x1 - r.box.x0) > 0.9 && (r.box.y1 - r.box.y0) > 0.9;
      out.push(await draw(Math.max(1.6, Math.min(6, 2000 / longest)), full ? null : r.box));
    }
    if (!out.length) out.push(await draw(Math.max(1.6, Math.min(3, 1900 / base.width))));
    return out;
  }
  const thumb = (c) => { const t = document.createElement('canvas'); const k = 360 / Math.max(c.width, 1); t.width = 360; t.height = Math.max(1, Math.round(c.height * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.6); };
  async function imageCanvas(file) {
    const bmp = await createImageBitmap(file); const long = Math.max(bmp.width, bmp.height);
    const k = long < 1500 ? 1500 / long : long > 2600 ? 2600 / long : 1;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); return c;
  }

  // ---------- OCR of one scan: text + the Medicare # nearest to the person's name ----------
  function rotate(canvas, deg) {
    if (!deg) return canvas;
    const c = document.createElement('canvas'); const sw = deg === 180;
    c.width = sw ? canvas.width : canvas.height; c.height = sw ? canvas.height : canvas.width;
    const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2); return c;
  }
  async function recognizeOnce(canvas, psm, folderName) {
    const w = await getOcr();
    await w.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
    const words = (data.words || []).filter((x) => x.text && x.text.trim());
    const mbis = findMbiWords(words, folderName, (data.lines || []).map((l) => l.words || [])); const dob = P.findDob(data.text);
    const nameOk = P.ocrNameOk(data.text, folderName);
    const conf = Math.round(data.confidence || 0);
    if (!mbis.length) for (const m of P.findMbis(data.text)) mbis.push({ mbi: m.mbi, repaired: m.repaired, conf: Math.max(0, conf - 15), dist: null });
    return { text: data.text || '', conf, mbis, dob, nameOk, psm, score: mbis.length * 10 + (nameOk ? 5 : 0) + (dob ? 3 : 0) + conf / 100 };
  }
  // photos and scans are often sideways: try 0, 90, 270, 180 degrees and keep the best reading
  async function ocrOne(canvas, folderName) {
    let best = null;
    for (const deg of [0, 90, 270, 180]) {
      const r = await recognizeOnce(rotate(canvas, deg), '3', folderName); r.deg = deg;
      if (!best || r.score > best.score) best = r;
      if (r.nameOk && (r.mbis.length || r.dob)) break;
      if (deg === 270 && best.mbis.length && best.nameOk) break;
    }
    const oriented = rotate(canvas, best.deg);
    if (!best.mbis.length) {
      const r = await recognizeOnce(oriented, '11', folderName); r.deg = best.deg;
      if (r.mbis.length) best = r;
    }
    // still nothing: black-and-white version of the picture (helps faint prints)
    if (!best.mbis.length) {
      const c = document.createElement('canvas'); c.width = oriented.width; c.height = oriented.height;
      const g = c.getContext('2d'); g.drawImage(oriented, 0, 0); const im = g.getImageData(0, 0, c.width, c.height); const d = im.data;
      let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const k = 255 / Math.max(1, hi - lo); for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (d[i] - lo) * k)); const o = v < 150 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = o; }
      g.putImageData(im, 0, 0);
      for (const psm of ['6', '11']) { const r = await recognizeOnce(c, psm, folderName); r.deg = best.deg; if (r.mbis.length) { best = { ...r, dob: best.dob || r.dob }; break; } }
    }
    // driver licences print the date of birth in red on a patterned background: read the red ink only
    if (!best.dob) {
      const c = document.createElement('canvas'); c.width = oriented.width; c.height = oriented.height;
      const g = c.getContext('2d'); g.drawImage(oriented, 0, 0); const im = g.getImageData(0, 0, c.width, c.height); const d = im.data;
      for (let i = 0; i < d.length; i += 4) { const v = (d[i] > 140 && d[i] - d[i + 1] > 55 && d[i] - d[i + 2] > 55) ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; }
      g.putImageData(im, 0, 0);
      const r = await recognizeOnce(c, '6', folderName);
      const dob = P.findDob(r.text.replace(/(\d)\s*[/]\s*(\d)/g, '$1/$2'));
      if (dob) best = { ...best, dob: { dob: dob.dob, certain: false } };
    }
    // two cards in one photo: read each part of the picture on its own
    if (best.nameOk === false || (best.mbis.length && !best.nameOk)) {
      const W = oriented.width, H = oriented.height;
      for (const [x, y, w, h] of [[0, 0, 0.6, 1], [0.4, 0, 0.6, 1], [0, 0, 1, 0.6], [0, 0.4, 1, 0.6]]) {
        const c = document.createElement('canvas'); c.width = Math.round(W * w); c.height = Math.round(H * h);
        c.getContext('2d').drawImage(oriented, Math.round(W * x), Math.round(H * y), c.width, c.height, 0, 0, c.width, c.height);
        const r = await recognizeOnce(c, '3', folderName); r.deg = best.deg;
        if (r.nameOk && (r.mbis.length || r.dob)) { best = r; break; }
      }
    }
    return best;
  }
  function findMbiWords(words, folderName, lines) {
    const out = []; const seen = new Set();
    const nameToks = P.nameKey(folderName).split(/[^a-z0-9]+/).filter((x) => x.length >= 3);
    const nameW = words.filter((x) => nameToks.includes(P.nameKey(x.text).replace(/[^a-z0-9]/g, '')));
    const center = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
    const groups = lines && lines.length ? lines : [words];
    for (const allowRepair of [false, true]) {
      for (const line of groups) {
        const ws = line.filter((x) => x.text && x.text.trim());
        const chars = []; ws.forEach((w, wi) => { for (const ch of w.text.replace(/[^A-Za-z0-9]/g, '')) chars.push({ ch, wi, first: chars.length === 0 || chars[chars.length - 1].wi !== wi }); });
        for (let i = 0; i + 11 <= chars.length; i++) {
          if (!chars[i].first) continue;                                   // a number starts at the start of a printed word
          const raw = chars.slice(i, i + 11).map((c) => c.ch).join('');
          const ok = P.isMbi(raw) ? { mbi: raw.toUpperCase(), repaired: false } : allowRepair ? P.repairMbi(raw) : null;
          if (!ok || seen.has(ok.mbi)) continue; seen.add(ok.mbi);
          const covered = ws.slice(chars[i].wi, chars[i + 10].wi + 1);
          const b = { x0: Math.min(...covered.map((x) => x.bbox.x0)), y0: Math.min(...covered.map((x) => x.bbox.y0)), x1: Math.max(...covered.map((x) => x.bbox.x1)), y1: Math.max(...covered.map((x) => x.bbox.y1)) };
          const cm = center(b);
          const dist = nameW.length ? Math.min(...nameW.map((nw) => { const c = center(nw.bbox); return Math.hypot(c.x - cm.x, c.y - cm.y); })) : null;
          out.push({ mbi: ok.mbi, repaired: ok.repaired, conf: Math.round(covered.reduce((a, x) => a + (x.confidence || 0), 0) / covered.length), dist });
        }
      }
      if (out.length) break;
    }
    return out;
  }
  function pickMbi(list) {
    if (!list.length) return { mbi: null };
    if (list.length === 1) return list[0];
    const withDist = list.filter((x) => x.dist !== null).sort((a, b) => a.dist - b.dist);
    if (withDist.length >= 2 && withDist[1].dist > withDist[0].dist * 1.35) return withDist[0];
    return { mbi: null, ambiguous: list.map((x) => x.mbi) };
  }

  // ---------- scanned application (printed form, hand-written boxes) ----------
  // The printed words are read well, hand writing is not. So: carrier = a carrier name printed on page 1,
  // plan = the printed plan name whose check box has the most ink (an X), date = date of the file.
  const darkRatio = (g, x0, y0, x1, y1, W, H) => {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(W, Math.round(x1)); y1 = Math.min(H, Math.round(y1));
    let d = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { n++; if (g[(y * W + x) * 4] < 140) d++; }
    return n ? d / n : 0;
  };
  function tickedOption(canvas, words) {
    const W = canvas.width, H = canvas.height; const img = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const gray = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const v = 0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2]; gray[i * 4] = v; }
    const ws = words.filter((x) => x.text && x.text.trim() && x.bbox);
    const lab = (w) => P.nameKey(w.text).replace(/[^a-z]/g, '');
    const iPlan = ws.findIndex((w, i) => lab(w) === 'plan' && ws[i + 1] && lab(ws[i + 1]) === 'name');
    if (iPlan < 0) return null;
    const top = ws[iPlan].bbox.y1 - 10;
    const endW = ws.slice(iPlan + 2).find((w, i, arr) => (lab(w) === 'plan' && arr[i + 1] && lab(arr[i + 1]) === 'id') || /^(mr|mrs|ms|sex|last)$/.test(lab(w)));
    const bottom = endW ? endW.bbox.y0 : top + 600;
    const region = ws.filter((w) => w.bbox.y0 >= top - 5 && w.bbox.y1 <= bottom + 5 && lab(w).length >= 3 && /^[A-Za-z'’.&-]{3,}$/.test(w.text.trim()) && w !== ws[iPlan] && w !== ws[iPlan + 1]);
    const cands = [];
    for (const w of region) {
      const h = w.bbox.y1 - w.bbox.y0; if (h < 8) continue;
      const bx1 = w.bbox.x0 - 0.12 * h, bx0 = w.bbox.x0 - 1.9 * h;
      const prev = region.find((p) => p !== w && Math.abs((p.bbox.y0 + p.bbox.y1) / 2 - (w.bbox.y0 + w.bbox.y1) / 2) < h * 0.6 && p.bbox.x1 > bx0 + 0.3 * h && p.bbox.x1 <= w.bbox.x0);
      if (prev) continue;                                     // another word sits where the box should be: not the first word of an option
      const ratio = darkRatio(gray, bx0, w.bbox.y0 - 0.2 * h, bx1, w.bbox.y1 + 0.2 * h, W, H);
      cands.push({ w, ratio, h });
    }
    if (cands.length < 4) return null;
    const sorted = cands.map((c) => c.ratio).sort((a, b) => a - b); const med = sorted[Math.floor(sorted.length / 2)];
    const strong = cands.filter((c) => c.ratio >= Math.max(0.15, med * 1.6)).sort((a, b) => b.ratio - a.ratio);
    if (!strong.length) return { plan: null, why: 'không thấy ô nào được đánh dấu', dbg: cands.map((c) => [c.w.text, +c.ratio.toFixed(3), c.h]).slice(0, 40), med };
    if (strong.length > 1 && strong[1].ratio > strong[0].ratio * 0.8) return { plan: null, why: 'nhiều ô có vẻ được đánh dấu' };
    const pick = strong[0];
    // the option name = this word + the following words on the line, until the next option's box
    const line = ws.filter((w) => Math.abs((w.bbox.y0 + w.bbox.y1) / 2 - (pick.w.bbox.y0 + pick.w.bbox.y1) / 2) < pick.h * 0.6 && w.bbox.x0 >= pick.w.bbox.x0).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const parts = [];
    for (const w of line) { if (w !== pick.w && cands.some((c) => c.w === w && c.ratio > med * 0.8 && c.ratio > 0.06)) break; if (/^[\[\]|]+$/.test(w.text)) break; parts.push(w.text.replace(/[^A-Za-z0-9'’&.\- ]/g, '')); }
    return { plan: parts.join(' ').replace(/\s+/g, ' ').trim(), ratio: pick.ratio, med };
  }
  async function readScannedApp(f, rec) {
    const fileDate = (() => { const d = new Date(f.file.lastModified); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const out = { src: f.name, app_date: fileDate, dateGuessed: true, carrier: null, plan: null, eff_date: null, why: '' };
    const canvases = await pdfCanvases(f.pdf, 1); const canvas = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const w = await getOcr(); let text = ''; let opt = null;
    for (const psm of ['11', '6', '3']) {                       // each page layout mode reads some words better
      await w.setParameters({ tessedit_pageseg_mode: psm });
      const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
      text += '\n' + data.text;
      const o = tickedOption(canvas, data.words || []);
      if (o && o.plan && /[A-Za-z]{3,}/.test(o.plan)) { opt = o; break; }
      if (!opt) opt = o;
    }
    const flat = P.nameKey(text);
    const carrier = (S.web.carriers || []).filter((c) => flat.includes(P.nameKey(c))).sort((a, b) => b.length - a.length)[0];
    if (carrier) out.carrier = carrier;
    if (opt && opt.plan) out.plan = opt.plan; else out.why = opt ? opt.why : 'không thấy danh sách plan trên trang 1';
    out.thumb = thumb(canvas); out.text = text;
    return out;
  }

  // ---------- one folder ----------
  const isImage = (ext) => ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'].includes(ext);
  async function processFolder(rec, opts) {
    rec.flags = []; rec.notes = []; rec.member_ids = []; rec.apps = []; rec.ocr = []; rec.info = {}; rec.addrCands = []; rec.addrSugg = null; rec.addrSrc = null;
    const files = rec.files.map((f) => ({ file: f, name: f.name, ...P.classifyFile(f.name) }));
    rec.fileList = files.map((f) => ({ name: f.name, kind: f.kind, year: f.year }));
    setStep('đọc notes');
    // 1) notes (.docx / .txt)
    for (const f of files.filter((x) => x.kind === 'NOTES')) {
      const fy = new Date(f.file.lastModified).getFullYear();
      try {
        if (f.ext === 'docx') {
          const d = await readDocx(f.file);
          rec.member_ids.push(...P.parseMemberIds(d.header));
          for (const t of d.tables) for (const n of P.parseNotesTable(t, fy)) rec.notes.push({ ...n, src: f.name });
          if (!d.tables.length) rec.flags.push(`${f.name}: không thấy bảng notes`);
        } else {
          for (const n of P.parseNoteTxt(await readText(f.file), fy)) rec.notes.push({ ...n, src: f.name });
        }
      } catch (e) { rec.flags.push(`${f.name}: không đọc được (${e.message})`); }
    }
    const mids = new Map(); for (const m of rec.member_ids) { if (!mids.has(m.member_id)) mids.set(m.member_id, m); else if (!mids.get(m.member_id).carrier && m.carrier) mids.get(m.member_id).carrier = m.carrier; }
    rec.member_ids = [...mids.values()];
    for (const n of rec.notes) { n.payment = window.PBT_PAY.hasPayment(n.text); if (!n.date) rec.flags.push(`Note "${n.text.slice(0, 20)}…" không có ngày`); }
    setStep('đọc PDF');
    // 2) text of APP pdfs
    const pdfs = files.filter((x) => x.ext === 'pdf'); const scanned = [];
    for (const f of pdfs) {
      let pdf; try { pdf = await pdfOpen(f.file); } catch (e) { rec.flags.push(`${f.name}: PDF lỗi`); continue; }
      f.pdf = pdf;
      if (f.kind === 'APP') {
        const { lines, chars } = await pdfLines(pdf, 14);
        if (chars < 40) { scanned.push(f); f.scan = true; continue; }
        const app = P.parseAppText(lines, S.web.carriers || []);
        if (app && (app.app_date || app.eff_date)) {
          rec.apps.push({ ...app, src: f.name, year: f.year });
          if (!app.eff_date) rec.flags.push(`${f.name}: không thấy Effective Date`);
        } else rec.flags.push(`${f.name}: có chữ nhưng không đọc được application`);
        if (app && app.address && !rec.info.address) rec.addrSrc = `đơn có chữ ${f.name}`;
        rec.info = mergeInfo(rec.info, app);
      } else if (f.kind === 'ID' || f.kind === 'MEDICARE CARD') {
        const { lines, chars } = await pdfLines(pdf, 2); f.scan = chars < 40;
        if (!f.scan) addrCand(rec, P.pickAddress(lines.map((l) => l.text).join('\n')), f.name, 'pdf');
      } else {
        // SOA / HRA / other typed PDFs: the client's address is often on them
        try { const { lines, chars } = await pdfLines(pdf, 3); f.scan = chars < 40; if (chars >= 40) addrCand(rec, P.pickAddress(lines.map((l) => l.text).join('\n')), f.name, 'pdf'); } catch {}
      }
    }
    rec.appSugg = [];
    for (const f of scanned.slice(0, 3)) {
      if (!opts.ocr) { rec.flags.push(`${f.name}: bản scan, chỉ ghi tên file (bật OCR để thử đọc plan)`); continue; }
      setStep(`OCR đơn scan ${f.name}`);
      try {
        const s = await readScannedApp(f, rec);
        addrCand(rec, P.pickAddress(s.text || ''), f.name, 'ocr-app'); delete s.text;
        if (s.plan || s.carrier) rec.appSugg.push(s);
        rec.flags.push(`${f.name}: bản scan. ${s.carrier ? 'Carrier ' + s.carrier : 'không thấy carrier'}, ${s.plan ? 'plan ' + s.plan : 'không đọc được plan (' + s.why + ')'}, ngày app lấy theo ngày file (${s.app_date})`);
      } catch (e) { rec.flags.push(`${f.name}: bản scan, OCR lỗi (${e.message})`); }
    }
    // 3) match once with what we know; OCR only when it can help
    let m = P.matchFolder({ no: rec.no, name: rec.name }, rec.info, S.web.folders, S.db);
    const webHas = (w) => w && w.dob && w.medicare_no && w.address;
    const cards = files.filter((x) => (x.kind === 'ID' || x.kind === 'MEDICARE CARD') && (isImage(x.ext) || x.scan));
    const needOcr = opts.ocr && cards.length && !(m.status === 'ok' && webHas(m.web));
    if (needOcr) {
      const mbiAll = [];
      // other readings of the Medicare number in this folder: typed text of a downloaded application, notes, the web itself
      const extra = [];
      if (rec.info.medicare_no) extra.push({ mbi: rec.info.medicare_no, conf: 100, src: 'đơn tải về (có chữ)', kind: 'text' });
      for (const n of rec.notes) for (const x of P.findMbis(n.text)) {
        const before = n.text.slice(Math.max(0, n.text.toUpperCase().indexOf(x.mbi.slice(0, 4)) - 40), n.text.toUpperCase().indexOf(x.mbi.slice(0, 4)));
        if (!/\b(wife|husband|spouse|vo|chong|con|son|daughter)\b/i.test(P.nameKey(before))) extra.push({ mbi: x.mbi, conf: 55, src: 'note ' + (n.date || ''), kind: 'note' });
      }
      if (m.web && m.web.medicare_no && P.isMbi(m.web.medicare_no)) extra.push({ mbi: m.web.medicare_no, conf: 90, src: 'web', kind: 'web' });
      for (const f of cards) {
        const pages = f.ext === 'pdf' ? Math.min(f.pdf.numPages, 2) : 1;
        setStep(`OCR ${f.name}`);
        for (let p = 1; p <= pages; p++) {
          try {
            const canvases = f.ext === 'pdf' ? await pdfCanvases(f.pdf, p) : [await imageCanvas(f.file)];
            for (let ci = 0; ci < canvases.length; ci++) {
              const canvas = canvases[ci]; setStep(`OCR ${f.name}${canvases.length > 1 ? ` (${ci + 1}/${canvases.length})` : ''}`);
              const r = await ocrOne(canvas, rec.name);
              rec.ocr.push({ file: f.name + (pages > 1 ? ` p${p}` : '') + (canvases.length > 1 ? ` #${ci + 1}` : ''), conf: r.conf, dob: r.dob, nameOk: r.nameOk, mbis: r.mbis, snippet: r.text.replace(/\s+/g, ' ').slice(0, 900), thumb: thumb(canvas) });
              mbiAll.push(...r.mbis.map((x) => ({ ...x, nameOk: r.nameOk === true, src: f.name })));
              if (f.kind === 'ID') addrCand(rec, P.pickAddress(r.text), f.name, 'ocr-id');
              if (r.dob && !rec.info.dob && !(rec.sugg && rec.sugg.dob)) {
                if (r.dob.certain && r.conf >= 60) { rec.info.dob = r.dob.dob; rec.info.dobSrc = f.name; }
                else { rec.sugg = { ...(rec.sugg || {}), dob: r.dob.dob }; rec.flags.push(`DOB đọc từ ${f.name} (${r.dob.dob}): OCR chưa chắc, đã điền - mở để kiểm tra`); }
              }
            }
          } catch (e) { rec.flags.push(`${f.name}: OCR lỗi (${e.message})`); }
        }
      }
      const okOcr = mbiAll.filter((x) => x.dist !== null || x.nameOk);
      // two sources are better than one: if the card is not sure, read the first pages of a scanned application too
      let cons = P.consensusMbi([...extra, ...okOcr.map((x) => ({ mbi: x.mbi, conf: x.conf, src: x.src, kind: 'ocr' }))]);
      const isStrong = (k) => k && (k.exact >= 2 || k.kinds.includes('text') || (k.support.length >= 2 && k.exactKinds.some((x) => x === 'note' || x === 'web')));
      const strong0 = isStrong(cons);
      if (!strong0 && opts.ocr) {
        for (const f of files.filter((x) => x.kind === 'APP' && x.scan && x.pdf).slice(0, 2)) {
          try {
            setStep(`OCR đơn scan ${f.name} (tìm số Medicare)`);
            for (let p = 1; p <= Math.min(f.pdf.numPages, 3); p++) {
              const cv = (await pdfCanvases(f.pdf, p)).sort((a, b) => b.width * b.height - a.width * a.height)[0];
              const r = await recognizeOnce(cv, '6', rec.name);
              for (const x of r.mbis) okOcr.push({ ...x, src: f.name + ' p' + p, nameOk: r.nameOk === true });
              rec.ocr.push({ file: f.name + ' p' + p, conf: r.conf, dob: null, nameOk: r.nameOk, mbis: r.mbis, snippet: r.text.replace(/\s+/g, ' ').slice(0, 900), thumb: p === 1 ? thumb(cv) : '' });
            }
          } catch (e) { rec.flags.push(`${f.name}: OCR tìm số Medicare lỗi (${e.message})`); }
        }
        cons = P.consensusMbi([...extra, ...okOcr.map((x) => ({ mbi: x.mbi, conf: x.conf, src: x.src, kind: 'ocr' }))]);
      }
      const onlyNotes = cons && cons.kinds.every((k) => k === 'note' || k === 'web');
      const pk = cons && !onlyNotes ? { mbi: cons.mbi, conf: cons.ocrConf, repaired: false } : { mbi: null };
      if (cons && !onlyNotes) {
        const strong = isStrong(cons);
        if (strong) { rec.info.medicare_no = cons.mbi; rec.info.mbiConf = Math.max(cons.ocrConf, 90); rec.info.mbiSources = cons.support.length; }
        else if (!rec.info.medicare_no) {
          if (cons.ocrConf >= 75) { rec.info.medicare_no = cons.mbi; rec.info.mbiConf = cons.ocrConf; }
          else { rec.sugg = { ...(rec.sugg || {}), medicare_no: cons.mbi }; rec.flags.push(`Medicare # ${cons.mbi} đọc bằng OCR, độ tin cậy thấp (${cons.ocrConf}%): đã điền - mở để kiểm tra`); }
        }
        if (cons.support.length > 1) rec.flags.push(`Medicare # ${cons.mbi}: đối chiếu ${cons.support.length} nguồn (${cons.support.join(', ')})${cons.fixed ? ' - ký tự nhầm đã được sửa theo nguồn khác' : ''}`);
        if (cons.other.length) rec.flags.push(`Có số Medicare khác trong folder: ${cons.other.map((o) => o.mbi + ' (' + o.src + ')').join(', ')}`);
      }
      if (!pk.mbi && !onlyNotes && mbiAll.length) rec.flags.push('Thấy số Medicare nhưng tên trên thẻ không khớp folder: không điền');
      if (rec.ocr.some((o) => o.nameOk === false) && !rec.ocr.some((o) => o.nameOk)) rec.flags.push('Tên trên ID/thẻ không giống tên folder');
      m = P.matchFolder({ no: rec.no, name: rec.name }, rec.info, S.web.folders, S.db);
    } else if (opts.ocr && cards.length) rec.ocrSkipped = true;
    // still no address and the web has none: read pages 1-2 of the scanned SOA / application with OCR (layout 6 = whole page)
    if (opts.ocr && !rec.info.address && !rec.addrCands.length && !(m.web && m.web.address)) {
      const docs = files.filter((x) => x.pdf && x.scan && ['SOA', 'APP', 'HRA', 'OTHER'].includes(x.kind)).sort((a, b) => (a.kind === 'SOA' ? 0 : 1) - (b.kind === 'SOA' ? 0 : 1)).slice(0, 2);
      for (const f of docs) {
        if (rec.addrCands.length) break;
        for (let p = 1; p <= Math.min(f.pdf.numPages, 2) && !rec.addrCands.length; p++) {
          try {
            setStep(`OCR ${f.name} trang ${p} (tìm địa chỉ)`);
            const cv = (await pdfCanvases(f.pdf, p)).sort((a, b) => b.width * b.height - a.width * a.height)[0];
            const r = await recognizeOnce(cv, '6', rec.name);
            addrCand(rec, P.pickAddress(r.text), `${f.name} trang ${p}`, f.kind === 'APP' ? 'ocr-app' : 'ocr-doc');
            rec.ocr.push({ file: `${f.name} p${p} (địa chỉ)`, conf: r.conf, dob: null, nameOk: r.nameOk, mbis: r.mbis || [], snippet: r.text.replace(/\s+/g, ' ').slice(0, 900), thumb: thumb(cv) });
          } catch (e) { rec.flags.push(`${f.name}: OCR tìm địa chỉ lỗi (${e.message})`); }
        }
      }
    }
    // address: typed application > typed PDF (SOA ...) > driver licence (OCR) > scanned application (OCR) > newest note
    for (const n of [...rec.notes].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))) addrCand(rec, P.pickAddress(n.text.replace(/[,;]\s*(?=[A-Z][a-z]+\s*,?\s*CA\b)/g, '\n')), 'note ' + (n.date || ''), 'note');
    if (!rec.info.address && rec.addrCands.length) {
      const rank = { pdf: 0, 'ocr-id': 1, 'ocr-app': 2, 'ocr-doc': 2, note: 3 };
      rec.addrSugg = [...rec.addrCands].sort((a, b) => rank[a.kind] - rank[b.kind])[0];
    }
    rec.match = m;
    if (m.status !== 'review') finalize(rec, m);
  }
  function addrCand(rec, a, src, kind) {
    if (!a) return;
    const k = `${a.address}|${a.zip}`; const had = rec.addrCands.find((x) => `${x.address}|${x.zip}` === k);
    if (had) { had.more = (had.more || 0) + 1; return; }
    rec.addrCands.push({ address: a.address, city: a.city, state: a.state, zip: a.zip, src, kind });
  }
  const mergeInfo = (info, a) => { const o = { ...info }; if (!a) return o; for (const k of ['dob', 'medicare_no', 'phone', 'address', 'city', 'state', 'zip']) if (a[k] && !o[k]) o[k] = a[k]; return o; };

  // decide the target folder + what to fill / add
  function finalize(rec, m) {
    rec.final = null; rec.skip = false; rec.fill = {}; rec.conflicts = [];
    let target = m.target; let web = m.web || null; let isNew = m.status === 'new'; let fixName = false; let how = m.how || 'folder_no';
    const c = rec.choice;
    if (m.status === 'review' && !c) return;
    if (c) {   // your choice (review list, or "Đổi cách khớp" in the folder details) wins over the automatic match
      if (c === 'skip') { rec.skip = true; return; }
      if (c === 'new' || c.startsWith('newno:')) {
        const k = c === 'new' ? { folder_no: rec.no, sfx: 'X' } : parseKey(c.slice(6));
        target = { folder_no: k.folder_no, sfx: k.sfx }; web = null; isNew = true; how = 'new';
      } else {
        fixName = c.startsWith('fix:'); const id = fixName ? c.slice(4) : c;
        web = S.web.folders.find((w) => String(w.id) === String(id));
        if (!web) { rec.choice = null; return finalize(rec, m); }
        target = { folder_no: web.folder_no, sfx: web.sfx || '' }; isNew = false; how = 'chọn tay';
        if (fixName && P.nameKey(web.name) === P.nameKey(rec.name)) fixName = false;
      }
    }
    const newName = String(rec.name || '').trim().toUpperCase();
    rec.final = { folder_no: target.folder_no, sfx: target.sfx, name: fixName ? newName : web ? web.name : newName, how, isNew, fixName, webName: web ? web.name : null };
    if (isNew && S.web.folders.some((w) => w.folder_no === target.folder_no && (w.sfx || '') === target.sfx)) rec.final.taken = true;
    rec.web = web;
    const info = { ...rec.info };
    if (!info.address && rec.addrSugg && rec.addrAccept !== false) for (const k of ['address', 'city', 'state', 'zip']) info[k] = rec.addrSugg[k];
    for (const k of Object.keys(rec.sugg || {})) if (!rec.accept || rec.accept[k] !== false) info[k] = rec.sugg[k];   // OCR guesses are used unless you un-tick them
    const fill = {};
    for (const k of ['dob', 'medicare_no', 'phone', 'address', 'city', 'state', 'zip']) {
      if (!info[k]) continue;
      if (['city', 'state', 'zip'].includes(k) && web && web.address && String(web.address).trim()) continue;   // web has its own address: do not mix parts
      const cur = web ? web[k] : null;
      if (cur && String(cur).trim()) { if (String(cur).toUpperCase() !== String(info[k]).toUpperCase() && ['dob', 'medicare_no'].includes(k)) rec.conflicts.push(`${k === 'dob' ? 'Ngày sinh' : 'Medicare #'}: web ${cur}, máy ${info[k]} (giữ giá trị trên web)`); continue; }
      fill[k] = info[k];
    }
    rec.fill = fill;
    const addrKey = (a) => P.nameKey(`${a.address || ''} ${a.zip || ''}`).replace(/[^a-z0-9]/g, '');
    rec.addrDiff = !!(web && web.address && info.address && addrKey(web) !== addrKey(info));
    rec.fixAddr = rec.addrDiff && rec.addrFixWanted ? { address: info.address, city: info.city || null, state: info.state || null, zip: info.zip || null } : null;
    if (rec.addrDiff && !rec.fixAddr) rec.conflicts.push(`Địa chỉ: web ${web.address}, ${web.city || ''} ${web.zip || ''}; máy ${info.address}, ${info.city || ''} ${info.zip || ''} (giữ địa chỉ trên web)`);
    const have = web ? web.apps || [] : [];
    const day = (iso) => Date.parse(iso + 'T12:00:00Z') / 86400000;
    for (const s of rec.appSugg || []) {
      // default: add it only when the web has no application near that date (the tracker usually has it already)
      s.near = have.some((x) => [x.app_date, x.eff_date].some((d) => d && Math.abs(day(d) - day(s.app_date)) <= 150));
      if (s.accept === undefined) s.accept = !s.near;
    }
    rec.apps = (rec.apps || []).filter((a) => !a.fromScan);
    for (const s of rec.appSugg || []) if (s.accept) rec.apps.push({ app_date: s.app_date, eff_date: null, carrier: s.carrier, plan: s.plan, src: s.src, fromScan: true });
    for (const a of rec.apps) a.exists = have.some((x) => (a.eff_date ? x.eff_date === a.eff_date : x.app_date === a.app_date));
    applyAuthors(rec);
  }
  const parseKey = (t) => { const m = /^\s*(\d{1,6})\s*(X?)\s*$/i.exec(String(t || '')); return m ? { folder_no: Number(m[1]), sfx: m[2] ? 'X' : '' } : null; };
  const keyOf = (w) => `${w.folder_no}${w.sfx || ''}`;
  // every way this folder can go: web folders that fit (keep web name / fix web name to the computer name), new folder, skip
  function choiceOptions(r, i, auto) {
    const c = r.choice || ''; const sel = (v) => (c === v ? 'selected' : '');
    const cands = [...((r.match && r.match.candidates) || [])];
    if (r.match && r.match.web && !cands.some((x) => String(x.id) === String(r.match.web.id))) cands.unshift({ id: r.match.web.id, key: keyOf(r.match.web), name: r.match.web.name, why: 'tự khớp' });
    for (const w of r.extra || []) if (!cands.some((x) => String(x.id) === String(w.id))) cands.push({ id: w.id, key: keyOf(w), name: w.name, why: 'chọn tay' });
    const nm = String(r.name || '').toUpperCase();
    let h = auto ? `<option value="" ${sel('')}>Tự động (${esc(autoText(r))})</option>` : `<option value="">Chọn…</option>`;
    for (const x of cands) {
      h += `<option value="${esc(x.id)}" ${sel(String(x.id))}>Dùng Folder # ${esc(x.key)} - ${esc(x.name)} (${esc(x.why)}, giữ tên trên web)</option>`;
      if (P.nameKey(x.name) !== P.nameKey(nm)) h += `<option value="fix:${esc(x.id)}" ${sel('fix:' + x.id)}>Dùng Folder # ${esc(x.key)} và SỬA tên trên web: ${esc(x.name)} → ${esc(nm)}</option>`;
    }
    h += `<option value="new" ${sel('new')}>Tạo folder mới ${r.no}X - ${esc(nm)}</option>`;
    if (c.startsWith('newno:')) h += `<option value="${esc(c)}" selected>Tạo folder mới ${esc(c.slice(6))} - ${esc(nm)}</option>`;
    h += `<option value="?newno">Tạo folder mới, tự nhập số…</option><option value="?other">Dùng Folder # khác trên web (nhập số)…</option>`;
    h += `<option value="skip" ${sel('skip')}>Bỏ qua folder này</option>`;
    return `<select data-rv="${i}" style="max-width:100%">${h}</select>`;
  }
  function autoText(r) {
    const m = r.match || {};
    if (m.status === 'new') return `tạo folder mới ${m.target.folder_no}${m.target.sfx}`;
    if (m.status === 'review') return 'cần xem lại';
    return m.web ? `Folder # ${keyOf(m.web)} - ${m.web.name}` : '';
  }
  function applyAuthors(rec) {
    const users = S.web.users || [];
    for (const n of rec.notes) {
      const raw = (n.by || '').trim(); const pick = S.authorPick[P.nameKey(raw)];
      const r = pick !== undefined ? { name: pick || raw, mapped: true } : P.mapAuthor(raw, users, S.aliases);
      n.byFinal = r.name; n.mapped = r.mapped;
    }
  }

  // ---------- run ----------
  async function run() {
    if (S.running) return;
    if (!S.web) return alert('Chọn file export từ web trước.');
    if (!S.disk.length) return alert('Chọn thư mục clients trước.');
    S.running = true; S.stop = false; S.done = false; S.recs = []; S.db = $('#db').value; render();
    const opts = { ocr: $('#ocr').checked };
    const total = S.disk.length; const t0 = Date.now();
    for (let i = 0; i < total; i++) {
      if (S.stop) break;
      const d = S.disk[i]; const rec = { key: d.key, no: d.no, name: d.name, files: d.files };
      S.recs.push(rec);
      $('#prog').style.width = `${Math.round((i / total) * 100)}%`;
      S.cur = `Đang đọc ${i + 1}/${total}: ${d.key}`;
      if (i >= 3) { const per = (Date.now() - t0) / i; const left = Math.round((per * (total - i)) / 60000); S.eta = ` · còn khoảng ${left} phút`; } else S.eta = '';
      setStep('bắt đầu');
      try { await processFolder(rec, opts); } catch (e) { rec.flags = [...(rec.flags || []), `Lỗi: ${e.message}`]; rec.match = { status: 'review', kind: 'error', candidates: [], reasons: [e.message] }; }
      if (i % 3 === 0 || i === total - 1) renderResults();
    }
    S.running = false; S.done = true; $('#prog').style.width = '100%';
    $('#progtxt').textContent = (S.stop ? 'Đã dừng. ' : 'Xong. ') + `${S.recs.length}/${total} folder, ${Math.round((Date.now() - t0) / 1000)} giây.`;
    render();
  }

  // ---------- screen ----------
  function counts() {
    const c = { ok: 0, nw: 0, review: 0, skip: 0, notes: 0, pay: 0, guessed: 0, apps: 0, appsHave: 0, ocrCheck: 0, fix: 0, taken: 0, addr: 0 };
    for (const r of S.recs) {
      if (r.skip) { c.skip++; continue; }
      if (r.sugg || r.addrSugg || (r.appSugg || []).length) c.ocrCheck++;
      if (r.match?.status === 'review' && !r.choice) c.review++;
      else if (r.final?.isNew) c.nw++; else if (r.final) c.ok++;
      if (r.fixAddr) c.fixAddr = (c.fixAddr || 0) + 1;
      if (r.final?.fixName) c.fix++; if (r.final?.taken) c.taken++; if (r.final && r.fill && r.fill.address) c.addr++;
      for (const n of r.notes || []) { c.notes++; if (n.payment) c.pay++; if (n.guessed) c.guessed++; }
      for (const a of r.apps || []) a.exists ? c.appsHave++ : c.apps++;
    }
    return c;
  }
  function badge(r) {
    if (!r.match) return '<span class="b gray">đang đọc</span>';
    if (r.skip) return '<span class="b gray">bỏ qua</span>';
    if (r.match.status === 'review' && !r.choice) return '<span class="b warn">cần xem lại</span>';
    const f = r.final; if (!f) return '';
    const key = `${f.folder_no}${f.sfx}`;
    if (f.isNew) return `<span class="b blue">mới ${esc(key)}</span>${f.taken ? ' <span class="b warn">số này đã có trên web</span>' : ''}`;
    const how = { folder_no: 'Folder #', name: 'tên', 'name+dob': 'tên+DOB', dob: 'DOB', medicare: 'Medicare #' }[f.how] || f.how;
    return `<span class="b ok">khớp ${esc(key)} (${how})</span>${f.fixName ? ` <span class="b blue">sửa tên web</span>` : ''}`;
  }
  function rowHtml(r, i) {
    const n = r.notes || []; const pay = n.filter((x) => x.payment).length; const gu = n.filter((x) => x.guessed).length;
    const apps = r.apps || []; const add = apps.filter((a) => !a.exists).length;
    const eff = { ...(r.info || {}) }; const guess = {}; for (const k of Object.keys(r.sugg || {})) if (!r.accept || r.accept[k] !== false) { if (!eff[k]) { eff[k] = r.sugg[k]; guess[k] = true; } }
    const ocr = (r.ocr || []).length ? `${eff.dob ? 'DOB ' + esc(eff.dob) + (guess.dob ? ' (OCR chưa chắc)' : '') + ' · ' : ''}${eff.medicare_no ? 'MBI ' + esc(eff.medicare_no) + (guess.medicare_no ? ' (OCR chưa chắc)' : r.info.mbiSources > 1 ? ` (đối chiếu ${r.info.mbiSources} nguồn)` : r.info.mbiRepaired ? ' (đã sửa ký tự)' : '') : 'không thấy MBI'}` : r.ocrSkipped ? 'bỏ qua (web đã đủ)' : '';
    const flags = [...(r.flags || []), ...(r.conflicts || [])];
    const sg = r.sugg ? ' · <span class="gu">mở để kiểm tra</span>' : '';
    return `<tr data-i="${i}" class="rowm"><td><b>${r.no}</b> ${esc(r.name)}</td><td>${badge(r)}</td>
      <td>${n.length ? `${n.length}${pay ? ` · <span class="pay">${pay} payment</span>` : ''}${gu ? ` · <span class="gu">${gu} ngày đoán</span>` : ''}` : '-'}</td>
      <td>${apps.length ? `${add} thêm${apps.length - add ? ` · ${apps.length - add} đã có` : ''}` : '-'}</td>
      <td>${(r.fileList || []).length}</td><td>${ocr}${sg}</td><td class="small">${flags.length ? esc(flags.length + ' ghi chú') : ''}</td></tr>`;
  }
  function detailHtml(r) {
    const n = (r.notes || []).map((x) => `<tr><td class="nw">${esc(x.date || '(không ngày)')}${x.guessed ? '*' : ''}</td><td>${esc(x.byFinal || '')}${x.mapped === false ? ' <span class="gu">chưa map</span>' : ''}</td><td>${esc(x.text.slice(0, 160))}${x.payment ? ' <span class="pay">[payment]</span>' : ''}</td></tr>`).join('');
    const fl = [...(r.flags || []), ...(r.conflicts || []), ...((r.match && r.match.reasons) || [])].map((x) => `<div>• ${esc(x)}</div>`).join('');
    const o = (r.ocr || []).map((x) => `<div><b>${esc(x.file)}</b>: tin cậy ${x.conf}% · ${x.dob ? 'DOB ' + esc(x.dob.dob) : 'không thấy DOB'} · ${x.mbis.length ? x.mbis.map((m) => esc(m.mbi) + (m.conf ? ` (${m.conf}%)` : '')).join(', ') : 'không thấy MBI'} · tên ${x.nameOk === null ? '?' : x.nameOk ? 'khớp' : 'KHÔNG khớp'}<div class="small" style="display:flex;gap:10px;align-items:flex-start;margin:4px 0"><img src="${x.thumb || ''}" style="width:180px;border:1px solid #cbd5e1;border-radius:4px"><span>Tool đọc được: ${esc(x.snippet || '(không có chữ)')}</span></div></div>`).join('');
    const ap = (r.apps || []).map((a) => `<div>${esc(a.src)}: app ${esc(a.app_date || '?')} · eff ${esc(a.eff_date || '?')} · ${esc(a.carrier || '?')} · ${esc(a.plan || '?')} ${a.exists ? '(đã có trên tracker)' : '(sẽ thêm)'}</div>`).join('');
    const mi = (r.member_ids || []).map((m) => `<div>Member ID ${esc(m.member_id)} ${esc(m.carrier || '')}</div>`).join('');
    const asg = (r.appSugg || []).map((s, k) => `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;margin:4px 0"><label><input type="checkbox" data-as="${k}" data-i="${S.recs.indexOf(r)}" ${s.accept ? 'checked' : ''}> Thêm application từ bản scan <b>${esc(s.src)}</b>: ${esc(s.carrier || 'carrier ?')} · ${esc(s.plan || 'plan ?')} · ngày app ${esc(s.app_date)} (lấy theo ngày file)${s.near ? ' <span class="gu">trên web đã có application gần ngày này</span>' : ''}</label>${s.thumb ? `<div><img src="${s.thumb}" style="width:260px;border:1px solid #cbd5e1;margin-top:6px"></div>` : ''}</div>`).join('');
    const KIND = { pdf: 'file có chữ', 'ocr-id': 'OCR bằng lái / ID', 'ocr-app': 'OCR đơn scan', 'ocr-doc': 'OCR giấy tờ scan', note: 'note' };
    const fa = r.final ? r.fill || {} : {};
    const addrTxt = (a) => `${esc(a.address)}, ${esc(a.city || '')} ${esc(a.state || '')} ${esc(a.zip || '')}`;
    const ad = r.info && r.info.address ? `<div><b>Địa chỉ:</b> ${addrTxt(r.info)} <span class="small">(${esc(r.addrSrc || 'đơn có chữ')})</span>${fa.address ? ' · sẽ điền lên web' : r.web && r.web.address ? ' · web đã có địa chỉ, không đổi' : ''}</div>`
      : r.addrSugg ? `<label><input type="checkbox" data-addr="${S.recs.indexOf(r)}" ${r.addrAccept !== false ? 'checked' : ''}> <b>Địa chỉ</b> (${esc(KIND[r.addrSugg.kind])}: ${esc(r.addrSugg.src)}): <b>${addrTxt(r.addrSugg)}</b>${fa.address ? ' · sẽ điền lên web' : r.web && r.web.address ? ' · web đã có địa chỉ, không đổi' : ''} - bỏ tick nếu sai</label>`
      : `<div class="small">Không thấy địa chỉ trong folder${r.web && r.web.address ? ' (web đã có)' : ''}.</div>`;
    const adFix = r.addrDiff || r.fixAddr ? `<label><input type="checkbox" data-addrfix="${S.recs.indexOf(r)}" ${r.addrFixWanted ? 'checked' : ''}> <b>Sửa địa chỉ trên web</b> theo máy (web đang ghi: ${esc(r.web.address)}, ${esc(r.web.city || '')} ${esc(r.web.zip || '')})</label>` : '';
    const adOther = (r.addrCands || []).filter((a) => !r.addrSugg || a !== r.addrSugg).length && !(r.info && r.info.address) ? `<div class="small">Địa chỉ khác thấy trong folder: ${(r.addrCands || []).filter((a) => a !== r.addrSugg).map((a) => `${addrTxt(a)} (${esc(a.src)})`).join('; ')}</div>` : '';
    const sg = Object.entries(r.sugg || {}).map(([k, v]) => `<label><input type="checkbox" data-sg="${k}" data-i="${S.recs.indexOf(r)}" ${!r.accept || r.accept[k] !== false ? 'checked' : ''}> OCR đã điền ${k === 'dob' ? 'ngày sinh' : 'Medicare #'}: <b>${esc(v)}</b> (độ tin cậy chưa cao - bỏ tick nếu sai)</label>`).join('');
    const i = S.recs.indexOf(r);
    const ch = r.match ? `<div class="chg"><b>Đổi cách khớp:</b> ${choiceOptions(r, i, r.match.status !== 'review')}${r.final && r.final.fixName ? `<div class="small">Khi import, tên trên web của Folder # ${esc(r.final.folder_no + r.final.sfx)} sẽ đổi từ <b>${esc(r.final.webName)}</b> thành <b>${esc(r.final.name)}</b> (tên cũ ghi vào Audit log).</div>` : ''}</div>` : '';
    return `<tr class="det"><td colspan="7"><div class="detbox">${ch}${ad}${adFix}${adOther}${fl}${asg}${sg}${ap}${mi}${o}${n ? `<table class="mini"><tbody>${n}</tbody></table>` : ''}<div class="small">Ghi chú ngày có dấu * là ngày được đoán theo thứ tự.</div></div></td></tr>`;
  }
  function renderResults() {
    const c = counts();
    $('#sum').innerHTML = `<span class="chip"><b>${c.ok}</b> khớp</span><span class="chip"><b>${c.nw}</b> folder mới</span><span class="chip ${c.review ? 'warn' : ''}"><b>${c.review}</b> cần xem lại</span>${c.fix ? `<span class="chip"><b>${c.fix}</b> sửa tên trên web</span>` : ''}${c.taken ? `<span class="chip warn"><b>${c.taken}</b> folder mới trùng số đã có trên web (mở để đổi)</span>` : ''}${c.skip ? `<span class="chip"><b>${c.skip}</b> bỏ qua</span>` : ''}${c.ocrCheck ? `<span class="chip"><b>${c.ocrCheck}</b> folder có OCR đã điền tự động (mở để kiểm tra)</span>` : ''}
      <span class="chip"><b>${c.notes}</b> notes (${c.pay} payment, ${c.guessed} ngày đoán)</span><span class="chip"><b>${c.addr}</b> địa chỉ sẽ điền</span>${c.fixAddr ? `<span class="chip"><b>${c.fixAddr}</b> sửa địa chỉ trên web</span>` : ''}<span class="chip"><b>${c.apps}</b> application mới (${c.appsHave} đã có)</span>`;
    const open = new Set([...document.querySelectorAll('tr.det')].map((x) => x.previousElementSibling?.dataset.i));
    $('#rows').innerHTML = S.recs.map((r, i) => rowHtml(r, i) + (open.has(String(i)) ? detailHtml(r) : '')).join('');
    renderReview(); renderAuthors();
    $('#dl').disabled = !(S.done && c.review === 0 && c.taken === 0 && S.recs.some((r) => r.final));
    $('#dlcsv').disabled = !S.recs.length;
  }
  function renderReview() {
    const list = S.recs.map((r, i) => ({ r, i })).filter(({ r }) => r.match && r.match.status === 'review');
    $('#reviewHead').textContent = `Cần xem lại (${list.filter(({ r }) => !r.choice).length})`;
    if (!list.length) { $('#review').innerHTML = '<div class="muted">Không có. Chỉ hiện khi có ca mơ hồ: nhiều folder cùng khớp, cùng số nhưng tên khác, hoặc cùng ngày sinh nhưng tên khác.</div>'; return; }
    $('#review').innerHTML = list.map(({ r, i }) => `<div class="rv ${r.choice ? 'done' : ''}"><div><b>${r.no} ${esc(r.name)}</b>: ${esc((r.match.reasons || []).join('; '))}</div>
      ${choiceOptions(r, i, false)}</div>`).join('');
  }
  function renderAuthors() {
    const users = S.web?.users || []; const seen = new Map();
    for (const r of S.recs) for (const n of r.notes || []) { const raw = (n.by || '').trim(); if (!raw) continue; const k = P.nameKey(raw); if (!seen.has(k)) seen.set(k, { raw, mapped: n.mapped, to: n.byFinal, n: 0 }); seen.get(k).n++; }
    if (!seen.size) { $('#authors').innerHTML = '<div class="muted">Chưa có.</div>'; return; }
    $('#authors').innerHTML = `<table class="mini"><thead><tr><th>Trong notes</th><th>Số note</th><th>User trên web</th></tr></thead><tbody>${[...seen.entries()].map(([k, v]) => `<tr><td>${esc(v.raw)}</td><td>${v.n}</td><td><select data-au="${esc(k)}"><option value="">${v.mapped ? '' : 'Giữ chữ gốc: ' + esc(v.raw)}</option>${users.map((u) => `<option ${v.to === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
  }
  function render() {
    $('#run').disabled = S.running; $('#stop').style.display = S.running ? '' : 'none';
    $('#webinfo').textContent = S.web ? `Web: ${S.web.folders.length} folder, ${(S.web.users || []).length} user` : 'chưa chọn';
    $('#diskinfo').textContent = S.disk.length ? `${S.disk.length} folder khách, ${S.disk.reduce((a, d) => a + d.files.length, 0)} file${S.skippedFiles ? ` (${S.skippedFiles} file ngoài folder khách, bỏ qua)` : ''}` : 'chưa chọn (hoặc không thấy folder dạng "123. TEN")';
    renderResults();
  }

  // ---------- events ----------
  const isClientDir = (p) => !!P.parseFolderName(p) && /^\s*\d{1,6}\s*[.\-]\s*\S/.test(p) && /[A-Za-z\u00C0-\u1EF9]/.test(p);
  $('#pickDir').addEventListener('change', (e) => {
    const files = [...e.target.files].filter((f) => !/^(~\$|\.|thumbs\.db$|desktop\.ini$)/i.test(f.name));
    // which depth holds the client folders? the one with the most different folders named "123. NAME"
    const perDepth = new Map();
    for (const f of files) {
      const parts = (f.webkitRelativePath || f.name).split('/');
      parts.slice(0, -1).forEach((p, i) => { if (isClientDir(p)) { if (!perDepth.has(i)) perDepth.set(i, new Set()); perDepth.get(i).add(parts.slice(0, i + 1).join('/')); } });
    }
    let depth = -1, most = 0; for (const [d, set] of perDepth) if (set.size > most) { most = set.size; depth = d; }
    const map = new Map();
    for (const f of files) {
      const parts = (f.webkitRelativePath || f.name).split('/');
      if (depth < 0 || parts.length - 1 <= depth || !isClientDir(parts[depth])) continue;
      const key = parts[depth]; const full = parts.slice(0, depth + 1).join('/');
      if (!map.has(full)) map.set(full, { key, ...P.parseFolderName(key), files: [] });
      Object.defineProperty(f, 'relName', { value: parts.slice(depth + 1).join('/') }); map.get(full).files.push(f);
    }
    S.disk = [...map.values()].sort((a, b) => a.no - b.no || a.key.localeCompare(b.key));
    S.skippedFiles = files.length - S.disk.reduce((a, d) => a + d.files.length, 0);
    render();
  });
  $('#pickWeb').addEventListener('change', async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (d.format !== 'pb-medicare-export') throw new Error('Đây không phải file export từ web.');
      S.web = d; render();
    } catch (x) { alert(x.message); }
  });
  $('#run').addEventListener('click', run);
  $('#stop').addEventListener('click', () => { S.stop = true; });
  $('#rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr.rowm'); if (!tr) return; const nx = tr.nextElementSibling;
    if (nx && nx.classList.contains('det')) nx.remove(); else tr.insertAdjacentHTML('afterend', detailHtml(S.recs[Number(tr.dataset.i)]));
  });
  document.addEventListener('change', (e) => {
    const rv = e.target.closest('[data-rv]'); if (rv) {
      const r = S.recs[Number(rv.dataset.rv)]; let v = rv.value || null;
      if (v === '?newno') {
        const k = parseKey(prompt(`Số folder mới cho ${r.no} ${r.name} (vd 1254 hoặc 254X):`, `${r.no}X`) || '');
        if (!k) { renderResults(); return; }
        const used = S.web.folders.find((w) => w.folder_no === k.folder_no && (w.sfx || '') === k.sfx) || S.recs.find((x) => x !== r && x.final && x.final.isNew && x.final.folder_no === k.folder_no && x.final.sfx === k.sfx);
        if (used) { alert(`Folder # ${k.folder_no}${k.sfx} đã có (${used.name}). Chọn số khác, hoặc dùng "Dùng Folder # khác".`); renderResults(); return; }
        v = `newno:${k.folder_no}${k.sfx}`;
      } else if (v === '?other') {
        const k = parseKey(prompt(`Dùng Folder # nào trên web cho ${r.no} ${r.name}? (vd 254 hoặc 674X)`, '') || '');
        const w = k && S.web.folders.find((x) => x.folder_no === k.folder_no && (x.sfx || '') === k.sfx);
        if (!w) { if (k) alert('Không thấy folder này trong file export từ web.'); renderResults(); return; }
        r.extra = [...(r.extra || []), w]; v = String(w.id);
      }
      r.choice = v; finalize(r, r.match); renderResults(); return;
    }
    const afx = e.target.closest('[data-addrfix]'); if (afx) { const r = S.recs[Number(afx.dataset.addrfix)]; r.addrFixWanted = afx.checked; finalize(r, r.match); renderResults(); return; }
    const adb = e.target.closest('[data-addr]'); if (adb) { const r = S.recs[Number(adb.dataset.addr)]; r.addrAccept = adb.checked; finalize(r, r.match); renderResults(); return; }
    const sgb = e.target.closest('[data-sg]'); if (sgb) { const r = S.recs[Number(sgb.dataset.i)]; r.accept = { ...(r.accept || {}), [sgb.dataset.sg]: sgb.checked }; finalize(r, r.match); renderResults(); return; }
    const asb = e.target.closest('[data-as]'); if (asb) { const r = S.recs[Number(asb.dataset.i)]; r.appSugg[Number(asb.dataset.as)].accept = asb.checked; finalize(r, r.match); renderResults(); return; }
    const au = e.target.closest('[data-au]'); if (au) { S.authorPick[au.dataset.au] = au.value; for (const r of S.recs) if (r.final) applyAuthors(r); renderResults(); }
  });
  const asciiJson = (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  $('#dl').addEventListener('click', () => {
    for (const r of S.recs) if (r.final) applyAuthors(r);
    const res = P.buildResult(S.recs, S.db);
    download('medicare-import-result.json', asciiJson(res), 'application/json');
  });
  $('#dlcsv').addEventListener('click', () => {
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const head = ['Folder máy', 'Tên', 'Kết quả', 'Folder # trên web', 'Notes', 'Payment', 'Ngày đoán', 'App thêm', 'App đã có', 'File', 'DOB', 'Medicare #', 'Địa chỉ', 'Nguồn địa chỉ', 'Ghi chú'];
    const rows = S.recs.map((r) => [r.no, r.name, r.skip ? 'bỏ qua' : r.match?.status === 'review' && !r.choice ? 'cần xem lại' : r.final?.isNew ? 'mới' : r.final?.fixName ? 'khớp + sửa tên web (' + r.final.webName + ')' : 'khớp', r.final ? `${r.final.folder_no}${r.final.sfx}` : '', (r.notes || []).length, (r.notes || []).filter((n) => n.payment).length, (r.notes || []).filter((n) => n.guessed).length,
      (r.apps || []).filter((a) => !a.exists).length, (r.apps || []).filter((a) => a.exists).length, (r.fileList || []).length, r.info?.dob || '', r.info?.medicare_no || '', (() => { const a = r.info?.address ? r.info : r.addrSugg; return a ? `${a.address}, ${a.city || ''} ${a.state || ''} ${a.zip || ''}` : ''; })(), r.info?.address ? (r.addrSrc || 'đơn có chữ') : r.addrSugg ? r.addrSugg.src : '', [...(r.flags || []), ...(r.conflicts || []), ...((r.match && r.match.reasons) || [])].join(' | ')]);
    download('medicare-report.csv', '\ufeff' + [head, ...rows].map((x) => x.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  });
  $('#aliasText').value = Object.entries(S.aliases).map(([k, v]) => `${k} = ${v}`).join('\n');
  $('#aliasText').addEventListener('change', (e) => {
    const al = {}; for (const line of e.target.value.split('\n')) { const m = /^(.+?)\s*=\s*(.+)$/.exec(line.trim()); if (m) al[m[1].trim()] = m[2].trim(); }
    S.aliases = al; for (const r of S.recs) if (r.final) applyAuthors(r); renderResults();
  });
  window.PBT_APP = { S, processFolder, run, pdfCanvases, pdfOpen, imageCanvas, ocrOne, recognizeOnce, getOcr, tickedOption, readScannedApp }; // for tests
  render();
})();
