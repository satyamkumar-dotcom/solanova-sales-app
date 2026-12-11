/* PDF maker. Pages are drawn on a canvas (so ₹ and Hindi text work) and wrapped
   into a PDF file. No library and no internet needed. Everything is synchronous,
   so the phone's Share menu can open in the same tap. */
const PW = 1240, PH = 1754, PM = 80, CW = PW - PM * 2, NAVY = '#040c4b', INK = '#0b1140', MUT = '#6b7194', LINE = '#e3e5f0', ORG = '#ff611a';

function pdfDoc() {
  const cv = document.createElement('canvas');
  cv.width = PW; cv.height = PH;
  const x = cv.getContext('2d'), pages = [];
  const d = { y: 0, x, pages };
  const font = (size, bold, italic) => { x.font = `${italic ? 'italic ' : ''}${bold ? 600 : 400} ${size}px Inter, "Noto Sans Devanagari", system-ui, sans-serif`; };
  const blank = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); x.textBaseline = 'top'; d.y = PM; };
  const flush = () => {
    if (d.mark) { x.save(); x.translate(PW / 2, PH / 2); x.rotate(-Math.PI / 4); font(88, true); x.fillStyle = 'rgba(200,30,30,.28)'; x.textAlign = 'center'; x.fillText(d.mark, 0, 0); x.restore(); }
    font(18); x.fillStyle = MUT; x.textAlign = 'right';
    x.fillText('Page ' + (pages.length + 1), PW - PM, PH - 48);
    x.textAlign = 'left';
    pages.push(cv.toDataURL('image/jpeg', 0.9));
  };
  d.newPage = () => { flush(); blank(); };
  d.ensure = h => { if (d.y + h > PH - PM) { d.newPage(); return true; } return false; };
  d.wrap = (text, width, size, bold, italic) => {
    font(size, bold, italic);
    const out = [];
    for (const para of String(text ?? '').split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? line + ' ' + word : word;
        if (x.measureText(next).width <= width) { line = next; continue; }
        if (line) { out.push(line); line = ''; }
        while (x.measureText(word).width > width && word.length > 1) {
          let n = word.length - 1;
          while (n > 1 && x.measureText(word.slice(0, n)).width > width) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      out.push(line);
    }
    return out;
  };
  d.draw = (str, px, py, o = {}) => {
    font(o.size || 22, o.bold, o.italic);
    x.fillStyle = o.color || INK; x.textAlign = o.align || 'left';
    x.fillText(str, px, py);
    x.textAlign = 'left';
  };
  d.text = (str, o = {}) => {
    const size = o.size || 22, lh = Math.round(size * 1.45), px = o.x ?? PM;
    for (const line of d.wrap(str, o.width || CW, size, o.bold, o.italic)) {
      d.ensure(lh);
      d.draw(line, px, d.y, o);
      d.y += lh;
    }
  };
  d.heading = str => { d.ensure(190); d.y += 18; d.text(str, { size: 24, bold: true, color: NAVY }); d.y += 4; };
  d.rule = (color, thick) => { x.fillStyle = color || LINE; x.fillRect(PM, d.y, CW, thick || 2); d.y += thick || 2; };
  /* cols: [{w: share of width, h: header text, a: 'right'}] */
  d.table = (cols, rows, o = {}) => {
    const size = o.size || 20, lh = Math.round(size * 1.4), total = cols.reduce((s, c) => s + c.w, 0);
    let px = PM;
    const pos = cols.map(c => { const w = CW * c.w / total, p = { x: px, w, a: c.a }; px += w; return p; });
    const cells = (vals, bold) => {
      const wrapped = vals.map((v, i) => d.wrap(v, pos[i].w - (pos[i].a === 'right' ? 22 : 14), size, bold || (o.boldCol === i)));
      return { wrapped, h: Math.max(...wrapped.map(w => w.length)) * lh + 14 };
    };
    const paint = (c, bold) => {
      c.wrapped.forEach((lines, i) => lines.forEach((l, j) => {
        const right = pos[i].a === 'right';
        d.draw(l, right ? pos[i].x + pos[i].w - (i === pos.length - 1 ? 4 : 18) : pos[i].x + 2, d.y + 7 + j * lh, { size, bold: bold || o.boldCol === i, align: right ? 'right' : 'left' });
      }));
      d.y += c.h;
    };
    const header = () => {
      if (!cols.some(c => c.h)) return;
      const c = cells(cols.map(c => c.h || ''), true);
      d.ensure(c.h + 60); paint(c, true); d.rule(NAVY, 3);
    };
    header();
    for (const row of rows) {
      const bold = row.bold, c = cells(row, bold);
      if (d.ensure(c.h + 2)) header();
      paint(c, bold); d.rule();
    }
  };
  /* single-series bar chart with the value written over each bar */
  d.bars = (items, o = {}) => {
    const h = o.h || 200, step = CW / items.length, max = Math.max(1, o.max || 0, ...items.map(i => i.v));
    d.ensure(h + 70);
    const base = d.y + 30 + h;
    items.forEach((it, i) => {
      const bh = it.v / max * h, bw = Math.min(step - 8, 90), bx = PM + i * step + (step - bw) / 2;
      x.fillStyle = ORG; x.fillRect(bx, base - bh, bw, bh);
      if (it.t) d.draw(it.t, bx + bw / 2, base - bh - 24, { size: 17, align: 'center' });
      if (it.l) d.draw(it.l, bx + bw / 2, base + 8, { size: 17, color: MUT, align: 'center' });
    });
    x.fillStyle = LINE; x.fillRect(PM, base, CW, 2);
    d.y = base + 40;
    return { base, h, max };
  };
  d.file = name => {
    if (!d.done) { flush(); d.done = true; }
    return new File([pdfBytes(pages)], name, { type: 'application/pdf' });
  };
  blank();
  return d;
}

function pdfBytes(pages) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const put = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  const n = pages.length, total = 2 + n * 3;
  put('%PDF-1.4\n');
  obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => put(`<</Type/Pages/Count ${n}/Kids[${pages.map((p, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  pages.forEach((url, i) => {
    const page = 3 + i * 3, content = page + 1, image = page + 2;
    const jpg = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
    const draw = 'q 595 0 0 842 0 0 cm /I Do Q';
    obj(page, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${image} 0 R>>>>/Contents ${content} 0 R>>`));
    obj(content, () => put(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`));
    obj(image, () => { put(`<</Type/XObject/Subtype/Image/Width ${PW}/Height ${PH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); put(jpg); put('\nendstream'); });
  });
  const xref = len;
  put(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= total; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<</Size ${total + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/* ---------- Quotation ---------- */
const SNAP_KEYS = ['lr', 'ln', 'lp', 'co', 'tag', 'gst', 'vc', 'em', 'ph', 'ad', 'pt', 'wp', 'rate', 'sub3', 'sub2', 'sub1', 'up', 'tar', 'yld', 'esc'];

/* Company details and rates frozen at the time of saving, so an old quotation
   never changes when the admin changes rates later. */
const quoteCfg = q => {
  const c = { ...D.cfg, ...((q.snap || {}).cfg || {}) };
  for (const k of MONEY_KEYS) c[k] = D.cfg[k]; /* payments must always go to the current account */
  return c;
};

function quoteMessage(q) {
  const c = quoteCfg(q), r = calc(q, c);
  return `Hello ${q.name}, Solanova solar proposal: ${q.kw} kW ${q.sys}. System cost ${inr(r.gross)}${r.sub ? ', subsidy −' + inr(r.sub) : ''}, your investment ${inr(r.net)}. Estimated saving ${inr(r.mo)} a month, payback about ${Math.round(r.pb)} months.${q.no ? ' Quote no. ' + q.no + '.' : ''} ${c.co}`;
}

const fileSafe = s => String(s || '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 40);

function quoteDoc(q) {
  const c = quoteCfg(q), r = calc(q, c), d = pdfDoc(), x = d.x;
  if (!cleared(q)) d.mark = 'NOT APPROVED';
  const date = (q.date || today()).split('-').reverse().join('-');

  const logo = $('.top img');
  if (logo && logo.naturalWidth) {
    const h = 70, w = h * logo.naturalWidth / logo.naturalHeight;
    x.drawImage(logo, PW - PM - w, d.y, w, h);
  }
  d.text(c.co, { size: 30, bold: true, width: CW - 320 });
  d.text('“' + c.tag + '”', { size: 20, italic: true, width: CW - 320 });
  d.y += 22;
  d.text('ROOFTOP SOLAR PROJECT PROPOSAL', { size: 36, bold: true, color: NAVY });
  d.y += 8;
  for (const l of [`GST: ${c.gst}`, `Vendor Code: ${c.vc}`, `Email: ${c.em}`, `Mobile: ${c.ph}`, `Address: ${c.ad}`, `Date: ${date}${q.no ? '     Quote No: ' + q.no : ''}`]) d.text(l, { size: 20, bold: true });

  d.heading('CONSUMER DETAILS');
  d.table([{ w: 1 }, { w: 2.4 }], [
    ['Consumer name', q.name || '-'],
    ['Sanction load', (q.ld || q.kw) + ' kW'],
    ['Address', q.ad || '-'],
    ['Phone no.', q.ph || '-'],
    ['Email id', q.em || '-'],
    ['System', q.kw + ' kW ' + q.sys]
  ]);

  d.heading('BILL OF MATERIALS');
  d.table([{ w: 1.3, h: 'Particulars' }, { w: 1.8, h: 'Specifications' }, { w: 1.5, h: 'Make' }, { w: .9, h: 'Qty' }],
    (q.bom || bomDef(q)).map(row => row.map(String)), { size: 19, boldCol: 0 });

  d.ensure(330);
  d.heading('COST TO CLIENT');
  const cost = [['Total Cost (Incl. GST)', inr(r.gross)]];
  if (r.sub) cost.push(['Central Govt. Subsidy', inr(r.cs)], ['State Govt. Subsidy', inr(r.upv)], ['Total Subsidy', inr(r.sub)]);
  const fin = ['FINAL EFFECTIVE COST', inr(r.net)]; fin.bold = true; cost.push(fin);
  d.table([{ w: 2 }, { w: 1, a: 'right' }], cost, { size: 22 });

  d.ensure(620);
  d.heading('WHAT YOU SAVE');
  d.table([{ w: 2 }, { w: 1, a: 'right' }], [
    ['Generation', r.units.toFixed(1) + ' units a day'],
    ['Monthly saving', inr(r.mo)],
    ['Yearly saving', inr(r.yr)],
    ['Payback', Math.round(r.pb) + ' months'],
    ['Saved in 25 years', inr(r.cum[24])]
  ]);
  const ch = d.bars(r.cum.map((v, i) => ({ v, l: i === 0 ? 'Year 1' : i === 24 ? 'Year 25' : '' })), { h: 180, max: r.net });
  const ly = ch.base - Math.max(0, r.net) / ch.max * ch.h;
  x.save(); x.setLineDash([10, 8]); x.strokeStyle = NAVY; x.lineWidth = 2; x.beginPath(); x.moveTo(PM, ly); x.lineTo(PW - PM, ly); x.stroke(); x.restore();
  d.draw('Final effective cost', PM, ly - 26, { size: 17, color: NAVY });
  d.text(`Savings are estimates (${c.yld} units per kW a day, ₹${c.tar} per unit, ${c.esc}% yearly tariff rise) and vary with usage and weather.`, { size: 17, color: MUT });

  const em = emiOf(q, r, c);
  if (em) { d.ensure(420); d.heading('EASY EMI OPTION'); d.table([{ w: 2 }, { w: 1, a: 'right' }], em.rows, { size: 21 }); d.text(EMI_NOTE, { size: 17, color: MUT }); }
  d.ensure(520);
  const top = d.y, left = CW - 300;
  d.heading('PAYMENT TERMS');
  const terms = (q.pt || c.pt.replace(/\|/g, '\n')).split('\n').filter(Boolean);
  for (const t of terms) d.text('•  ' + t, { size: 20, bold: true, width: left });
  d.text('Note: In case of external financing, Banks/NBFCs/FIs will decide as per their policy.', { size: 18, italic: true, width: left });
  d.heading('BANK DETAILS');
  for (const b of c.bk.split('|')) d.text('•  ' + b, { size: 20, width: left });
  const end = d.y;
  if (window.QRCode && c.upi) {
    try {
      const box = document.createElement('div');
      new QRCode(box, { text: 'upi://pay?pa=' + encodeURIComponent(c.upi) + '&pn=' + encodeURIComponent(c.pn) + '&cu=INR', width: 440, height: 440 });
      const qr = box.querySelector('canvas');
      if (qr) {
        const cx = PW - PM - 135, qy = (end > top ? top : PM) + 60;
        d.draw(c.pn, cx, qy, { size: 22, bold: true, align: 'center' });
        x.drawImage(qr, cx - 120, qy + 40, 240, 240);
        d.wrap(c.upi, 270, 15).forEach((l, i) => d.draw(l, cx, qy + 292 + i * 20, { size: 15, color: MUT, align: 'center' }));
      }
    } catch (e) { console.warn(e); }
  }
  d.y = end + 24;
  d.text('Disclaimer: Quotation rate is valid for only 1 month from date of issue.', { size: 20, bold: true });
  if (q.nt) { d.y += 8; d.text(q.nt, { size: 20 }); }
  d.y += 8;
  d.text('Prepared by ' + ((q.snap || {}).by || RN(q.owner) || ME.name || 'Solanova team'), { size: 18, color: MUT });

  const name = ['Quotation', fileSafe(q.no || 'Draft'), fileSafe(q.name)].filter(Boolean).join('-') + '.pdf';
  return { file: d.file(name), pages: d.pages };
}

/* ---------- Open, share, download ---------- */
function saveFile(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const waLink = (phone, text) => {
  const n = String(phone || '').replace(/\D/g, '').slice(-10);
  return 'https://wa.me/' + (n.length === 10 ? '91' + n : '') + '?text=' + encodeURIComponent(text);
};

/* A wa.me link cannot carry a file, so the PDF goes through the phone's Share
   menu. Where that is not supported, download the PDF and open the chat. */
const shareQuoteFile = (q, file) => shareFile(file, quoteMessage(q), q.ph);
function shareFile(file, text, phone) {
  const fallback = () => {
    saveFile(file);
    window.open(waLink(phone, text), '_blank', 'noopener');
    toast('PDF downloaded. Attach it in the WhatsApp chat.');
  };
  if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return fallback();
  try { navigator.clipboard.writeText(text).catch(() => {}); } catch (e) {}
  toast('Choose WhatsApp. Message is also copied, paste it if missing.');
  navigator.share({ files: [file], text }).catch(e => { if (e.name !== 'AbortError') fallback(); });
}

const quoteById = id => D.quotes.find(q => q.id === id);
function shareQ(id) { const q = quoteById(id); if (q && gate(q)) shareQuoteFile(q, quoteDoc(q).file); }
function downloadQ(id) { const q = quoteById(id); if (q && gate(q)) saveFile(quoteDoc(q).file); }
function viewQ(id) {
  const q = quoteById(id);
  if (!q) return;
  const { pages } = quoteDoc(q);
  $('#pv').innerHTML = `<div class="pvbar"><button class="btn gh" onclick="closeViewer()">Close</button>${cleared(q) ? `<button class="btn gh" onclick="downloadQ('${E(q.id)}')">Download</button><button class="btn or" onclick="shareQ('${E(q.id)}')">Share</button>` : `<span class="chip">${AP_TEXT[apStatus(q)]}</span>`}</div><div class="pvpages">${pages.map((p, i) => `<img src="${p}" alt="Quotation page ${i + 1}">`).join('')}</div>`;
  $('#pv').style.display = 'block';
}
function closeViewer() { $('#pv').style.display = 'none'; $('#pv').innerHTML = ''; }
