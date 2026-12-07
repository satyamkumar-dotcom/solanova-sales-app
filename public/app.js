/* Solanova Field Sales: rep app (offline-first, Supabase sync) */
const { sb, configured, $, E, inr, today, uid, STAGES, DEF_BOM, mergeCfg, bomFor, sug, calc, mountDoc } = SN;
window.SNAPP = { sync: m => sync(m) };

/* ---------- local store (IndexedDB) ---------- */
const idb = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open('sn', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { try { const d = await this.open(); return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } },
  async set(k, v) { try { const d = await this.open(); return await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); }); } catch (e) { } }
};

/* ---------- state ---------- */
let U = null, PR = null, DB = null, V = 'home', sheet = null, F = 'All', SQ = '', dt = 0, syncing = false, tt, pt, kt, DI = null, recovering = false;
let Q = {}, P = { amt: '', lead: '', note: '' };
const newDB = () => ({ leads: [], quotes: [], payments: [], settings: null, outbox: [], profile: null, last: 0 });
const cfg = () => mergeCfg(DB && DB.settings && DB.settings.cfg);
const tpl = () => (DB && DB.settings && DB.settings.bom && DB.settings.bom.length ? DB.settings.bom : DEF_BOM);
const LD = id => DB.leads.find(l => l.id === id);
const byNew = (a, b) => ((b.created_at || '') > (a.created_at || '') ? 1 : -1);
const persist = () => { clearTimeout(pt); pt = setTimeout(() => U && idb.set('db:' + U.id, DB), 250); };
function toast(t) { const e = $('#ts'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 2800); }

/* ---------- data layer: local first, outbox -> Supabase ---------- */
function put(t, row) {
  row.updated_at = new Date().toISOString();
  const arr = DB[t], i = arr.findIndex(x => x.id == row.id);
  if (i >= 0) arr[i] = row; else arr.push(row);
  DB.outbox = DB.outbox.filter(o => !(o.t == t && o.id == row.id));
  DB.outbox.push({ t, op: 'up', id: row.id, row });
  persist(); setStatus(); kick();
}
function del(t, id) {
  DB[t] = DB[t].filter(x => x.id != id);
  DB.outbox = DB.outbox.filter(o => !(o.t == t && o.id == id));
  DB.outbox.push({ t, op: 'del', id });
  persist(); setStatus(); kick();
}
const kick = () => { clearTimeout(kt); kt = setTimeout(() => sync(), 700); };
const netErr = e => !navigator.onLine || /fetch|network|jwt|timeout|load failed/i.test((e && e.message) || '');

async function push() {
  while (DB.outbox.length) {
    const o = DB.outbox[0];
    const r = o.op == 'del' ? await sb.from(o.t).delete().eq('id', o.id) : await sb.from(o.t).upsert(o.row);
    if (r.error) {
      if (netErr(r.error)) return false;
      if (r.error.code == '42501') { toast('Permission nahi: admin se account active karwayein'); return false; }
      console.warn('sync drop', o, r.error); toast('Ek entry sync nahi hui: ' + r.error.message);
    }
    DB.outbox.shift(); persist();
  }
  return true;
}
async function fetchAll(t) {
  let out = [], from = 0;
  for (; ;) {
    const r = await sb.from(t).select('*').order('created_at', { ascending: true }).order('id').range(from, from + 999);
    if (r.error) return null;
    out = out.concat(r.data); if (r.data.length < 1000) break; from += 1000;
  }
  return out;
}
async function pull() {
  const pend = new Set(DB.outbox.map(o => o.t + o.id));
  const got = {};
  for (const t of ['leads', 'quotes', 'payments']) { const rows = await fetchAll(t); if (!rows) return false; got[t] = rows; }
  for (const t of ['leads', 'quotes', 'payments']) {
    const keep = DB[t].filter(x => pend.has(t + x.id));
    DB[t] = [...got[t].filter(x => !pend.has(t + x.id)), ...keep];
  }
  const s = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
  if (s.data) DB.settings = s.data;
  const p = await sb.from('profiles').select('*').eq('id', U.id).maybeSingle();
  if (p.data) { PR = DB.profile = p.data; if (!PR.active) { authScreen('pending'); return false; } }
  return true;
}
async function sync(manual) {
  if (U && U.offline && navigator.onLine && sb) { try { const r = await sb.auth.getSession(); if (r.data.session) U.offline = false; } catch (e) { } }
  if (!U || U.offline || !PR || !PR.active) { setStatus(); return; }
  if (!navigator.onLine) { setStatus(); if (manual) toast('Offline hain. Internet aane par apne aap sync hoga'); return; }
  if (syncing) return;
  syncing = true; setStatus();
  try { if (await push() && await pull()) { DB.last = Date.now(); if (manual) toast('Sync ho gaya'); } } catch (e) { console.warn(e); }
  syncing = false; persist(); setStatus();
  if (!sheet && (V == 'home' || V == 'leads') && !(document.activeElement && document.activeElement.matches('input,textarea,select'))) draw();
}
function setStatus() {
  const e = $('#sst'); if (!e) return; const n = DB ? DB.outbox.length : 0;
  e.textContent = !U ? '' : !navigator.onLine ? '○ Offline' + (n ? ' · ' + n + ' pending' : '') : syncing ? '↻ Syncing…' : n ? '⏳ ' + n + ' pending' : '● Synced';
}

/* ---------- auth ---------- */
function authScreen(mode, msg = '') {
  const a = $('#auth'); a.hidden = false;
  const logo = '<img class="logo" src="logo.png" alt="Solanova">', err = msg ? `<p class="err">${E(msg)}</p>` : '';
  const T = {
    cfg: `${logo}<div class="card"><h3>Setup baaki hai</h3><p class="mut">config.js me Supabase URL aur anon key daalni hai. README.md dekhein.</p></div>`,
    login: `${logo}<div class="card"><h3>Login</h3><label>Email</label><input id="a_em" type="email" autocomplete="username"><label>Password</label><input id="a_pw" type="password" autocomplete="current-password" onkeydown="if(event.key=='Enter')doLogin()">${err}<button id="a_go" class="btn or w" style="margin-top:12px" onclick="doLogin()">Login</button><button class="btn gh w" style="margin-top:8px" onclick="authScreen('signup')">Naya account banayein</button><p class="mut" style="margin-top:10px;text-align:center"><a href="#" onclick="doForgot();return false" style="color:inherit">Password bhool gaye?</a></p></div>`,
    signup: `${logo}<div class="card"><h3>Naya account</h3><p class="mut">Account banne ke baad admin approve karega, tab app chalu hoga.</p><label>Poora naam</label><input id="a_nm"><label>Mobile</label><input id="a_ph" type="tel"><label>Email</label><input id="a_em" type="email" autocomplete="username"><label>Password (kam se kam 6 akshar)</label><input id="a_pw" type="password" autocomplete="new-password">${err}<button id="a_go" class="btn or w" style="margin-top:12px" onclick="doSignup()">Account banayein</button><button class="btn gh w" style="margin-top:8px" onclick="authScreen('login')">Wapas login par</button></div>`,
    pending: `${logo}<div class="card"><h3>Approval baaki hai</h3><p class="mut">Aapka account admin ke approve karne ka intezaar kar raha hai. Approve hote hi yahan se aage badh sakte hain.</p>${err}<button class="btn or w" style="margin-top:12px" onclick="recheck()">Dobara check karein</button><button class="btn gh w" style="margin-top:8px" onclick="logout(1)">Logout</button></div>`,
    reset: `${logo}<div class="card"><h3>Naya password</h3><label>Naya password</label><input id="a_pw" type="password" autocomplete="new-password">${err}<button class="btn or w" style="margin-top:12px" onclick="doReset()">Password badlein</button></div>`,
    verify: `${logo}<div class="card"><h3>Email verify karein</h3><p class="mut">Aapke email par link bheja gaya hai. Verify karke login karein.</p><button class="btn or w" style="margin-top:12px" onclick="authScreen('login')">Login par jayein</button></div>`
  };
  a.innerHTML = `<div>${T[mode]}</div>`;
}
async function doLogin() {
  const em = $('#a_em').value.trim(), pw = $('#a_pw').value;
  if (!em || !pw) { authScreen('login', 'Email aur password daalein'); $('#a_em').value = em; return; }
  const b = $('#a_go'); b.disabled = true; b.textContent = 'Login ho raha hai…';
  const { data, error } = await sb.auth.signInWithPassword({ email: em, password: pw });
  if (error) { authScreen('login', /fetch|network/i.test(error.message) ? 'Internet nahi hai. Pehli baar login ke liye internet chahiye.' : error.message); $('#a_em').value = em; return; }
  await startUser(data.user);
}
async function doSignup() {
  const nm = $('#a_nm').value.trim(), ph = $('#a_ph').value.trim(), em = $('#a_em').value.trim(), pw = $('#a_pw').value;
  const back = m => { authScreen('signup', m); $('#a_nm').value = nm; $('#a_ph').value = ph; $('#a_em').value = em; };
  if (!nm || !em || pw.length < 6) return back('Naam, email aur 6+ akshar ka password zaroori hai');
  const b = $('#a_go'); b.disabled = true; b.textContent = 'Ruko…';
  const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { data: { name: nm, phone: ph } } });
  if (error) return back(error.message);
  if (data.session) await startUser(data.user); else authScreen('verify');
}
async function doForgot() {
  const em = ($('#a_em').value || '').trim(); if (!em) { authScreen('login', 'Pehle email likhein, fir "Password bhool gaye" dabayein'); return; }
  const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
  authScreen('login', error ? error.message : 'Reset link email par bhej diya gaya hai'); $('#a_em').value = em;
}
async function doReset() {
  const pw = $('#a_pw').value; if (pw.length < 6) { authScreen('reset', '6+ akshar ka password rakhein'); return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) { authScreen('reset', error.message); return; }
  recovering = false; const r = await sb.auth.getSession(); if (r.data.session) await startUser(r.data.session.user); else authScreen('login');
}
async function recheck() {
  if (!navigator.onLine) { authScreen('pending', 'Internet chahiye'); return; }
  const r = await sb.from('profiles').select('*').eq('id', U.id).maybeSingle();
  if (r.data && r.data.active) { PR = DB.profile = r.data; persist(); $('#auth').hidden = true; draw(); sync(); } else authScreen('pending', 'Abhi approve nahi hua');
}
async function logout(skip) {
  if (!skip && DB && DB.outbox.length && !confirm(DB.outbox.length + ' entries abhi sync nahi hui. Logout par ye device me rahengi aur agle login par sync hongi. Logout karein?')) return;
  try { await sb.auth.signOut(); } catch (e) { }
  await idb.set('lastuser', null); U = null; PR = null; authScreen('login');
}
async function startUser(user, offline) {
  U = { id: user.id, email: user.email, offline: !!offline };
  DB = (await idb.get('db:' + U.id)) || newDB();
  PR = DB.profile;
  if (!offline) {
    try { const r = await sb.from('profiles').select('*').eq('id', U.id).maybeSingle(); if (r.data) { PR = DB.profile = r.data; } } catch (e) { }
  }
  if (!PR) { authScreen('login', 'Profile load nahi hui. Internet check karke dobara try karein.'); return; }
  await idb.set('lastuser', { id: U.id, email: U.email }); persist();
  if (!PR.active) { authScreen('pending'); return; }
  $('#auth').hidden = true; draw(); sync();
}

/* ---------- navigation + drawing ---------- */
function go(v) { V = v; sheet = null; draw(); window.scrollTo(0, 0); }
function draw() {
  if (!DB) return;
  $('#ttl').textContent = { home: 'Today', leads: 'Leads', quote: 'Quote and proposal', pay: 'Collect payment', set: 'Account' }[V];
  $('#tb').innerHTML = [['home', '⌂', 'Home'], ['leads', '☰', 'Leads'], ['quote', '✎', 'Quote'], ['pay', '₹', 'Collect'], ['set', '⚙', 'Account']].map(t => `<button class="${V == t[0] ? 'on' : ''}" onclick="go('${t[0]}')"><b>${t[1]}</b>${t[2]}</button>`).join('');
  $('#m').innerHTML = VW[V]();
  if (V == 'quote') upd(); if (V == 'pay') mkqr(); if (V == 'leads') lst();
  $('#sh').innerHTML = sheet ? SHEET() : ''; setStatus();
}
const row = l => `<div class="lr" onclick="openL('${l.id}')"><div><b>${E(l.name)}</b><div class="mut">${E([l.city, l.seg == 'biz' ? 'Business' : 'Home', +l.bill ? inr(l.bill) + '/month' : ''].filter(Boolean).join(', '))}${l.fu ? ', follow-up ' + E(l.fu) : ''}</div></div><span class="chip">${E(l.st)}</span></div>`;
const iosHint = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone;

const VW = {
  home() {
    const t = today(), fu = DB.leads.filter(l => l.fu && l.fu <= t && !['Won', 'Lost'].includes(l.st)).sort((a, b) => a.fu > b.fu ? 1 : -1), n = s => DB.leads.filter(l => l.st == s).length;
    return `<p class="mut" style="margin-bottom:10px">Namaste, <b>${E((PR.name || '').split(' ')[0] || 'team')}</b></p>
<div class="g2" style="margin-bottom:12px">${[['Leads', DB.leads.length], ['In quote stage', n('Quoted') + n('Negotiation')], ['Won', n('Won')], ['Collected', inr(DB.payments.reduce((a, p) => a + (+p.amt || 0), 0))]].map(s => `<div class="card" style="margin:0"><div class="mut">${s[0]}</div><div class="big">${s[1]}</div></div>`).join('')}</div>
<div class="card"><h3>Follow-ups due</h3>${fu.length ? fu.map(row).join('') : '<p class="mut">Nothing due. Set a follow-up date on a lead to see it here.</p>'}</div>
<div class="card"><h3>Quick estimate</h3><label>Customer’s monthly electricity bill (₹)</label><input id="qb" type="number" inputmode="numeric" oninput="qe()"><div id="qe2"></div></div>
${DI ? '<button class="btn gh w" style="margin-bottom:8px" onclick="installApp()">Install app on this phone</button>' : ''}
<button class="btn or w" onclick="newLead()">New lead</button>`;
  },
  leads() { return `<input placeholder="Search name, phone or city" value="${E(SQ)}" oninput="SQ=this.value.toLowerCase();lst()"><div class="chips">${['All', ...STAGES].map(s => `<button class="chip ${F == s ? 'sel' : ''}" onclick="F='${s}';draw()">${s}</button>`).join('')}</div><div id="ll" class="card"></div><button class="btn or w" onclick="newLead()">New lead</button>`; },
  quote() {
    const rec = DB.quotes.slice().sort(byNew).slice(0, 8);
    return `<div class="np"><div class="card"><h3>Quote details</h3><label>Customer</label><select onchange="nq(this.value);draw()"><option value="">Walk-in (type name below)</option>${DB.leads.slice().sort(byNew).map(l => `<option value="${l.id}" ${Q.lead == l.id ? 'selected' : ''}>${E(l.name)}, ${E(l.city)}</option>`).join('')}</select>
<h3 style="margin-top:14px;font-size:14px">Consumer details</h3><div class="g2"><div><label>Consumer name</label><input id="q_name" value="${E(Q.name)}" oninput="upd()"></div><div><label>Phone no.</label><input id="q_ph" type="tel" value="${E(Q.ph)}" oninput="upd()"></div><div><label>Sanction load (kW)</label><input id="q_ld" value="${E(Q.ld)}" oninput="upd()"></div><div><label>Email id</label><input id="q_em" type="email" value="${E(Q.em)}" oninput="upd()"></div><div style="grid-column:1/-1"><label>Address</label><input id="q_ad" value="${E(Q.ad)}" oninput="upd()"></div></div><h3 style="margin-top:14px;font-size:14px">System and cost</h3>
<div class="g2"><div><label>Size (kW)</label><input id="q_kw" type="number" step="0.5" value="${Q.kw}" oninput="upd()"></div><div><label>System</label><select id="q_sys" onchange="upd()">${['On-Grid', 'Hybrid', 'Off-Grid'].map(x => `<option ${Q.sys == x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
<div><label>For</label><select id="q_seg" onchange="upd()"><option value="home" ${Q.seg == 'home' ? 'selected' : ''}>Home</option><option value="biz" ${Q.seg == 'biz' ? 'selected' : ''}>Business</option></select></div><div><label>Extras such as battery (₹)</label><input id="q_ex" type="number" value="${Q.extra || ''}" oninput="upd()"></div>
<div style="grid-column:1/-1"><label>Total cost incl. GST (₹). Leave blank to use size × default price</label><input id="q_pr" type="number" inputmode="numeric" value="${Q.price || ''}" oninput="upd()"></div><div><label>Discount (₹)</label><input id="q_di" type="number" value="${Q.disc || ''}" oninput="upd()"></div><div><label>Subsidy</label><select id="q_su" onchange="upd()"><option value="1" ${Q.sub ? 'selected' : ''}>Apply (homes)</option><option value="0" ${Q.sub ? '' : 'selected'}>Not applicable</option></select></div><div><label>Central subsidy (₹), blank = auto</label><input id="q_cs" type="number" value="${Q.cso ?? ''}" oninput="upd()"></div><div><label>State subsidy (₹), blank = auto</label><input id="q_st" type="number" value="${Q.sto ?? ''}" oninput="upd()"></div></div></div>
<details class="card"><summary style="cursor:pointer"><b>Bill of materials (${(Q.bom || []).length} items)</b></summary>${(Q.bom || []).map((x, i) => `<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px"><div class="g2">${['Particulars', 'Specifications', 'Make', 'Qty'].map((t, j) => `<div><label>${t}</label><input id="b_${i}_${j}" value="${E(x[j])}" oninput="Q.bom[${i}][${j}]=this.value;upd()"></div>`).join('')}</div><button class="btn gh" style="margin-top:6px;padding:6px 12px" onclick="Q.bom.splice(${i},1);draw()">Remove</button></div>`).join('')}<div class="g2" style="margin-top:10px"><button class="btn gh" onclick="Q.bom.push(['','','','']);draw()">Add item</button><button class="btn gh" onclick="Q.bom=bomFor(tpl(),Q.kw,cfg().wp,Q.phase);draw()">Reset to standard</button></div></details>
<div class="card"><h3>Terms</h3><label>Quotation date</label><input id="q_dt" type="date" value="${Q.date || today()}" oninput="upd()"><label>Payment terms (one per line)</label><textarea id="q_pt" rows="4" oninput="upd()">${E(Q.pt)}</textarea><label>Extra notes on the quotation</label><textarea id="q_nt" rows="2" oninput="upd()">${E(Q.nt)}</textarea></div>
<div id="res"></div><div class="g2"><button class="btn or" onclick="saveQ()">Save quote</button><a class="btn" id="wa" target="_blank" rel="noopener">Send on WhatsApp</a></div><button class="btn gh w" style="margin:8px 0 12px" onclick="window.print()">Save as PDF / Print</button></div><div id="dw"></div><div class="np card" style="margin-top:12px"><h3>Saved quotes</h3>${rec.map(x => `<div class="lr" onclick="openQ('${x.id}')"><div><b>${E(x.name)}</b><div class="mut">${E(x.no)}, ${x.kw} kW, ${inr(x.net)}</div></div><span class="chip">Open</span></div>`).join('') || '<p class="mut">Saved quotes will show here.</p>'}</div>`;
  },
  pay() {
    const lq = DB.quotes.filter(x => x.lead_id && x.lead_id == P.lead).sort(byNew)[0], paid = DB.payments.filter(p => p.lead_id && p.lead_id == P.lead).reduce((a, p) => a + (+p.amt || 0), 0), ms = cfg().ms.split(',').map(Number).filter(Boolean);
    return `<div class="card"><h3>Collect payment</h3><label>Customer</label><select onchange="P.lead=this.value;P.amt='';draw()"><option value="">Walk-in</option>${DB.leads.slice().sort(byNew).map(l => `<option value="${l.id}" ${P.lead == l.id ? 'selected' : ''}>${E(l.name)}</option>`).join('')}</select>
${lq ? `<p class="mut" style="margin-top:6px">Quote ${E(lq.no)}: ${inr(lq.net)}, received ${inr(paid)}, balance ${inr(lq.net - paid)}</p><div class="chips">${ms.map(p => `<button class="chip" onclick="P.amt=${Math.round(lq.net * p / 100)};draw()">${p}%: ${inr(lq.net * p / 100)}</button>`).join('')}</div>` : ''}
<label>Amount (₹)</label><input type="number" inputmode="numeric" value="${P.amt}" oninput="P.amt=this.value;mkqr()"><label>Note</label><input value="${E(P.note)}" oninput="P.note=this.value;mkqr()" placeholder="For example advance for 3 kW system"></div>
<div class="card" style="text-align:center"><div id="qrbox"></div><p id="qrm" class="mut"></p></div>
<div class="g2"><select id="p_mode"><option>UPI</option><option>Cash</option><option>Cheque</option><option>Bank transfer</option></select><button class="btn or" onclick="recP()">Payment received</button></div>
<div class="card" style="margin-top:12px"><h3>Recent payments</h3>${DB.payments.slice().sort(byNew).slice(0, 6).map(p => `<div class="lr" style="cursor:default"><div><b>${inr(p.amt)}</b> <span class="mut">${E(p.mode)}, ${E(p.pdate)}</span><div class="mut">${E(p.name)}</div></div></div>`).join('') || '<p class="mut">No payments recorded yet.</p>'}</div>`;
  },
  set() {
    const c = cfg(), n = DB.outbox.length;
    return `<div class="card"><h3>${E(PR.name)}</h3><p class="mut">${E(U.email || PR.email)}${PR.phone ? ' · ' + E(PR.phone) : ''}</p><p class="mut">Role: ${E(PR.role)}</p>
<div class="g2" style="margin-top:12px"><button class="btn" onclick="sync(true)">Sync now</button><button class="btn gh" onclick="logout()">Logout</button></div>
<p class="mut" style="margin-top:8px">${n ? n + ' entries sync hone baaki' : 'Sab kuch sync hai'}${DB.last ? '. Last sync: ' + new Date(DB.last).toLocaleString('en-IN') : ''}</p></div>
${DI ? '<button class="btn or w" style="margin-bottom:12px" onclick="installApp()">Install app on this phone</button>' : iosHint() ? '<div class="card"><h3>Phone me install karein</h3><p class="mut">Safari me Share dabayein, fir “Add to Home Screen”.</p></div>' : ''}
<div class="card"><h3>Current rates</h3><p class="mut">Ye rates admin set karta hai. Badalne ke liye admin se kahein. Har quote me total cost alag se bhi likh sakte hain.</p>
<table style="width:100%;font-size:13px;margin-top:6px">${[['Price per kW', inr(c.rate)], ['PM Surya Ghar subsidy (3 kW+)', inr(c.sub3)], ['State subsidy', inr(c.up)], ['Tariff per unit', '₹' + c.tar], ['Units per kW per day', c.yld], ['Panel wattage', c.wp + ' Wp']].map(x => `<tr><td class="mut" style="padding:3px 0">${x[0]}</td><td style="text-align:right">${x[1]}</td></tr>`).join('')}</table></div>`;
  }
};

/* ---------- leads ---------- */
function fl() { return DB.leads.filter(l => (F == 'All' || l.st == F) && (!SQ || (l.name + l.phone + l.city).toLowerCase().includes(SQ))).sort(byNew); }
function lst() { const e = $('#ll'); if (e) e.innerHTML = fl().map(row).join('') || '<p class="mut">No leads here yet. Add one after your next site visit.</p>'; }
function qe() {
  const b = +$('#qb').value, e = $('#qe2'); if (!b) { e.innerHTML = ''; return; }
  const c = cfg(), kw = sug(b, c), r = calc({ kw, seg: 'home', sub: true, sys: 'On-Grid' }, c);
  e.innerHTML = `<p style="margin:10px 0 4px"><b>${kw} kW</b> suggested, saves about ${inr(r.mo)} a month</p><p class="mut">Cost ${inr(r.gross)}, after subsidy ${inr(r.net)}, payback ${Math.round(r.pb)} months</p><button class="btn w" style="margin-top:8px" onclick="nq('',${kw});go('quote')">Make quote for ${kw} kW</button>`;
}
function newLead() { sheet = { id: '', d: { seg: 'home', st: 'New', city: 'Gorakhpur', phase: 'Single', shadow: 'None' } }; draw(); }
function openL(id) { dt = 0; sheet = { id }; draw(); }
function closeS() { sheet = null; dt = 0; draw(); }
function SHEET() {
  const n = !sheet.id, l = n ? sheet.d : LD(sheet.id), v = k => E(l[k] ?? ''), sel = (k, o) => `<select id="f_${k}">${o.map(x => `<option ${l[k] == x ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  const paid = n ? 0 : DB.payments.filter(p => p.lead_id == l.id).reduce((a, p) => a + (+p.amt || 0), 0), qs = n ? [] : DB.quotes.filter(q => q.lead_id == l.id);
  const cities = ['Gorakhpur', 'Lucknow', 'Other']; if (l.city && !cities.includes(l.city)) cities.push(l.city);
  return `<div class="sh" onclick="if(event.target==this)closeS()"><div><h3 style="margin-bottom:8px">${n ? 'New lead' : E(l.name)}</h3>
${n ? '' : `<div class="g2"><a class="btn" href="tel:${E(l.phone)}">Call</a><a class="btn or" target="_blank" rel="noopener" href="https://wa.me/91${E((l.phone || '').replace(/\D/g, '').slice(-10))}">WhatsApp</a></div>`}
<label>Name</label><input id="f_name" value="${v('name')}"><label>Mobile</label><input id="f_phone" type="tel" value="${v('phone')}">
<div class="g2"><div><label>City</label>${sel('city', cities)}</div><div><label>Type</label><select id="f_seg"><option value="home" ${l.seg == 'home' ? 'selected' : ''}>Home</option><option value="biz" ${l.seg == 'biz' ? 'selected' : ''}>Business</option></select></div>
<div><label>Monthly bill (₹)</label><input id="f_bill" type="number" value="${v('bill')}"></div><div><label>Stage</label>${sel('st', STAGES)}</div></div>
<label>Address</label><input id="f_addr" value="${v('addr')}"><label>Email</label><input id="f_email" type="email" value="${v('email')}"><label>Next follow-up</label><input id="f_fu" type="date" value="${v('fu')}">
<div class="card" style="margin-top:12px"><h3>Site survey</h3><div class="g2"><div><label>Roof area (sq ft)</label><input id="f_roof" type="number" value="${v('roof')}"></div><div><label>Sanctioned load (kW)</label><input id="f_load" type="number" value="${v('load')}"></div><div><label>Phase</label>${sel('phase', ['Single', 'Three'])}</div><div><label>Shadow</label>${sel('shadow', ['None', 'Some', 'Heavy'])}</div></div><label>Notes</label><textarea id="f_notes" rows="3">${v('notes')}</textarea></div>
${n ? '' : `<p class="mut">Received ${inr(paid)}. Quotes: ${qs.length ? qs.map(q => E(q.no) + ' (' + inr(q.net) + ')').join(', ') : 'none yet'}</p>`}
<div class="g2" style="margin-top:10px"><button class="btn or" onclick="saveL()">Save lead</button>${n ? '<button class="btn gh" onclick="closeS()">Cancel</button>' : `<button class="btn" onclick="nq('${l.id}');go('quote')">Make quote</button>`}</div>
${n ? '' : `<button class="btn gh w" style="margin-top:8px" id="del" onclick="delL()">Delete lead</button>`}</div></div>`;
}
function saveL() {
  const g = k => $('#f_' + k).value.trim(), name = g('name');
  if (!name || g('phone').replace(/\D/g, '').length < 10) { toast('Enter a name and a 10-digit mobile number'); return; }
  const o = { name, phone: g('phone'), city: g('city'), seg: g('seg'), addr: g('addr'), email: g('email'), bill: +g('bill') || 0, st: g('st'), fu: g('fu') || null, roof: g('roof'), load: g('load'), phase: g('phase'), shadow: g('shadow'), notes: g('notes') };
  if (sheet.id) put('leads', { ...LD(sheet.id), ...o }); else put('leads', { id: uid(), owner: U.id, created_at: new Date().toISOString(), ...o });
  sheet = null; draw(); toast('Lead saved');
}
function delL() {
  if (!dt) { dt = 1; $('#del').textContent = 'Tap again to delete'; return; }
  const id = sheet.id;
  DB.quotes.filter(q => q.lead_id == id).forEach(q => put('quotes', { ...q, lead_id: null }));
  DB.payments.filter(p => p.lead_id == id).forEach(p => put('payments', { ...p, lead_id: null }));
  del('leads', id); closeS();
}

/* ---------- quotes ---------- */
function nq(id, kw) {
  const l = id ? LD(id) : 0, c = cfg();
  Q = { kw: kw || (l && +l.load ? +l.load : l && l.bill ? sug(l.bill, c) : 3), sys: 'On-Grid', extra: 0, disc: 0, price: 0, sub: true, lead: id || '', seg: l ? l.seg : 'home', phase: l ? l.phase : 'Single', name: l ? l.name : '', ph: l ? l.phone : '', ad: l ? [l.addr, l.city].filter(Boolean).join(', ') : '', em: l ? l.email || '' : '', ld: l ? l.load || '' : '', cso: '', sto: '', date: today(), pt: c.pt.replace(/\|/g, '\n'), nt: '' };
  Q.bom = bomFor(tpl(), Q.kw, c.wp, Q.phase); Q._kw = Q.kw;
}
function openQ(id) { const x = DB.quotes.find(q => q.id == id); if (!x) return; Q = { ...x.data, qid: x.id, no: x.no, lead: x.lead_id || '' }; go('quote'); }
const cust = () => ({ name: Q.name || '', ph: Q.ph || '', addr: Q.ad || '', email: Q.em || '', load: Q.ld || '' });
function upd() {
  const g = k => $('#q_' + k) ? $('#q_' + k).value : '';
  Q.kw = +g('kw') || 0; Q.sys = g('sys'); Q.seg = g('seg'); Q.extra = +g('ex') || 0; Q.disc = +g('di') || 0; Q.price = +g('pr') || 0; Q.sub = g('su') != '0';
  Q.name = g('name'); Q.ph = g('ph'); Q.ad = g('ad'); Q.em = g('em'); Q.ld = g('ld'); Q.cso = g('cs'); Q.sto = g('st'); Q.date = g('dt') || today(); Q.pt = g('pt'); Q.nt = g('nt');
  const c = cfg();
  if (Q.bom && Q.kw > 0 && Q._kw !== Q.kw && Q.bom[0] && /module/i.test(Q.bom[0][0]) && Q.bom[1] && /inverter/i.test(Q.bom[1][0])) {
    Q.bom[0][3] = Math.ceil(Q.kw * 1000 / c.wp); Q.bom[1][1] = Q.kw + 'kW'; Q._kw = Q.kw;
    [['0', '3'], ['1', '1']].forEach(k => { const e = $('#b_' + k[0] + '_' + k[1]); if (e) e.value = Q.bom[+k[0]][+k[1]]; });
  }
  const r = calc(Q, c), cu = cust();
  $('#res').innerHTML = `<div class="card"><div class="g2"><div><div class="mut">Your investment</div><div class="big">${inr(r.net)}</div></div><div><div class="mut">Monthly saving</div><div class="big">${inr(r.mo)}</div></div></div><p class="mut" style="margin-top:6px">Payback ${Math.round(r.pb)} months, subsidy ${inr(r.sub)}</p></div>`;
  mountDoc($('#dw'), Q, r, cu, Q.no, c, PR.name);
  $('#wa').href = 'https://wa.me/91' + cu.ph.replace(/\D/g, '').slice(-10) + '?text=' + encodeURIComponent(`Namaste ${cu.name}, Solanova solar proposal: ${Q.kw} kW ${Q.sys}. System cost ${inr(r.gross)}${r.sub ? ', subsidy −' + inr(r.sub) : ''}, your investment ${inr(r.net)}. Estimated saving ${inr(r.mo)} a month, payback about ${Math.round(r.pb)} months.${Q.no ? ' Quote no. ' + Q.no + '.' : ''} ${c.co}`);
}
function genNo() {
  const ini = ((PR.name || 'X').split(/\s+/).map(w => w[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 2) || 'X').toUpperCase();
  const pre = 'SN-' + today().replace(/-/g, '').slice(2) + '-' + ini;
  return pre + String(DB.quotes.filter(x => (x.no || '').startsWith(pre)).length + 1).padStart(2, '0');
}
function saveQ() {
  upd(); const cu = cust(), r = calc(Q, cfg());
  if (!cu.name) { toast('Add the customer name first'); return; }
  const id = Q.qid || uid(), old = DB.quotes.find(x => x.id == id);
  if (!Q.no) Q.no = genNo();
  const snap = JSON.parse(JSON.stringify(Q)); delete snap.qid;
  put('quotes', { id, lead_id: Q.lead || null, owner: old ? old.owner : U.id, no: Q.no, name: cu.name, phone: cu.ph, kw: Q.kw, sys: Q.sys, seg: Q.seg, gross: r.gross, net: r.net, data: snap, created_at: old ? old.created_at : new Date().toISOString() });
  Q.qid = id;
  const l = Q.lead && LD(Q.lead); if (l && ['New', 'Surveyed'].includes(l.st)) put('leads', { ...l, st: 'Quoted' });
  upd(); toast('Quote ' + Q.no + ' saved');
}

/* ---------- payments ---------- */
function mkqr() {
  const b = $('#qrbox'), m = $('#qrm'), a = +P.amt, c = cfg(); b.innerHTML = '';
  if (!c.upi) { m.textContent = 'UPI ID admin panel me set karwayein.'; return; }
  if (!(a > 0)) { m.textContent = 'Enter an amount to show the QR.'; return; }
  if (!window.QRCode) { m.textContent = 'QR library load nahi hui. Internet check karke app dobara kholein.'; return; }
  new QRCode(b, { text: `upi://pay?pa=${encodeURIComponent(c.upi)}&pn=${encodeURIComponent(c.pn)}&am=${a.toFixed(2)}&cu=INR&tn=${encodeURIComponent(P.note || 'Solar payment')}`, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
  m.textContent = 'Scan with any UPI app to pay ' + inr(a) + ' to ' + c.pn;
}
function recP() {
  const a = +P.amt; if (!(a > 0)) { toast('Enter an amount first'); return; }
  const l = LD(P.lead);
  put('payments', { id: uid(), lead_id: P.lead || null, owner: U.id, name: l ? l.name : 'Walk-in', amt: a, mode: $('#p_mode').value, pdate: today(), note: P.note, created_at: new Date().toISOString() });
  if (l && ['Quoted', 'Negotiation'].includes(l.st)) put('leads', { ...l, st: 'Won' });
  P.amt = ''; P.note = ''; draw(); toast('Payment recorded');
}

/* ---------- install + lifecycle ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); DI = e; if (DB && PR && PR.active && !sheet && (V == 'home' || V == 'set')) draw(); });
window.addEventListener('appinstalled', () => { DI = null; toast('App install ho gaya'); });
async function installApp() { if (!DI) return; DI.prompt(); try { await DI.userChoice; } catch (e) { } DI = null; draw(); }
window.addEventListener('online', () => { setStatus(); sync(); });
window.addEventListener('offline', setStatus);
document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible') sync(); });
setInterval(() => sync(), 60000);

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (!configured) { authScreen('cfg'); return; }
  sb.auth.onAuthStateChange(ev => {
    if (ev == 'PASSWORD_RECOVERY') { recovering = true; authScreen('reset'); }
  });
  let s = null; try { const r = await sb.auth.getSession(); s = r.data.session; } catch (e) { }
  if (recovering) return;
  if (s) { await startUser(s.user); return; }
  const last = await idb.get('lastuser');
  if (!navigator.onLine && last) await startUser({ id: last.id, email: last.email }, true); else authScreen('login');
}
boot();
