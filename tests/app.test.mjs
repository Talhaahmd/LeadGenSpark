// Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const memory = new Map();
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) };

const store = await import('../js/app/store.js');
const A = await import('../js/app/actions.js');
const S = await import('../js/app/selectors.js');
const { loadSample, SAMPLE_CONFIG } = await import('./fixtures/sample-data.js');
const ai = await import('../js/app/ai.js');
const csv = await import('../js/app/csv.js');
const K = await import('../js/app/constants.js');
const { html } = await import('../js/app/ui.js');

beforeEach(() => { memory.clear(); store.load(); store.reset(); loadSample(store); });
const db = () => store.db();

function assertLinked() {
  const d = db();
  const leads = new Map(d.leads.map(l => [l.id, l]));
  const companies = new Set(d.companies.map(c => c.id));
  for (const l of d.leads) assert.ok(companies.has(l.companyId), `lead ${l.id} company`);
  for (const key of ['opportunities', 'outreach', 'conversations']) for (const r of d[key]) {
    assert.ok(leads.has(r.leadId), `${key} ${r.id} lead`);
    assert.equal(r.companyId, leads.get(r.leadId).companyId, `${key} ${r.id} company`);
  }
  for (const t of d.tasks) { if (t.leadId) assert.ok(leads.has(t.leadId), `task ${t.id}`); }
  for (const a of d.activity) { if (a.leadId) assert.ok(leads.has(a.leadId), `activity ${a.id}`); }
  for (const key of ['leads', 'companies', 'opportunities', 'outreach', 'conversations', 'tasks', 'activity', 'notifications']) {
    assert.equal(new Set(d[key].map(r => r.id)).size, d[key].length, `unique ids in ${key}`);
  }
}

test('fixture data is linked in every workspace', () => {
  const minimum = { leads: 25, companies: 12, opportunities: 15, outreach: 12, conversations: 10, tasks: 20, activity: 15, notifications: 10 };
  for (const id of ['ws-1', 'ws-2', 'ws-3']) {
    A.switchWorkspace(id);
    for (const [key, n] of Object.entries(minimum)) assert.ok(db()[key].length >= n, `${id} ${key}: ${db()[key].length}`);
    assertLinked();
    const buckets = S.taskCounts();
    assert.ok(buckets.overdue && buckets.today && buckets.upcoming && buckets.completed, `${id} ${JSON.stringify(buckets)}`);
    for (const status of ['draft', 'review', 'approved', 'sent']) assert.ok(db().outreach.some(o => o.status === status), `${id} ${status}`);
    assert.ok(db().conversations.some(c => c.unread), `${id} unread`);
    /* each lead with a deal has the same status as that deal */
    for (const o of db().opportunities) assert.equal(S.lead(o.leadId).status, o.stage);
    assert.ok(db().leads.every(l => /\.example$/.test(l.email)));
  }
});

test('moving an opportunity updates lead, activity, notifications and metrics', () => {
  const o = db().opportunities.find(x => x.stage === 'qualified');
  const meetings = S.dashboardKpis()[3].value, activity = db().activity.length;
  A.moveOpportunity(o.id, 'meeting');
  const moved = S.byId(db().opportunities, o.id);
  assert.equal(S.lead(moved.leadId).status, 'meeting');
  assert.equal(moved.probability, 60);
  assert.equal(S.dashboardKpis()[3].value, meetings + 1);
  assert.ok(db().activity.length > activity);
  assert.equal(db().notifications[0].type, 'moved');
  A.moveOpportunity(o.id, 'won');
  assert.equal(S.company(moved.companyId).status, 'Customer');
});

test('lead status drives its opportunity', () => {
  const o = db().opportunities.find(x => x.stage === 'new');
  A.setLeadStatus([o.leadId], 'contacted');
  assert.equal(S.byId(db().opportunities, o.id).stage, 'contacted');
});

test('add, edit and delete a lead keeps relationships consistent', () => {
  const l = A.addLead({ firstName: 'Test', lastName: 'Person', email: 't@new.example', jobTitle: 'CEO', companyName: 'Brand New Co', industry: 'SaaS', companySize: '11–50', geo: 'United States', notes: 'hello' });
  assert.equal(S.company(l.companyId).name, 'Brand New Co');
  assert.ok(l.score > 0 && l.score <= 100);
  assert.equal(l.notes[0].text, 'hello');
  A.saveTask({ title: 'Follow up', leadId: l.id, dueDate: '2030-01-01', type: 'Follow-up' });
  A.updateLead(l.id, { companyName: 'Acme Technologies' });
  assert.equal(db().tasks[0].companyId, S.lead(l.id).companyId);
  assertLinked();
  A.deleteLeads([l.id]);
  assert.equal(S.lead(l.id), undefined);
  assert.ok(!db().tasks.some(t => t.leadId === l.id));
  A.deleteLeads(db().leads.slice(0, 5).map(x => x.id));
  A.deleteCompany(db().companies[0].id);
  assertLinked();
});

test('outreach must be approved before it can be marked sent', () => {
  const lead = db().leads.find(l => !db().conversations.some(c => c.leadId === l.id));
  const draft = ai.draftOutreach({ lead, company: S.company(lead.companyId), config: store.config(), sender: 'Alex' });
  assert.ok(draft.body.includes(lead.firstName) && draft.body.includes(S.companyName(lead.companyId)));
  const o = A.saveOutreach({ leadId: lead.id, ...draft });
  assert.equal(A.setOutreachStatus(o.id, 'sent'), false);
  assert.equal(S.byId(db().outreach, o.id).status, 'draft');
  A.setOutreachStatus(o.id, 'approved');
  assert.equal(A.setOutreachStatus(o.id, 'sent'), true);
  const c = db().conversations.find(x => x.leadId === lead.id);
  assert.equal(c.messages.length, 1);
  A.sendReply(c.id, 'Demo reply');
  A.simulateIncoming(o.id);
  assert.equal(S.byId(db().conversations, c.id).messages.length, 3);
  assert.ok(S.byId(db().outreach, o.id).repliedAt);
  assertLinked();
});

test('changes persist and reset restores the original data', () => {
  const count = db().leads.length;
  A.deleteLeads([db().leads[0].id]);
  store.load();
  assert.equal(db().leads.length, count - 1);
  store.reset();
  assert.equal(db().leads.length, 0, 'reset erases everything');
  assert.equal(store.getState().onboarding.completed, false);
});

test('malformed storage falls back to demo data', () => {
  for (const bad of ['{nope', '[]', 'null1', JSON.stringify({ version: 1 }), JSON.stringify({ ...store.initialState(), workspaces: { 'ws-1': { config: {}, data: {} } } })]) {
    memory.set(store.STORAGE_KEY, bad);
    store.load();
    assert.equal(store.takeProblem(), 'corrupt', bad.slice(0, 30));
    assert.equal(db().leads.length, 0);
    assert.equal(memory.get(`${store.STORAGE_KEY}.corrupt`), bad);
  }
});

test('scoring follows the profile and weights', () => {
  const l = db().leads[0];
  const { score, breakdown } = ai.scoreLead(l, store.config());
  assert.equal(score, breakdown.reduce((a, b) => a + b.points, 0));
  assert.equal(breakdown.reduce((a, b) => a + b.max, 0), 100);
  const before = S.lead(l.id).score;
  A.updateConfig({ icp: { industries: ['Retail'], sizes: ['Solo'], geos: ['Australia'], roles: ['HR Director'] } });
  assert.ok(S.lead(l.id).score < before);
});

test('research and drafts are deterministic and labelled', () => {
  const subject = { name: 'Example Co', industry: 'SaaS' };
  const [a, b] = [ai.research(subject, SAMPLE_CONFIG), ai.research(subject, SAMPLE_CONFIG)];
  assert.deepEqual({ ...a, generatedAt: 0 }, { ...b, generatedAt: 0 });
  assert.match(ai.reportText(a), /DEMO RESEARCH · GENERATED FROM SAMPLE DATA/);
  assert.notDeepEqual(ai.research(subject, SAMPLE_CONFIG, 1).challenges, a.challenges);
});

test('CSV round trip, formula protection and validation', () => {
  const text = csv.toCsv(['a', 'b'], [['=HYPERLINK("x")', 'comma, "quote"\nline'], ['+1 555 0110', '@cmd']]);
  const rows = csv.parseCsv(text);
  assert.equal(rows[1][0], '\'=HYPERLINK("x")');
  assert.equal(rows[1][1], 'comma, "quote"\nline');
  assert.deepEqual(rows[2], ['+1 555 0110', "'@cmd"]);
  const result = csv.readLeadCsv('Name,Email,Company,Size\nJo Park,jo@a.example,A Co,11-50\nBad,nope,B\nDup,jo@a.example,A Co', [], { industries: K.INDUSTRIES, sizes: K.SIZES, sources: K.SOURCES, geos: K.GEOS });
  assert.equal(result.valid.length, 1);
  assert.equal(result.valid[0].companySize, '11–50');
  assert.deepEqual(result.skipped.map(s => s.line), [3, 4]);
  assert.ok(csv.readLeadCsv('foo,bar\n1,2', [], {}).error);
});

test('templates escape user input', () => {
  const evil = '<img src=x onerror=alert(1)>"\'';
  assert.ok(!String(html`<p title="${evil}">${evil}${[evil]}</p>`).includes('<img'));
  assert.equal(String(html`<ul>${[1, 2].map(n => html`<li>${n}</li>`)}</ul>`), '<ul><li>1</li><li>2</li></ul>');
});

test('search is grouped across record types', () => {
  assert.deepEqual(S.search('acme').map(g => g.label).filter(l => ['Leads', 'Companies', 'Tasks', 'Outreach'].includes(l)), ['Leads', 'Companies', 'Tasks', 'Outreach']);
  assert.deepEqual(S.search('zzzz-nothing'), []);
});

const RECORDS = ['leads', 'companies', 'opportunities', 'outreach', 'conversations', 'tasks', 'activity', 'notifications', 'templates'];

test('a new install is completely empty', () => {
  memory.clear();
  store.load();
  const state = store.getState();
  assert.deepEqual(Object.keys(state.workspaces), ['ws-1']);
  assert.deepEqual([state.user.name, state.user.email], ['Me', '']);
  for (const key of RECORDS) assert.equal(db()[key].length, 0, key);
  assert.deepEqual([db().research, db().discovery.searches, db().discovery.seen, db().discovery.saved], [{}, [], [], []]);
  const config = store.config();
  assert.deepEqual([config.companyName, config.product, config.icp], ['', '', { industries: [], sizes: [], geos: [], roles: [] }]);
  assert.ok(S.dashboardKpis().every(k => k.value === 0 && k.delta === null));
  assert.deepEqual([S.priorityLeads(), S.search('a'), S.atRisk()], [[], [], []]);
  assert.equal(S.periodStats(null).replyRate, 0);
  assert.equal(S.activitySeries(30).reduce((a, b) => a + b.leads + b.outreach + b.replies, 0), 0);
});

test('saved sample data from the earlier version is erased', () => {
  memory.clear();
  memory.set('leadspark.demo.v1', '{"version":1,"old":"records"}');
  memory.set('leadspark.demo.v1.corrupt', 'old backup');
  store.load();
  assert.equal(memory.has('leadspark.demo.v1'), false);
  assert.equal(memory.has('leadspark.demo.v1.corrupt'), false);
  assert.equal(db().leads.length, 0);
});

test('a first lead works on an empty workspace with no profile', () => {
  memory.clear();
  store.load();
  store.reset();
  const lead = A.addLead({ firstName: 'First', lastName: 'Lead', email: 'first@one.example', jobTitle: 'CEO', companyName: 'One Co', industry: 'SaaS' });
  assert.ok(lead.score > 30 && lead.score <= 100);
  const draft = ai.draftOutreach({ lead, company: S.company(lead.companyId), config: store.config(), sender: store.getState().user.name });
  assert.ok(draft.body.includes('[Add one sentence about what you offer.]') && draft.body.endsWith('[Your name]'));
  assert.doesNotMatch(draft.body, /undefined|null| at :/);
  assert.equal(S.dashboardKpis()[0].value, 1);
});
