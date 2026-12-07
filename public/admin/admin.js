/* Solanova Admin panel */
const { sb, configured, $, E, inr, today, STAGES, DEF_BOM, mergeCfg, calc, mountDoc, toCSV, download } = SN;

let ME = null, D = { profiles: [], leads: [], quotes: [], payments: [], settings: null }, page = 'dash', BT = [];
const fl = { rep: '', st: '', q: '', range: 'all', dRep: '', pq: '' };
const byNew = (a, b) => ((b.created_at || '') > (a.created_at || '') ? 1 : -1);
const fd = s => s ? new Date(s).toLocaleDateString('en-IN') : '';
const pad = n => String(n).padStart(2, '0');
const mk = iso => { const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const cfg = () => mergeCfg(D.settings && D.settings.cfg);
const rn = id => { const p = D.profiles.find(x => x.id == id); return p ? (p.name || p.email) : '—'; };
const sum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);
let tt;
function toast(t) { const e = $('#ts'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 3000); }
function inR(iso) {
  const r = fl.range; if (r == 'all') return true; const d = new Date(iso), n = new Date();
  if (r == 'month') return d.getFullYear() == n.getFullYear() && d.getMonth() == n.getMonth();
  if (r == '30d') return n - d <= 30 * 864e5;
  if (r == 'year') return d.getFullYear() == n.getFullYear();
  return true;
}

/* ---------- auth ---------- */
function authScreen(msg = '', info = '') {
  $('#app').hidden = true; $('#auth').hidden = false;
  if (!configured) { $('#auth').innerHTML = `<div><img class="logo" src="../logo.png" alt=""><div class="card"><h3>Setup baaki hai</h3><p class="mut">config.js me Supabase URL aur anon key daalein.</p></div></div>`; return; }
  $('#auth').innerHTML = `<div><img class="logo" src="../logo.png" alt=""><div class="card"><h3>Admin login</h3><label>Email</label><input id="a_em" type="email" autocomplete="username"><label>Password</label><input id="a_pw" type="password" autocomplete="current-password" onkeydown="if(event.key=='Enter')doLogin()">${msg ? `<p class="err">${E(msg)}</p>` : ''}${info ? `<p class="mut" style="margin-top:8px">${E(info)}</p>` : ''}<button id="a_go" class="btn or" style="width:100%;margin-top:12px;padding:11px" onclick="doLogin()">Login</button></div></div>`;
}
async function doLogin() {
  const em = $('#a_em').value.trim(), pw = $('#a_pw').value; if (!em || !pw) return authScreen('Email aur password daalein');
  const b = $('#a_go'); b.disabled = true; b.textContent = 'Login ho raha hai…';
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email: em, password: pw });
    if (error) return authScreen(error.message);
    await enter(data.user);
  } catch (e) { authScreen('Login error: ' + (e.message || e)); }
}
async function enter(user) {
  const info = $('#auth') && $('#auth').querySelector('#a_go'); if (info) info.textContent = 'Profile check ho rahi hai…';
  const r = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (r.error) return authScreen('Profile load error: ' + r.error.message + (r.error.code ? ' (' + r.error.code + ')' : ''));
  if (!r.data) { await sb.auth.signOut(); return authScreen('Is login ki profiles table me row nahi mili. Supabase > Table Editor > profiles me check karein.'); }
  if (r.data.role != 'admin' || !r.data.active) { await sb.auth.signOut(); return authScreen('Ye account admin nahi hai (role=' + r.data.role + ', active=' + r.data.active + ')'); }
  ME = r.data; $('#auth').hidden = true; $('#app').hidden = false;
  $('#pg').innerHTML = '<p class="mut">Data load ho raha hai…</p>'; nav();
  await refresh(true);
}
async function logout() { await sb.auth.signOut(); ME = null; authScreen('', 'Logout ho gaya'); }

/* ---------- data ---------- */
async function all(t) {
  let out = [], from = 0;
  for (; ;) {
    const r = await sb.from(t).select('*').order('created_at', { ascending: true }).order('id').range(from, from + 999);
    if (r.error) throw r.error; out = out.concat(r.data); if (r.data.length < 1000) break; from += 1000;
  }
  return out;
}
async function refresh(silent) {
  try {
    const [profiles, leads, quotes, payments, s] = await Promise.all([all('profiles'), all('leads'), all('quotes'), all('payments'), sb.from('app_settings').select('*').eq('id', 1).maybeSingle()]);
    D = { profiles, leads, quotes, payments, settings: s.data };
    BT = (D.settings && D.settings.bom && D.settings.bom.length ? D.settings.bom : DEF_BOM).map(r => r.slice());
    nav(); render(); if (!silent) toast('Refresh ho gaya');
  } catch (e) { toast('Load error: ' + (e.message || e)); $('#pg').innerHTML = `<p class="err">Data load nahi hua: ${E(e.message || e)}</p>`; }
}
async function run(p, ok) { const r = await p; if (r.error) { toast('Error: ' + r.error.message); return false; } if (ok) toast(ok); return true; }

/* ---------- shell ---------- */
function nav() {
  const pend = D.profiles.filter(p => !p.active).length;
  const items = [['dash', 'Dashboard'], ['leads', 'Leads'], ['quotes', 'Quotes'], ['pay', 'Payments'], ['reps', 'Reps', pend], ['set', 'Settings']];
  $('#nav').innerHTML = `<img src="../logo.png" alt="Solanova">${items.map(i => `<button class="nv ${page == i[0] ? 'on' : ''}" onclick="go('${i[0]}')">${i[1]}${i[2] ? `<span class="badge">${i[2]}</span>` : ''}</button>`).join('')}<div class="me">${E(ME ? ME.name || ME.email : '')}<br><a href="#" style="color:#fff" onclick="logout();return false">Logout</a></div>`;
}
function go(p) { page = p; nav(); render(); window.scrollTo(0, 0); }
function render() { $('#pg').innerHTML = PG[page](); if (page == 'set') bomDraw(); }
const repSel = (id, val, onch, all = 'All reps') => `<select id="${id}" onchange="${onch}"><option value="">${all}</option>${D.profiles.filter(p => p.active).map(p => `<option value="${p.id}" ${val == p.id ? 'selected' : ''}>${E(p.name || p.email)}</option>`).join('')}</select>`;
const tbl = (head, rows) => `<div class="tw"><table class="tbl"><thead><tr>${head.map(h => `<th class="${h[0] == '>' ? 'r' : ''}">${h.replace(/^>/, '')}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${head.length}" class="mut">Kuch nahi mila</td></tr>`}</tbody></table></div>`;

/* ---------- pages ---------- */
const PG = {
  dash() {
    const R = fl.dRep, f = x => (!R || x.owner == R);
    const L = D.leads.filter(x => f(x) && inR(x.created_at)), Qs = D.quotes.filter(x => f(x) && inR(x.created_at)), Py = D.payments.filter(x => f(x) && inR(x.created_at));
    const won = L.filter(l => l.st == 'Won').length, pend = D.profiles.filter(p => !p.active).length;
    const kp = [['Leads', L.length], ['Quotes', Qs.length], ['Quoted value', inr(sum(Qs, 'net'))], ['Won leads', won], ['Conversion', L.length ? Math.round(won / L.length * 100) + '%' : '0%'], ['Collected', inr(sum(Py, 'amt'))], ['Approval baaki', pend]];
    const mx = Math.max(1, ...STAGES.map(s => L.filter(l => l.st == s).length));
    const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(d.getFullYear() + '-' + pad(d.getMonth() + 1)); }
    const ml = months.map(m => D.leads.filter(l => f(l) && mk(l.created_at) == m).length), mp = months.map(m => sum(D.payments.filter(p => f(p) && mk(p.created_at) == m), 'amt'));
    const cols = (arr, fmt) => { const m = Math.max(1, ...arr); return `<div class="cols">${arr.map((v, i) => `<div><span>${fmt(v)}</span><i style="height:${Math.max(2, v / m * 80)}%"></i><span>${months[i].slice(2)}</span></div>`).join('')}</div>`; };
    const reps = D.profiles.filter(p => p.active).map(p => {
      const l = D.leads.filter(x => x.owner == p.id && inR(x.created_at)), q = D.quotes.filter(x => x.owner == p.id && inR(x.created_at)), py = D.payments.filter(x => x.owner == p.id && inR(x.created_at));
      return [`<tr><td><b>${E(p.name || p.email)}</b></td><td class="r">${l.length}</td><td class="r">${q.length}</td><td class="r">${l.filter(x => x.st == 'Won').length}</td><td class="r">${inr(sum(q, 'net'))}</td><td class="r">${inr(sum(py, 'amt'))}</td></tr>`, sum(py, 'amt')];
    }).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return `<div class="hd"><h2>Dashboard</h2><div class="tools"><select onchange="fl.range=this.value;render()">${[['all', 'All time'], ['month', 'This month'], ['30d', 'Last 30 days'], ['year', 'This year']].map(o => `<option value="${o[0]}" ${fl.range == o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>${repSel('d_rep', R, "fl.dRep=this.value;render()")}<button class="btn gh" onclick="refresh()">Refresh</button></div></div>
<div class="kpis">${kp.map(k => `<div class="card"><div class="mut">${k[0]}</div><div class="big">${k[1]}</div></div>`).join('')}</div>
<div class="two"><div class="card"><h3>Pipeline</h3>${STAGES.map(s => { const n = L.filter(l => l.st == s).length; return `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><span>${s}</span><b>${n}</b></div><div class="bar"><i style="width:${n / mx * 100}%"></i></div></div>`; }).join('')}</div>
<div class="card"><h3>Pichhle 6 mahine</h3><div class="mut">Naye leads</div>${cols(ml, v => v)}<div class="mut" style="margin-top:10px">Collection (₹)</div>${cols(mp, v => v >= 1e5 ? (v / 1e5).toFixed(1) + 'L' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : v)}</div></div>
<div class="card"><h3>Rep-wise performance</h3><div class="tw"><table class="tbl"><thead><tr><th>Rep</th><th class="r">Leads</th><th class="r">Quotes</th><th class="r">Won</th><th class="r">Quoted value</th><th class="r">Collected</th></tr></thead><tbody>${reps.join('') || '<tr><td colspan="6" class="mut">Koi active rep nahi</td></tr>'}</tbody></table></div></div>`;
  },
  leads() {
    return `<div class="hd"><h2>Leads</h2><div class="tools"><input placeholder="Search name, phone, city" value="${E(fl.q)}" oninput="fl.q=this.value;$('#lt').innerHTML=leadTable()">${repSel('l_rep', fl.rep, "fl.rep=this.value;$('#lt').innerHTML=leadTable()")}<select onchange="fl.st=this.value;$('#lt').innerHTML=leadTable()"><option value="">All stages</option>${STAGES.map(s => `<option ${fl.st == s ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn gh" onclick="expLeads()">Export CSV</button></div></div><div class="card" id="lt">${leadTable()}</div>`;
  },
  quotes() {
    const rows = D.quotes.slice().sort(byNew).map(q => `<tr><td>${E(q.no)}</td><td>${fd(q.created_at)}</td><td>${E(q.name)}</td><td class="r">${q.kw}</td><td>${E(q.sys)}</td><td class="r">${inr(q.net)}</td><td>${E(rn(q.owner))}</td><td class="r"><button class="btn sm gh" onclick="viewQ('${q.id}')">View</button></td></tr>`);
    return `<div class="hd"><h2>Quotes</h2><div class="tools"><button class="btn gh" onclick="expQuotes()">Export CSV</button></div></div><div class="card">${tbl(['Quote no', 'Date', 'Customer', '>kW', 'System', '>Net cost', 'Rep', ''], rows)}</div>`;
  },
  pay() {
    const P = D.payments.slice().sort(byNew);
    const rows = P.map(p => `<tr><td>${fd(p.pdate || p.created_at)}</td><td>${E(p.name)}</td><td class="r"><b>${inr(p.amt)}</b></td><td>${E(p.mode)}</td><td>${E(p.note)}</td><td>${E(rn(p.owner))}</td><td class="r"><button class="btn sm bad" onclick="delPay('${p.id}')">Delete</button></td></tr>`);
    return `<div class="hd"><h2>Payments</h2><div class="tools"><b>Total: ${inr(sum(P, 'amt'))}</b><button class="btn gh" onclick="expPay()">Export CSV</button></div></div><div class="card">${tbl(['Date', 'Customer', '>Amount', 'Mode', 'Note', 'Rep', ''], rows)}</div>`;
  },
  reps() {
    const rows = D.profiles.slice().sort((a, b) => (a.active - b.active) || byNew(a, b)).map(p => {
      const me = p.id == ME.id, n = D.leads.filter(l => l.owner == p.id).length;
      return `<tr><td><b>${E(p.name || '—')}</b><div class="mut">${E(p.email)}</div></td><td>${E(p.phone)}</td><td><span class="chip ${p.role == 'admin' ? 'ok' : ''}">${p.role}</span></td><td>${p.active ? '<span class="chip ok">Active</span>' : '<span class="chip">Approval baaki</span>'}</td><td class="r">${n}</td><td>${fd(p.created_at)}</td><td class="r">${me ? '<span class="mut">Aap</span>' : `<button class="btn sm ${p.active ? 'bad' : 'or'}" onclick="setActive('${p.id}',${!p.active})">${p.active ? 'Deactivate' : 'Approve'}</button> <button class="btn sm gh" onclick="setRole('${p.id}','${p.role == 'admin' ? 'rep' : 'admin'}')">Make ${p.role == 'admin' ? 'rep' : 'admin'}</button>`}</td></tr>`;
    });
    return `<div class="hd"><h2>Reps</h2><div class="tools"><button class="btn gh" onclick="refresh()">Refresh</button></div></div><div class="card"><p class="mut" style="margin-bottom:8px">Rep app me signup karte hain, yahan approve karne par hi unka app chalu hota hai.</p>${tbl(['Name', 'Phone', 'Role', 'Status', '>Leads', 'Joined', ''], rows)}</div>`;
  },
  set() {
    const c = cfg();
    const FL = [['co', 'Company name'], ['tag', 'Tagline'], ['gst', 'GST number'], ['vc', 'Vendor code'], ['em', 'Company email'], ['ad', 'Company address'], ['ph', 'Company mobile'], ['pn', 'Payee name for UPI'], ['upi', 'UPI ID'], ['rate', 'Default price per kW incl. GST (₹)', 1], ['sub3', 'PM Surya Ghar subsidy, 3 kW+ (₹)', 1], ['sub2', 'Subsidy for 2 kW (₹)', 1], ['sub1', 'Subsidy for 1 kW (₹)', 1], ['up', 'State Govt. subsidy (₹)', 1], ['tar', 'Electricity tariff (₹/unit)', 1], ['yld', 'Units per kW per day', 1], ['esc', 'Yearly tariff rise (%)', 1], ['wp', 'Panel wattage (Wp)', 1], ['ms', 'Payment split chips in Collect tab, % (comma separated)']];
    const f = ([k, l, n]) => `<div><label>${l}</label><input id="s_${k}" ${n ? 'type="number" step="any"' : ''} value="${E(c[k])}"></div>`;
    return `<div class="hd"><h2>Settings</h2><div class="tools"><button class="btn or" onclick="saveSet()">Save settings</button></div></div>
<p class="mut" style="margin-bottom:10px">Yahan ki settings sabhi reps ke app me sync ho jaati hain.</p>
<div class="card"><h3>Company aur rates</h3><div class="g2">${FL.map(f).join('')}</div></div>
<div class="card"><h3>Quotation text</h3><label>Payment terms (ek line me ek)</label><textarea id="s_pt" rows="4">${E(c.pt.replace(/\|/g, '\n'))}</textarea><label>Bank details (ek line me ek)</label><textarea id="s_bk" rows="6">${E(c.bk.replace(/\|/g, '\n'))}</textarea></div>
<div class="card"><h3>Bill of materials (standard)</h3><p class="mut">Spec/Qty me <b>{kw}</b>, <b>{phase}</b> aur <b>{panels}</b> use kar sakte hain, quote banate waqt apne aap bhar jaate hain.</p><div id="bomed"></div><div style="display:flex;gap:8px;margin-top:10px"><button class="btn gh" onclick="BT.push(['','','','']);bomDraw()">Add item</button><button class="btn gh" onclick="if(confirm('Standard list wapas lagayein?')){BT=DEF_BOM.map(r=>r.slice());bomDraw()}">Reset to default</button></div></div>`;
  }
};

/* ---------- leads ---------- */
function leadsF() { const q = fl.q.toLowerCase(); return D.leads.filter(l => (!fl.rep || l.owner == fl.rep) && (!fl.st || l.st == fl.st) && (!q || (l.name + l.phone + l.city).toLowerCase().includes(q))).sort(byNew); }
function leadTable() {
  return tbl(['Date', 'Name', 'Phone', 'City', 'Type', '>Bill', 'Stage', 'Follow-up', 'Rep', ''], leadsF().map(l => `<tr><td>${fd(l.created_at)}</td><td><b>${E(l.name)}</b></td><td>${E(l.phone)}</td><td>${E(l.city)}</td><td>${l.seg == 'biz' ? 'Business' : 'Home'}</td><td class="r">${+l.bill ? inr(l.bill) : ''}</td><td><select onchange="setStage('${l.id}',this.value)">${STAGES.map(s => `<option ${l.st == s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td>${E(l.fu || '')}</td><td>${E(rn(l.owner))}</td><td class="r"><button class="btn sm gh" onclick="viewLead('${l.id}')">View</button></td></tr>`));
}
async function setStage(id, st) { if (await run(sb.from('leads').update({ st }).eq('id', id), 'Stage badal gaya')) D.leads.find(l => l.id == id).st = st; }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div>${html}</div>`; m.classList.add('on'); m.onclick = e => { if (e.target == m) closeM(); }; }
function closeM() { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; }
function viewLead(id) {
  const l = D.leads.find(x => x.id == id); if (!l) return;
  const qs = D.quotes.filter(q => q.lead_id == id), ps = D.payments.filter(p => p.lead_id == id);
  const kv = [['Phone', l.phone], ['City', l.city], ['Type', l.seg == 'biz' ? 'Business' : 'Home'], ['Monthly bill', +l.bill ? inr(l.bill) : ''], ['Address', l.addr], ['Email', l.email], ['Follow-up', l.fu], ['Roof area (sq ft)', l.roof], ['Sanctioned load (kW)', l.load], ['Phase', l.phase], ['Shadow', l.shadow], ['Created', fd(l.created_at)]];
  modal(`<div class="hd noprint"><h2>${E(l.name)}</h2><button class="btn gh" onclick="closeM()">Close</button></div>
<div class="card"><div class="g3">${kv.map(x => `<div><div class="mut">${x[0]}</div>${E(x[1]) || '—'}</div>`).join('')}</div>${l.notes ? `<p style="margin-top:10px"><span class="mut">Notes</span><br>${E(l.notes)}</p>` : ''}</div>
<div class="card"><h3>Rep assign karein</h3><div class="tools">${repSel('v_rep', l.owner, '', 'Select rep').replace('<option value="">Select rep</option>', '')}<button class="btn or" onclick="reassign('${l.id}')">Reassign</button></div><p class="mut" style="margin-top:6px">Is lead ke quotes aur payments bhi naye rep ke ho jayenge.</p></div>
<div class="card"><h3>Quotes (${qs.length})</h3>${tbl(['Quote no', 'Date', '>kW', '>Net', ''], qs.map(q => `<tr><td>${E(q.no)}</td><td>${fd(q.created_at)}</td><td class="r">${q.kw}</td><td class="r">${inr(q.net)}</td><td class="r"><button class="btn sm gh" onclick="viewQ('${q.id}')">View</button></td></tr>`))}</div>
<div class="card"><h3>Payments (${ps.length}), ${inr(sum(ps, 'amt'))}</h3>${tbl(['Date', '>Amount', 'Mode'], ps.map(p => `<tr><td>${fd(p.pdate)}</td><td class="r">${inr(p.amt)}</td><td>${E(p.mode)}</td></tr>`))}</div>
<button class="btn bad" onclick="delLead('${l.id}')">Delete lead</button>`);
}
async function reassign(id) {
  const o = $('#v_rep').value; if (!o) return;
  const a = await run(sb.from('leads').update({ owner: o }).eq('id', id));
  const b = await run(sb.from('quotes').update({ owner: o }).eq('lead_id', id));
  const c = await run(sb.from('payments').update({ owner: o }).eq('lead_id', id));
  if (a && b && c) { toast('Reassign ho gaya'); await refresh(true); viewLead(id); }
}
async function delLead(id) {
  if (!confirm('Lead delete karein? Iske quotes/payments rahenge par lead se alag ho jayenge.')) return;
  if (await run(sb.from('leads').delete().eq('id', id), 'Lead delete ho gaya')) { closeM(); await refresh(true); }
}

/* ---------- quotes / payments ---------- */
function viewQ(id) {
  const x = D.quotes.find(q => q.id == id); if (!x) return;
  const c = cfg(), q = { ...x.data, no: x.no }, r = calc(q, c);
  modal(`<div class="hd noprint"><h2>${E(x.no)}</h2><div class="tools"><button class="btn or" onclick="window.print()">Print / PDF</button><button class="btn gh" onclick="closeM()">Close</button></div></div><div id="qdoc"></div>`);
  mountDoc($('#qdoc'), q, r, { name: q.name, ph: q.ph, addr: q.ad, email: q.em, load: q.ld }, x.no, c, rn(x.owner));
}
async function delPay(id) { if (!confirm('Payment entry delete karein?')) return; if (await run(sb.from('payments').delete().eq('id', id), 'Delete ho gaya')) { D.payments = D.payments.filter(p => p.id != id); render(); } }

/* ---------- reps ---------- */
async function setActive(id, active) { if (await run(sb.from('profiles').update({ active }).eq('id', id), active ? 'Approve ho gaya' : 'Deactivate ho gaya')) { D.profiles.find(p => p.id == id).active = active; nav(); render(); } }
async function setRole(id, role) { if (!confirm('Role badalna hai: ' + role + '?')) return; if (await run(sb.from('profiles').update({ role }).eq('id', id), 'Role badal gaya')) { D.profiles.find(p => p.id == id).role = role; render(); } }

/* ---------- settings ---------- */
function bomDraw() {
  const el = $('#bomed'); if (!el) return;
  el.innerHTML = `<div class="tw"><table class="tbl"><thead><tr><th>Particulars</th><th>Specifications</th><th>Make</th><th>Qty</th><th></th></tr></thead><tbody>${BT.map((r, i) => `<tr>${[0, 1, 2, 3].map(j => `<td><input value="${E(r[j])}" oninput="BT[${i}][${j}]=this.value"></td>`).join('')}<td><button class="btn sm bad" onclick="BT.splice(${i},1);bomDraw()">×</button></td></tr>`).join('')}</tbody></table></div>`;
}
async function saveSet() {
  const c = {}, num = ['rate', 'sub3', 'sub2', 'sub1', 'up', 'tar', 'yld', 'esc', 'wp'];
  for (const k of Object.keys(SN.DEF_CFG)) {
    const e = $('#s_' + k); if (!e) continue;
    c[k] = num.includes(k) ? (+e.value || 0) : (k == 'pt' || k == 'bk') ? e.value.split('\n').map(x => x.trim()).filter(Boolean).join('|') : e.value.trim();
  }
  if (!c.rate || !c.tar || !c.yld || !c.wp) { toast('Rate, tariff, units/kW aur Wp zero nahi ho sakte'); return; }
  const bom = BT.filter(r => r.some(x => String(x).trim()));
  if (await run(sb.from('app_settings').upsert({ id: 1, cfg: c, bom, updated_by: ME.id }), 'Settings save ho gayi. Reps ko agle sync par mil jayengi')) { D.settings = { id: 1, cfg: c, bom }; }
}

/* ---------- exports ---------- */
const dl = (n, h, r) => download(`solanova-${n}-${today()}.csv`, toCSV(h, r));
function expLeads() { dl('leads', ['Date', 'Name', 'Phone', 'City', 'Type', 'Monthly bill', 'Stage', 'Follow-up', 'Rep', 'Roof sq ft', 'Load kW', 'Phase', 'Shadow', 'Address', 'Email', 'Notes'], leadsF().map(l => [fd(l.created_at), l.name, l.phone, l.city, l.seg == 'biz' ? 'Business' : 'Home', l.bill, l.st, l.fu || '', rn(l.owner), l.roof, l.load, l.phase, l.shadow, l.addr, l.email, l.notes])); }
function expQuotes() { dl('quotes', ['Quote no', 'Date', 'Customer', 'Phone', 'kW', 'System', 'Total cost', 'Net cost', 'Rep'], D.quotes.slice().sort(byNew).map(q => [q.no, fd(q.created_at), q.name, q.phone, q.kw, q.sys, q.gross, q.net, rn(q.owner)])); }
function expPay() { dl('payments', ['Date', 'Customer', 'Amount', 'Mode', 'Note', 'Rep'], D.payments.slice().sort(byNew).map(p => [fd(p.pdate || p.created_at), p.name, p.amt, p.mode, p.note, rn(p.owner)])); }

/* ---------- boot ---------- */
function resetLocal() { try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch (e) { } location.reload(); }
(async function () {
  if (!configured) return authScreen();
  const wd = setTimeout(() => {
    const a = $('#auth');
    if (a && !a.hidden && /Loading/.test(a.textContent)) a.innerHTML = '<div style="padding:24px;text-align:center"><p class="err">Abhi tak load nahi hua.</p><p class="mut">Is site ke baaki tabs band karke try karein, ya neeche ka button dabayein.</p><button class="btn or" onclick="resetLocal()">Saaf karke login screen kholo</button></div>';
  }, 10000);
  let s = null; try { const r = await sb.auth.getSession(); s = r.data.session; } catch (e) { }
  if (s) { try { await enter(s.user); } catch (e) { authScreen('Error: ' + (e.message || e)); } } else authScreen();
  clearTimeout(wd);
})();
