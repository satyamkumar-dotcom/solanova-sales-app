/* Photos and documents, EMI, Saarthi commission, duplicate check, targets. */

/* ---------- Photos live in the phone's IndexedDB (localStorage is too small) ---------- */
let FC = 0, FREADY = 0;
const hh = (k, o) => k === 'files' ? 'v' + (o.v || 0) : hs(JSON.stringify(o));
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('sn_files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbGet = k => idb().then(db => new Promise((res, rej) => { const q = db.transaction('f').objectStore('f').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
const idbSet = (k, v) => idb().then(db => new Promise((res, rej) => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }));

function store() {
  const { files, ...rest } = D;
  SS(LK(), rest);
  if (FC) { FC = 0; idbSet(LK() + '_f', D.files).catch(e => console.warn(e)); }
}
function loadFiles() {
  FREADY = 0;
  idbGet(LK() + '_f').then(v => { for (const f of v || []) if (!D.files.some(x => x.id == f.id)) D.files.push(f); })
    .catch(e => console.warn(e)).then(() => { FREADY = 1; draw(); sync(); });
}

const PHOTO_MAX = 12, DOCS = ['Electricity bill', 'ID proof', 'Bank proof', 'Agreement', 'Net-metering form', 'Subsidy form'], PCATS = ['Roof', 'Meter', 'Other', ...DOCS];
const fileOf = id => D.files.find(f => f.id === id);
const getF = l => fileOf(l.id) || (D.files.push({ id: l.id, owner: l.owner || ME.id, v: 0, photos: [], docs: {} }), fileOf(l.id));
function touch() { const l = LD(sheet && sheet.id); if (l) { const f = getF(l); f.v = (f.v || 0) + 1; } FC = 1; save(); refreshFiles(); }
function refreshFiles() { const e = $('#fc'), l = sheet && sheet.id && LD(sheet.id); if (e && l) e.innerHTML = filesInner(l); }

function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .6));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')); };
    img.src = u;
  });
}

function filesInner(l) {
  const f = fileOf(l.id) || { photos: [], docs: {} }, ed = canEdit(l), cnt = c => f.photos.filter(p => p.cat === c).length, ok = n => f.docs[n] || cnt(n) > 0;
  return `<h3>Documents (${DOCS.filter(ok).length}/${DOCS.length})</h3>${DOCS.map(n => `<label class="ck"><input type="checkbox" ${ok(n) ? 'checked' : ''} ${cnt(n) || !ed ? 'disabled' : ''} onchange="tickDoc('${E(n)}',this.checked)"> ${E(n)}${cnt(n) ? ` <span class="mut">(${cnt(n)} photo)</span>` : ''}</label>`).join('')}
<h3 style="margin-top:12px">Site photos and scans (${f.photos.length}/${PHOTO_MAX})</h3>${ed && f.photos.length < PHOTO_MAX ? `<div class="g2"><select id="ph_cat">${PCATS.map(c => `<option>${E(c)}</option>`).join('')}</select><button class="btn gh" onclick="$('#ph_file').click()">Add photo</button></div><input id="ph_file" type="file" accept="image/*" style="display:none" onchange="addPhoto(this)">` : ''}
<div class="pgrid">${f.photos.map(p => `<div onclick="viewPhoto('${E(p.id)}')"><img src="${p.d}" alt="${E(p.cat)}"><span>${E(p.cat)}</span></div>`).join('')}</div>
<h3 style="margin-top:12px">Site location</h3>${f.geo ? `<a class="chip act" target="_blank" rel="noopener" href="https://maps.google.com/?q=${+f.geo.lat},${+f.geo.lng}">Open in Maps</a> <span class="mut">saved ${E(dmyS(f.geo.d))}</span>` : '<p class="mut">Not saved yet.</p>'}${ed ? `<button class="btn gh w" style="margin-top:8px" onclick="setGeo()">${f.geo ? 'Update' : 'Save'} site location</button>` : ''}`;
}
const filesCard = l => `<div class="card" style="margin-top:12px" id="fc">${filesInner(l)}</div>`;

function tickDoc(n, on) { const l = LD(sheet.id); if (!l || !canEdit(l)) return; getF(l).docs[n] = !!on; touch(); }
async function addPhoto(inp) {
  const l = LD(sheet.id), file = inp.files[0], cat = $('#ph_cat').value;
  if (!l || !canEdit(l) || !file) return;
  const f = getF(l);
  if (f.photos.length >= PHOTO_MAX) { toast('Maximum ' + PHOTO_MAX + ' photos'); return; }
  try { f.photos.push({ id: ID(), cat, d: await shrink(file), t: Date.now() }); } catch (e) { toast('Could not read this photo'); return; }
  inp.value = ''; touch(); toast('Photo added');
}
function viewPhoto(pid) {
  const l = LD(sheet.id), p = (fileOf(l.id) || { photos: [] }).photos.find(x => x.id === pid);
  if (!p) return;
  $('#pv').innerHTML = `<div class="pvbar"><button class="btn gh" onclick="closeViewer()">Close</button>${canEdit(l) ? `<button class="btn gh" onclick="delPhoto('${E(pid)}')">Delete</button>` : ''}</div><div class="pvpages"><img src="${p.d}" alt="${E(p.cat)}"><p class="mut">${E(p.cat)}, ${E(dmyS(dayOf(p.t)))}</p></div>`;
  $('#pv').style.display = 'block';
}
function delPhoto(pid) {
  const l = LD(sheet.id);
  if (!l || !canEdit(l) || !confirm('Delete this photo?')) return;
  const f = getF(l); f.photos = f.photos.filter(x => x.id !== pid); closeViewer(); touch();
}
function setGeo() {
  const l = LD(sheet.id);
  if (!l || !canEdit(l)) return;
  if (!navigator.geolocation) { toast('Location is not available on this phone'); return; }
  toast('Getting location…');
  navigator.geolocation.getCurrentPosition(p => { getF(l).geo = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), d: today() }; touch(); toast('Location saved'); },
    () => toast('Could not get location. Allow location for this app.'), { enableHighAccuracy: true, timeout: 20000 });
}
/* A Manager or Admin opening someone else's lead fetches that lead's photos on demand. */
async function loadRemoteFiles(id) {
  const l = LD(id);
  if (!l || !isBoss() || l.owner === ME.id || !navigator.onLine || D.dirty['files:' + id]) return;
  try {
    const rs = await api('/rest/v1/records?id=eq.' + encodeURIComponent('files:' + id) + '&select=*'), r = rs && rs[0];
    if (!r || r.deleted) return;
    if (!r.data.owner) r.data.owner = r.owner;
    const i = D.files.findIndex(f => f.id === id);
    if (i >= 0) D.files[i] = r.data; else D.files.push(r.data);
    D.base['files:' + id] = { h: hh('files', r.data), o: r.owner }; FC = 1; store(); refreshFiles();
  } catch (e) { console.warn(e); }
}

/* ---------- EMI ---------- */
function emiOf(q, r, c) {
  if (!q.emi) return null;
  const P = Math.max(0, r.net) * (+c.lp || 0) / 100, n = Math.max(1, Math.round(+c.ln || 60)), i = (+c.lr || 0) / 1200;
  const e = P ? (i ? P * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1) : P / n) : 0;
  return { P, n, e, rows: [[`Loan amount (${+c.lp}% of final cost)`, inr(P)], ['Loan period', n + ' months'], ['Interest rate (indicative)', +c.lr + '% a year'], ['Monthly EMI', inr(e)], ['Monthly electricity saving', inr(r.mo)], ['You pay from pocket each month', inr(Math.max(0, e - r.mo))]] };
}
const EMI_NOTE = 'EMI is only an indication. The actual loan amount, interest rate and EMI are decided by the bank or finance company.';

/* ---------- Duplicate lead check ---------- */
const last10 = s => String(s || '').replace(/\D/g, '').slice(-10);
async function dupMsg(ph, selfId) {
  let hits = D.leads.filter(l => l.id !== selfId && last10(l.phone) === ph).map(l => `${l.name}, added by ${RN(l.owner) || 'you'} on ${dmyS(dayOf(l.ts))}`);
  if (navigator.onLine) {
    try { const rs = await api('/rest/v1/rpc/find_lead', 'POST', { p: ph }); if (Array.isArray(rs) && rs.length) hits = rs.filter(x => true).map(x => `${x.name}, added by ${x.owner_name || 'someone'} on ${x.created || ''}`); } catch (e) { console.warn(e); }
  }
  return hits.length ? 'This mobile number is already in the app:\n\n' + [...new Set(hits)].slice(0, 3).map(x => '• ' + x).join('\n') + '\n\nSave this lead anyway?' : '';
}
async function saveL() {
  if (sheet.id && !canEdit(LD(sheet.id))) return;
  const ph = last10($('#f_phone').value), old = sheet.id ? LD(sheet.id) : null;
  if (ph.length === 10 && (!old || last10(old.phone) !== ph)) {
    const m = await dupMsg(ph, sheet.id);
    if (m && !confirm(m)) return;
  }
  saveL0();
}

/* ---------- Saarthi commission (per kW, approved and paid by the Admin) ---------- */
const roleOf = id => id === ME.id ? ME.role : (PR.find(p => p.id === id) || {}).role;
const lastQuote = id => latestQuotes(D.quotes.filter(q => q.lead === id)).pop();
function commRows() {
  const rate = +D.cfg.cm || 0, ord = { earned: 0, approved: 1, paid: 2 };
  return D.leads.filter(l => l.st === 'Won' && roleOf(l.owner) === 'saarthi').map(l => {
    const q = lastQuote(l.id), c = D.comm.find(x => x.id === l.id), kw = c ? c.kw : q ? +q.kw : 0;
    return { l, c, kw, amt: c ? c.amt : Math.round(kw * rate), st: c ? c.st : 'earned' };
  }).sort((a, b) => ord[a.st] - ord[b.st] || b.l.ts - a.l.ts);
}
const commSum = rows => ['earned', 'approved', 'paid'].map(s => sum(rows.filter(r => r.st === s), r => r.amt));
const COMM_TXT = { earned: 'Earned, waiting for approval', approved: 'Approved, to be paid', paid: 'Paid' };

function setComm(id, act) {
  if (!isAdmin()) return;
  const l = LD(id), c = D.comm.find(x => x.id === id);
  if (act === 'approve') {
    const q = lastQuote(id), rate = +D.cfg.cm || 0;
    if (!q) { toast('This lead has no quotation'); return; }
    if (!rate) { toast('Set the commission per kW in Company and rates first'); return; }
    D.comm.push({ id, owner: l.owner, kw: +q.kw, rate, amt: Math.round(q.kw * rate), st: 'approved', ad: today(), by: ME.name });
  } else if (c && act === 'paid') { c.st = 'paid'; c.pd = today(); }
  else if (c && act === 'unpaid') { c.st = 'approved'; delete c.pd; }
  else if (c && act === 'undo') D.comm = D.comm.filter(x => x !== c);
  save(); draw();
}
const commLine = r => `<div class="ql"><b>${E(r.l.name)}</b> <span class="mut">${r.kw} kW${isBoss() ? ', ' + E(RN(r.l.owner)) : ''}</span><div class="mut">${COMM_TXT[r.st]}${r.c && r.c.pd ? ' on ' + dmyS(r.c.pd) : ''}</div><div><b>${inr(r.amt)}</b></div>${isAdmin() ? `<div class="qa">${r.st === 'earned' ? `<button class="chip sel" onclick="setComm('${E(r.l.id)}','approve')">Approve</button>` : r.st === 'approved' ? `<button class="chip sel" onclick="setComm('${E(r.l.id)}','paid')">Mark paid</button><button class="chip" onclick="setComm('${E(r.l.id)}','undo')">Undo approval</button>` : `<button class="chip" onclick="setComm('${E(r.l.id)}','unpaid')">Undo paid</button>`}</div>` : ''}</div>`;

function commissionCard() {
  if (ME.role !== 'saarthi') return '';
  const rows = commRows(), [e, a, p] = commSum(rows);
  return `<div class="card"><h3>My commission</h3><div class="g2"><div><div class="mut">Waiting</div><b>${inr(e)}</b></div><div><div class="mut">Approved</div><b>${inr(a)}</b></div><div><div class="mut">Paid</div><b>${inr(p)}</b></div></div>${rows.slice(0, 10).map(commLine).join('') || '<p class="mut">Commission shows here when your lead is Won.</p>'}</div>`;
}
function commView() {
  const rows = commRows(), by = new Map();
  for (const r of rows) { const g = by.get(r.l.owner) || []; g.push(r); by.set(r.l.owner, g); }
  return `<div class="card"><h3>Saarthi commission</h3><p class="mut">${+D.cfg.cm ? inr(D.cfg.cm) + ' per kW, set in Company and rates.' : 'Set the commission per kW in Company and rates first.'} ${isAdmin() ? '' : 'Only an Admin can approve and pay.'}</p>${[...by].map(([id, g]) => { const [e, a, p] = commSum(g); return `<div class="lr" style="cursor:default"><div><b>${E(RN(id))}</b><div class="mut">Waiting ${inr(e)}, approved ${inr(a)}</div></div><b>Paid ${inr(p)}</b></div>`; }).join('')}</div>
<div class="card"><h3>Won leads of Saarthis (${rows.length})</h3>${rows.map(commLine).join('') || '<p class="mut">None yet.</p>'}</div>`;
}

/* ---------- Targets and leaderboard ---------- */
const TG = id => (D.cfg.tg || {})[id] || {};
const pct = (v, t) => t > 0 ? Math.round(v * 100 / t) : 0;
const prog = (label, v, t, fmt) => `<div class="mut" style="margin-top:6px">${E(label)}: ${E(fmt(v))}${t ? ' of ' + E(fmt(t)) + ' (' + pct(v, t) + '%)' : ''}</div>${t ? `<div class="pb"><b style="width:${Math.min(100, pct(v, t))}%"></b></div>` : ''}`;
function myTargetCard() {
  const t = TG(ME.id);
  if (!(t.kw > 0 || t.amt > 0)) return '';
  const m = metrics({ period: 'month', person: ME.id });
  return `<div class="card"><h3>My target this month</h3>${t.kw > 0 ? prog('kW won', +m.wonKw.toFixed(1), t.kw, v => v + ' kW') : ''}${t.amt > 0 ? prog('Money collected', m.collected, t.amt, inr) : ''}</div>`;
}
function setTarget(id, k, v) { D.cfg.tg = { ...(D.cfg.tg || {}), [id]: { ...TG(id), [k]: Math.max(0, +v || 0) } }; D.cfgDirty = 1; save(); toast('Target saved'); }
function targetsView() {
  const team = PR.filter(p => p.active && ['rep', 'saarthi'].includes(p.role)), rows = team.map(p => ({ p, m: metrics({ period: 'month', person: p.id }), t: TG(p.id) }))
    .sort((a, b) => (b.t.kw > 0 ? pct(b.m.wonKw, b.t.kw) : -1) - (a.t.kw > 0 ? pct(a.m.wonKw, a.t.kw) : -1) || b.m.wonKw - a.m.wonKw || b.m.collected - a.m.collected);
  return `<div class="card"><h3>Leaderboard, this month</h3>${rows.map(({ p, m, t }, i) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${i + 1}. ${E(p.name)}</b> <span class="chip">${E(ROLES[p.role])}</span>${prog('kW won', +m.wonKw.toFixed(1), t.kw, v => v + ' kW')}${prog('Money collected', m.collected, t.amt, inr)}</div>`).join('') || '<p class="mut">No Rep or Saarthi yet.</p>'}</div>
<div class="card"><h3>Monthly targets</h3><p class="mut">Each person sees only their own target and progress. Leave 0 for no target.</p>${team.map(p => `<div style="padding:6px 0"><b>${E(p.name)}</b><div class="g2"><div><label>kW won</label><input type="number" step="any" value="${TG(p.id).kw || ''}" onchange="setTarget('${E(p.id)}','kw',this.value)"></div><div><label>Money collected (₹)</label><input type="number" value="${TG(p.id).amt || ''}" onchange="setTarget('${E(p.id)}','amt',this.value)"></div></div></div>`).join('')}</div>`;
}
