/* After-sales service, stock, profit per project, customer link, audit log and backup. */

/* ---------- 12. After-sales service ---------- */
const SVC_TYPES = ['Complaint', 'Cleaning visit', 'AMC renewal', 'Warranty claim', 'Other'], SVC_ST = ['Pending', 'In progress', 'Done'];
let SF = 'Pending';
const canSvc = l => isBoss() || canEdit(l);

function svcInner(l) {
  const list = D.svc.filter(s => s.lead === l.id).sort((a, b) => b.created.localeCompare(a.created));
  return `<h3>Service requests (${list.length})</h3>${list.map(s => `<div class="ql"><b>${E(s.type)}</b> <span class="chip">${E(s.st)}</span><div>${E(s.note)}</div><div class="mut">${E(dmyS(s.created))}, ${E(s.by)}${s.due ? ', due ' + E(dmyS(s.due)) : ''}${s.res ? '<br>Result: ' + E(s.res) : ''}</div></div>`).join('') || '<p class="mut">No service request yet.</p>'}${canSvc(l) ? `<div class="g2"><div><label>Type</label><select id="sv_type">${SVC_TYPES.map(t => `<option>${t}</option>`).join('')}</select></div><div><label>Due date</label><input id="sv_due" type="date"></div></div><label>Problem or work needed</label><input id="sv_note"><button class="btn gh w" style="margin-top:8px" onclick="addSvc('${E(l.id)}')">Add service request</button>` : ''}`;
}
const svcLeadCard = l => l.st === 'Won' ? `<div class="card" style="margin-top:12px" id="sc">${svcInner(l)}</div>` : '';
function addSvc(id) {
  const l = LD(id), note = $('#sv_note').value.trim();
  if (!l || !canSvc(l)) return;
  if (!note) { toast('Write the problem or work needed'); return; }
  D.svc.push({ id: ID(), owner: ME.id, lead: l.id, name: l.name, phone: l.phone, type: $('#sv_type').value, note, st: 'Pending', due: $('#sv_due').value, created: today(), by: ME.name, res: '' });
  save(); $('#sc').innerHTML = svcInner(l); toast('Service request added');
}
function setSvc(id, k, v) {
  const s = D.svc.find(x => x.id === id);
  if (!s || !isBoss()) return;
  s[k] = v;
  if (k === 'st') { if (v === 'Done') s.doneAt = today(); else delete s.doneAt; }
  save(); draw();
}
const lim30 = () => isoDay(new Date(Date.now() + 30 * 864e5));
const amcDue = () => wonLeads().map(l => ({ l, p: projOf(l.id) })).filter(x => x.p.amc && x.p.amc <= lim30()).sort((a, b) => a.p.amc.localeCompare(b.p.amc));
const amcText = x => TL(`Hello ${x.l.name}, your Solanova AMC ${x.p.amc < today() ? 'expired' : 'expires'} on ${dmyS(x.p.amc)}. To renew, please contact us: ${D.cfg.ph}. ${D.cfg.co}`,
    `नमस्ते ${x.l.name} जी, आपका सोलानोवा AMC ${dmyS(x.p.amc)} को ${x.p.amc < today() ? 'समाप्त हो चुका है' : 'समाप्त हो रहा है'}। नवीनीकरण के लिए संपर्क करें: ${D.cfg.ph}। ${D.cfg.co}`);

function svcView() {
  const list = D.svc.filter(s => SF === 'All' || s.st === SF).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.created.localeCompare(a.created)), due = amcDue();
  return `<div class="card"><h3>Service requests</h3><div class="chips">${[...SVC_ST, 'All'].map(s => `<button class="chip ${SF === s ? 'sel' : ''}" onclick="SF='${s}';draw()">${s}</button>`).join('')}</div>${list.map(s => `<div class="ql"><b>${E(s.name)}</b> <span class="mut">${E(s.type)}, ${E(RN(s.owner) || s.by)}</span><div>${E(s.note)}</div><div class="mut">Raised ${E(dmyS(s.created))}${s.due ? ', due ' + E(dmyS(s.due)) : ''}</div><div class="g2"><select onchange="setSvc('${E(s.id)}','st',this.value)">${SVC_ST.map(t => `<option ${s.st === t ? 'selected' : ''}>${t}</option>`).join('')}</select><input placeholder="Result or note" value="${E(s.res)}" onchange="setSvc('${E(s.id)}','res',this.value)"></div><div class="qa"><a class="chip act" href="tel:${E(s.phone)}">Call</a>${waButton(s.phone, TL(`Hello ${s.name}, regarding your service request (${s.type}). ${D.cfg.co}`, `नमस्ते ${s.name} जी, आपकी सर्विस रिक्वेस्ट (${s.type}) के बारे में। ${D.cfg.co}`))}<button class="chip" onclick="openL('${E(s.lead)}')">Open lead</button></div></div>`).join('') || '<p class="mut">No service requests here.</p>'}</div>
<div class="card"><h3>AMC renewals due in 30 days (${due.length})</h3>${due.map(x => `<div class="ql"><b>${E(x.l.name)}</b><div class="mut">AMC till ${E(dmyS(x.p.amc))}${x.p.amc < today() ? ', expired' : ''}</div><div class="qa"><a class="chip act" href="tel:${E(x.l.phone)}">Call</a>${waButton(x.l.phone, amcText(x), 'Send reminder')}</div></div>`).join('') || '<p class="mut">No AMC due. Set the AMC date in a project screen.</p>'}</div>`;
}
const svcSummary = () => { const n = D.svc.filter(s => s.st !== 'Done').length; return `<div class="card"><h3>Open service requests (${n})</h3><button class="btn gh w" onclick="AT='svc';draw()">Open Service</button></div>`; };

/* ---------- 13. Stock ---------- */
const lastQuoteOf = id => latestQuotes(D.quotes.filter(q => q.lead === id)).pop();
/* units still needed by Won customers whose material has not been dispatched */
function needFor(name) {
  const k = name.trim().toLowerCase();
  let n = 0;
  for (const l of wonLeads()) {
    if ((projOf(l.id).steps.mat || {}).done) continue;
    const q = lastQuoteOf(l.id);
    if (!q) continue;
    for (const r of (q.bom || bomDef(q))) if (String(r[0]).trim().toLowerCase() === k && /^\d+(\.\d+)?$/.test(String(r[3]).trim())) n += +r[3];
  }
  return n;
}
function addItem() {
  const g = k => $('#si_' + k).value.trim(), name = g('name');
  if (!isBoss()) return;
  if (!name) { toast('Enter the item name'); return; }
  if (D.stock.some(s => s.name.toLowerCase() === name.toLowerCase())) { toast('This item already exists'); return; }
  D.stock.push({ id: ID(), owner: ME.id, name, unit: g('unit') || 'nos', qty: +g('qty') || 0, min: +g('min') || 0, log: [] });
  save(); draw(); toast('Item added');
}
function moveStock(id, sign) {
  const it = D.stock.find(s => s.id === id), q = +$('#sq_' + id).value;
  if (!it || !isBoss()) return;
  if (!(q > 0)) { toast('Enter a quantity'); return; }
  if (sign < 0 && q > it.qty) { toast('Only ' + it.qty + ' ' + it.unit + ' in stock'); return; }
  it.qty += sign * q;
  it.log = [...(it.log || []), { d: today(), t: sign > 0 ? 'In' : 'Out', q, note: $('#sn_' + id).value.trim(), by: ME.name }].slice(-50);
  save(); draw();
}
function delItem(id) { if (isBoss() && confirm('Delete this item and its history?')) { D.stock = D.stock.filter(s => s.id !== id); save(); draw(); } }
function stockView() {
  return `<div class="card"><h3>Add stock item</h3><p class="mut">Use the same name as in the quotation's bill of materials (for example Solar Module, Inverter) to see what open orders need.</p><div class="g2"><div><label>Item name</label><input id="si_name"></div><div><label>Unit</label><input id="si_unit" value="nos"></div><div><label>In stock now</label><input id="si_qty" type="number"></div><div><label>Alert when stock is at or below</label><input id="si_min" type="number"></div></div><button class="btn or w" style="margin-top:10px" onclick="addItem()">Add item</button></div>
${D.stock.map(s => { const need = needFor(s.name), av = s.qty - need; return `<div class="card"><h3>${E(s.name)}</h3><div class="g2"><div><div class="mut">In stock</div><div class="big">${s.qty} ${E(s.unit)}</div></div><div><div class="mut">Needed by open orders</div><div class="big">${need}</div></div></div><p style="margin:6px 0"><b>${av < 0 ? 'Short by ' + -av : 'Free after orders: ' + av}</b>${s.min > 0 && s.qty <= s.min ? ' <span class="chip">Low stock</span>' : ''}</p><div class="g2"><input id="sq_${E(s.id)}" type="number" placeholder="Quantity"><input id="sn_${E(s.id)}" placeholder="Note or customer"></div><div class="g2" style="margin-top:6px"><button class="btn" onclick="moveStock('${E(s.id)}',1)">Received</button><button class="btn gh" onclick="moveStock('${E(s.id)}',-1)">Used</button></div>${(s.log || []).slice(-3).reverse().map(x => `<div class="mut">${E(dmyS(x.d))} ${E(x.t)} ${x.q}${x.note ? ', ' + E(x.note) : ''}, ${E(x.by)}</div>`).join('')}<button class="chip" style="margin-top:8px" onclick="delItem('${E(s.id)}')">Delete item</button></div>`; }).join('') || '<div class="card"><p class="mut">No stock items yet.</p></div>'}`;
}

/* ---------- 14. Profit per project (Admin only) ---------- */
let PF = { period: 'month', from: '', to: '', person: '' };
const COST_F = [['mat', 'Material cost (₹)'], ['lab', 'Labour (₹)'], ['trn', 'Transport (₹)'], ['oth', 'Other (₹)']];
function profitRows(f) {
  const r = range(f), cm = new Map(commRows().map(x => [x.l.id, x.amt]));
  return wonLeads().filter(l => !f.person || l.owner === f.person).map(l => {
    const q = lastQuoteOf(l.id), c = D.cost.find(x => x.id === l.id);
    if (!q || !within(wonDay(l, q), r)) return null;
    const sale = Math.round(calc(q, quoteCfg(q)).gross), cost = c ? COST_F.reduce((s, k) => s + (+c[k[0]] || 0), 0) : null, comm = cm.get(l.id) || 0;
    return { l, q, sale, cost, comm, profit: cost == null ? null : sale - cost - comm };
  }).filter(Boolean).sort((a, b) => (b.q.date || '').localeCompare(a.q.date || ''));
}
function profitTotals(rows) {
  const ok = rows.filter(x => x.cost != null), sale = sum(ok, x => x.sale), profit = sum(ok, x => x.profit);
  return { n: ok.length, all: rows.length, sale, profit, margin: sale ? Math.round(profit * 100 / sale) : 0 };
}
function profitView() {
  const rows = profitRows(PF), t = profitTotals(rows);
  return `<div class="card"><h3>Profit per project</h3><p class="mut">Sale value is the total cost including GST, before subsidy. Profit = sale value − your costs − Saarthi commission. Only the Admin sees this.</p>${filterBar('PF', PF)}<div class="g2" style="margin-top:10px"><button class="btn or" onclick="profitPdf()">Download PDF</button><button class="btn" onclick="profitCsv()">Download CSV</button></div></div>
${tiles([['Profit', inr(t.profit)], ['Margin', t.margin + '%'], ['Sale value', inr(t.sale)], ['Projects with costs', t.n + ' of ' + t.all]])}
<div class="card"><h3>Projects (${rows.length})</h3>${rows.map(x => `<div class="lr" onclick="openCost('${E(x.l.id)}')"><div><b>${E(x.l.name)}</b><div class="mut">${E(x.q.no)}, sale ${inr(x.sale)}${x.comm ? ', commission ' + inr(x.comm) : ''}</div></div>${x.cost == null ? '<span class="chip">Enter costs</span>' : `<b>${inr(x.profit)}</b>`}</div>`).join('') || '<p class="mut">No Won projects in this period.</p>'}</div>`;
}
function openCost(id) {
  const l = LD(id), c = D.cost.find(x => x.id === id) || {};
  if (!l || !isAdmin()) return;
  $('#pv').innerHTML = `<div class="pvbar"><button class="btn gh" onclick="closeViewer()">Close</button><button class="btn or" onclick="saveCost('${E(id)}')">Save costs</button></div><main><h3>${E(l.name)}</h3><p class="mut">Enter the real costs of this project, including GST.</p><div class="card">${COST_F.map(([k, t]) => `<label>${t}</label><input id="cs_${k}" type="number" inputmode="numeric" value="${c[k] || ''}">`).join('')}</div></main>`;
  $('#pv').style.display = 'block';
}
function saveCost(id) {
  if (!isAdmin()) return;
  const vals = Object.fromEntries(COST_F.map(([k]) => [k, Math.max(0, +$('#cs_' + k).value || 0)]));
  let c = D.cost.find(x => x.id === id);
  if (c) Object.assign(c, vals); else D.cost.push({ id, owner: ME.id, ...vals });
  save(); closeViewer(); draw(); toast('Costs saved');
}
const profitTable = rows => rows.map(x => [dmyS(x.q.date), x.l.name, x.q.no, x.sale, x.cost == null ? '' : x.cost, x.comm, x.profit == null ? '' : x.profit]);
function profitCsv() {
  const rows = profitRows(PF), t = profitTotals(rows);
  saveCsv(`Profit-${today()}.csv`, [['Date', 'Customer', 'Quote no.', 'Sale value', 'Costs', 'Commission', 'Profit'], ...profitTable(rows), ['Total (projects with costs)', '', '', t.sale, '', '', t.profit]]);
}
function profitPdf() {
  const rows = profitRows(PF), t = profitTotals(rows), d = pdfDoc(), m = v => v === '' ? '-' : inr(v);
  pdfTitle(d, 'Profit per project', `${rangeLabel(PF)}, ${PF.person ? personName(PF.person) : 'Whole team'}`);
  d.table([{ w: 1.1, h: 'Date' }, { w: 2, h: 'Customer' }, { w: 1.2, h: 'Sale', a: 'right' }, { w: 1.2, h: 'Costs', a: 'right' }, { w: 1.2, h: 'Commission', a: 'right' }, { w: 1.2, h: 'Profit', a: 'right' }],
    profitTable(rows).map(r => [r[0], r[1], m(r[3]), m(r[4]), m(r[5]), m(r[6])]).concat([Object.assign(['Total', '', inr(t.sale), '', '', inr(t.profit)], { bold: true })]), { size: 17 });
  d.text(`Margin ${t.margin}% on ${t.n} of ${t.all} projects that have costs entered.`, { size: 18, color: MUT });
  saveFile(d.file(`Profit-${today()}.pdf`));
}

/* ---------- Project screen extras: warranty, AMC, customer link ---------- */
const statusUrl = tok => location.origin + '/status.html?t=' + tok;
const linkText = (l, tok) => TL(`Hello ${l.name}, you can check the status of your solar project here: ${statusUrl(tok)}`, `नमस्ते ${l.name} जी, आपके सोलर प्रोजेक्ट का स्टेटस यहाँ देखें: ${statusUrl(tok)}`);
function warrantyCard(l, p, off) {
  const inst = (p.steps.ins || {}).done;
  return `<div class="card"><h3>Warranty and AMC</h3><p class="mut">${inst ? 'Installed on ' + E(dmyS(inst)) : 'Installation not marked done yet'}</p><label>AMC valid till</label><input type="date" id="pj_amc" value="${E(p.amc)}" ${off}><label>Warranty note</label><input id="pj_wn" value="${E(p.wn)}" placeholder="For example panels 25 years, inverter 10 years" ${off}></div>`;
}
function linkCard(l, p, edit) {
  return `<div class="card"><h3>Customer status link</h3>${p.tok ? `<p class="mut" style="word-break:break-all">${E(statusUrl(p.tok))}</p><p class="mut">Anyone with this link can see the project progress, not payments or address.</p><div class="qa">${waButton(l.phone, linkText(l, p.tok), 'Send on WhatsApp')}<button class="chip" onclick="copyTok('${E(l.id)}')">Copy</button>${edit ? `<button class="chip" onclick="stopTok('${E(l.id)}')">Stop sharing</button>` : ''}</div>` : `<p class="mut">The customer sees the 6 project stages and can refer a friend.</p>${edit ? `<button class="btn gh w" onclick="makeTok('${E(l.id)}')">Create link</button>` : ''}`}</div>`;
}
function makeTok(id) {
  const l = LD(id);
  if (!l || !canProject(l)) return;
  saveProj(id, true);
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  const p = D.projs.find(x => x.id === id);
  p.tok = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  save(); openProj(id);
}
function stopTok(id) {
  const l = LD(id), p = D.projs.find(x => x.id === id);
  if (!l || !p || !canProject(l) || !confirm('Stop sharing? The old link will stop working.')) return;
  saveProj(id, true); delete p.tok; save(); openProj(id);
}
function copyTok(id) {
  const p = D.projs.find(x => x.id === id);
  try { navigator.clipboard.writeText(statusUrl(p.tok)); toast('Link copied'); } catch (e) { toast('Could not copy'); }
}

/* ---------- 17. Audit log and backup (Admin only) ---------- */
let AU = { kind: '', rows: null };
const AU_KINDS = [['', 'Everything'], ['pays', 'Payments'], ['quotes', 'Quotations'], ['leads', 'Leads'], ['settings', 'Company and rates'], ['profiles', 'Team'], ['approvals', 'Discount approvals'], ['comm', 'Commission'], ['cost', 'Project costs'], ['stock', 'Stock']];
async function loadAudit() {
  if (!navigator.onLine) { toast('Go online to see the log'); return; }
  try { AU.rows = await api('/rest/v1/audit?select=*&order=at.desc&limit=200' + (AU.kind ? '&kind=eq.' + AU.kind : '')); }
  catch (e) { AU.rows = null; toast('Could not load. Run upgrade.sql first.'); return; }
  draw();
}
const BK_KEY = 'sn_bk';
const backupDays = () => { const d = LS(BK_KEY); return d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 864e5) : null; };
const backupBanner = () => { if (!isAdmin()) return ''; const n = backupDays(); return n !== null && n < 7 ? '' : `<div class="card"><h3>${n === null ? 'No backup taken yet' : 'Last backup was ' + n + ' days ago'}</h3><button class="btn or w" onclick="AT='audit';draw()">Take a backup</button></div>`; };
function auditView() {
  const age = backupDays();
  return `<div class="card"><h3>Backup</h3><p class="mut">${age === null ? 'No backup taken yet.' : 'Last backup: ' + age + ' day(s) ago.'} The file has all leads, quotations, payments, projects, the team and settings. Keep it safe: it contains customer and bank details.</p><label class="ck"><input type="checkbox" id="bk_ph"> Include photos (large file)</label><button class="btn or w" style="margin-top:8px" onclick="backup()">Download backup (JSON)</button></div>
<div class="card"><h3>Change log</h3><p class="mut">Who added or changed payments, quotations, lead stages, rates, bank details and team roles.</p><select onchange="AU.kind=this.value;loadAudit()">${AU_KINDS.map(([k, t]) => `<option value="${k}" ${AU.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${AU.rows ? AU.rows.map(r => `<div class="ql"><b>${E(r.kind)}: ${E(r.action)}</b> <span class="mut">${E(RN(r.who) || 'Unknown')}, ${E(new Date(r.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span><div class="mut" style="word-break:break-word">${E(r.detail)}</div></div>`).join('') || '<p class="mut">Nothing logged yet.</p>' : '<button class="btn gh w" style="margin-top:8px" onclick="loadAudit()">Load log</button>'}</div>`;
}
async function fetchAll(path) {
  const out = [];
  for (let off = 0; ; off += 1000) { const rs = await api(path + '&limit=1000&offset=' + off); out.push(...rs); if (rs.length < 1000) break; }
  return out;
}
async function backup() {
  if (!isAdmin()) return;
  if (!navigator.onLine) { toast('Go online to take a backup'); return; }
  toast('Preparing backup…');
  try {
    const ph = $('#bk_ph') && $('#bk_ph').checked;
    const data = { made: new Date().toISOString(), by: ME.email, profiles: await fetchAll('/rest/v1/profiles?select=*&order=id.asc'), settings: await api('/rest/v1/settings?select=*'),
      records: await fetchAll('/rest/v1/records?select=*&order=id.asc' + (ph ? '' : '&kind=neq.files')), approvals: await fetchAll('/rest/v1/approvals?select=*&order=id.asc') };
    try { data.audit = await fetchAll('/rest/v1/audit?select=*&order=id.asc'); } catch (e) { /* audit table not created yet */ }
    saveFile(new File([JSON.stringify(data)], `Solanova-backup-${today()}.json`, { type: 'application/json' }));
    SS(BK_KEY, today()); draw(); toast('Backup downloaded');
  } catch (e) { console.warn(e); toast('Backup failed. Check internet and try again.'); }
}
