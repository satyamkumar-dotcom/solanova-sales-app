/* Admin and Manager screens: dashboard, founder dashboard, reports, team. */
const ROLES = { rep: 'Rep', saarthi: 'Saarthi', manager: 'Manager', admin: 'Admin' };
const isBoss = () => !!ME && (ME.role === 'admin' || ME.role === 'manager');
const isAdmin = () => !!ME && ME.role === 'admin';
const MONEY_KEYS = ['bk', 'upi', 'pn']; /* where customers pay: admin only */
/* Only an admin may change other people's leads, quotes and payments. */
const canEdit = o => isAdmin() || !o || !o.owner || o.owner === ME.id;

let RPT = { type: 'leads', period: 'month', from: '', to: '', person: '' };
let FD = { period: 'month', from: '', to: '', person: '' };

/* ---------- Dates ---------- */
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayOf = ts => ts ? isoDay(new Date(ts)) : '';
const dmy = s => s ? s.split('-').reverse().join('-') : '';
const PERIODS = { today: 'Today', month: 'This month', last: 'Last month', fy: 'This financial year', all: 'All time', custom: 'Custom dates' };

function range(f) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), t = today();
  if (f.period === 'today') return [t, t];
  if (f.period === 'month') return [isoDay(new Date(y, m, 1)), t];
  if (f.period === 'last') return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (f.period === 'fy') return [isoDay(new Date(m >= 3 ? y : y - 1, 3, 1)), t];
  if (f.period === 'custom') return [f.from || '0000', f.to || '9999'];
  return ['0000', '9999'];
}
const within = (day, [a, b]) => (a === '0000' && b === '9999') || (!!day && day >= a && day <= b);
const rangeLabel = f => f.period === 'custom' ? `${dmy(f.from) || 'start'} to ${dmy(f.to) || 'today'}` : PERIODS[f.period];

/* ---------- Numbers ---------- */
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const personName = id => RN(id) || 'Unknown';
const mine = (list, person) => person ? list.filter(x => x.owner === person) : list;

/* A revised quotation must not be counted twice: keep the newest one per lead. */
function latestQuotes(quotes) {
  const m = new Map();
  [...quotes].sort((a, b) => (a.date || '').localeCompare(b.date || '') || String(a.no).localeCompare(String(b.no)))
    .forEach(q => m.set(q.lead || q.id, q));
  return [...m.values()];
}
const quoteOfLead = () => new Map(latestQuotes(D.quotes).filter(q => q.lead).map(q => [q.lead, q]));
const paidByLead = () => D.pays.reduce((m, p) => p.lead ? m.set(p.lead, (m.get(p.lead) || 0) + (+p.amt || 0)) : m, new Map());
const wonDay = (l, q) => l.wonAt || (q && q.date) || dayOf(l.ts);

/* Money still to come from Won customers: latest quote minus payments received. */
function dues(person) {
  const qm = quoteOfLead(), pm = paidByLead();
  return mine(D.leads, person).filter(l => l.st === 'Won' && qm.has(l.id)).map(l => {
    const q = qm.get(l.id), paid = pm.get(l.id) || 0;
    return { lead: l, q, paid, due: Math.max(0, (+q.net || 0) - paid) };
  }).filter(x => x.due > 0).sort((a, b) => b.due - a.due);
}

function metrics(f) {
  const r = range(f), qm = quoteOfLead();
  const allLeads = mine(D.leads, f.person);
  const leads = allLeads.filter(l => within(dayOf(l.ts), r));
  const quotes = latestQuotes(mine(D.quotes, f.person)).filter(q => within(q.date, r));
  const pays = mine(D.pays, f.person).filter(p => within(p.date, r));
  const won = allLeads.filter(l => l.st === 'Won' && within(wonDay(l, qm.get(l.id)), r));
  const open = allLeads.filter(l => !['Won', 'Lost'].includes(l.st) && qm.has(l.id));
  return {
    leads, quotes, pays, won,
    quotedValue: sum(quotes, q => q.net), quotedKw: sum(quotes, q => q.kw),
    wonValue: sum(won, l => (qm.get(l.id) || {}).net), wonKw: sum(won, l => (qm.get(l.id) || {}).kw),
    collected: sum(pays, p => p.amt),
    pipeline: sum(open, l => qm.get(l.id).net), openQuotes: open.length,
    outstanding: sum(dues(f.person), x => x.due),
    conversion: leads.length ? Math.round(leads.filter(l => l.st === 'Won').length * 100 / leads.length) : 0
  };
}

function monthly(person) {
  const n = new Date(), out = [];
  const quotes = latestQuotes(mine(D.quotes, person)), pays = mine(D.pays, person);
  for (let i = 5; i >= 0; i--) {
    const d = new Date(n.getFullYear(), n.getMonth() - i, 1), k = isoDay(d).slice(0, 7);
    out.push({
      label: d.toLocaleString('en-IN', { month: 'short' }) + ' ' + String(d.getFullYear()).slice(2),
      quoted: sum(quotes.filter(q => (q.date || '').startsWith(k)), q => q.net),
      collected: sum(pays.filter(p => (p.date || '').startsWith(k)), p => p.amt)
    });
  }
  return out;
}

const people = () => {
  const ids = new Set([...PR.map(p => p.id), ...[...D.leads, ...D.quotes, ...D.pays].map(x => x.owner)]);
  return [...ids].filter(Boolean).map(id => ({ id, name: personName(id), role: (PR.find(p => p.id === id) || {}).role }));
};

function teamRows(f) {
  return people().filter(p => !f.person || p.id === f.person).map(p => {
    const m = metrics({ ...f, person: p.id });
    return { ...p, m };
  }).filter(p => p.role === 'rep' || p.role === 'saarthi' || p.m.leads.length || p.m.quotes.length || p.m.pays.length || p.m.won.length)
    .sort((a, b) => b.m.collected - a.m.collected || b.m.wonValue - a.m.wonValue);
}

const groupBy = (list, key, value) => {
  const m = new Map();
  for (const x of list) { const k = key(x) || 'Not set'; const g = m.get(k) || { k, n: 0, v: 0 }; g.n++; g.v += +value(x) || 0; m.set(k, g); }
  return [...m.values()].sort((a, b) => b.n - a.n);
};

/* ---------- Reports ---------- */
/* money columns are numbers in CSV and ₹ text on screen and in PDF */
const REPORTS = {
  leads: { title: 'Leads', cols: ['Date', 'Name', 'Mobile', 'City', 'Type', 'Stage', 'Monthly bill', 'Follow-up', 'Added by', 'Referred by'], money: [6], pdf: [0, 1, 2, 3, 5, 6, 8], rows: f => {
    const r = range(f);
    return mine(D.leads, f.person).filter(l => within(dayOf(l.ts), r)).sort((a, b) => b.ts - a.ts)
      .map(l => [dmy(dayOf(l.ts)), l.name, l.phone, l.city, l.seg === 'biz' ? 'Business' : 'Home', l.st, +l.bill || 0, dmy(l.fu), personName(l.owner), l.ref || '']);
  } },
  quotes: { title: 'Quotations', cols: ['Date', 'Quote no.', 'Customer', 'Mobile', 'kW', 'System', 'Final cost', 'Made by'], money: [6], pdf: [0, 1, 2, 4, 5, 6, 7], rows: f => {
    const r = range(f);
    return mine(D.quotes, f.person).filter(q => within(q.date, r)).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(q => [dmy(q.date), q.no, q.name, q.ph, +q.kw || 0, q.sys, Math.round(q.net || 0), personName(q.owner)]);
  } },
  pays: { title: 'Payments', cols: ['Date', 'Customer', 'Amount', 'Mode', 'Note', 'Collected by'], money: [2], total: [2], rows: f => {
    const r = range(f);
    return mine(D.pays, f.person).filter(p => within(p.date, r)).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(p => [dmy(p.date), p.name, +p.amt || 0, p.mode, p.note || '', personName(p.owner)]);
  } },
  dues: { title: 'Outstanding balance', noDates: true, cols: ['Customer', 'Mobile', 'Quote no.', 'Final cost', 'Received', 'Balance', 'Owner'], money: [3, 4, 5], total: [3, 4, 5], rows: f =>
    dues(f.person).map(x => [x.lead.name, x.lead.phone, x.q.no, Math.round(x.q.net), x.paid, Math.round(x.due), personName(x.lead.owner)])
  },
  team: { title: 'Team performance', cols: ['Name', 'Role', 'New leads', 'Quotes', 'Won', 'Quoted value', 'Won value', 'Collected'], money: [5, 6, 7], total: [2, 3, 4, 5, 6, 7], rows: f =>
    teamRows(f).map(p => [p.name, ROLES[p.role] || '', p.m.leads.length, p.m.quotes.length, p.m.won.length, Math.round(p.m.quotedValue), Math.round(p.m.wonValue), Math.round(p.m.collected)])
  }
};

const show = (spec, v, i) => spec.money.includes(i) && v !== '' ? inr(v) : String(v ?? '');
const totalRow = (spec, rows) => spec.total && rows.length ? spec.cols.map((c, i) => i === 0 ? 'Total' : spec.total.includes(i) ? sum(rows, r => r[i]) : '') : null;

/* Excel runs a cell that starts with = + - @ as a formula, so such text gets a quote mark. */
function csvText(table) {
  const cell = v => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return table.map(r => r.map(cell).join(',')).join('\r\n');
}
const saveCsv = (name, table) => saveFile(new File(['﻿' + csvText(table)], name, { type: 'text/csv' }));

function pdfTitle(d, title, sub) {
  d.text(D.cfg.co, { size: 22, bold: true, color: MUT });
  d.text(title, { size: 34, bold: true, color: NAVY });
  d.text(`${sub}. Made on ${dmy(today())} by ${ME.name || ME.email}`, { size: 19, color: MUT });
  d.y += 14;
}

function reportSub(f) {
  const spec = REPORTS[f.type];
  return `${spec && spec.noDates ? 'As of today' : rangeLabel(f)}, ${f.person ? personName(f.person) : 'Whole team'}`;
}

function reportCsv() {
  const spec = REPORTS[RPT.type], rows = spec.rows(RPT), t = totalRow(spec, rows);
  saveCsv(`${fileSafe(spec.title)}-${today()}.csv`, [spec.cols, ...rows, ...(t ? [t] : [])]);
}

function reportPdf() {
  const spec = REPORTS[RPT.type], rows = spec.rows(RPT), d = pdfDoc();
  const pick = spec.pdf || spec.cols.map((c, i) => i);
  pdfTitle(d, spec.title + ' report', reportSub(RPT));
  const body = rows.map(r => pick.map(i => show(spec, r[i], i)));
  const t = totalRow(spec, rows);
  if (t) { const row = pick.map(i => show(spec, t[i], i)); row.bold = true; body.push(row); }
  d.table(pick.map(i => ({ h: spec.cols[i], w: /Name|Customer|Quote no|by$|Owner|Note/.test(spec.cols[i]) ? 1.5 : 1, a: spec.money.includes(i) ? 'right' : '' })), body, { size: 17 });
  if (!rows.length) d.text('No entries for this selection.', { color: MUT });
  saveFile(d.file(`${fileSafe(spec.title)}-${today()}.pdf`));
}

/* ---------- Founder dashboard ---------- */
function founderData(f) {
  const m = metrics(f);
  return {
    m,
    kpis: [
      ['Money collected', inr(m.collected), Math.round(m.collected)],
      ['Won value', inr(m.wonValue), Math.round(m.wonValue)],
      ['Quoted value', inr(m.quotedValue), Math.round(m.quotedValue)],
      ['Balance to collect (today)', inr(m.outstanding), Math.round(m.outstanding)],
      ['Open pipeline (today)', inr(m.pipeline), Math.round(m.pipeline)],
      ['New leads', m.leads.length, m.leads.length],
      ['Leads converted', m.conversion + '%', m.conversion + '%'],
      ['Systems won', `${m.won.length} (${+m.wonKw.toFixed(1)} kW)`, m.won.length],
      ['kW won', +m.wonKw.toFixed(1), +m.wonKw.toFixed(1)],
      ['kW quoted', +m.quotedKw.toFixed(1), +m.quotedKw.toFixed(1)]
    ],
    trend: monthly(f.person),
    city: groupBy(m.leads, l => l.city, () => 0),
    seg: groupBy(m.leads, l => l.seg === 'biz' ? 'Business' : 'Home', () => 0),
    sys: groupBy(m.quotes, q => q.sys, q => q.net),
    team: teamRows(f).slice(0, 10)
  };
}

function founderCsv() {
  const x = founderData(FD);
  saveCsv(`Founder-dashboard-${today()}.csv`, [
    ['Founder dashboard'], ['Period', rangeLabel(FD)], ['Person', FD.person ? personName(FD.person) : 'Whole team'], [],
    ['Metric', 'Value'], ...x.kpis.map(k => [k[0], k[2]]), [],
    ['Month', 'Quoted value', 'Collected'], ...x.trend.map(t => [t.label, Math.round(t.quoted), Math.round(t.collected)]), [],
    ['City', 'New leads'], ...x.city.map(g => [g.k, g.n]), [],
    ['Customer type', 'New leads'], ...x.seg.map(g => [g.k, g.n]), [],
    ['System type', 'Quotes', 'Quoted value'], ...x.sys.map(g => [g.k, g.n, Math.round(g.v)]), [],
    ['Name', 'New leads', 'Won', 'Won value', 'Collected'], ...x.team.map(p => [p.name, p.m.leads.length, p.m.won.length, Math.round(p.m.wonValue), Math.round(p.m.collected)])
  ]);
}

const shortInr = n => n >= 1e7 ? '₹' + +(n / 1e7).toFixed(1) + 'Cr' : n >= 1e5 ? '₹' + +(n / 1e5).toFixed(1) + 'L' : n >= 1e3 ? '₹' + +(n / 1e3).toFixed(0) + 'k' : n ? inr(n) : '0';

function founderPdf() {
  const x = founderData(FD), d = pdfDoc();
  pdfTitle(d, 'Founder dashboard', `${rangeLabel(FD)}, ${FD.person ? personName(FD.person) : 'Whole team'}`);
  d.table([{ w: 2, h: 'Metric' }, { w: 1, h: 'Value', a: 'right' }], x.kpis.map(k => [k[0], String(k[1])]));
  for (const [title, key] of [['Collected, last 6 months', 'collected'], ['Quoted value, last 6 months', 'quoted']]) {
    d.ensure(320); d.heading(title);
    d.bars(x.trend.map(t => ({ v: t[key], t: shortInr(t[key]), l: t.label })), { h: 170 });
  }
  d.heading('Team');
  d.table([{ w: 2, h: 'Name' }, { w: 1, h: 'New leads', a: 'right' }, { w: 1, h: 'Won', a: 'right' }, { w: 1.4, h: 'Won value', a: 'right' }, { w: 1.4, h: 'Collected', a: 'right' }],
    x.team.map(p => [p.name, String(p.m.leads.length), String(p.m.won.length), inr(p.m.wonValue), inr(p.m.collected)]));
  d.heading('New leads by city');
  d.table([{ w: 2, h: 'City' }, { w: 1, h: 'Leads', a: 'right' }], x.city.map(g => [g.k, String(g.n)]));
  d.heading('New leads by customer type');
  d.table([{ w: 2, h: 'Type' }, { w: 1, h: 'Leads', a: 'right' }], x.seg.map(g => [g.k, String(g.n)]));
  d.heading('Quotes by system type');
  d.table([{ w: 2, h: 'System' }, { w: 1, h: 'Quotes', a: 'right' }, { w: 1.4, h: 'Quoted value', a: 'right' }], x.sys.map(g => [g.k, String(g.n), inr(g.v)]));
  saveFile(d.file(`Founder-dashboard-${today()}.pdf`));
}

/* ---------- Screens ---------- */
const tiles = list => `<div class="g2" style="margin-bottom:12px">${list.map(t => `<div class="card" style="margin:0"><div class="mut">${E(t[0])}</div><div class="big">${E(t[1])}</div></div>`).join('')}</div>`;

/* horizontal bars, one colour, value written beside each */
const hbars = (items, fmt) => {
  const max = Math.max(1, ...items.map(i => i[1]));
  return items.length ? items.map(([label, v]) => `<div class="hb" title="${E(label)}: ${E(fmt(v))}"><span>${E(label)}</span><i><b style="width:${v / max * 100}%"></b></i><em>${E(fmt(v))}</em></div>`).join('') : '<p class="mut">Nothing to show yet.</p>';
};

function filterBar(name, f, noDates) {
  const set = k => `onchange="${name}.${k}=this.value;draw()"`;
  return `<div class="g2">${noDates ? '' : `<div><label>Period</label><select ${set('period')}>${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}" ${f.period === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`}<div><label>Person</label><select ${set('person')}><option value="">Whole team</option>${people().map(p => `<option value="${E(p.id)}" ${f.person === p.id ? 'selected' : ''}>${E(p.name)}</option>`).join('')}</select></div>${!noDates && f.period === 'custom' ? `<div><label>From</label><input type="date" value="${E(f.from)}" ${set('from')}></div><div><label>To</label><input type="date" value="${E(f.to)}" ${set('to')}></div>` : ''}</div>`;
}

function dashView() {
  const t = today(), now = metrics({ period: 'today' }), mon = metrics({ period: 'month' });
  const waiting = PR.filter(p => !p.active);
  const overdue = D.leads.filter(l => l.fu && l.fu <= t && !['Won', 'Lost'].includes(l.st)).sort((a, b) => a.fu.localeCompare(b.fu));
  const due = dues('');
  return `${backupBanner()}${waiting.length ? `<div class="card"><h3>${waiting.length} waiting for approval or blocked</h3><button class="btn or w" onclick="AT='team';draw()">Open Team</button></div>` : ''}
<h3 style="margin:2px 0 8px">Today</h3>${tiles([['New leads', now.leads.length], ['Quotes made', now.quotes.length], ['Collected', inr(now.collected)], ['Follow-ups due', overdue.length]])}
<h3 style="margin:2px 0 8px">This month</h3>${tiles([['New leads', mon.leads.length], ['Systems won', mon.won.length], ['Quoted value', inr(mon.quotedValue)], ['Collected', inr(mon.collected)]])}
${svcSummary()}<div class="card"><h3>Leads by stage</h3>${hbars(ST.map(s => [s, D.leads.filter(l => l.st === s).length]), v => String(v))}</div>
<div class="card"><h3>Team this month</h3>${teamRows({ period: 'month' }).map(p => `<div class="lr" style="cursor:default"><div><b>${E(p.name)}</b> <span class="chip">${E(ROLES[p.role] || '')}</span><div class="mut">${p.m.leads.length} leads, ${p.m.quotes.length} quotes, ${p.m.won.length} won</div></div><b>${inr(p.m.collected)}</b></div>`).join('') || '<p class="mut">No team activity yet.</p>'}</div>
<div class="card"><h3>Follow-ups due</h3>${overdue.slice(0, 10).map(row).join('') || '<p class="mut">Nothing due.</p>'}</div>
<div class="card"><h3>Biggest balances to collect</h3>${due.slice(0, 5).map(x => `<div class="lr" onclick="openL('${E(x.lead.id)}')"><div><b>${E(x.lead.name)}</b><div class="mut">${E(personName(x.lead.owner))}, received ${inr(x.paid)}</div></div><b>${inr(x.due)}</b></div>`).join('') || '<p class="mut">No balance pending on won leads.</p>'}</div>`;
}

function founderView() {
  const x = founderData(FD);
  return `<div class="card"><h3>Founder dashboard</h3>${filterBar('FD', FD)}<div class="g2" style="margin-top:10px"><button class="btn or" onclick="founderPdf()">Download PDF</button><button class="btn" onclick="founderCsv()">Download CSV</button></div></div>
${tiles(x.kpis.slice(0, 8).map(k => [k[0], k[1]]))}
<div class="card"><h3>Collected, last 6 months</h3>${hbars(x.trend.map(t => [t.label, t.collected]), shortInr)}</div>
<div class="card"><h3>Quoted value, last 6 months</h3>${hbars(x.trend.map(t => [t.label, t.quoted]), shortInr)}</div>
<div class="card"><h3>Top performers</h3>${x.team.map(p => `<div class="lr" style="cursor:default"><div><b>${E(p.name)}</b><div class="mut">${p.m.won.length} won, ${inr(p.m.wonValue)}</div></div><b>${inr(p.m.collected)}</b></div>`).join('') || '<p class="mut">No team activity yet.</p>'}</div>
<div class="card"><h3>New leads by city</h3>${hbars(x.city.map(g => [g.k, g.n]), v => String(v))}</div>
<div class="card"><h3>New leads by customer type</h3>${hbars(x.seg.map(g => [g.k, g.n]), v => String(v))}</div>
<div class="card"><h3>Quoted value by system type</h3>${hbars(x.sys.map(g => [g.k, g.v]), shortInr)}</div>`;
}

function reportsView() {
  const spec = REPORTS[RPT.type], rows = spec.rows(RPT), t = totalRow(spec, rows), max = 50;
  const tr = (r, tag) => `<tr>${r.map((v, i) => `<${tag} class="${spec.money.includes(i) ? 'num' : ''}">${E(tag === 'th' ? v : show(spec, v, i))}</${tag}>`).join('')}</tr>`;
  return `<div class="card"><h3>Reports</h3><div class="chips">${Object.entries(REPORTS).map(([k, v]) => `<button class="chip ${RPT.type === k ? 'sel' : ''}" onclick="RPT.type='${k}';draw()">${v.title}</button>`).join('')}</div>${filterBar('RPT', RPT, spec.noDates)}<div class="g2" style="margin-top:10px"><button class="btn or" onclick="reportPdf()">Download PDF</button><button class="btn" onclick="reportCsv()">Download CSV</button></div></div>
<div class="card"><p class="mut">${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}${rows.length > max ? `, showing the first ${max}. Downloads have all of them.` : ''}</p>${rows.length ? `<div class="tw"><table class="rt">${tr(spec.cols, 'th')}${rows.slice(0, max).map(r => tr(r, 'td')).join('')}${t ? tr(t, 'td').replace('<tr>', '<tr class="tot">') : ''}</table></div>` : '<p class="mut">No entries for this selection.</p>'}</div>`;
}

function teamView() {
  return `<div class="card"><h3>Team</h3><p class="mut">New sign-ups wait here. Pick a role, then tap Approve. ${isAdmin() ? '' : 'Only an Admin can change an Admin.'}</p>${PR.map(p => p.id === ME.id
    ? `<div class="lr" style="cursor:default"><div><b>${E(p.name)}</b><div class="mut">${E(p.email)}</div></div><span class="chip">You (${E(ROLES[p.role] || p.role)})</span></div>`
    : p.role === 'admin' && !isAdmin()
    ? `<div class="lr" style="cursor:default"><div><b>${E(p.name)}</b><div class="mut">${E(p.email)}</div></div><span class="chip">Admin</span></div>`
    : `<div class="lr" style="cursor:default;flex-wrap:wrap"><div><b>${E(p.name)}</b><div class="mut">${E(p.email)}, ${E(p.phone)}</div></div><div style="display:flex;gap:6px;align-items:center"><select style="width:118px;padding:7px" onchange="setP('${E(p.id)}','role',this.value)">${Object.entries(ROLES).filter(([k]) => isAdmin() || k !== 'admin').map(([k, v]) => `<option value="${k}" ${p.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="chip ${p.active ? 'sel' : ''}" onclick="setP('${E(p.id)}','active',${!p.active})">${p.active ? 'Active' : 'Approve'}</button></div></div>`).join('')}</div>`;
}
