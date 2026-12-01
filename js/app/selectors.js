/* Derived values. Every dashboard and analytics number comes from here, so it
   always reflects the current demo data. */
import { STAGES, SOURCES } from './constants.js';
import { db, config } from './store.js';
import { dayKey, dayFromNow, daysBetween, parseDay, addDays, DAY } from './dates.js';

export const byId = (list, id) => list.find(r => r.id === id);
export const lead = id => byId(db().leads, id);
export const company = id => byId(db().companies, id);
export const fullName = l => l ? `${l.firstName} ${l.lastName}`.trim() : 'Unknown contact';
export const companyName = id => company(id)?.name || '—';
export const stageLabel = s => config().workflow.stageLabels[s] || s;
export const money = n => '$' + Math.round(n || 0).toLocaleString('en-US');
export const compactMoney = n => n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '')}k` : money(n);

export const isOpenOpp = o => o.stage !== 'won' && o.stage !== 'lost';
export const isQualified = l => STAGES.indexOf(l.status) >= STAGES.indexOf('qualified') && l.status !== 'lost';
export const isHighPriority = l => l.score >= config().workflow.highThreshold && !['won', 'lost'].includes(l.status);

export const companyContacts = id => db().leads.filter(l => l.companyId === id);
export const companyOpps = id => db().opportunities.filter(o => o.companyId === id);
export const companyValue = id => companyOpps(id).filter(isOpenOpp).reduce((a, o) => a + o.value, 0);

export function taskBucket(t) {
  if (t.status === 'completed') return 'completed';
  const today = dayKey();
  return t.dueDate && t.dueDate < today ? 'overdue' : t.dueDate === today ? 'today' : 'upcoming';
}
export function taskCounts() {
  const c = { today: 0, overdue: 0, upcoming: 0, completed: 0 };
  db().tasks.forEach(t => c[taskBucket(t)]++);
  return c;
}

export function atRisk() {
  const limit = Date.now() - config().workflow.riskDays * DAY;
  return db().opportunities.filter(o => isOpenOpp(o) && (new Date(o.updatedAt) < limit || (o.nextFollowUp && o.nextFollowUp < dayKey())));
}

export function pipelineSummary(list = db().opportunities) {
  return STAGES.map(stage => {
    const items = list.filter(o => o.stage === stage);
    return { stage, label: stageLabel(stage), count: items.length, value: items.reduce((a, o) => a + o.value, 0) };
  });
}

/* null range means all time */
export const since = days => days ? parseDay(dayFromNow(-(days - 1))) : new Date(0);
const within = (iso, from, to) => iso && new Date(iso) >= from && (!to || new Date(iso) < to);

export function periodStats(days) {
  const data = db();
  const from = since(days);
  const inRange = (list, key) => list.filter(r => within(r[key], from));
  const added = inRange(data.leads, 'createdAt');
  const sent = inRange(data.outreach, 'sentAt');
  const replies = sent.filter(o => o.repliedAt);
  return {
    leadsAdded: added.length,
    qualified: added.filter(isQualified).length,
    outreach: sent.length,
    replies: replies.length,
    replyRate: sent.length ? Math.round(replies.length / sent.length * 100) : 0,
    meetings: inRange(data.opportunities, 'meetingAt').length,
    conversion: added.length ? Math.round(added.filter(l => l.status === 'won').length / added.length * 100) : 0
  };
}

/* % change of the last `days` against the period before; null when there's no baseline. */
export function change(list, key, days = 30, filter = () => true) {
  const to = since(days);
  const now = list.filter(r => filter(r) && within(r[key], to)).length;
  const before = list.filter(r => filter(r) && within(r[key], addDays(-days, to), to)).length;
  return before ? Math.round((now - before) / before * 1000) / 10 : null;
}

export function dashboardKpis() {
  const data = db();
  return [
    { label: 'Total Leads', value: data.leads.length, delta: change(data.leads, 'createdAt'), href: '/app/leads' },
    { label: 'Qualified Leads', value: data.leads.filter(isQualified).length, delta: change(data.leads, 'createdAt', 30, isQualified), href: '/app/leads?view=qualified' },
    { label: 'Outreach Sent', note: 'simulated', value: data.outreach.filter(o => o.status === 'sent').length, delta: change(data.outreach, 'sentAt'), href: '/app/outreach?tab=sent' },
    { label: 'Meetings Booked', value: data.opportunities.filter(o => o.meetingAt).length, delta: change(data.opportunities, 'meetingAt'), href: '/app/pipeline?stage=meeting' }
  ];
}

/* Buckets by day (7, 30) or week (90 and longer). */
export function series(days, sources, bucket) {
  const data = db();
  let span = days;
  if (!span) {
    const first = data.leads.reduce((a, l) => l.createdAt < a ? l.createdAt : a, new Date().toISOString());
    span = Math.max(30, daysBetween(first, new Date()) + 1);
  }
  const size = bucket && span > 14 ? Math.max(bucket, span > 200 ? 30 : bucket) : span <= 31 ? 1 : span <= 200 ? 7 : 30;
  const count = Math.ceil(span / size);
  const start = parseDay(dayFromNow(-(count * size - 1)));
  const buckets = Array.from({ length: count }, (_, i) => ({ date: dayKey(addDays(i * size, start)), size }));
  const tally = (name, list, key) => {
    buckets.forEach(b => { b[name] = 0; });
    for (const r of list) {
      if (!r[key]) continue;
      const i = Math.floor(daysBetween(start, r[key]) / size);
      if (i >= 0 && i < count) buckets[i][name]++;
    }
  };
  for (const [name, [list, key]] of Object.entries(sources(data))) tally(name, list, key);
  return buckets;
}
export const activitySeries = days => series(days, d => ({ leads: [d.leads, 'createdAt'], outreach: [d.outreach, 'sentAt'], replies: [d.outreach, 'repliedAt'] }));
export const performanceSeries = days => series(days, d => ({ outreach: [d.outreach, 'sentAt'], replies: [d.outreach, 'repliedAt'], meetings: [d.opportunities, 'meetingAt'] }), 7);

export function leadGrowth(days) {
  const buckets = series(days, d => ({ added: [d.leads, 'createdAt'] }));
  const from = parseDay(buckets[0].date);
  let total = db().leads.filter(l => new Date(l.createdAt) < from).length;
  return buckets.map(b => ({ ...b, total: (total += b.added) }));
}

export function sourceBreakdown(days) {
  const list = db().leads.filter(l => within(l.createdAt, since(days)));
  return SOURCES.map(source => ({ label: source, value: list.filter(l => l.source === source).length }));
}

export function insights(days) {
  const data = db();
  const list = data.leads.filter(l => within(l.createdAt, since(days)));
  const bySource = SOURCES.map(s => { const all = list.filter(l => l.source === s); return { s, n: all.length, q: all.filter(isQualified).length }; }).filter(x => x.n >= 2);
  bySource.sort((a, b) => b.q / b.n - a.q / a.n || b.n - a.n);
  /* share of opportunities that reached a stage and moved past it (lost ones excluded) */
  const order = STAGES.slice(0, STAGES.indexOf('won') + 1);
  const live = data.opportunities.filter(o => o.stage !== 'lost');
  let best = null;
  for (let i = 1; i < order.length - 1; i++) {
    const reached = live.filter(o => order.indexOf(o.stage) >= i).length;
    const passed = live.filter(o => order.indexOf(o.stage) > i).length;
    if (reached >= 3 && (!best || passed / reached > best.rate)) best = { stage: order[i], rate: passed / reached };
  }
  const counts = taskCounts();
  return {
    bestSource: bySource[0] ? { name: bySource[0].s, detail: `${bySource[0].q} of ${bySource[0].n} qualified` } : null,
    bestStage: best ? { name: stageLabel(best.stage), detail: `${Math.round(best.rate * 100)}% have moved further` } : null,
    avgScore: list.length ? Math.round(list.reduce((a, l) => a + l.score, 0) / list.length) : 0,
    followUps: data.tasks.filter(t => t.type === 'Follow-up' && t.status !== 'completed').length,
    overdue: counts.overdue,
    risk: atRisk()
  };
}

export function priorityLeads(limit = 5) {
  const { prefs, icp } = config();
  const open = db().leads.filter(l => !['won', 'lost'].includes(l.status));
  const match = l => Number(icp.industries.includes(l.industry)) + Number(icp.sizes.includes(l.companySize)) + Number(icp.geos.includes('Global') || icp.geos.includes(l.geo));
  const sorters = {
    score: (a, b) => b.score - a.score,
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    icp: (a, b) => match(b) - match(a) || b.score - a.score
  };
  return open.sort(sorters[prefs.prioritization] || sorters.score).slice(0, limit);
}

export function briefSummary() {
  const data = db();
  const counts = taskCounts();
  return {
    topLeads: priorityLeads(1).map(l => ({ id: l.id, name: fullName(l), score: l.score, company: companyName(l.companyId) })),
    pending: data.outreach.filter(o => o.status === 'review').length,
    unread: data.conversations.filter(c => c.unread && c.status !== 'archived').length,
    dueToday: counts.today, overdue: counts.overdue,
    atRisk: atRisk().length,
    openValue: compactMoney(data.opportunities.filter(isOpenOpp).reduce((a, o) => a + o.value, 0))
  };
}

export function search(query, perGroup = 4) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const data = db();
  const hit = (...fields) => fields.some(f => String(f || '').toLowerCase().includes(q));
  const groups = [
    ['Leads', data.leads.filter(l => hit(fullName(l), l.email, l.jobTitle, companyName(l.companyId))).map(l => ({ title: fullName(l), sub: `${l.jobTitle} · ${companyName(l.companyId)}`, href: `/app/leads/${l.id}` }))],
    ['Companies', data.companies.filter(c => hit(c.name, c.industry, c.location, c.website)).map(c => ({ title: c.name, sub: `${c.industry} · ${c.location}`, href: `/app/companies/${c.id}` }))],
    ['Tasks', data.tasks.filter(t => hit(t.title, t.description, fullName(lead(t.leadId)), companyName(t.companyId))).map(t => ({ title: t.title, sub: `${t.type} · ${t.status === 'completed' ? 'Completed' : 'Open'}`, href: `/app/tasks?id=${t.id}` }))],
    ['Outreach', data.outreach.filter(o => hit(o.subject, fullName(lead(o.leadId)), companyName(o.companyId))).map(o => ({ title: o.subject, sub: fullName(lead(o.leadId)), href: `/app/outreach?id=${o.id}` }))],
    ['Conversations', data.conversations.filter(c => hit(c.subject, fullName(lead(c.leadId)), companyName(c.companyId), ...c.messages.map(m => m.body))).map(c => ({ title: c.subject, sub: fullName(lead(c.leadId)), href: `/app/inbox?id=${c.id}` }))]
  ];
  return groups.filter(([, items]) => items.length).map(([label, items]) => ({ label, total: items.length, items: items.slice(0, perGroup) }));
}
