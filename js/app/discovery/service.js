/* The discovery service: everything the UI knows about prospecting. It talks to
   a ProspectProvider and persists through the central store. */
import { getState, commit } from '../store.js';
import * as A from '../actions.js';
import { scoreLead, hash } from '../ai.js';
import { MockProspectProvider } from './mock-provider.js';
import { ProviderError } from './provider.js';
import { resolveCriteria, searchName } from './parser.js';
import { hasIntent, normalizeCriteria } from './types.js';
import { checkDuplicate } from './dedupe.js';

const HISTORY_LIMIT = 20;   /* unsaved searches kept */
const CACHE_LIMIT = 8;      /* result sets kept, to stay within browser storage */
const SEEN_LIMIT = 3000;

const now = () => new Date().toISOString();
const clone = v => JSON.parse(JSON.stringify(v));

/* The CRM-shaped view of a prospect, so discovery and CRM share one scorer. */
export const asLeadShape = p => ({ id: p.id, relevanceKey: p.id, jobTitle: p.jobTitle, industry: p.company.industry, companySize: p.company.companySize, geo: p.company.geo });

export function matchExplanation(prospect, scored) {
  const strong = scored.breakdown.filter(b => b.key !== 'relevance' && b.max && b.points / b.max >= .9).map(b => ({ industry: 'target industry', size: 'target company size', geography: 'target geography', role: 'target decision-maker' }[b.key]));
  const search = prospect.matched?.length ? `Matches ${prospect.matched.slice(0, 3).join(', ')}` : 'Broad match';
  const unset = scored.breakdown.filter(b => b.key !== 'relevance').every(b => b.why.startsWith('Not set'));
  return `${search}. ${strong.length ? `ICP fit: ${strong.join(', ')}.` : unset ? 'ICP not set, so fit isn’t measured yet.' : 'Limited ICP fit.'}`;
}

function matchedCriteria(p, c) {
  const out = [];
  if (c.jobTitles.length || c.seniority) out.push(p.jobTitle);
  if (c.industries.length) out.push(p.company.industry);
  if (c.city || c.countries.length) out.push(c.city ? p.company.city : p.company.country);
  if (c.companySizes.length || c.minEmployees !== null || c.maxEmployees !== null) out.push(`${p.company.employees} employees`);
  if (c.signal) out.push(c.signal.toLowerCase());
  if (c.companyType) out.push(c.companyType.toLowerCase());
  c.keywords.slice(0, 2).forEach(k => out.push(`“${k}”`));
  return out;
}

export function createDiscoveryService(provider) {
  const workspaceId = () => getState().activeId;
  const space = (id = workspaceId()) => getState().workspaces[id];
  const store = id => space(id).data.discovery;

  /* score and CRM status are derived on read, so they follow ICP edits and imports */
  function hydrate(prospect, ws = space()) {
    const scored = scoreLead(asLeadShape(prospect), ws.config);
    const duplicate = checkDuplicate(prospect, ws.data);
    return { ...prospect, score: scored.score, breakdown: scored.breakdown, matchReason: matchExplanation(prospect, scored), duplicate, inCrm: duplicate.level !== 'none', isSaved: ws.data.discovery.saved.some(s => s.id === prospect.id) };
  }

  /* People already in the CRM that a real provider would also return. Used only
     when "hide CRM contacts" is off, so duplicate handling can be exercised. */
  function knownContacts(criteria, ws) {
    const companies = new Map(ws.data.companies.map(c => [c.id, c]));
    return ws.data.leads.filter(l => (!criteria.industries.length || criteria.industries.includes(l.industry))
      && (!criteria.countries.length || criteria.countries.includes(l.geo))
      && (!criteria.city || String(l.location).toLowerCase().includes(criteria.city.toLowerCase()))
      && (!criteria.jobTitles.length || criteria.jobTitles.some(t => l.jobTitle.toLowerCase().includes(t.toLowerCase())))
      && !criteria.companySizes.length && criteria.minEmployees === null && criteria.maxEmployees === null && !criteria.signal && !criteria.companyType)
      .slice(0, 3).map(l => {
        const co = companies.get(l.companyId);
        return {
          id: l.prospectId || `PR-known-${l.id}`, firstName: l.firstName, lastName: l.lastName, jobTitle: l.jobTitle, seniority: '', email: l.email, phone: l.phone, linkedin: l.linkedin,
          company: { id: `PCO-known-${co.id}`, name: co.name, website: co.website, domain: '', industry: co.industry, companyType: '', employees: null, companySize: co.companySize, city: co.location, country: co.geo, geo: co.geo, location: co.location, description: co.description, keywords: [], signals: [] },
          painPoints: [], signalNote: '', opportunity: 'This person is already in your CRM.', matched: [], simulated: true, providerId: provider.id
        };
      });
  }

  function trim(d) {
    let unsaved = 0;
    d.searches = d.searches.filter(s => s.saved || ++unsaved <= HISTORY_LIMIT);
    let cached = 0;
    const keep = new Set(d.searches.filter(s => d.results[s.id] && ++cached <= CACHE_LIMIT).map(s => s.id));
    if (d.activeId && d.results[d.activeId]) keep.add(d.activeId);
    for (const id of Object.keys(d.results)) if (!keep.has(id)) delete d.results[id];
  }

  async function searchProspects(input, { signal, onStage, recordId } = {}) {
    const { criteria } = resolveCriteria(input);
    if (!hasIntent(criteria)) throw new ProviderError('EMPTY_SEARCH', 'Describe who you’re looking for, or choose at least one filter.');
    if (criteria.minEmployees !== null && criteria.maxEmployees !== null && criteria.minEmployees > criteria.maxEmployees) {
      throw new ProviderError('INVALID_RANGE', 'Minimum employees can’t be higher than the maximum.');
    }
    const wsId = workspaceId();   /* results belong to the workspace the search started in */
    const options = { signal };
    onStage?.(0);
    const companies = await provider.searchCompanies(criteria, options);
    onStage?.(1);
    const contacts = await provider.searchContacts(companies, criteria, options);
    onStage?.(2);
    let found = [];
    for (const contact of contacts) {
      const full = await provider.enrichProspect(contact, criteria, options);
      found.push({ ...full, matched: matchedCriteria(full, criteria) });
    }
    if (signal?.aborted) throw new ProviderError('CANCELLED', 'Search cancelled.');
    onStage?.(3);

    const ws = space(wsId);
    if (!ws) throw new ProviderError('CANCELLED', 'Search cancelled.');
    if (criteria.requireEmail) found = found.filter(p => p.email);
    if (criteria.requireLinkedin) found = found.filter(p => p.linkedin);
    if (criteria.website) found = found.filter(p => Boolean(p.company.website) === (criteria.website === 'yes'));
    if (criteria.excludeExisting) found = found.filter(p => checkDuplicate(p, ws.data).level === 'none');
    else if (found.length) found = [...knownContacts(criteria, ws), ...found];
    const unique = [...new Map(found.map(p => [p.id, p])).values()];
    const scored = unique.map(p => ({ p, score: scoreLead(asLeadShape(p), ws.config).score }))
      .filter(x => x.score >= criteria.minScore).sort((a, b) => b.score - a.score);
    const results = scored.map(x => x.p);

    const record = commit(() => {
      const d = ws.data.discovery;
      const key = JSON.stringify(normalizeCriteria(input));
      let entry = d.searches.find(s => s.id === recordId) || d.searches.find(s => JSON.stringify(s.input) === key);
      if (entry) d.searches = d.searches.filter(s => s !== entry);
      else entry = { id: `SR-${Date.now().toString(36)}-${(hash(key + Math.random()) % 1296).toString(36)}`, name: searchName(criteria), saved: false, createdAt: now() };
      Object.assign(entry, { input: normalizeCriteria(input), criteria, count: results.length, lastRunAt: now() });
      d.searches.unshift(entry);
      d.results[entry.id] = results;
      d.activeId = entry.id;
      d.seen = [...new Set([...d.seen, ...results.filter(p => !p.id.startsWith('PR-known-')).map(p => p.id)])].slice(-SEEN_LIMIT);
      trim(d);
      return entry;
    });
    return { search: clone(record), results: getSearchResults(record.id, wsId) };
  }

  function getSearchResults(searchId, wsId) {
    const ws = space(wsId);
    const list = ws?.data.discovery.results[searchId];
    return list ? list.map(p => hydrate(p, ws)) : null;
  }

  const rawProspect = id => {
    const d = store();
    return d.saved.find(p => p.id === id) || Object.values(d.results).flat().find(p => p.id === id) || null;
  };
  const getProspectById = id => { const p = rawProspect(id); return p ? hydrate(p) : null; };
  const getSearch = id => store().searches.find(s => s.id === id) || null;
  const getSearchHistory = () => [...store().searches].sort((a, b) => b.lastRunAt.localeCompare(a.lastRunAt));
  const getSavedSearches = () => getSearchHistory().filter(s => s.saved);
  const getActiveSearch = () => getSearch(store().activeId);
  const setActiveSearch = id => commit(() => { store().activeId = id; });

  const saveSearch = (searchId, name) => commit(() => {
    const entry = getSearch(searchId);
    if (!entry) return null;
    entry.saved = true;
    entry.savedAt ||= now();
    if (name?.trim()) entry.name = name.trim().slice(0, 80);
    return entry;
  });
  const unsaveSearch = searchId => commit(() => { const e = getSearch(searchId); if (e) { e.saved = false; delete e.savedAt; } });
  const deleteSearch = searchId => commit(() => {
    const d = store();
    d.searches = d.searches.filter(s => s.id !== searchId);
    delete d.results[searchId];
    if (d.activeId === searchId) d.activeId = null;
  });
  function rerunSearch(searchId, options) {
    const entry = getSearch(searchId);
    if (!entry) return Promise.reject(new ProviderError('NOT_FOUND', 'That search no longer exists.'));
    return searchProspects(entry.input || entry.criteria, { ...options, recordId: searchId });
  }

  const getSavedProspects = () => store().saved.map(p => hydrate(p));
  const toggleSavedProspect = id => commit(() => {
    const d = store();
    if (d.saved.some(p => p.id === id)) { d.saved = d.saved.filter(p => p.id !== id); return false; }
    const p = rawProspect(id);
    if (p) d.saved.unshift(clone(p));
    return Boolean(p);
  });

  /* What the confirmation dialog shows, including repeats within the selection. */
  function previewImport(ids) {
    const rows = ids.map(getProspectById).filter(Boolean);
    const emails = new Set();
    return rows.map(p => {
      const key = p.email.toLowerCase();
      if (p.duplicate.level === 'none' && key && emails.has(key)) return { ...p, duplicate: { ...p.duplicate, level: 'exact', reason: 'Repeated in this selection' } };
      if (key) emails.add(key);
      return p;
    });
  }

  /* `allow` lists 'likely' duplicates the person chose to import anyway. */
  function importProspects(ids, { allow = [] } = {}) {
    const ws = space();
    const items = ids.map(id => rawProspect(id)).filter(Boolean).map(p => hydrate(p, ws));
    const searchLabel = getActiveSearch()?.name || '';
    const result = A.importDiscovered(items, { allow, searchName: searchLabel });
    commit(() => {
      const d = ws.data.discovery;
      d.imports.unshift({ at: now(), imported: result.imported.length, skipped: result.skipped.length });
      d.imports.length = Math.min(d.imports.length, 100);
    });
    return result;
  }

  function getDiscoveryStats() {
    const d = store();
    const week = Date.now() - 7 * 86400000;
    const imported = d.imports.reduce((a, i) => a + i.imported, 0);
    return {
      discovered: d.seen.length,
      imported,
      inCrm: space().data.leads.filter(l => l.source === 'Lead Discovery').length,
      savedSearches: d.searches.filter(s => s.saved).length,
      savedProspects: d.saved.length,
      recentSearches: d.searches.filter(s => new Date(s.lastRunAt) >= week).length,
      lastRunAt: getSearchHistory()[0]?.lastRunAt || null
    };
  }

  return {
    provider: { id: provider.id, name: provider.name, isSimulated: provider.isSimulated },
    searchProspects, getSearchResults, getProspectById, getSearch, getSearchHistory, getSavedSearches, getActiveSearch, setActiveSearch,
    saveSearch, unsaveSearch, deleteSearch, rerunSearch, getSavedProspects, toggleSavedProspect, previewImport, importProspects, getDiscoveryStats,
    getCompanyDetails: async id => (await provider.getCompanyDetails(id)) || Object.values(store().results).flat().find(p => p.company.id === id)?.company || null
  };
}

/* To use a real provider, construct it here instead. See README.md. */
export const discovery = createDiscoveryService(new MockProspectProvider());
