/* Shared helpers: rep app aur admin panel dono use karte hain */
(function () {
  const SCRIPT = document.currentScript.src;
  const ROOT = SCRIPT.slice(0, SCRIPT.lastIndexOf('/') + 1);
  const C = window.SN_CONFIG || {};
  const configured = !!(C.SUPABASE_URL && !/YOUR-PROJECT/.test(C.SUPABASE_URL) && C.SUPABASE_ANON_KEY && !/YOUR-ANON/.test(C.SUPABASE_ANON_KEY));
  let sb = null;
  if (configured && window.supabase) {
    sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, lock: (name, timeout, fn) => fn() }, global: { fetch: (u, o) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000); return fetch(u, Object.assign({}, o, { signal: ac.signal })).catch(e => { throw new TypeError('Network timeout: server tak nahi pahunch pa raha'); }).finally(() => clearTimeout(t)); } } });
  }

  const $ = (s, r = document) => r.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c == 'x' ? r : (r & 3 | 8)).toString(16); }));
  const STAGES = ['New', 'Surveyed', 'Quoted', 'Negotiation', 'Won', 'Lost'];

  const DEF_CFG = {
    co: 'SOLANOVA TECH PVT. LTD', tag: 'Engineering the Next Era of Energy', gst: '09ABQCS5424E1Z2', vc: 'GKP2509273651',
    em: 'contact@solanovaenergy.com', ad: '749 A Rajendra Nagar East Sonauli Road, Gorakhpur, Uttar Pradesh', ph: '9511118678',
    pn: 'Solanova Energy', upi: 'epos522973t1r@cashfreensdlpb',
    bk: 'Account Name: SOLANOVA TECH PRIVATE LIMITED|Bank Name: AXIS BANK|A/C Number: 925020034737202|Account Type: Current Account|IFSC Code: UTIB0000053|Branch: LUCKNOW',
    pt: '[10-20]% : Before Dispatch|[80]% : At Dispatch|[10]% : Once Intent Letter Issued',
    wp: 550, rate: 59333, sub3: 78000, sub2: 60000, sub1: 30000, up: 30000, tar: 8, yld: 4.8, esc: 5, ms: '10,80,10'
  };
  // {panels}, {kw}, {phase} automatic replace hote hain
  const DEF_BOM = [
    ['Solar Module', 'Bifacial', 'Adani/Waaree', '{panels}'], ['Inverter', '{kw}kW', 'Polycab/Or Equivalent', '1'],
    ['Mounting Structure', 'Galvalume', 'Tata Bluescope Steel', 'As per requirement'], ['ACDB', '{phase} Phase, 32 A', 'Havells, Stel, Ebox', '1'],
    ['DCDB', '1 IN 1 OUT, 32 A', 'Havells, Stel, Ebox', '1'], ['AC Cable', '2C*4 Sq. mm Copper', 'Polycab/equivalent', 'As per requirement'],
    ['DC Cable', '1C*6 Sq. mm Copper', 'Polycab/equivalent', 'As per requirement'], ['Earthing Cable', '6 sq mm CCA', 'Polycab/equivalent', 'As per requirement'],
    ['Earthing LA', '16 sq mm Al', 'Reputed', 'As per requirement'], ['Lightning Arrestor', '14 mm Copper Bonded, 1m with PVC Base', 'True Power / Equivalent', '1'],
    ['Cable Tie', 'Standard', 'Reputed', 'As per requirement'], ['Cable Tray', 'Standard', 'Reputed', 'As per requirement'],
    ['MC4 Connector', 'Standard', 'Staubli / Equivalent', '1']
  ];
  const mergeCfg = c => Object.assign({}, DEF_CFG, c || {});
  const bomFor = (tpl, kw, wp, phase) => (tpl && tpl.length ? tpl : DEF_BOM).map(r => [
    r[0], String(r[1] ?? '').replace(/\{kw\}/g, kw).replace(/\{phase\}/g, phase || 'Single'), r[2],
    String(r[3] ?? '').replace(/\{panels\}/g, Math.ceil(kw * 1000 / (wp || 550)))
  ]);
  const sug = (b, c) => Math.max(1, Math.round(b / c.tar / 30 / c.yld * 2) / 2);

  function calc(q, c) {
    const kw = +q.kw || 0;
    const gross = (q.price > 0 ? +q.price : kw * c.rate) + (+q.extra || 0) - (+q.disc || 0);
    const ok = q.seg == 'home' && q.sub && q.sys != 'Off-Grid';
    const ov = (v, a) => q.sub ? (v === '' || v == null ? a : +v) : 0;
    const cs = ov(q.cso, ok ? (kw >= 3 ? c.sub3 : kw >= 2 ? c.sub2 : kw >= 1 ? c.sub1 : 0) : 0);
    const upv = ov(q.sto, ok ? +c.up : 0);
    const sub = cs + upv, net = gross - sub, units = kw * c.yld, mo = units * 30 * c.tar, yr = mo * 12;
    let cum = 0; const arr = [];
    for (let y = 0; y < 25; y++) { cum += yr * Math.pow(1 + c.esc / 100, y) * Math.pow(.995, y); arr.push(cum); }
    return { kw, gross, cs, upv, sub, net, units, mo, yr, pb: mo ? net / mo : 0, cum: arr };
  }

  function DOC(q, r, cu, no, c, repName) {
    const ds = (q.date || today()).split('-').reverse().join('-');
    const T = a => `<table>${a.filter(Boolean).map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</table>`;
    const mx = r.cum[24] || 1, H = 100;
    const bars = r.cum.map((x, i) => `<rect x="${i * 12 + 2}" y="${H - x / mx * H}" width="9" height="${x / mx * H}" fill="#ff611a"/>`).join('');
    const ly = H - Math.min(r.net / mx, 1) * H;
    const bk = l => E(l).replace(/^([^:]+:)/, '<b>$1</b>');
    const bom = q.bom && q.bom.length ? q.bom : bomFor(null, q.kw, c.wp, q.phase);
    return `<div class="paper"><div style="display:flex;justify-content:space-between;gap:10px"><div><b style="font-size:17px">${E(c.co)}</b><br><i>“${E(c.tag)}”</i></div><img src="${ROOT}logo.png" style="height:34px" alt=""></div>
<h3 style="font-size:19px;margin:12px 0 6px;color:#040c4b">ROOFTOP SOLAR<br>PROJECT PROPOSAL</h3>
<p><b>GST: ${E(c.gst)}<br>VENDOR CODE: ${E(c.vc)}<br>Email Id: ${E(c.em)}<br>Mob No: ${E(c.ph)}<br>Address: ${E(c.ad)}<br>Date: ${ds}${no ? '<br>Quote No: ' + E(no) : ''}</b></p>
<h4>CONSUMER DETAILS</h4>${T([['CONSUMER NAME', E(cu.name) || '-'], ['SANCTION LOAD', E(cu.load || q.kw) + ' kW'], ['ADDRESS', E(cu.addr) || '-'], ['PHONE NO.', E(cu.ph) || '-'], ['EMAIL ID', E(cu.email) || '-']])}
<h4>BILL OF MATERIALS</h4><table class="bm"><tr><th>Particulars</th><th>Specifications</th><th>Make</th><th>Qty</th></tr>${bom.map(x => `<tr>${x.map(y => `<td>${E(y)}</td>`).join('')}</tr>`).join('')}</table>
<h4>COST TO CLIENT</h4>${T([['Total Cost (Incl. GST)', inr(r.gross)], r.sub ? ['Central Govt. Subsidy', inr(r.cs)] : 0, r.sub ? ['State Govt. Subsidy', inr(r.upv)] : 0, r.sub ? ['Total Subsidy', inr(r.sub)] : 0, ['<b>FINAL EFFECTIVE COST</b>', '<b>' + inr(r.net) + '</b>']])}
<h4>WHAT YOU SAVE</h4>${T([['Generation', r.units.toFixed(1) + ' units a day'], ['Monthly saving', inr(r.mo)], ['Yearly saving', inr(r.yr)], ['Payback', Math.round(r.pb) + ' months'], ['Saved in 25 years', inr(r.cum[24])]])}
<svg viewBox="0 0 300 ${H + 16}" style="width:100%;margin-top:8px" role="img" aria-label="Cumulative savings over 25 years"><g>${bars}</g><line x1="0" x2="300" y1="${ly}" y2="${ly}" stroke="#040c4b" stroke-dasharray="4 3"/><text x="2" y="${Math.max(ly - 3, 9)}" font-size="8" fill="#040c4b">Final effective cost</text><text x="2" y="${H + 12}" font-size="8" fill="#6b7194">Year 1</text><text x="298" y="${H + 12}" font-size="8" fill="#6b7194" text-anchor="end">Year 25: total saved</text></svg>
<p class="fine">Savings are estimates (${c.yld} units per kW a day, ₹${c.tar} per unit, ${c.esc}% yearly tariff rise) and vary with usage and weather.</p>
<div style="display:flex;flex-wrap:wrap;gap:14px;justify-content:space-between"><div style="flex:1;min-width:200px"><h4>Payment Term:</h4><ul style="font-weight:600">${(q.pt || c.pt.replace(/\|/g, '\n')).split('\n').filter(Boolean).map(x => `<li>${E(x)}</li>`).join('')}<li><i>Note: In case of external financing, Banks/NBFCs/FIs will decide as per their policy.</i></li></ul><h4>BANK DETAILS:</h4><ul>${c.bk.split('|').map(x => `<li>${bk(x)}</li>`).join('')}</ul></div>
<div style="text-align:center"><h4>${E(c.pn)}</h4><div class="dq" style="width:110px;margin:6px auto"></div><span class="fine">${E(c.upi)}</span></div></div>
<p style="margin-top:12px"><b><u>Disclaimer: Quotation rate is valid for only 1 month from date of issue.</u></b></p>${q.nt ? '<p>' + E(q.nt) + '</p>' : ''}<p class="fine">Prepared by ${E(repName || 'Solanova team')}</p></div>`;
  }
  function mountDoc(el, q, r, cu, no, c, repName) {
    el.innerHTML = DOC(q, r, cu, no, c, repName);
    const d = el.querySelector('.dq');
    if (window.QRCode && c.upi && d) new QRCode(d, { text: 'upi://pay?pa=' + encodeURIComponent(c.upi) + '&pn=' + encodeURIComponent(c.pn) + '&cu=INR', width: 110, height: 110 });
  }

  function toCSV(head, rows) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  window.SN = { ROOT, configured, sb, $, E, inr, today, uid, STAGES, DEF_CFG, DEF_BOM, mergeCfg, bomFor, sug, calc, DOC, mountDoc, toCSV, download };
})();
