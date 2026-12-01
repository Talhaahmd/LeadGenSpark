import { html, pageHead, stats, button, iconButton, tabs, select, avatar, scoreBadge, stageBadge, emptyState, dropdown, menuItem, paginate, pager, openDialog, formField, readForm, toast, icon } from '../ui.js';
import { db, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { leadForm, importDialog, exportLeads, confirmDeleteLeads, ownerList } from '../forms.js';
import { fmtDate, DAY } from '../dates.js';

const PAGE = 15;
const FILTERS = {
  status: { label: 'Status', options: () => K.STAGES.map(s => [s, S.stageLabel(s)]), test: (l, v) => l.status === v },
  industry: { label: 'Industry', options: () => K.INDUSTRIES, test: (l, v) => l.industry === v },
  score: { label: 'Lead score', options: () => [['80', '80 and above'], ['60', '60 to 79'], ['0', 'Below 60']], test: (l, v) => v === '80' ? l.score >= 80 : v === '60' ? l.score >= 60 && l.score < 80 : l.score < 60 },
  size: { label: 'Company size', options: () => K.SIZES, test: (l, v) => l.companySize === v },
  geo: { label: 'Geography', options: () => K.GEOS, test: (l, v) => l.geo === v },
  added: { label: 'Date added', options: () => [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']], test: (l, v) => Date.now() - new Date(l.createdAt) <= Number(v) * DAY }
};
const VIEWS = {
  all: { label: 'All Leads', test: () => true },
  high: { label: 'High Priority', test: l => S.isHighPriority(l) },
  recent: { label: 'Recently Added', test: l => Date.now() - new Date(l.createdAt) <= 7 * DAY },
  qualified: { label: 'Qualified', test: l => S.isQualified(l) },
  contacted: { label: 'Contacted', test: l => l.status === 'contacted' }
};
const SORTS = {
  'added-desc': ['Date added (newest)', (a, b) => b.createdAt.localeCompare(a.createdAt)],
  'added-asc': ['Date added (oldest)', (a, b) => a.createdAt.localeCompare(b.createdAt)],
  'name-asc': ['Name (A–Z)', (a, b) => S.fullName(a).localeCompare(S.fullName(b))],
  'name-desc': ['Name (Z–A)', (a, b) => S.fullName(b).localeCompare(S.fullName(a))],
  'score-desc': ['Score (high–low)', (a, b) => b.score - a.score],
  'score-asc': ['Score (low–high)', (a, b) => a.score - b.score],
  'company-asc': ['Company (A–Z)', (a, b) => S.companyName(a.companyId).localeCompare(S.companyName(b.companyId))],
  'company-desc': ['Company (Z–A)', (a, b) => S.companyName(b.companyId).localeCompare(S.companyName(a.companyId))]
};

const fresh = () => ({ q: '', filters: {}, view: 'all', sort: 'added-desc', page: 1, selected: new Set(), showFilters: false });
let ui = fresh();
let workspaceId = null;

function visible() {
  const q = ui.q.trim().toLowerCase();
  return db().leads.filter(l =>
    VIEWS[ui.view].test(l)
    && (!q || [S.fullName(l), S.companyName(l.companyId), l.email, l.jobTitle].some(v => v.toLowerCase().includes(q)))
    /* values within a filter are OR, different filters are AND */
    && Object.entries(ui.filters).every(([key, values]) => !values.length || values.some(v => FILTERS[key].test(l, v)))
  ).sort(SORTS[ui.sort][1]);
}

const head = (label, key, firstDir = 'asc') => {
  const [k, dir] = ui.sort.split('-');
  const next = k === key ? `${key}-${dir === 'asc' ? 'desc' : 'asc'}` : `${key}-${firstDir}`;
  return html`<th aria-sort="${k === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" data-act="sort" data-id="${next}">${label}<span aria-hidden="true">${k === key ? (dir === 'asc' ? '↑' : '↓') : '↕'}</span></button></th>`;
};

const rowMenu = l => dropdown({
  id: `lead-${l.id}`, label: `Actions for ${S.fullName(l)}`, trigger: html`<span class="btn ghost icon-only">${icon('more', 16)}</span>`,
  items: html`${menuItem('View details', '', { iconName: 'external', href: `/app/leads/${l.id}` })}${menuItem('Edit', 'edit', { iconName: 'edit', id: l.id })}${menuItem('Delete', 'delete', { iconName: 'trash', id: l.id, tone: 'danger' })}`
});
const check = l => html`<input type="checkbox" id="sel-${l.id}" data-change="select" data-id="${l.id}" ${ui.selected.has(l.id) ? html`checked` : ''} aria-label="Select ${S.fullName(l)}">`;

export default {
  title: 'Leads',
  enter({ query }) {
    if (workspaceId !== getState().activeId) { ui = fresh(); workspaceId = getState().activeId; }
    const view = query.get('view');
    if (view && VIEWS[view]) Object.assign(ui, fresh(), { view });
  },
  render() {
    const all = db().leads;
    /* forget selections that no longer exist */
    ui.selected.forEach(id => { if (!all.some(l => l.id === id)) ui.selected.delete(id); });
    const list = visible();
    const p = paginate(list, ui.page, PAGE);
    ui.page = p.page;
    const compact = getState().ui.leadView === 'compact';
    const chips = Object.entries(ui.filters).flatMap(([key, values]) => values.map(v => {
      const opt = FILTERS[key].options().find(o => (Array.isArray(o) ? o[0] : o) === v);
      return { key, v, text: `${FILTERS[key].label}: ${Array.isArray(opt) ? opt[1] : opt}` };
    }));
    const pageSelected = p.items.length && p.items.every(l => ui.selected.has(l.id));

    return html`
      ${pageHead('Leads', 'Manage prospects, prioritize opportunities, and keep your pipeline moving.',
        html`${button('Import Leads', { act: 'import', iconName: 'upload' })}${button('Export', { act: 'export', iconName: 'download' })}${button('Add Lead', { act: 'add', variant: 'primary', iconName: 'plus' })}`)}
      ${stats([
        { label: 'Total leads', value: all.length, act: 'view', id: 'all' },
        { label: 'New this week', value: all.filter(VIEWS.recent.test).length, act: 'view', id: 'recent' },
        { label: 'Qualified', value: all.filter(S.isQualified).length, act: 'view', id: 'qualified' },
        { label: 'High priority', value: all.filter(S.isHighPriority).length, act: 'view', id: 'high' }
      ])}
      <section class="card">
        <div class="card-tabs">${tabs(Object.entries(VIEWS).map(([id, v]) => ({ id, label: v.label, count: all.filter(v.test).length })), ui.view, 'view', 'Saved views')}</div>
        <div class="toolbar">
          <label class="search-box">${icon('search', 15)}<input id="lead-q" type="search" value="${ui.q}" placeholder="Search name, company, email or title" data-input="q" aria-label="Search leads"></label>
          ${button(`Filters${chips.length ? ` (${chips.length})` : ''}`, { act: 'filters', iconName: 'filter', attrs: { 'aria-expanded': String(ui.showFilters) } })}
          <select class="select auto" id="lead-sort" data-change="sort" aria-label="Sort by">${Object.entries(SORTS).map(([k, v]) => html`<option value="${k}" ${k === ui.sort ? html`selected` : ''}>${v[0]}</option>`)}</select>
          <div class="seg" role="group" aria-label="View"><button type="button" data-act="layout" data-id="table" aria-pressed="${!compact}">${icon('table', 15)}<span>Table</span></button><button type="button" data-act="layout" data-id="compact" aria-pressed="${compact}">${icon('list', 15)}<span>Compact</span></button></div>
        </div>
        ${ui.showFilters ? html`<div class="filter-panel">${Object.entries(FILTERS).map(([key, f]) => html`<select class="select" id="filter-${key}" data-change="filter" data-id="${key}" aria-label="Filter by ${f.label}"><option value="">${f.label}: add…</option>${f.options().map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return html`<option value="${v}" ${(ui.filters[key] || []).includes(v) ? html`disabled` : ''}>${t}</option>`; })}</select>`)}</div>` : ''}
        ${chips.length || ui.q ? html`<div class="chip-row">${chips.map(c => html`<button type="button" class="filter-chip" data-act="unfilter" data-id="${c.key}|${c.v}">${c.text}${icon('x', 12)}<span class="sr">Remove filter</span></button>`)}<button type="button" class="link" data-act="clear">Clear Filters</button></div>` : ''}
        ${ui.selected.size ? html`<div class="bulk" role="region" aria-label="Bulk actions"><b>${ui.selected.size} selected</b>${ui.selected.size < list.length ? html`<button type="button" class="link" data-act="select-all">Select all ${list.length}</button>` : ''}<span class="spacer"></span>${button('Change status', { act: 'bulk-status', small: true })}${button('Assign owner', { act: 'bulk-owner', small: true })}${button('Export selected', { act: 'bulk-export', small: true, iconName: 'download' })}${button('Delete', { act: 'bulk-delete', small: true, variant: 'danger', iconName: 'trash' })}${button('Clear', { act: 'bulk-clear', small: true, variant: 'ghost' })}</div>` : ''}

        ${!list.length ? emptyState(all.length
          ? { iconName: 'filter', title: 'No leads match', text: 'Try a different search, view or filter.', action: button('Clear Filters', { act: 'clear', variant: 'primary' }) }
          : { iconName: 'users', title: 'No leads yet', text: 'Add your first prospect or import a CSV file.', action: button('Add Lead', { act: 'add', variant: 'primary', iconName: 'plus' }) })
        : compact ? html`<ul class="lead-compact">${p.items.map(l => html`<li class="${ui.selected.has(l.id) ? 'sel' : ''}">${check(l)}${avatar(S.fullName(l))}<a href="/app/leads/${l.id}" data-link><b>${S.fullName(l)}</b><small>${l.jobTitle} · ${S.companyName(l.companyId)}</small></a>${scoreBadge(l.score)}${stageBadge(l.status, S.stageLabel(l.status))}${rowMenu(l)}</li>`)}</ul>`
        : html`<div class="table-scroll stack-mobile" data-scroll="leads-table"><table class="data leads-table">
            <thead><tr><th class="c-check"><input type="checkbox" id="sel-page" data-change="select-page" ${pageSelected ? html`checked` : ''} aria-label="Select all on this page"></th>${head('Name', 'name')}<th>Job Title</th>${head('Company', 'company')}<th>Email</th><th>Industry</th>${head('Lead Score', 'score', 'desc')}<th>Status</th><th>Owner</th>${head('Added', 'added', 'desc')}<th><span class="sr">Actions</span></th></tr></thead>
            <tbody>${p.items.map(l => html`<tr class="${ui.selected.has(l.id) ? 'sel' : ''}">
              <td class="c-check">${check(l)}</td>
              <td data-label="Name" class="c-main"><a class="person" href="/app/leads/${l.id}" data-link>${avatar(S.fullName(l))}<b>${S.fullName(l)}</b></a></td>
              <td data-label="Job title">${l.jobTitle}</td>
              <td data-label="Company"><a href="/app/companies/${l.companyId}" data-link>${S.companyName(l.companyId)}</a></td>
              <td data-label="Email" class="muted" title="${l.email}">${l.email}</td>
              <td data-label="Industry">${l.industry}</td>
              <td data-label="Score">${scoreBadge(l.score)}</td>
              <td data-label="Status">${stageBadge(l.status, S.stageLabel(l.status))}</td>
              <td data-label="Owner">${l.owner}</td>
              <td data-label="Added" class="muted">${fmtDate(l.createdAt)}</td>
              <td class="c-actions">${rowMenu(l)}</td></tr>`)}</tbody></table></div>`}
        ${list.length ? pager(p, 'page') : ''}
      </section>`;
  },
  on: {
    add: (_, { navigate }) => leadForm({ onDone: l => navigate(`/app/leads/${l.id}`) }),
    import: () => importDialog(),
    export: () => { const list = visible(); list.length ? exportLeads(list) : toast('There are no leads to export', 'bad'); },
    view: (el, ctx) => { ui.view = el.dataset.id; ui.page = 1; ui.selected.clear(); ctx.refresh(); },
    layout: el => A.setUi({ leadView: el.dataset.id }),
    filters: (_, ctx) => { ui.showFilters = !ui.showFilters; ctx.refresh(); },
    unfilter: (el, ctx) => { const [key, v] = el.dataset.id.split('|'); ui.filters[key] = ui.filters[key].filter(x => x !== v); ui.page = 1; ctx.refresh(); },
    clear: (_, ctx) => { Object.assign(ui, { filters: {}, q: '', page: 1 }); if (!visible().length) ui.view = 'all'; ctx.refresh(); },
    sort: (el, ctx) => { ui.sort = el.dataset.id; ctx.refresh(); },
    page: (el, ctx) => { ui.page = Number(el.dataset.id); ctx.refresh(); },
    edit: el => leadForm({ lead: S.lead(el.dataset.id) }),
    delete: el => confirmDeleteLeads([el.dataset.id]),
    'select-all': (_, ctx) => { visible().forEach(l => ui.selected.add(l.id)); ctx.refresh(); },
    'bulk-clear': (_, ctx) => { ui.selected.clear(); ctx.refresh(); },
    'bulk-export': () => exportLeads(db().leads.filter(l => ui.selected.has(l.id)), 'leadspark-selected-leads.csv'),
    'bulk-delete': async (_, ctx) => { if (await confirmDeleteLeads([...ui.selected])) { ui.selected.clear(); ctx.refresh(); } },
    'bulk-status': () => bulkChoice('Change status', 'Status', K.STAGES.map(s => [s, S.stageLabel(s)]), v => { A.setLeadStatus([...ui.selected], v); toast(`Status updated for ${ui.selected.size} leads`); }),
    'bulk-owner': () => bulkChoice('Assign owner', 'Owner', ownerList(), v => { A.assignOwner([...ui.selected], v); toast(`${ui.selected.size} leads assigned to ${v}`); })
  },
  input: { q: (el, ctx) => { ui.q = el.value; ui.page = 1; ctx.refresh(); } },
  change: {
    sort: (el, ctx) => { ui.sort = el.value; ctx.refresh(); },
    filter: (el, ctx) => { if (el.value) { (ui.filters[el.dataset.id] ||= []).push(el.value); ui.page = 1; ctx.refresh(); } },
    select: (el, ctx) => { el.checked ? ui.selected.add(el.dataset.id) : ui.selected.delete(el.dataset.id); ctx.refresh(); },
    'select-page': (el, ctx) => { paginate(visible(), ui.page, PAGE).items.forEach(l => el.checked ? ui.selected.add(l.id) : ui.selected.delete(l.id)); ctx.refresh(); }
  }
};

function bulkChoice(title, label, choices, apply) {
  openDialog({
    title, size: 'small', subtitle: `${ui.selected.size} leads selected`,
    body: html`<form data-submit="apply" novalidate>${formField({ name: 'value', label, choices, value: Array.isArray(choices[0]) ? choices[0][0] : choices[0] })}</form>`,
    footer: html`${button('Cancel', { act: 'dialog-close' })}${button('Apply', { act: 'go', variant: 'primary' })}`,
    on: { go: (_, d) => d.$('form').requestSubmit(), apply: (form, d) => { const { value } = readForm(form); d.close(); apply(value); } }
  });
}
