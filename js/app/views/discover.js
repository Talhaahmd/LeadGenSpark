/* Discover Leads: search for new (simulated) prospects. Existing CRM records
   live under Leads; this screen only adds to them when you import. */
import { html, pageHead, stats, tabs, card, button, iconButton, avatar, scoreBadge, emptyState, icon, dropdown, menuItem, demoTag, skeleton, paginate, pager, openDialog, confirmDialog, formField, readForm, validateForm, toast, downloadFile } from '../ui.js';
import { config, getState } from '../store.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { toCsv } from '../csv.js';
import { ago, fmtDate } from '../dates.js';
import { discovery } from '../discovery/service.js';
import { SKILLS } from '../discovery/skills.js';
import { resolveCriteria, describeCriteria } from '../discovery/parser.js';
import { COUNTRIES, SENIORITIES, COMPANY_TYPES, BUYING_SIGNALS } from '../discovery/types.js';
import { openImport, prospectDrawer, runSkillDialog, personName, crmBadge } from './discover-dialogs.js';

const EXAMPLES = [
  'Find founders of SaaS startups in the United States with 10–100 employees.',
  'Find marketing agencies in London that might need AI automation.',
  'Find dental clinics in Dubai with multiple locations.',
  'Find CTOs at fintech startups in Europe.',
  'Find companies currently hiring sales teams.'
];
const STAGES = ['Interpreting your search', 'Matching fictional companies', 'Finding sample contacts', 'Scoring against your ICP'];
const COLUMNS = [['jobTitle', 'Job title'], ['company', 'Company'], ['website', 'Website'], ['industry', 'Industry'], ['location', 'Location'], ['size', 'Company size'], ['email', 'Email'], ['linkedin', 'LinkedIn URL'], ['score', 'Lead score'], ['match', 'Match explanation']];
const CELL = {
  jobTitle: p => p.jobTitle, company: p => p.company.name,
  website: p => p.company.website ? p.company.website.replace('https://', '') : '—',
  industry: p => p.company.industry, location: p => p.company.location,
  /* the exact headcount shows that a custom employee range was respected */
  size: p => p.company.employees ? `${p.company.employees} employees` : p.company.companySize,
  email: p => p.email || '—', linkedin: p => p.linkedin ? p.linkedin.replace('https://', '') : '—',
  score: p => scoreBadge(p.score), match: p => p.matchReason
};
const SORTS = {
  score: p => p.score, name: p => personName(p).toLowerCase(), jobTitle: p => p.jobTitle.toLowerCase(), company: p => p.company.name.toLowerCase(),
  website: p => p.company.website, industry: p => p.company.industry, location: p => p.company.location.toLowerCase(),
  size: p => p.company.employees ?? 0, email: p => p.email, linkedin: p => p.linkedin, match: p => p.matchReason
};
const SORT_LABELS = [['score-desc', 'Score (high–low)'], ['score-asc', 'Score (low–high)'], ['name-asc', 'Name (A–Z)'], ['name-desc', 'Name (Z–A)'], ['company-asc', 'Company (A–Z)'], ['size-asc', 'Company size (small first)'], ['size-desc', 'Company size (large first)'], ['location-asc', 'Location (A–Z)']];

const blankForm = () => ({ query: '', countries: [], city: '', industries: [], companySizes: [], jobTitles: '', seniority: '', keywords: '', companyType: '', website: '', signal: '', minEmployees: '', maxEmployees: '', minScore: '0', requireEmail: false, requireLinkedin: false, excludeExisting: true });
const blankRefine = () => ({ q: '', industry: '', country: '', score: '', crm: '', email: '' });
const fresh = () => ({ form: blankForm(), showFilters: false, tab: 'results', refine: blankRefine(), sort: 'score-desc', page: 1, size: 25, selected: new Set(), error: null });
let ui = fresh();
let running = null;
let workspaceId = null;
let searchId = null;

const toCriteria = f => ({ ...f, jobTitles: f.jobTitles, keywords: f.keywords });
const fromCriteria = c => ({ ...blankForm(), ...c, jobTitles: (c.jobTitles || []).join(', '), keywords: (c.keywords || []).join(', '), minEmployees: c.minEmployees ?? '', maxEmployees: c.maxEmployees ?? '', minScore: String(c.minScore || 0) });
const filterCount = f => Object.entries(f).filter(([k, v]) => k !== 'query' && (k === 'excludeExisting' ? !v : k === 'minScore' ? v !== '0' : Array.isArray(v) ? v.length : Boolean(v))).length;

function icpSuggestions() {
  const { icp } = config();
  const geos = icp.geos.filter(g => !['Global', 'Other'].includes(g));
  const inds = icp.industries.filter(i => i !== 'Other');
  const roles = icp.roles.filter(r => r !== 'Other');
  const sizes = icp.sizes.filter(s => !['Solo', '500+'].includes(s));
  const span = sizes.length ? `${sizes.map(s => Number(s.split('–')[0])).sort((a, b) => a - b)[0]}–${Math.max(...sizes.map(s => Number(s.split('–')[1])))} employees` : '';
  const plural = r => /^(CEO|CTO|COO|Founder)$/.test(r) ? `${r}s` : /^Head of/.test(r) ? r.replace('Head', 'Heads') : `${r}s`;
  return Array.from({ length: Math.min(3, Math.max(inds.length, roles.length)) }, (_, i) => {
    const role = roles[i % (roles.length || 1)], industry = inds[i % (inds.length || 1)], geo = geos[i % (geos.length || 1)];
    return `Find ${role ? plural(role) : 'decision-makers'} at ${industry || 'target'} companies${geo ? ` in ${geo === 'United States' || geo === 'United Kingdom' || geo === 'United Arab Emirates' ? 'the ' : ''}${geo}` : ''}${span ? ` with ${span}` : ''}.`;
  });
}

const hasIcp = () => Object.values(config().icp).some(list => list.length);

function applyIcp() {
  const { icp } = config();
  Object.assign(ui.form, {
    countries: icp.geos.filter(g => COUNTRIES.includes(g)), industries: icp.industries.filter(i => i !== 'Other'),
    companySizes: [...icp.sizes], jobTitles: icp.roles.filter(r => r !== 'Other').join(', '), seniority: '', minEmployees: '', maxEmployees: ''
  });
  ui.showFilters = true;
}

/* ── Running a search ── */
async function run(ctx, start) {
  running?.controller.abort();
  const mine = { controller: new AbortController(), stage: 0 };
  running = mine;
  Object.assign(ui, { error: null, tab: 'results' });
  ctx.refresh();
  try {
    const { results } = await start({ signal: mine.controller.signal, onStage: i => { if (running === mine) { mine.stage = i; ctx.refresh(); } } });
    if (running !== mine) return;
    running = null;
    Object.assign(ui, { refine: blankRefine(), page: 1, selected: new Set() });
    toast(results.length ? `Simulated search found ${results.length} fictional prospect${results.length > 1 ? 's' : ''}` : 'No prospects matched this search');
  } catch (error) {
    if (running !== mine) return;
    running = null;
    if (error.code !== 'CANCELLED') {
      if (!error.code) console.error(error);
      ui.error = { message: error.code ? error.message : 'The search couldn’t be completed.', retry: start, validation: ['EMPTY_SEARCH', 'INVALID_RANGE'].includes(error.code) };
    }
  }
  ctx.refresh();
}
const search = ctx => { const input = toCriteria(ui.form); run(ctx, o => discovery.searchProspects(input, o)); };

/* ── Result set ── */
const activeResults = () => { const s = discovery.getActiveSearch(); return s ? discovery.getSearchResults(s.id) : null; };
function refined(results) {
  const r = ui.refine, q = r.q.trim().toLowerCase();
  const [key, dir] = ui.sort.split('-');
  return results.filter(p => (!q || [personName(p), p.jobTitle, p.company.name, p.company.location, p.company.industry, p.email].some(v => v.toLowerCase().includes(q)))
    && (!r.industry || p.company.industry === r.industry) && (!r.country || p.company.country === r.country)
    && (!r.score || p.score >= Number(r.score)) && (!r.crm || (r.crm === 'new') !== p.inCrm) && (!r.email || (r.email === 'yes') === Boolean(p.email)))
    .sort((a, b) => { const x = SORTS[key](a), y = SORTS[key](b); return (x > y ? 1 : x < y ? -1 : b.score - a.score) * (dir === 'desc' ? -1 : 1); });
}
const hiddenColumns = () => getState().ui.discoveryHidden || [];

function exportCsv(list, filename) {
  if (!list.length) return toast('There are no prospects to export', 'bad');
  downloadFile(filename, toCsv(['First Name', 'Last Name', 'Job Title', 'Company', 'Website', 'Industry', 'Location', 'Company Size', 'Email', 'LinkedIn URL', 'Lead Score', 'Match Explanation', 'Data'],
    list.map(p => [p.firstName, p.lastName, p.jobTitle, p.company.name, p.company.website, p.company.industry, p.company.location, p.company.companySize, p.email, p.linkedin, p.score, p.matchReason, 'Simulated demo data'])), 'text/csv');
  toast(`Data exported: ${list.length} prospect${list.length > 1 ? 's' : ''}`);
}

function saveSearchDialog(id) {
  const record = discovery.getSearch(id);
  if (!record) return;
  openDialog({
    title: record.saved ? 'Rename saved search' : 'Save search', size: 'small',
    body: html`<form data-submit="save" novalidate>${formField({ name: 'name', label: 'Search name', value: record.name, required: true, attrs: { maxlength: 80 } })}</form>`,
    footer: html`${button('Cancel', { act: 'dialog-close' })}${button(record.saved ? 'Rename' : 'Save Search', { act: 'go', variant: 'primary' })}`,
    on: { go: (_, d) => d.$('form').requestSubmit(), save: (form, d) => { if (!validateForm(form)) return; const { name } = readForm(form); d.close(); discovery.saveSearch(id, name); toast(record.saved ? 'Search renamed' : 'Search saved'); } }
  });
}

/* ── Markup ── */
function multiPick(name, label, options) {
  const chosen = ui.form[name];
  return html`<div class="ff"><span class="ff-label">${label}</span>${dropdown({
    id: `pick-${name}`, align: 'left', cls: 'multi', label: `${label}: ${chosen.join(', ') || 'Any'}`,
    trigger: html`<span class="multi-value">${chosen.length ? chosen[0] + (chosen.length > 1 ? ` +${chosen.length - 1}` : '') : 'Any'}</span>${icon('chevron', 13)}`,
    items: html`${options.map(o => html`<label class="dd-item check-item"><input type="checkbox" id="pick-${name}-${o}" data-change="multi" data-id="${name}" value="${o}" ${chosen.includes(o) ? html`checked` : ''}><span>${o}</span></label>`)}`
  })}</div>`;
}
const textFilter = (name, label, placeholder, type = 'text') => html`<div class="ff"><label for="d-${name}">${label}</label><input class="input" id="d-${name}" type="${type}" ${type === 'number' ? html`min="1" inputmode="numeric"` : ''} value="${ui.form[name]}" placeholder="${placeholder}" data-input="field" data-id="${name}"></div>`;
const pickFilter = (name, label, options) => html`<div class="ff"><label for="d-${name}">${label}</label><select class="select" id="d-${name}" data-change="field" data-id="${name}">${options.map(([v, t]) => html`<option value="${v}" ${String(ui.form[name]) === v ? html`selected` : ''}>${t}</option>`)}</select></div>`;
const toggleFilter = (name, label) => html`<label class="check"><input type="checkbox" id="d-${name}" data-change="flag" data-id="${name}" ${ui.form[name] ? html`checked` : ''}><span>${label}</span></label>`;

function understood() {
  const { criteria } = resolveCriteria(toCriteria(ui.form));
  const parts = describeCriteria(criteria);
  if (!ui.form.query.trim() && !parts.length) return '';
  return html`<span class="mono">Understood</span>${parts.length ? parts.map(([k, v]) => html`<span class="understood-chip"><i>${k}</i>${v}</span>`) : html`<span class="muted">No specific criteria recognised yet. Add a title, industry, place or size.</span>`}`;
}

const filtersPanel = () => html`<div class="d-filters" id="discovery-filters">
  ${multiPick('countries', 'Country', COUNTRIES)}${textFilter('city', 'City or region', 'e.g. Dubai')}${multiPick('industries', 'Industry', K.INDUSTRIES.filter(i => i !== 'Other'))}${multiPick('companySizes', 'Company size', K.SIZES)}
  ${textFilter('jobTitles', 'Job title', 'e.g. CEO, Head of Sales')}${pickFilter('seniority', 'Seniority', [['', 'Any'], ...SENIORITIES.map(s => [s, s])])}${textFilter('keywords', 'Company keywords', 'e.g. automation, B2B')}${pickFilter('companyType', 'Company type', [['', 'Any'], ...COMPANY_TYPES.map(s => [s, s])])}
  ${textFilter('minEmployees', 'Min. employees', 'Any', 'number')}${textFilter('maxEmployees', 'Max. employees', 'Any', 'number')}${pickFilter('website', 'Website availability', [['', 'Any'], ['yes', 'Has a website'], ['no', 'No website']])}${pickFilter('signal', 'Buying signal (simulated)', [['', 'Any'], ...BUYING_SIGNALS.map(s => [s, s])])}
  ${pickFilter('minScore', 'Minimum ICP score', [['0', 'Any'], ['60', '60+'], ['70', '70+'], ['80', '80+'], ['90', '90+']])}
  <div class="d-flags">${toggleFilter('requireEmail', 'Email available')}${toggleFilter('requireLinkedin', 'LinkedIn available')}${toggleFilter('excludeExisting', 'Hide people already in my CRM')}</div>
</div>`;

const searchCard = () => {
  const n = filterCount(ui.form);
  return html`<section class="card d-search"><form data-submit="search" novalidate>
    <label for="d-query">${icon('spark', 15)} Describe who you want to find <span class="demo-tag mono">Simulated search</span></label>
    <textarea class="input" id="d-query" rows="3" maxlength="600" data-input="query" data-keydown="query" placeholder="e.g. ${icpSuggestions()[0] || EXAMPLES[0]}">${ui.form.query}</textarea>
    <div class="understood" aria-live="polite">${understood()}</div>
    <div class="d-actions">
      ${button(`Advanced filters${n ? ` (${n})` : ''}`, { act: 'toggle-filters', iconName: 'filter', attrs: { 'aria-expanded': String(ui.showFilters), 'aria-controls': 'discovery-filters' } })}
      ${button('Use my ICP', { act: 'icp', iconName: 'flag' })}
      ${dropdown({ id: 'examples', align: 'left', cls: 'examples', label: 'Example searches', trigger: html`<span class="btn">Examples ${icon('chevron', 13)}</span>`, items: html`${EXAMPLES.map(e => html`<button type="button" class="dd-item wrap" data-act="suggest" data-id="${e}"><span>${e}</span></button>`)}` })}
      ${ui.form.query || n ? button('Reset', { act: 'reset-form', variant: 'ghost' }) : ''}
      <span class="spacer"></span><button type="submit" class="btn primary lg" ${running ? html`disabled` : ''}>${icon('search', 15)}<span>${running ? 'Searching…' : 'Search Prospects'}</span></button>
    </div>
    ${ui.showFilters ? filtersPanel() : ''}
    ${icpSuggestions().length ? html`<div class="d-suggest"><span class="mono">From your ICP</span>${icpSuggestions().map(s => html`<button type="button" data-act="suggest" data-id="${s}">${s}</button>`)}</div>` : ''}
  </form></section>`;
};

const loading = () => card('', html`<div class="d-loading" role="status">
  <p class="mono">Simulated search · no internet search is performed</p>
  <ol class="research-steps">${STAGES.map((s, i) => html`<li class="${i < running.stage ? 'done' : i === running.stage ? 'on' : ''}"><span>${i < running.stage ? icon('check', 12) : ''}</span>${s}</li>`)}</ol>
  ${skeleton(6)}${button('Cancel search', { act: 'cancel' })}</div>`);

function resultsPanel() {
  if (running) return loading();
  if (ui.error) return html`<div class="alert bad d-error" role="alert"><div><b>${ui.error.validation ? 'Check your search' : 'Search failed'}</b><p>${ui.error.message}</p></div>${ui.error.validation ? button('Dismiss', { act: 'dismiss-error', small: true }) : button('Try again', { act: 'retry', small: true, iconName: 'refresh' })}</div>`;
  const record = discovery.getActiveSearch();
  if (!record) return card('', emptyState({ iconName: 'compass', title: 'Find your next customers', text: 'Describe who you want to reach, or set filters. Results are fictional sample prospects generated for this demo.', action: button(hasIcp() ? 'Try a search from my ICP' : 'Try an example search', { act: 'try-icp', variant: 'primary' }) }));
  const all = discovery.getSearchResults(record.id);
  const head = html`<div class="d-result-head"><div><h2>${record.name}</h2><p>${all ? `${all.length} fictional prospect${all.length === 1 ? '' : 's'}` : `${record.count} prospects`} · run ${ago(record.lastRunAt).toLowerCase()} · <span class="demo-tag mono">Simulated results</span></p></div>
    <div class="head-actions">${button(record.saved ? 'Saved' : 'Save Search', { act: 'save-search', iconName: 'bookmark', attrs: { 'data-id': record.id } })}${button('Re-run', { act: 'rerun', iconName: 'refresh', attrs: { 'data-id': record.id } })}${button('Edit criteria', { act: 'edit-criteria', iconName: 'edit', attrs: { 'data-id': record.id } })}</div></div>`;
  if (!all) return html`<section class="card">${head}${emptyState({ iconName: 'clock', title: 'These results are no longer stored', text: 'Only recent result sets are kept in browser storage. Re-run the search to see them again.', action: button('Re-run search', { act: 'rerun', variant: 'primary', attrs: { 'data-id': record.id } }) })}</section>`;
  if (!all.length) return html`<section class="card">${head}${emptyState({ iconName: 'search', title: 'No prospects matched', text: 'Loosen a filter: widen the company size, remove the minimum score, or include people already in your CRM.', action: button('Edit criteria', { act: 'edit-criteria', variant: 'primary', attrs: { 'data-id': record.id } }) })}</section>`;

  ui.selected.forEach(id => { if (!all.some(p => p.id === id)) ui.selected.delete(id); });
  const list = refined(all);
  const p = paginate(list, ui.page, ui.size);
  ui.page = p.page;
  const hidden = hiddenColumns();
  const cols = COLUMNS.filter(([k]) => !hidden.includes(k));
  const [sortKey, dir] = ui.sort.split('-');
  const sortHead = (key, label) => html`<th aria-sort="${key === sortKey ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" data-act="sort" data-id="${key}-${key === sortKey ? (dir === 'asc' ? 'desc' : 'asc') : key === 'score' ? 'desc' : 'asc'}">${label}<span aria-hidden="true">${key === sortKey ? (dir === 'asc' ? '↑' : '↓') : '↕'}</span></button></th>`;
  const select = (key, label, options) => html`<select class="select auto" id="rf-${key}" data-change="refine" data-id="${key}" aria-label="${label}"><option value="">${label}</option>${options.map(([v, t]) => html`<option value="${v}" ${ui.refine[key] === v ? html`selected` : ''}>${t}</option>`)}</select>`;
  const unique = fn => [...new Set(all.map(fn))].sort().map(v => [v, v]);
  const refining = Object.values(ui.refine).some(Boolean);
  const pageAll = p.items.length && p.items.every(x => ui.selected.has(x.id));
  const sortOptions = SORT_LABELS.some(([v]) => v === ui.sort) ? SORT_LABELS : [...SORT_LABELS, [ui.sort, 'Column sort']];

  return html`<section class="card">${head}
    <div class="toolbar">
      <label class="search-box">${icon('search', 15)}<input id="rf-q" type="search" value="${ui.refine.q}" data-input="within" placeholder="Search within results" aria-label="Search within results"></label>
      ${select('industry', 'All industries', unique(x => x.company.industry))}${select('country', 'All countries', unique(x => x.company.country))}${select('score', 'Any score', [['80', 'Score 80+'], ['60', 'Score 60+']])}${select('crm', 'Any CRM status', [['new', 'Not in CRM'], ['in', 'In CRM']])}${select('email', 'Any email', [['yes', 'Has email'], ['no', 'No email']])}
      ${refining ? html`<button type="button" class="link" data-act="clear-refine">Clear Filters</button>` : ''}
      <span class="spacer"></span>
      <select class="select auto" id="rf-sort" data-change="sort" aria-label="Sort by">${sortOptions.map(([v, t]) => html`<option value="${v}" ${v === ui.sort ? html`selected` : ''}>${t}</option>`)}</select>
      ${dropdown({ id: 'columns', label: 'Column visibility', trigger: html`<span class="btn">${icon('columns', 15)}<span>Columns</span></span>`, items: html`<p class="dd-label">Visible columns</p>${COLUMNS.map(([k, label]) => html`<label class="dd-item check-item"><input type="checkbox" id="col-${k}" data-change="column" value="${k}" ${hidden.includes(k) ? '' : html`checked`}><span>${label}</span></label>`)}` })}
      ${button('Export CSV', { act: 'export', iconName: 'download' })}
    </div>
    <div class="d-selectbar">
      <label class="check"><input type="checkbox" id="sel-page" data-change="select-page" ${pageAll ? html`checked` : ''}><span>Select page</span></label>
      <button type="button" class="link" data-act="select-all">Select all results (${list.length})</button>
    </div>
    ${ui.selected.size ? html`<div class="bulk d-bulk" role="region" aria-label="Bulk actions"><b>${ui.selected.size} selected</b><span class="spacer"></span>
      ${button('Add to CRM', { act: 'bulk-add', small: true, variant: 'primary', iconName: 'plus' })}
      ${dropdown({ id: 'bulk-skill', label: 'Run a skill on selected prospects', trigger: html`<span class="btn sm">${icon('spark', 14)}<span>Run skill</span>${icon('chevron', 12)}</span>`, items: html`${SKILLS.map(s => menuItem(s.id === 'cold-outreach' ? 'Generate Outreach (Cold Outreach)' : s.verb, 'bulk-skill', { id: s.id, iconName: s.icon }))}` })}
      ${button('Save prospects', { act: 'bulk-save', small: true, iconName: 'bookmark' })}${button('Export selected', { act: 'bulk-export', small: true, iconName: 'download' })}${button('Clear', { act: 'bulk-clear', small: true, variant: 'ghost' })}</div>` : ''}
    ${!list.length ? emptyState({ iconName: 'filter', title: 'No results match these refinements', text: 'The search found prospects, but none pass the current refinements.', action: button('Clear Filters', { act: 'clear-refine', variant: 'primary' }) })
    : html`<div class="table-scroll stack-mobile" data-scroll="discovery"><table class="data d-table"><thead><tr><th class="c-check"><span class="sr">Select</span></th>${sortHead('name', 'Contact name')}${cols.map(([k, label]) => sortHead(k, label))}</tr></thead>
      <tbody>${p.items.map(x => html`<tr class="${ui.selected.has(x.id) ? 'sel' : ''}">
        <td class="c-check"><input type="checkbox" id="sp-${x.id}" data-change="select" data-id="${x.id}" ${ui.selected.has(x.id) ? html`checked` : ''} aria-label="Select ${personName(x)}"></td>
        <td data-label="Contact" class="c-main"><button type="button" class="person" data-act="preview" data-id="${x.id}">${avatar(personName(x))}<b>${personName(x)}</b></button> ${crmBadge(x)}</td>
        ${cols.map(([k, label]) => html`<td data-label="${label}" class="col-${k}" ${k !== 'score' ? html`title="${CELL[k](x)}"` : ''}>${CELL[k](x)}</td>`)}</tr>`)}</tbody></table></div>`}
    ${list.length ? html`<div class="d-pager">${pager(p, 'page')}<label>Rows <select class="select auto" id="rf-size" data-change="size">${[10, 25, 50].map(n => html`<option ${n === ui.size ? html`selected` : ''}>${n}</option>`)}</select></label></div>` : ''}
  </section>`;
}

function searchList(records, saved) {
  if (!records.length) return card('', emptyState({ iconName: saved ? 'bookmark' : 'clock', title: saved ? 'No saved searches' : 'No search history yet', text: saved ? 'Save a search from its results to revisit it here.' : 'Searches you run are listed here.', action: button(discovery.getActiveSearch() ? 'Back to results' : 'Start a search', { act: 'go-results', variant: 'primary' }) }));
  return html`<section class="card"><ul class="d-searches">${records.map(r => html`<li>
    <div class="d-search-main"><b>${r.name}</b>${r.saved && !saved ? html`<span class="badge accent">Saved</span>` : ''}
      <p class="d-criteria">${describeCriteria(r.criteria).map(([k, v]) => html`<span><i>${k}</i>${v}</span>`)}</p>
      <small>Created ${fmtDate(r.createdAt, true)} · last run ${ago(r.lastRunAt).toLowerCase()} · ${r.count} result${r.count === 1 ? '' : 's'}</small></div>
    <div class="d-search-actions">${button('View results', { act: 'view-search', small: true, attrs: { 'data-id': r.id } })}${button('Re-run', { act: 'rerun', small: true, iconName: 'refresh', attrs: { 'data-id': r.id } })}${saved ? button('Rename', { act: 'save-search', small: true, attrs: { 'data-id': r.id } }) : ''}${button(r.saved ? 'Unsave' : 'Save', { act: r.saved ? 'unsave' : 'save-search', small: true, iconName: 'bookmark', attrs: { 'data-id': r.id } })}${iconButton('trash', `Delete search ${r.name}`, 'delete-search', { 'data-id': r.id })}</div></li>`)}</ul></section>`;
}

function savedProspects(list) {
  if (!list.length) return card('', emptyState({ iconName: 'bookmark', title: 'No saved prospects', text: 'Save a prospect from its preview to keep it, even after its search is removed.', action: button('Back to results', { act: 'go-results', variant: 'primary' }) }));
  return html`<section class="card"><ul class="rows">${list.map(p => html`<li><button type="button" data-act="preview" data-id="${p.id}">${avatar(personName(p))}<span><b>${personName(p)}</b><small>${p.jobTitle} · ${p.company.name} · ${p.company.location}</small></span>${crmBadge(p)}${scoreBadge(p.score)}</button></li>`)}</ul>
    <div class="toolbar">${button('Add all to CRM', { act: 'saved-add', variant: 'primary' })}${button('Export CSV', { act: 'saved-export', iconName: 'download' })}</div></section>`;
}

export default {
  title: 'Discover Leads',
  enter({ query }) {
    if (workspaceId !== getState().activeId) { running?.controller.abort(); running = null; ui = fresh(); workspaceId = getState().activeId; searchId = null; }
    const id = query.get('search');
    if (id && discovery.getSearch(id)) { discovery.setActiveSearch(id); ui.tab = 'results'; }
  },
  entered({ query }) {
    const id = query.get('prospect');
    if (id) prospectDrawer(id);
  },
  render() {
    const s = discovery.getDiscoveryStats();
    const history = discovery.getSearchHistory();
    const saved = discovery.getSavedSearches();
    const people = discovery.getSavedProspects();
    const results = activeResults();
    const active = discovery.getActiveSearch();
    /* selections belong to one result set */
    if (searchId !== active?.id) { searchId = active?.id; Object.assign(ui, { selected: new Set(), refine: blankRefine(), page: 1 }); }
    return html`
      ${pageHead('Discover Leads', 'Find new potential customers. Records you already manage are under Leads.', '', demoTag('Demo mode · simulated search'))}
      <div class="d-note">${icon('info', 14)}<span>No prospecting provider is connected. Every company and person here is fictional, and no internet search takes place.</span></div>
      ${stats([
        { label: 'Prospects discovered', value: s.discovered, sub: 'unique sample prospects', act: 'tab', id: 'results' },
        { label: 'Prospects imported', value: s.imported, sub: `${s.inCrm} in your CRM now`, href: '/app/leads?view=recent' },
        { label: 'Saved searches', value: s.savedSearches, sub: `${s.savedProspects} saved prospect${s.savedProspects === 1 ? '' : 's'}`, act: 'tab', id: 'saved' },
        { label: 'Recent discovery activity', value: s.recentSearches, sub: s.lastRunAt ? `searches in 7 days · last ${ago(s.lastRunAt).toLowerCase()}` : 'No searches yet', act: 'tab', id: 'history' }
      ])}
      ${hasIcp() ? '' : html`<p class="alert info">Your ideal customer profile is empty, so match scores can’t measure fit yet. <a class="link" href="/app/settings/workspace" data-link>Set it up in Settings</a></p>`}
      ${searchCard()}
      ${tabs([{ id: 'results', label: 'Results', count: results?.length }, { id: 'history', label: 'Search history', count: history.length }, { id: 'saved', label: 'Saved searches', count: saved.length }, { id: 'people', label: 'Saved prospects', count: people.length }], ui.tab, 'tab', 'Discovery workspace')}
      <div role="tabpanel">${ui.tab === 'history' ? searchList(history, false) : ui.tab === 'saved' ? searchList(saved, true) : ui.tab === 'people' ? savedProspects(people) : resultsPanel()}</div>`;
  },
  on: {
    tab: (el, ctx) => { ui.tab = el.dataset.id; ctx.refresh(); },
    'go-results': (_, ctx) => { ui.tab = 'results'; ctx.refresh(); },
    'toggle-filters': (_, ctx) => { ui.showFilters = !ui.showFilters; ctx.refresh(); },
    icp: (_, ctx) => { if (!hasIcp()) return toast('Set your ideal customer profile in Settings first', 'bad'); applyIcp(); ctx.refresh(); toast('Filters filled from your ideal customer profile'); },
    suggest: (el, ctx) => { ui.form.query = el.dataset.id; ctx.refresh(); document.getElementById('d-query')?.focus(); },
    'try-icp': (_, ctx) => { ui.form = { ...blankForm(), query: icpSuggestions()[0] || EXAMPLES[0] }; search(ctx); },
    'reset-form': (_, ctx) => { ui.form = blankForm(); ui.error = null; ctx.refresh(); },
    cancel: (_, ctx) => { running?.controller.abort(); running = null; toast('Search cancelled'); ctx.refresh(); },
    retry: (_, ctx) => run(ctx, ui.error.retry),
    'dismiss-error': (_, ctx) => { ui.error = null; ctx.refresh(); },
    'save-search': el => saveSearchDialog(el.dataset.id),
    unsave: el => { discovery.unsaveSearch(el.dataset.id); toast('Removed from saved searches'); },
    rerun: (el, ctx) => { const record = discovery.getSearch(el.dataset.id); if (!record) return; ui.form = fromCriteria(record.input || record.criteria); run(ctx, o => discovery.rerunSearch(record.id, o)); },
    'edit-criteria': (el, ctx) => { const record = discovery.getSearch(el.dataset.id); ui.form = fromCriteria(record.input || record.criteria); ui.showFilters = true; ctx.refresh(); const box = document.getElementById('d-query'); box.focus(); box.scrollIntoView({ block: 'center' }); },
    'view-search': (el, ctx) => { running?.controller.abort(); running = null; ui.error = null; ui.tab = 'results'; discovery.setActiveSearch(el.dataset.id); ctx.refresh(); },
    'delete-search': async el => {
      const record = discovery.getSearch(el.dataset.id);
      if (!(await confirmDialog({ title: 'Delete search?', message: `“${record.name}” and its stored results will be removed. Saved prospects and imported leads are kept.`, confirmLabel: 'Delete', danger: true }))) return;
      discovery.deleteSearch(record.id); toast('Search deleted');
    },
    sort: (el, ctx) => { ui.sort = el.dataset.id; ctx.refresh(); },
    page: (el, ctx) => { ui.page = Number(el.dataset.id); ctx.refresh(); },
    'clear-refine': (_, ctx) => { ui.refine = blankRefine(); ui.page = 1; ctx.refresh(); },
    preview: el => prospectDrawer(el.dataset.id),
    'select-all': (_, ctx) => { refined(activeResults()).forEach(p => ui.selected.add(p.id)); ctx.refresh(); },
    export: () => exportCsv(refined(activeResults()), 'leadspark-discovery-results.csv'),
    'bulk-export': () => exportCsv(activeResults().filter(p => ui.selected.has(p.id)), 'leadspark-discovery-selected.csv'),
    'bulk-clear': (_, ctx) => { ui.selected.clear(); ctx.refresh(); },
    'bulk-add': (_, ctx) => openImport([...ui.selected], { onImported: () => { ui.selected.clear(); ctx.refresh(); } }),
    'bulk-save': () => {
      const unsaved = activeResults().filter(p => ui.selected.has(p.id) && !p.isSaved);
      unsaved.forEach(p => discovery.toggleSavedProspect(p.id));
      toast(unsaved.length ? `${unsaved.length} prospect${unsaved.length > 1 ? 's' : ''} saved` : 'Those prospects are already saved');
    },
    'bulk-skill': el => runSkillDialog(el.dataset.id, [...ui.selected]),
    'saved-add': () => openImport(discovery.getSavedProspects().map(p => p.id)),
    'saved-export': () => exportCsv(discovery.getSavedProspects(), 'leadspark-saved-prospects.csv')
  },
  input: {
    query: el => { ui.form.query = el.value; el.closest('form').querySelector('.understood').innerHTML = String(html`${understood()}`); },
    field: el => { ui.form[el.dataset.id] = el.value; document.querySelector('.d-search .understood').innerHTML = String(html`${understood()}`); },
    within: (el, ctx) => { ui.refine.q = el.value; ui.page = 1; ctx.refresh(); }
  },
  change: {
    field: (el, ctx) => { ui.form[el.dataset.id] = el.value; ctx.refresh(); },
    flag: (el, ctx) => { ui.form[el.dataset.id] = el.checked; ctx.refresh(); },
    multi: (el, ctx) => { const list = ui.form[el.dataset.id]; ui.form[el.dataset.id] = el.checked ? [...list, el.value] : list.filter(v => v !== el.value); ctx.refresh(); },
    refine: (el, ctx) => { ui.refine[el.dataset.id] = el.value; ui.page = 1; ctx.refresh(); },
    sort: (el, ctx) => { ui.sort = el.value; ctx.refresh(); },
    size: (el, ctx) => { ui.size = Number(el.value); ui.page = 1; ctx.refresh(); },
    column: el => { const hidden = new Set(hiddenColumns()); el.checked ? hidden.delete(el.value) : hidden.add(el.value); A.setUi({ discoveryHidden: [...hidden] }); },
    select: (el, ctx) => { el.checked ? ui.selected.add(el.dataset.id) : ui.selected.delete(el.dataset.id); ctx.refresh(); },
    'select-page': (el, ctx) => { paginate(refined(activeResults()), ui.page, ui.size).items.forEach(p => el.checked ? ui.selected.add(p.id) : ui.selected.delete(p.id)); ctx.refresh(); }
  },
  keydown: { query: (el, ctx, event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); search(ctx); } } },
  submit: { search: (_, ctx) => search(ctx) }
};
