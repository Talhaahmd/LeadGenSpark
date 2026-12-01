// Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const memory = new Map();
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) };

const store = await import('../js/app/store.js');
const S = await import('../js/app/selectors.js');
const { loadSample, SAMPLE_CONFIG } = await import('./fixtures/sample-data.js');
const A = await import('../js/app/actions.js');
const { parseQuery, resolveCriteria } = await import('../js/app/discovery/parser.js');
const { createDiscoveryService } = await import('../js/app/discovery/service.js');
const { MockProspectProvider } = await import('../js/app/discovery/mock-provider.js');
const { ProspectProvider } = await import('../js/app/discovery/provider.js');
const { checkDuplicate } = await import('../js/app/discovery/dedupe.js');
const { skills, SKILLS } = await import('../js/app/discovery/skills.js');
const { sizeBand } = await import('../js/app/discovery/types.js');

const discovery = createDiscoveryService(new MockProspectProvider({ latency: 0 }));
beforeEach(() => { memory.clear(); store.load(); store.reset(); loadSample(store); });
const find = async input => (await discovery.searchProspects(input)).results;

test('example searches are understood', () => {
  const a = parseQuery('Find founders of SaaS startups in the United States with 10–100 employees.');
  assert.deepEqual([a.jobTitles, a.industries, a.countries, a.minEmployees, a.maxEmployees, a.companyType], [['Founder'], ['SaaS'], ['United States'], 10, 100, 'Startup']);
  const b = parseQuery('Find marketing agencies in London that might need AI automation.');
  assert.deepEqual([b.city, b.countries, b.industries, b.signal, b.companyType], ['London', ['United Kingdom'], ['Marketing'], 'May need AI automation', 'Agency']);
  const c = parseQuery('Find dental clinics in Dubai with multiple locations.');
  assert.deepEqual([c.city, c.industries, c.signal, c.companyType], ['Dubai', ['Healthcare'], 'Multiple locations', 'Clinic']);
  assert.ok(c.keywords.includes('dental'));
  const d = parseQuery('Find CTOs at fintech startups in Europe.');
  assert.deepEqual([d.jobTitles, d.industries, d.countries], [['CTO'], ['Finance'], ['Europe']]);
  const e = parseQuery('Find companies currently hiring sales teams.');
  assert.equal(e.signal, 'Hiring sales team');
  assert.deepEqual([e.countries, e.industries], [[], []]);
  assert.deepEqual(parseQuery('tell us about a business').countries, [], '"us" the pronoun is not the country');
  assert.equal(parseQuery('Marketing directors at retailers').industries.includes('Marketing'), false);
});

test('explicit filters override the text', () => {
  const { criteria } = resolveCriteria({ query: 'founders of SaaS companies in London with 10-100 employees', countries: ['Canada'], companySizes: ['201–500'] });
  assert.deepEqual([criteria.countries, criteria.city, criteria.companySizes, criteria.minEmployees], [['Canada'], '', ['201–500'], null]);
  assert.deepEqual(criteria.industries, ['SaaS']);
});

test('results respect the search and are fictional', async () => {
  const results = await find({ query: 'Find founders of SaaS startups in the United States with 10–100 employees.' });
  assert.ok(results.length >= 5);
  for (const p of results) {
    assert.equal(p.company.industry, 'SaaS');
    assert.equal(p.company.country, 'United States');
    assert.ok(/founder/i.test(p.jobTitle), p.jobTitle);
    assert.ok(p.company.employees >= 10 && p.company.employees <= 100);
    assert.equal(p.company.companySize, sizeBand(p.company.employees));
    assert.ok(!p.email || p.email.endsWith('.example'));
    assert.ok(!p.linkedin || p.linkedin.startsWith('https://linkedin.example/'));
    assert.ok(!p.company.website || p.company.website.endsWith('.example'));
    assert.ok(p.simulated && p.score > 0 && p.score <= 100 && p.matchReason);
  }
  assert.equal(new Set(results.map(p => p.id)).size, results.length);
});

test('different searches differ; the same search repeats exactly', async () => {
  const dental = await find({ query: 'dental clinics in Dubai' });
  const agencies = await find({ query: 'marketing agencies in London' });
  const ctos = await find({ query: 'CTOs at fintech startups in Europe' });
  assert.ok(dental.every(p => p.company.city === 'Dubai' && /dental|smile|ortho/i.test(p.company.name)));
  assert.ok(agencies.every(p => p.company.city === 'London' && p.company.industry === 'Marketing'));
  assert.ok(ctos.every(p => p.jobTitle === 'CTO'));
  assert.equal(dental.filter(p => agencies.some(q => q.company.name === p.company.name)).length, 0);
  const again = await find({ query: 'dental clinics in Dubai' });
  assert.deepEqual(again.map(p => [p.id, p.score]), dental.map(p => [p.id, p.score]));
});

test('advanced filters narrow results', async () => {
  const results = await find({ industries: ['Healthcare', 'Finance'], countries: ['Canada'], companySizes: ['51–200'], jobTitles: 'COO', website: 'yes', requireEmail: true, requireLinkedin: true, minScore: 60 });
  assert.ok(results.length);
  for (const p of results) {
    assert.ok(['Healthcare', 'Finance'].includes(p.company.industry));
    assert.ok(p.company.country === 'Canada' && p.company.companySize === '51–200' && p.jobTitle === 'COO');
    assert.ok(p.company.website && p.email && p.linkedin && p.score >= 60);
  }
  assert.ok((await find({ industries: ['Retail'], website: 'no' })).every(p => !p.company.website));
  assert.ok((await find({ seniority: 'Director', countries: ['Australia'] })).every(p => /director/i.test(p.jobTitle)));
  assert.deepEqual(await find({ companyType: 'Enterprise', companySizes: ['1–10'] }), []);
});

test('invalid, failed and cancelled searches report errors without saving history', async () => {
  await assert.rejects(discovery.searchProspects({}), { code: 'EMPTY_SEARCH' });
  await assert.rejects(discovery.searchProspects({ minEmployees: 50, maxEmployees: 10 }), { code: 'INVALID_RANGE' });
  await assert.rejects(discovery.searchProspects({ query: 'simulate error' }), { code: 'PROVIDER_UNAVAILABLE' });
  const controller = new AbortController();
  const slow = createDiscoveryService(new MockProspectProvider({ latency: 200 }));
  const pending = slow.searchProspects({ query: 'founders' }, { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { code: 'CANCELLED' });
  assert.equal(discovery.getSearchHistory().length, 0);
});

test('history, saving, re-running and deleting', async () => {
  const first = await discovery.searchProspects({ query: 'founders of SaaS companies in Canada' });
  await discovery.searchProspects({ query: 'founders of SaaS companies in Canada' });
  assert.equal(discovery.getSearchHistory().length, 1, 'identical searches share one entry');
  assert.equal(discovery.getDiscoveryStats().discovered, first.results.length, 'repeats are not double counted');
  discovery.saveSearch(first.search.id, 'Canadian SaaS');
  for (let i = 0; i < 25; i++) await discovery.searchProspects({ query: `operations managers in Sydney ${i}` });
  assert.equal(discovery.getSavedSearches()[0].name, 'Canadian SaaS', 'saved searches survive trimming');
  assert.equal(discovery.getSearchHistory().length, 21);
  assert.ok(Object.keys(store.db().discovery.results).length <= 9);
  assert.ok(JSON.stringify(store.getState()).length < 2_500_000, 'stays well within browser storage');
  const rerun = await discovery.rerunSearch(first.search.id);
  assert.equal(rerun.search.id, first.search.id);
  assert.equal(rerun.search.name, 'Canadian SaaS');
  assert.equal(rerun.search.createdAt, first.search.createdAt);
  discovery.deleteSearch(first.search.id);
  assert.equal(discovery.getSearch(first.search.id), null);
  assert.equal(discovery.getSearchResults(first.search.id), null);
  await assert.rejects(discovery.rerunSearch(first.search.id), { code: 'NOT_FOUND' });
});

test('importing creates linked CRM records and updates metrics', async () => {
  const { results } = await discovery.searchProspects({ query: 'founders of SaaS startups in the United States' });
  const chosen = results.slice(0, 4);
  const before = { leads: store.db().leads.length, total: S.dashboardKpis()[0].value, activity: store.db().activity.length };
  const out = discovery.importProspects(chosen.map(p => p.id));
  assert.equal(out.imported.length, 4);
  assert.equal(store.db().leads.length, before.leads + 4);
  assert.equal(S.dashboardKpis()[0].value, before.total + 4);
  assert.ok(store.db().activity.length >= before.activity + 5);
  assert.equal(S.sourceBreakdown(30).find(s => s.label === 'Lead Discovery').value, 4);
  for (const row of out.imported) {
    const lead = S.lead(row.leadId), p = chosen.find(x => x.id === row.prospectId);
    assert.equal(lead.source, 'Lead Discovery');
    assert.equal(lead.status, 'new');
    assert.equal(lead.score, p.score, 'score is the same in discovery and CRM');
    assert.equal(S.company(lead.companyId).name, p.company.name);
    assert.ok(lead.notes[0].text.includes('fictional'));
  }
  assert.equal(discovery.getDiscoveryStats().imported, 4);
  assert.ok(discovery.getSearchResults(store.db().discovery.activeId).filter(p => p.inCrm).length >= 4);

  /* importing again adds nothing */
  const again = discovery.importProspects(chosen.map(p => p.id));
  assert.equal(again.imported.length, 0);
  assert.equal(again.skipped.length, 4);
  /* a re-run no longer returns them */
  const rerun = await discovery.rerunSearch(store.db().discovery.searches[0].id);
  assert.ok(!rerun.results.some(p => chosen.some(c => c.id === p.id)));
  store.load();
  assert.equal(store.db().leads.length, before.leads + 4);
  assert.equal(discovery.getDiscoveryStats().imported, 4);
});

test('duplicate detection', () => {
  const data = store.db();
  const lead = data.leads[0], company = S.company(lead.companyId);
  const prospect = extra => ({ id: 'PR-x', firstName: 'New', lastName: 'Person', email: 'new@nowhere.example', phone: '', linkedin: '', company: { name: 'Nowhere Ltd', website: 'https://nowhere.example' }, ...extra });
  assert.equal(checkDuplicate(prospect(), data).level, 'none');
  assert.equal(checkDuplicate(prospect({ email: lead.email.toUpperCase() }), data).level, 'exact');
  assert.equal(checkDuplicate(prospect({ linkedin: lead.linkedin.replace('https://', 'http://www.') + '/' }), data).level, 'exact');
  assert.equal(checkDuplicate(prospect({ phone: lead.phone }), data).level, 'likely');
  const sameName = { firstName: lead.firstName, lastName: lead.lastName, email: '' };
  assert.equal(checkDuplicate(prospect({ ...sameName, company: { name: `${company.name} Inc.`, website: '' } }), data).level, 'likely');
  assert.equal(checkDuplicate(prospect({ ...sameName, company: { name: 'Renamed', website: company.website + '/about' } }), data).level, 'likely');
  assert.equal(checkDuplicate(prospect(sameName), data).level, 'none', 'same name elsewhere is a different person');
  const colleague = checkDuplicate(prospect({ company: { name: company.name, website: '' } }), data);
  assert.deepEqual([colleague.level, colleague.companyId], ['none', company.id]);
});

test('likely duplicates are skipped unless allowed; colleagues share one company', async () => {
  const { results } = await discovery.searchProspects({ query: 'founders of marketing agencies in London' });
  const [a] = results;
  const lead = A.addLead({ firstName: a.firstName, lastName: a.lastName, email: 'other@else.example', jobTitle: 'CEO', companyName: a.company.name, industry: 'Marketing' });
  assert.equal(discovery.getProspectById(a.id).duplicate.level, 'likely');
  const companies = store.db().companies.length;
  assert.equal(discovery.importProspects([a.id]).imported.length, 0);
  const allowed = discovery.importProspects([a.id], { allow: [a.id] });
  assert.equal(allowed.imported.length, 1);
  assert.equal(S.lead(allowed.imported[0].leadId).companyId, lead.companyId);
  assert.equal(store.db().companies.length, companies);
});

test('showing CRM contacts surfaces exact duplicates that cannot be imported', async () => {
  const known = store.db().leads.find(l => l.industry === 'SaaS' && l.geo === 'United States');
  const results = await find({ industries: ['SaaS'], countries: ['United States'], excludeExisting: false });
  const dupes = results.filter(p => p.duplicate.level === 'exact');
  assert.ok(known && dupes.length);
  assert.equal(discovery.importProspects(dupes.map(p => p.id), { allow: dupes.map(p => p.id) }).imported.length, 0);
});

test('saved prospects persist after their search is deleted', async () => {
  const { search, results } = await discovery.searchProspects({ query: 'COOs in Toronto' });
  assert.equal(discovery.toggleSavedProspect(results[0].id), true);
  discovery.deleteSearch(search.id);
  assert.equal(discovery.getProspectById(results[0].id).firstName, results[0].firstName);
  assert.equal(discovery.importProspects([results[0].id]).imported.length, 1);
});

test('skills run only on chosen prospects and research follows into the CRM', async () => {
  const { results } = await discovery.searchProspects({ query: 'founders of SaaS companies in Australia' });
  assert.deepEqual(store.db().discovery.skillRuns, {}, 'nothing runs automatically');
  for (const skill of SKILLS) {
    const [r] = await skills.run(skill.id, [results[0].id], { delay: 0 });
    assert.ok(r.output && !r.error, skill.id);
  }
  assert.equal(Object.keys(store.db().discovery.skillRuns).length, 1);
  assert.ok(skills.runs(results[0].id)['cold-outreach'].output.draft.body.includes(results[0].firstName));
  assert.equal((await skills.run('lead-research', results.map(p => p.id), { delay: 0 })).length, Math.min(10, results.length));
  const out = discovery.importProspects([results[0].id]);
  assert.ok(store.db().research[out.imported[0].leadId]);
});

test('older saved data gains an empty discovery section and keeps its records', () => {
  A.deleteLeads([store.db().leads[0].id]);
  const old = JSON.parse(memory.get(store.STORAGE_KEY));
  for (const w of Object.values(old.workspaces)) delete w.data.discovery;
  memory.set(store.STORAGE_KEY, JSON.stringify(old));
  const count = old.workspaces['ws-1'].data.leads.length;
  store.load();
  assert.equal(store.takeProblem(), null);
  assert.equal(store.db().leads.length, count);
  assert.deepEqual(store.db().discovery.searches, []);
  /* a damaged discovery section is replaced without touching the CRM */
  old.workspaces['ws-1'].data.discovery = { searches: 'nope' };
  memory.set(store.STORAGE_KEY, JSON.stringify(old));
  store.load();
  assert.equal(store.db().leads.length, count);
  assert.deepEqual(store.db().discovery.searches, []);
});

test('workspaces keep separate discovery history and providers must implement the interface', async () => {
  await discovery.searchProspects({ query: 'founders in Berlin' });
  A.switchWorkspace('ws-2');
  assert.equal(discovery.getSearchHistory().length, 0);
  await assert.rejects(new ProspectProvider().searchCompanies({}), /not implemented/);
  const provider = new MockProspectProvider({ latency: 0 });
  const [company] = await provider.searchCompanies(resolveCriteria({ query: 'SaaS in Austin' }).criteria);
  assert.equal((await provider.getCompanyDetails(company.id)).name, company.name);
});
