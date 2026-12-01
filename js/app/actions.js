/* All writes go through here, so related records stay consistent and every
   meaningful change leaves an activity entry (and a notification when useful). */
import { commit, db, config, getState } from './store.js';
import { STAGES, AVATAR_COLORS } from './constants.js';
import { scoreLead } from './ai.js';
import { byId, fullName, stageLabel, isOpenOpp } from './selectors.js';
import { dayKey } from './dates.js';
import { checkDuplicate } from './discovery/dedupe.js';

const now = () => new Date().toISOString();
const nextId = (data, prefix) => `${prefix}-${++data.counter}`;

function log(data, type, description, rec = {}) {
  data.activity.unshift({ id: nextId(data, 'AC'), type, description, leadId: rec.leadId || null, companyId: rec.companyId || null, timestamp: now() });
  if (data.activity.length > 600) data.activity.length = 600;
}
function notify(data, type, title, description, link, relatedId) {
  data.notifications.unshift({ id: nextId(data, 'NT'), type, title, description, link, relatedId, read: false, timestamp: now() });
  if (data.notifications.length > 60) data.notifications.length = 60;
}
const edit = fn => commit(() => fn(db()));

/* ── Companies ── */
function makeCompany(data, fields) {
  const id = nextId(data, 'CO');
  const record = { website: '', industry: 'Other', companySize: '11–50', location: '', geo: 'Other', description: '', status: 'Prospect', notes: [], ...fields, id, colour: AVATAR_COLORS[data.counter % AVATAR_COLORS.length], createdAt: now() };
  data.companies.unshift(record);
  log(data, 'company', `Company added: ${record.name}`, { companyId: id });
  return record;
}
function companyByName(data, name, defaults) {
  const clean = name.trim();
  return data.companies.find(c => c.name.toLowerCase() === clean.toLowerCase()) || makeCompany(data, { ...defaults, name: clean });
}
export const addCompany = fields => edit(d => makeCompany(d, fields));
export const updateCompany = (id, patch) => edit(d => {
  const c = byId(d.companies, id);
  Object.assign(c, patch);
  log(d, 'company', `Company updated: ${c.name}`, { companyId: id });
});
export const addCompanyNote = (id, text) => edit(d => {
  const c = byId(d.companies, id);
  c.notes.unshift({ id: nextId(d, 'NO'), text, at: now() });
  log(d, 'note', `Note added to ${c.name}`, { companyId: id });
});
export const deleteCompany = id => edit(d => {
  d.leads.filter(l => l.companyId === id).forEach(l => removeLead(d, l.id));
  const gone = new Set([id, ...d.tasks.filter(t => t.companyId === id).map(t => t.id), ...d.opportunities.filter(o => o.companyId === id).map(o => o.id)]);
  for (const key of ['opportunities', 'outreach', 'conversations', 'tasks', 'activity']) d[key] = d[key].filter(r => r.companyId !== id);
  d.notifications = d.notifications.filter(n => !gone.has(n.relatedId));
  d.companies = d.companies.filter(c => c.id !== id);
  delete d.research[id];
});

/* ── Leads ── */
function makeLead(data, fields) {
  const { companyName, ...rest } = fields;
  const co = rest.companyId ? byId(data.companies, rest.companyId)
    : companyByName(data, companyName, { industry: rest.industry, companySize: rest.companySize, location: rest.location, geo: rest.geo, website: rest.website });
  const record = {
    firstName: '', lastName: '', email: '', phone: '', jobTitle: '', linkedin: '', source: 'Manual', status: 'new', owner: getState().user.name, signal: '', ...rest,
    industry: rest.industry || co.industry, companySize: rest.companySize || co.companySize, location: rest.location || co.location, geo: rest.geo || co.geo, website: rest.website || co.website,
    notes: rest.notes ? [{ id: nextId(data, 'NO'), text: rest.notes, at: now() }] : [],
    id: nextId(data, 'LD'), companyId: co.id, createdAt: now(), updatedAt: now()
  };
  Object.assign(record, scoreLead(record, config()));
  data.leads.unshift(record);
  log(data, 'lead', `New lead added: ${fullName(record)}`, { leadId: record.id, companyId: co.id });
  return record;
}
export const addLead = fields => edit(d => {
  const l = makeLead(d, fields);
  notify(d, 'review', 'Lead needs review', `${fullName(l)} was added.`, `/app/leads/${l.id}`, l.id);
  return l;
});
export const importLeads = rows => edit(d => {
  const added = rows.map(r => makeLead(d, r));
  if (added.length) notify(d, 'review', `${added.length} imported lead${added.length > 1 ? 's' : ''} need review`, 'Imported from CSV in this browser.', '/app/leads?view=recent', null);
  return added.length;
});

/* Prospects chosen in Lead Discovery. Duplicates are checked again here, one at
   a time, so a stale dialog or a repeated row can't create a second record. */
export const importDiscovered = (prospects, { allow = [], searchName = '' } = {}) => edit(d => {
  const imported = [], skipped = [];
  for (const p of prospects) {
    const name = `${p.firstName} ${p.lastName}`;
    const dup = checkDuplicate(p, d);
    if (dup.level === 'exact' || (dup.level === 'likely' && !allow.includes(p.id))) {
      skipped.push({ prospectId: p.id, name, company: p.company.name, reason: dup.reason, leadId: dup.leadId });
      continue;
    }
    const c = p.company;
    const co = dup.companyId ? byId(d.companies, dup.companyId)
      : makeCompany(d, { name: c.name, website: c.website, industry: c.industry, companySize: c.companySize, location: c.location, geo: c.geo, description: c.description });
    const lead = makeLead(d, {
      companyId: co.id, firstName: p.firstName, lastName: p.lastName, email: p.email, phone: p.phone, linkedin: p.linkedin, jobTitle: p.jobTitle,
      website: c.website, industry: c.industry, companySize: c.companySize, location: c.location, geo: c.geo, source: 'Lead Discovery',
      signal: p.signalNote || p.opportunity, prospectId: p.id, relevanceKey: p.id,
      notes: `Imported from simulated Lead Discovery${searchName ? ` (search: “${searchName}”)` : ''}. This is a fictional demo record.`
    });
    /* research already run on the prospect moves across with it */
    const prior = d.discovery.skillRuns[p.id]?.['lead-research']?.output.report;
    if (prior) {
      d.research[lead.id] = prior;
      log(d, 'research', `Demo research carried over for ${name}`, { leadId: lead.id, companyId: co.id });
    }
    imported.push({ prospectId: p.id, leadId: lead.id, name, company: co.name });
  }
  if (imported.length) {
    const n = imported.length;
    log(d, 'lead', `${n} prospect${n > 1 ? 's' : ''} imported from Lead Discovery`);
    notify(d, 'review', `${n} discovered lead${n > 1 ? 's' : ''} need${n > 1 ? '' : 's'} review`, 'Imported from simulated Lead Discovery.', '/app/leads?view=recent', null);
  }
  return { imported, skipped };
});

export const updateLead = (id, patch) => edit(d => {
  const l = byId(d.leads, id);
  const { companyName, status, ...rest } = patch;
  Object.assign(l, rest);
  if (companyName !== undefined) {
    const co = companyByName(d, companyName, { industry: l.industry, companySize: l.companySize, location: l.location, geo: l.geo });
    if (co.id !== l.companyId) {
      l.companyId = co.id;
      for (const key of ['opportunities', 'outreach', 'conversations', 'tasks', 'activity']) d[key].forEach(r => { if (r.leadId === id) r.companyId = co.id; });
    }
  }
  Object.assign(l, scoreLead(l, config()), { updatedAt: now() });
  log(d, 'lead', `Lead updated: ${fullName(l)}`, { leadId: id, companyId: l.companyId });
  if (status && status !== l.status) applyLeadStatus(d, l, status);
});

/* Lead status and its opportunity stage move together. */
function applyLeadStatus(d, l, status) {
  const opp = d.opportunities.filter(o => o.leadId === l.id).sort((a, b) => Number(isOpenOpp(b)) - Number(isOpenOpp(a)) || b.updatedAt.localeCompare(a.updatedAt))[0];
  if (opp) return moveStage(d, opp, status);
  l.status = status;
  l.updatedAt = now();
  log(d, 'stage', `${fullName(l)} moved to ${stageLabel(status)}`, { leadId: l.id, companyId: l.companyId });
}
export const setLeadStatus = (ids, status) => edit(d => ids.forEach(id => { const l = byId(d.leads, id); if (l && l.status !== status) applyLeadStatus(d, l, status); }));
export const assignOwner = (ids, owner) => edit(d => {
  d.leads.forEach(l => { if (ids.includes(l.id)) { l.owner = owner; l.updatedAt = now(); } });
  d.opportunities.forEach(o => { if (ids.includes(o.leadId)) o.owner = owner; });
  log(d, 'lead', `${ids.length} lead${ids.length > 1 ? 's' : ''} assigned to ${owner}`);
});
export const addLeadNote = (id, text) => edit(d => {
  const l = byId(d.leads, id);
  l.notes.unshift({ id: nextId(d, 'NO'), text, at: now() });
  l.updatedAt = now();
  log(d, 'note', `Note added for ${fullName(l)}`, { leadId: id, companyId: l.companyId });
});

function removeLead(d, id) {
  const gone = new Set([id]);
  for (const key of ['opportunities', 'outreach', 'conversations', 'tasks']) {
    d[key].filter(r => r.leadId === id).forEach(r => gone.add(r.id));
    d[key] = d[key].filter(r => r.leadId !== id);
  }
  d.activity = d.activity.filter(a => a.leadId !== id);
  d.notifications = d.notifications.filter(n => !gone.has(n.relatedId));
  d.leads = d.leads.filter(l => l.id !== id);
  delete d.research[id];
}
export const deleteLeads = ids => edit(d => ids.forEach(id => removeLead(d, id)));
export const linkedCounts = ids => Object.fromEntries(['opportunities', 'outreach', 'conversations', 'tasks'].map(k => [k, db()[k].filter(r => ids.includes(r.leadId)).length]));

/* ── Opportunities ── */
function moveStage(d, o, stage) {
  if (!STAGES.includes(stage) || o.stage === stage) return;
  o.stage = stage;
  o.probability = config().workflow.probabilities[stage];
  o.updatedAt = now();
  if (stage !== 'lost' && STAGES.indexOf(stage) >= STAGES.indexOf('meeting')) o.meetingAt ||= now();
  else if (stage !== 'lost') o.meetingAt = null;
  if (stage === 'won' || stage === 'lost') { o.nextFollowUp = ''; o.nextAction = ''; o.expectedClose = dayKey(); }
  const l = byId(d.leads, o.leadId);
  if (l) { l.status = stage; l.updatedAt = now(); }
  const co = byId(d.companies, o.companyId);
  if (co) {
    const all = d.opportunities.filter(x => x.companyId === co.id);
    co.status = all.some(x => x.stage === 'won') ? 'Customer' : all.some(isOpenOpp) ? 'Active Opportunity' : 'Prospect';
  }
  log(d, 'stage', `${fullName(l)} moved to ${stageLabel(stage)}`, { leadId: o.leadId, companyId: o.companyId });
  notify(d, 'moved', 'Opportunity moved', `${o.title} is now in ${stageLabel(stage)}.`, `/app/pipeline?open=${o.id}`, o.id);
}
export const moveOpportunity = (id, stage) => edit(d => moveStage(d, byId(d.opportunities, id), stage));
export const addOpportunity = fields => edit(d => {
  const l = byId(d.leads, fields.leadId);
  const stage = fields.stage || 'new';
  const o = { nextAction: '', nextFollowUp: '', expectedClose: '', priority: 'Medium', owner: l.owner, notes: [], ...fields, stage: null, id: nextId(d, 'OP'), companyId: l.companyId, meetingAt: null, createdAt: now(), updatedAt: now() };
  d.opportunities.unshift(o);
  log(d, 'opportunity', `Opportunity created: ${o.title}`, { leadId: l.id, companyId: l.companyId });
  moveStage(d, o, stage);
  if (fields.probability !== undefined) o.probability = fields.probability;
  return o;
});
export const updateOpportunity = (id, patch) => edit(d => {
  const o = byId(d.opportunities, id);
  const { stage, ...rest } = patch;
  Object.assign(o, rest, { updatedAt: now() });
  if (stage) moveStage(d, o, stage);
  log(d, 'opportunity', `Opportunity updated: ${o.title}`, { leadId: o.leadId, companyId: o.companyId });
});
export const addOpportunityNote = (id, text) => edit(d => {
  const o = byId(d.opportunities, id);
  o.notes.unshift({ id: nextId(d, 'NO'), text, at: now() });
  o.updatedAt = now();
  log(d, 'note', `Note added to ${o.title}`, { leadId: o.leadId, companyId: o.companyId });
});
export const deleteOpportunity = id => edit(d => {
  d.opportunities = d.opportunities.filter(o => o.id !== id);
  d.tasks.forEach(t => { if (t.opportunityId === id) t.opportunityId = null; });
  d.notifications = d.notifications.filter(n => n.relatedId !== id);
});

/* ── Research ── */
export const saveResearch = (leadId, report, quiet = false) => edit(d => {
  const l = byId(d.leads, leadId);
  d.research[leadId] = report;
  l.updatedAt = now();
  log(d, 'research', `Demo research ${quiet ? 'saved' : 'generated'} for ${fullName(l)}`, { leadId, companyId: l.companyId });
  /* a new lead that has been researched advances one step */
  if (l.status === 'new') applyLeadStatus(d, l, 'researching');
});
export const saveCompanyResearch = (companyId, report) => edit(d => {
  d.research[companyId] = report;
  log(d, 'research', `Demo research generated for ${byId(d.companies, companyId).name}`, { companyId });
});

/* ── Outreach ── */
const STATUS_TEXT = { draft: 'saved as draft', review: 'sent to review', approved: 'approved (demo)', sent: 'marked as sent (simulation)' };
function outreachEvent(d, o, text) {
  o.history ||= [];
  o.history.unshift({ text, at: now() });
}
function applyOutreachStatus(d, o, status) {
  const l = byId(d.leads, o.leadId);
  o.status = status;
  o.updatedAt = now();
  if (status === 'approved') o.approvedAt = now();
  if (status === 'draft' || status === 'review') o.approvedAt = null;
  outreachEvent(d, o, STATUS_TEXT[status][0].toUpperCase() + STATUS_TEXT[status].slice(1));
  log(d, status === 'sent' ? 'sent' : 'outreach', `Outreach to ${fullName(l)} ${STATUS_TEXT[status]}`, o);
  if (status === 'review') notify(d, 'approval', 'Outreach awaiting approval', o.subject, `/app/outreach?id=${o.id}`, o.id);
}
export const saveOutreach = (fields, status = 'draft') => edit(d => {
  const l = byId(d.leads, fields.leadId);
  let o = fields.id && byId(d.outreach, fields.id);
  if (o) Object.assign(o, fields, { companyId: l.companyId });
  else {
    o = { channel: 'Email', type: 'Cold Email', tone: 'Professional', notes: [], approvedAt: null, sentAt: null, repliedAt: null, ...fields, id: nextId(d, 'OR'), companyId: l.companyId, createdAt: now() };
    d.outreach.unshift(o);
    log(d, 'outreach', `Outreach draft created for ${fullName(l)}`, o);
    outreachEvent(d, o, 'Draft created');
  }
  applyOutreachStatus(d, o, status);
  return o;
});
export const setOutreachStatus = (id, status) => edit(d => {
  const o = byId(d.outreach, id);
  /* the demo keeps the human approval step: only approved messages can be "sent" */
  if (status === 'sent' && o.status !== 'approved') return false;
  applyOutreachStatus(d, o, status);
  if (status !== 'sent') return true;
  o.sentAt = now();
  const l = byId(d.leads, o.leadId);
  let c = d.conversations.find(x => x.leadId === o.leadId);
  if (!c) {
    c = { id: nextId(d, 'CV'), leadId: o.leadId, companyId: o.companyId, outreachId: o.id, subject: o.subject, messages: [], unread: false, status: 'open', updatedAt: now() };
    d.conversations.unshift(c);
  }
  c.outreachId = o.id;
  c.status = 'open';
  c.updatedAt = now();
  c.messages.push({ id: nextId(d, 'MS'), from: 'me', author: getState().user.name, body: o.body, at: now(), simulated: true });
  if (['new', 'researching', 'qualified'].includes(l.status)) applyLeadStatus(d, l, 'contacted');
  return true;
});
export const addOutreachNote = (id, text) => edit(d => { byId(d.outreach, id).notes.unshift({ id: nextId(d, 'NO'), text, at: now() }); });
export const deleteOutreach = id => edit(d => {
  d.outreach = d.outreach.filter(o => o.id !== id);
  d.notifications = d.notifications.filter(n => n.relatedId !== id);
});
export const addTemplate = t => edit(d => { d.templates.unshift({ ...t, id: nextId(d, 'TP') }); });
export const deleteTemplate = id => edit(d => { d.templates = d.templates.filter(t => t.id !== id); });

/* ── Inbox ── */
export const patchConversation = (id, patch) => edit(d => { Object.assign(byId(d.conversations, id), patch); });
export const sendReply = (id, body) => edit(d => {
  const c = byId(d.conversations, id);
  c.messages.push({ id: nextId(d, 'MS'), from: 'me', author: getState().user.name, body, at: now(), simulated: true });
  Object.assign(c, { unread: false, updatedAt: now(), status: 'open' });
  log(d, 'sent', `Demo reply added for ${fullName(byId(d.leads, c.leadId))}`, c);
});
export const simulateIncoming = outreachId => edit(d => {
  const o = byId(d.outreach, outreachId);
  const l = byId(d.leads, o.leadId);
  const c = d.conversations.find(x => x.leadId === o.leadId);
  const body = `Thanks for reaching out. This could be relevant for us. Could you share what a first step would look like?\n\n${l.firstName}`;
  c.messages.push({ id: nextId(d, 'MS'), from: 'them', author: fullName(l), body, at: now(), simulated: true });
  Object.assign(c, { unread: true, updatedAt: now(), status: 'open' });
  o.repliedAt = now();
  o.updatedAt = now();
  outreachEvent(d, o, 'Sample reply added (simulation)');
  log(d, 'reply', `Sample reply from ${fullName(l)}`, o);
  notify(d, 'reply', 'New reply (sample)', c.subject, `/app/inbox?id=${c.id}`, c.id);
  if (['new', 'researching', 'qualified', 'contacted'].includes(l.status)) applyLeadStatus(d, l, 'replied');
  return c.id;
});

/* ── Tasks ── */
export const saveTask = fields => edit(d => {
  const l = fields.leadId && byId(d.leads, fields.leadId);
  const patch = { ...fields, leadId: fields.leadId || null, companyId: l ? l.companyId : fields.companyId || null };
  if (fields.id) { Object.assign(byId(d.tasks, fields.id), patch); return byId(d.tasks, fields.id); }
  const t = { description: '', priority: 'Medium', type: 'Follow-up', status: 'open', owner: getState().user.name, opportunityId: null, completedAt: null, ...patch, id: nextId(d, 'TK'), createdAt: now() };
  t.opportunityId ||= d.opportunities.find(o => o.leadId === t.leadId && isOpenOpp(o))?.id || null;
  d.tasks.unshift(t);
  const opp = byId(d.opportunities, t.opportunityId);
  if (opp && t.type === 'Follow-up') opp.nextFollowUp = t.dueDate;
  log(d, 'task', `${t.type === 'Follow-up' ? 'Follow-up scheduled' : 'Task created'}: ${t.title}`, t);
  return t;
});
export const toggleTask = id => edit(d => {
  const t = byId(d.tasks, id);
  const done = t.status !== 'completed';
  t.status = done ? 'completed' : 'open';
  t.completedAt = done ? now() : null;
  log(d, 'task', `Task ${done ? 'completed' : 'reopened'}: ${t.title}`, t);
  if (done) notify(d, 'task', 'Task completed', t.title, `/app/tasks?id=${t.id}`, t.id);
  return done;
});
export const deleteTask = id => edit(d => {
  d.tasks = d.tasks.filter(t => t.id !== id);
  d.notifications = d.notifications.filter(n => n.relatedId !== id);
});

/* ── Notifications ── */
export const readNotification = id => edit(d => { const n = byId(d.notifications, id); if (n) n.read = true; });
export const readAllNotifications = () => edit(d => d.notifications.forEach(n => { n.read = true; }));
export const removeNotification = id => edit(d => { d.notifications = d.notifications.filter(n => n.id !== id); });

/* ── Configuration ── */
export const updateConfig = patch => commit(() => {
  const c = config();
  Object.assign(c, patch);
  db().leads.forEach(l => Object.assign(l, scoreLead(l, c)));
});
export const updateUser = patch => commit(s => {
  const previous = s.user.name;
  Object.assign(s.user, patch);
  /* records owned by the old display name follow the rename */
  if (patch.name && patch.name !== previous) {
    for (const w of Object.values(s.workspaces)) {
      for (const key of ['leads', 'opportunities', 'tasks']) w.data[key].forEach(r => { if (r.owner === previous) r.owner = patch.name; });
      w.data.conversations.forEach(c => c.messages.forEach(m => { if (m.from === 'me' && m.author === previous) m.author = patch.name; }));
    }
  }
});
export const setUi = patch => commit(s => Object.assign(s.ui, patch));
export const switchWorkspace = id => commit(s => { if (s.workspaces[id]) s.activeId = id; });
export const saveOnboarding = patch => commit(s => Object.assign(s.onboarding, patch));
