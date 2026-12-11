/* Discount approval, reminders, lead history, project stages and payment receipts. */
const dmyS = s => s ? s.split('-').reverse().join('-') : '';
const waButton = (phone, text, label) => `<a class="chip act" target="_blank" rel="noopener" href="${E(waLink(phone, text))}">${E(label || 'WhatsApp')}</a>`;

/* ---------- 1. Discount approval ---------- */
let AP = {}; /* quote id -> approval row from the server */
const apKey = () => 'sn_ap_' + (ME && ME.id);
const loadApprovals = () => { AP = LS(apKey()) || {}; };

/* How many rupees this quotation gives away compared with list price. A lower
   price, a discount, a negative extra or a bigger-than-standard subsidy all count. */
function discountOf(q) {
  const c = quoteCfg(q), r = calc(q, c), list = (+q.kw || 0) * c.rate;
  const base = q.price > 0 ? +q.price : list;
  const priceCut = list - (base - (+q.disc || 0) + Math.min(0, +q.extra || 0));
  const standard = calc({ ...q, cso: '', sto: '' }, c);
  return { list, r, cut: Math.max(0, priceCut) + Math.max(0, r.sub - standard.sub) };
}
const fieldOwner = q => !q.owner || q.owner === ME.id ? !isBoss() : ['rep', 'saarthi'].includes((PR.find(p => p.id === q.owner) || {}).role);
const needsApproval = q => !!q.snap && fieldOwner(q) && discountOf(q).cut >= 1;
const apSig = q => { const { r } = discountOf(q); return [+q.kw || 0, Math.round(r.gross), Math.round(r.net)].join('|'); };
function apStatus(q) {
  if (!needsApproval(q)) return 'ok';
  const a = AP[q.id];
  return a && a.sig === apSig(q) ? a.status : 'unsent';
}
const cleared = q => ['ok', 'approved'].includes(apStatus(q));
const AP_TEXT = { unsent: 'Discount: approval needed', pending: 'Waiting for approval', approved: 'Discount approved', rejected: 'Discount rejected' };

/* Blocks sharing and downloading until the discount is approved. */
function gate(q) {
  if (cleared(q)) return true;
  const s = apStatus(q);
  toast(s === 'rejected' ? 'Discount was rejected. Change the price and save again.'
    : navigator.onLine ? 'This discount needs Manager or Admin approval. Request sent.' : 'This discount needs approval. The request goes when you are online.');
  schedSync();
  return false;
}

async function syncApprovals() {
  const rows = await api('/rest/v1/approvals?select=*&order=updated_at.desc&limit=1000');
  const next = {};
  for (const a of rows) next[a.id] = a;
  const send = D.quotes.filter(q => q.owner === ME.id && needsApproval(q) && !D.dirty['quotes:' + q.id] && (!next[q.id] || next[q.id].sig !== apSig(q))).map(q => {
    const d = discountOf(q);
    return { id: q.id, owner: ME.id, sig: apSig(q), status: 'pending', info: { no: q.no, name: q.name, kw: q.kw, list: Math.round(d.list), offer: Math.round(d.r.gross), net: Math.round(d.r.net), cut: Math.round(d.cut) } };
  });
  if (send.length) {
    await api('/rest/v1/approvals?on_conflict=id', 'POST', send, { Prefer: 'resolution=merge-duplicates,return=minimal' });
    for (const a of send) next[a.id] = a;
  }
  const changed = JSON.stringify(AP) !== JSON.stringify(next);
  AP = next; SS(apKey(), AP);
  return changed;
}

const pendingApprovals = () => isBoss() ? Object.values(AP).filter(a => a.status === 'pending') : [];

async function decide(id, status) {
  if (!navigator.onLine) { toast('Go online to approve or reject'); return; }
  const a = AP[id];
  try {
    const done = await api(`/rest/v1/approvals?id=eq.${encodeURIComponent(id)}&sig=eq.${encodeURIComponent(a.sig)}`, 'PATCH', { status }, { Prefer: 'return=representation' });
    if (!done || !done.length) { toast('The price has changed. Check again.'); await syncApprovals(); }
    else { AP[id] = done[0]; SS(apKey(), AP); toast(status === 'approved' ? 'Approved' : 'Rejected'); }
  } catch (e) { toast('Could not update'); }
  draw();
}

function approvalsCard() {
  const list = pendingApprovals();
  if (!list.length) return '';
  return `<div class="card"><h3>Discount approvals (${list.length})</h3>${list.map(a => {
    const i = a.info || {};
    return `<div class="ql"><b>${E(i.name)}</b> <span class="mut">${E(i.no)}, ${E(i.kw)} kW, by ${E(RN(a.owner) || 'team')}</span>
<div class="mut">List ${inr(i.list)}, offered ${inr(i.offer)}, final after subsidy ${inr(i.net)}</div><div><b>Discount ${inr(i.cut)}</b></div>
<div class="qa">${quoteById(a.id) ? `<button class="chip" onclick="viewQ('${E(a.id)}')">View PDF</button>` : ''}<button class="chip sel" onclick="decide('${E(a.id)}','approved')">Approve</button><button class="chip" onclick="decide('${E(a.id)}','rejected')">Reject</button></div></div>`;
  }).join('')}</div>`;
}

/* ---------- 2. Lead history and reminders ---------- */
const LOG_TYPES = ['Call', 'Visit', 'WhatsApp', 'Note'];
const logList = l => (l.log || []).slice().reverse().map(x => `<div class="ql"><b>${E(x.type)}</b> <span class="mut">${E(dmyS(x.d))}, ${E(x.by)}</span><div>${E(x.note)}</div></div>`).join('') || '<p class="mut">No calls or visits recorded yet.</p>';

function historyCard(l) {
  return `<div class="card" style="margin-top:12px"><h3>Call and visit history</h3>${canEdit(l) ? `<div class="g2"><div><label>Type</label><select id="h_type">${LOG_TYPES.map(t => `<option>${t}</option>`).join('')}</select></div><div><label>Next follow-up</label><input id="h_next" type="date"></div></div><label>What happened</label><input id="h_note" placeholder="For example: wants to discuss with family"><button class="btn gh w" style="margin-top:8px" onclick="addLog('${E(l.id)}')">Add to history</button>` : ''}<div id="h_list">${logList(l)}</div></div>`;
}

function addLog(id) {
  const l = LD(id), note = $('#h_note').value.trim(), next = $('#h_next').value;
  if (!l || !canEdit(l)) return;
  if (!note) { toast('Write what happened'); return; }
  l.log = [...(l.log || []), { d: today(), type: $('#h_type').value, note, by: ME.name }];
  if (next) { l.fu = next; $('#f_fu').value = next; }
  save();
  $('#h_note').value = ''; $('#h_next').value = ''; $('#h_list').innerHTML = logList(l);
  toast('Added to history');
}

const followUps = () => D.leads.filter(l => l.fu && l.fu <= today() && !['Won', 'Lost'].includes(l.st)).sort((a, b) => a.fu.localeCompare(b.fu));
const followText = l => TL(`Hello ${l.name}, this is ${ME.name} from Solanova. I wanted to talk to you about your solar system. When would be a good time?`, `नमस्ते ${l.name} जी, मैं ${ME.name}, सोलानोवा से। आपके सोलर सिस्टम के बारे में बात करनी थी। आपको कब समय होगा?`);

function addToCalendar(id) {
  const l = LD(id), day = (l.fu || today()).replace(/-/g, ''), clean = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/[\r\n]+/g, ' ');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Solanova//Field Sales//EN', 'BEGIN:VEVENT', `UID:${l.id}-${day}@solanova`,
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), `DTSTART;VALUE=DATE:${day}`, `SUMMARY:${clean('Follow up: ' + l.name)}`, `DESCRIPTION:${clean('Mobile ' + l.phone)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Follow up', 'TRIGGER:PT10H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  saveFile(new File([ics], 'follow-up-' + day + '.ics', { type: 'text/calendar' }));
}

/* ---------- 3. Project stages and 4. payment schedule ---------- */
const STEPS = [['adv', 'Advance received'], ['mat', 'Material dispatched'], ['ins', 'Installation done'], ['net', 'Net metering'], ['sub', 'Subsidy released'], ['hand', 'Handover']];
const projOf = id => D.projs.find(p => p.id === id) || { steps: {}, due: {} };
const doneCount = p => STEPS.filter(([k]) => (p.steps[k] || {}).done).length;
const nextStep = p => STEPS.find(([k]) => !(p.steps[k] || {}).done);
const wonLeads = () => D.leads.filter(l => l.st === 'Won');
/* the owner of the lead, a Manager or an Admin may update a project */
const canProject = l => isBoss() || canEdit(l);
const paymentsOf = id => D.pays.filter(p => p.lead === id).sort((a, b) => (a.date || '').localeCompare(b.date || '') || String(a.id).localeCompare(String(b.id)));

/* latest quotation that is allowed to go to the customer */
const billQuote = id => latestQuotes(D.quotes.filter(q => q.lead === id && cleared(q))).pop();

function schedule(lead) {
  const q = billQuote(lead.id);
  if (!q) return null;
  const pct = String(D.cfg.ms).split(',').map(Number).filter(Boolean), total = Math.round(q.net);
  const names = String(q.pt || quoteCfg(q).pt.replace(/\|/g, '\n')).split('\n').filter(Boolean).map(t => t.split(':').slice(1).join(':').trim());
  const paid = paymentsOf(lead.id).reduce((s, p) => s + (+p.amt || 0), 0);
  let left = paid, used = 0;
  const rows = pct.map((p, i) => {
    const amount = i === pct.length - 1 ? total - used : Math.round(total * p / 100);
    used += amount;
    const got = Math.min(left, amount); left -= got;
    return { i, label: names.length === pct.length && names[i] ? names[i] : 'Instalment ' + (i + 1), pct: p, amount, got, bal: amount - got, due: (projOf(lead.id).due || {})[i] || '' };
  });
  return { q, total, paid, rows };
}

const duePayments = () => wonLeads().flatMap(l => {
  const s = schedule(l);
  return s ? s.rows.filter(r => r.bal > 0 && r.due && r.due <= today()).map(r => ({ lead: l, ...r })) : [];
}).sort((a, b) => a.due.localeCompare(b.due));

const dueSteps = () => wonLeads().flatMap(l => {
  const p = projOf(l.id);
  return STEPS.filter(([k]) => { const s = p.steps[k] || {}; return !s.done && s.due && s.due <= today(); }).map(([k, label]) => ({ lead: l, label, ...p.steps[k] }));
}).sort((a, b) => a.due.localeCompare(b.due));

const payText = d => TL(`Hello ${d.lead.name}, the installment of ${inr(d.bal)} (${d.label}) for your solar project is due on ${dmyS(d.due)}. UPI: ${D.cfg.upi}. Thank you, ${D.cfg.co}`, `नमस्ते ${d.lead.name} जी, आपके सोलर प्रोजेक्ट की ${inr(d.bal)} (${d.label}) की किस्त ${dmyS(d.due)} तक देय है। UPI: ${D.cfg.upi}। धन्यवाद, ${D.cfg.co}`);
const reminderCount = () => followUps().length + duePayments().length + dueSteps().length + pendingApprovals().length;

function remindersCard() {
  const fu = followUps(), pays = duePayments(), steps = dueSteps(), who = l => isBoss() ? ', ' + E(RN(l.owner)) : '';
  return `<div class="card"><h3>Follow-ups due (${fu.length})</h3>${fu.slice(0, 20).map(l => `<div class="ql"><div onclick="openL('${E(l.id)}')" style="cursor:pointer"><b>${E(l.name)}</b><div class="mut">${E(l.st)}, due ${dmyS(l.fu)}${who(l)}</div></div><div class="qa"><a class="chip act" href="tel:${E(l.phone)}">Call</a>${waButton(l.phone, followText(l))}<button class="chip" onclick="addToCalendar('${E(l.id)}')">Add to calendar</button></div></div>`).join('') || '<p class="mut">Nothing due. Set a follow-up date on a lead to see it here.</p>'}</div>
${pays.length ? `<div class="card"><h3>Payments due (${pays.length})</h3>${pays.slice(0, 20).map(d => `<div class="ql"><div onclick="openProj('${E(d.lead.id)}')" style="cursor:pointer"><b>${E(d.lead.name)}: ${inr(d.bal)}</b><div class="mut">${E(d.label)}, due ${dmyS(d.due)}${who(d.lead)}</div></div><div class="qa"><a class="chip act" href="tel:${E(d.lead.phone)}">Call</a>${waButton(d.lead.phone, payText(d), 'Send reminder')}</div></div>`).join('')}</div>` : ''}
${steps.length ? `<div class="card"><h3>Project steps due (${steps.length})</h3>${steps.slice(0, 20).map(s => `<div class="lr" onclick="openProj('${E(s.lead.id)}')"><div><b>${E(s.lead.name)}</b><div class="mut">${E(s.label)}, due ${dmyS(s.due)}${s.who ? ', ' + E(s.who) : ''}</div></div><span class="chip">Open</span></div>`).join('')}</div>` : ''}`;
}

function projectsCard(all) {
  const list = wonLeads().map(l => ({ l, p: projOf(l.id) })).filter(x => all || doneCount(x.p) < STEPS.length).sort((a, b) => doneCount(a.p) - doneCount(b.p));
  return `<div class="card"><h3>Projects (${list.length})</h3>${list.map(({ l, p }) => {
    const n = nextStep(p);
    return `<div class="lr" onclick="openProj('${E(l.id)}')"><div><b>${E(l.name)}</b><div class="mut">${n ? 'Next: ' + n[1] : 'Complete'}${isBoss() ? ', ' + E(RN(l.owner)) : ''}</div></div><span class="chip">${doneCount(p)}/${STEPS.length}</span></div>`;
  }).join('') || '<p class="mut">A lead shows here once its stage is Won.</p>'}</div>`;
}

const receiptRow = p => `<div class="ql"><b>${inr(p.amt)}</b> <span class="mut">${E(p.mode)}, ${E(dmyS(p.date))}</span><div class="mut">${E(p.name)}</div><div class="qa"><button class="chip" onclick="viewR('${E(p.id)}')">Receipt</button><button class="chip" onclick="shareR('${E(p.id)}')">Share</button><button class="chip" onclick="downloadR('${E(p.id)}')">Download</button></div></div>`;

function openProj(id) {
  const l = LD(id);
  if (!l) return;
  const p = projOf(id), s = schedule(l), edit = canProject(l), off = edit ? '' : 'disabled';
  const names = [...new Set(PR.map(x => x.name).filter(Boolean))];
  $('#pv').innerHTML = `<div class="pvbar"><button class="btn gh" onclick="closeViewer()">Close</button>${edit ? `<button class="btn or" onclick="saveProj('${E(id)}')">Save project</button>` : ''}</div><main>
<h3>${E(l.name)}</h3><p class="mut">${E([l.phone, l.addr, l.city].filter(Boolean).join(', '))}</p>
<datalist id="pj_names">${names.map(n => `<option value="${E(n)}">`).join('')}</datalist>
${STEPS.map(([k, label]) => {
    const x = p.steps[k] || {};
    return `<div class="card"><label class="ck"><input type="checkbox" id="pj_${k}_done" ${x.done ? 'checked' : ''} ${off}> <b>${label}</b> ${x.done ? `<span class="mut">on ${dmyS(x.done)}</span>` : ''}</label><div class="g2"><div><label>Due date</label><input type="date" id="pj_${k}_due" value="${E(x.due)}" ${off}></div><div><label>Person responsible</label><input id="pj_${k}_who" list="pj_names" value="${E(x.who)}" ${off}></div></div><label>Note</label><input id="pj_${k}_note" value="${E(x.note)}" ${off}></div>`;
  }).join('')}
${warrantyCard(l, p, off)}${linkCard(l, p, edit)}<div class="card"><h3>Payment schedule</h3>${s ? `<p class="mut">Quote ${E(s.q.no)}: ${inr(s.total)} after subsidy, received ${inr(s.paid)}, balance ${inr(s.total - s.paid)}</p>${s.rows.map(r => `<div class="ql"><b>${E(r.label)}: ${inr(r.amount)}</b> <span class="mut">${r.pct}%</span><div class="mut">${r.bal <= 0 ? 'Paid' : r.got ? 'Part paid, balance ' + inr(r.bal) : 'Not paid'}</div><label>Due date</label><input type="date" id="pj_pay_${r.i}" value="${E(r.due)}" ${off}>${r.bal > 0 && r.due ? `<div class="qa">${waButton(l.phone, payText({ lead: l, ...r }), 'Send reminder')}</div>` : ''}</div>`).join('')}` : '<p class="mut">Save a quotation for this lead (and get any discount approved) to see the schedule.</p>'}</div>
<div class="card"><h3>Payments received</h3>${paymentsOf(id).map(receiptRow).join('') || '<p class="mut">No payments recorded yet.</p>'}</div></main>`;
  $('#pv').style.display = 'block';
}

function saveProj(id, keep) {
  const l = LD(id);
  if (!l || !canProject(l)) return;
  let p = D.projs.find(x => x.id === id);
  const old = p || { steps: {}, due: {} }, steps = {}, due = { ...old.due };
  for (const [k] of STEPS) {
    const g = f => $(`#pj_${k}_${f}`), was = old.steps[k] || {};
    steps[k] = { done: g('done').checked ? was.done || today() : '', due: g('due').value, who: g('who').value.trim(), note: g('note').value.trim() };
  }
  for (let i = 0; i < 12; i++) { const e = $('#pj_pay_' + i); if (e) due[i] = e.value; }
  const amc = ($('#pj_amc') || {}).value || '', wn = (($('#pj_wn') || {}).value || '').trim();
  if (p) Object.assign(p, { steps, due, amc, wn });
  else D.projs.push({ id, owner: l.owner || ME.id, steps, due, amc, wn });
  save();
  if (!keep) { closeViewer(); draw(); toast('Project saved'); }
}

/* ---------- 4. Payment receipt ---------- */
function rupeeWords(n) {
  const one = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const ten = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = x => x < 20 ? one[x] : [ten[Math.floor(x / 10)], one[x % 10]].filter(Boolean).join(' ');
  const words = x => [
    x >= 1e7 ? words(Math.floor(x / 1e7)) + ' Crore' : '',
    Math.floor(x / 1e5) % 100 ? two(Math.floor(x / 1e5) % 100) + ' Lakh' : '',
    Math.floor(x / 1e3) % 100 ? two(Math.floor(x / 1e3) % 100) + ' Thousand' : '',
    Math.floor(x / 100) % 10 ? one[Math.floor(x / 100) % 10] + ' Hundred' : '',
    two(x % 100)
  ].filter(Boolean).join(' ');
  const rupees = Math.floor(n), paise = Math.round((n - rupees) * 100);
  return 'Rupees ' + (words(rupees) || 'Zero') + (paise ? ' and ' + two(paise) + ' Paise' : '') + ' only';
}
const money = n => '₹' + (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const receiptNo = p => 'RC-' + String(p.date || today()).replace(/-/g, '').slice(2) + '-' + String(p.id).slice(-5).toUpperCase();
const payById = id => D.pays.find(p => p.id === id);

function receiptDoc(p) {
  const c = D.cfg, d = pdfDoc(), x = d.x, l = p.lead ? LD(p.lead) : null;
  const logo = $('.top img');
  if (logo && logo.naturalWidth) x.drawImage(logo, PW - PM - 70 * logo.naturalWidth / logo.naturalHeight, d.y, 70 * logo.naturalWidth / logo.naturalHeight, 70);
  d.text(c.co, { size: 30, bold: true, width: CW - 320 });
  d.text(c.ad, { size: 19, width: CW - 320 });
  d.text(`GST: ${c.gst}    Mobile: ${c.ph}`, { size: 19, width: CW - 320 });
  d.y += 26;
  d.text('PAYMENT RECEIPT', { size: 36, bold: true, color: NAVY });
  d.y += 8;
  d.table([{ w: 1 }, { w: 2 }], [
    ['Receipt no.', receiptNo(p)],
    ['Date', dmyS(p.date)],
    ['Received from', p.name + (l ? ', ' + l.phone : '')],
    ['Address', l ? [l.addr, l.city].filter(Boolean).join(', ') || '-' : '-'],
    ['Amount received', money(p.amt)],
    ['In words', rupeeWords(+p.amt)],
    ['Payment mode', p.mode],
    ['Note', p.note || '-'],
    ['Received by', RN(p.owner) || ME.name]
  ], { size: 23 });
  const q = l && billQuote(l.id);
  if (q) {
    const all = paymentsOf(l.id), upto = all.slice(0, all.findIndex(y => y.id === p.id) + 1).reduce((s, y) => s + (+y.amt || 0), 0);
    d.heading('ACCOUNT');
    d.table([{ w: 2 }, { w: 1, a: 'right' }], [
      [`Final effective cost after subsidy (quote ${q.no})`, money(Math.round(q.net))],
      ['Received up to this receipt', money(upto)],
      ['Balance', money(Math.max(0, Math.round(q.net) - upto))]
    ], { size: 23 });
  }
  d.y += 60;
  d.text('For ' + c.co, { size: 22, bold: true });
  d.y += 60;
  d.text('Authorised signatory', { size: 20, color: MUT });
  d.y += 20;
  d.text('This is a payment receipt, not a tax invoice. Cheque payments are subject to realisation.', { size: 17, color: MUT });
  return { file: d.file(`Receipt-${receiptNo(p)}-${fileSafe(p.name)}.pdf`), pages: d.pages };
}

const receiptText = p => TL(`Hello ${p.name}, we have received your payment of ${money(p.amt)} (${p.mode}, ${dmyS(p.date)}). Receipt no. ${receiptNo(p)}. Thank you, ${D.cfg.co}`, `नमस्ते ${p.name} जी, आपका ${money(p.amt)} का भुगतान प्राप्त हो गया (${p.mode}, ${dmyS(p.date)})। रसीद नं. ${receiptNo(p)}। धन्यवाद, ${D.cfg.co}`);
function shareR(id) { const p = payById(id); if (p) shareFile(receiptDoc(p).file, receiptText(p), (LD(p.lead) || {}).phone); }
function downloadR(id) { const p = payById(id); if (p) saveFile(receiptDoc(p).file); }
function viewR(id) {
  const p = payById(id);
  if (!p) return;
  const { pages } = receiptDoc(p);
  $('#pv').innerHTML = `<div class="pvbar"><button class="btn gh" onclick="closeViewer()">Close</button><button class="btn gh" onclick="downloadR('${E(p.id)}')">Download</button><button class="btn or" onclick="shareR('${E(p.id)}')">Share</button></div><div class="pvpages">${pages.map(u => `<img src="${u}" alt="Payment receipt">`).join('')}</div>`;
  $('#pv').style.display = 'block';
}
