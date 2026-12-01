import { html, pageHead, stats, button, linkButton, avatar, scoreBadge, stageBadge, badge, emptyState, icon, card, dl, extLink, timeline, paginate, pager, confirmDialog, toast, demoTag } from '../ui.js';
import { db, config, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { companyForm, leadForm, opportunityForm, noteForm } from '../forms.js';
import { research } from '../ai.js';
import { fmtDate, fmtDateTime, DAY } from '../dates.js';
import { progress, report as reportView, runSteps } from './research-report.js';

const statusTone = s => ({ Customer: 'good', 'Active Opportunity': 'accent', Target: 'info', Prospect: 'neutral', Inactive: 'bad' }[s]);
const fresh = () => ({ q: '', industry: '', companySize: '', location: '', status: '', quick: '', page: 1 });
let ui = fresh();
let workspaceId = null;

const QUICK = {
  target: c => c.status === 'Target',
  active: c => S.companyOpps(c.id).some(S.isOpenOpp),
  recent: c => Date.now() - new Date(c.createdAt) <= 30 * DAY
};

export const companies = {
  title: 'Companies',
  enter() { if (workspaceId !== getState().activeId) { ui = fresh(); workspaceId = getState().activeId; } },
  render() {
    const all = db().companies;
    const q = ui.q.trim().toLowerCase();
    const list = all.filter(c => (!q || `${c.name} ${c.website} ${c.industry} ${c.location}`.toLowerCase().includes(q))
      && ['industry', 'companySize', 'location', 'status'].every(k => !ui[k] || c[k] === ui[k]) && (!ui.quick || QUICK[ui.quick](c)))
      .sort((a, b) => S.companyValue(b.id) - S.companyValue(a.id) || a.name.localeCompare(b.name));
    const p = paginate(list, ui.page, 15);
    ui.page = p.page;
    const locations = [...new Set(all.map(c => c.location).filter(Boolean))].sort();
    const filtered = ui.q || ui.industry || ui.companySize || ui.location || ui.status || ui.quick;
    const filter = (key, label, choices) => html`<select class="select auto" id="co-${key}" data-change="filter" data-id="${key}" aria-label="Filter by ${label}"><option value="">${label}: all</option>${choices.map(v => html`<option ${ui[key] === v ? html`selected` : ''}>${v}</option>`)}</select>`;

    return html`
      ${pageHead('Companies', 'Manage accounts, understand opportunities, and connect people to organizations.', button('Add Company', { act: 'add', variant: 'primary', iconName: 'plus' }))}
      ${stats([
        { label: 'Total Companies', value: all.length, act: 'quick', id: '', active: !ui.quick },
        { label: 'Target Accounts', value: all.filter(QUICK.target).length, act: 'quick', id: 'target', active: ui.quick === 'target' },
        { label: 'Active Opportunities', value: all.filter(QUICK.active).length, sub: 'companies with open deals', act: 'quick', id: 'active', active: ui.quick === 'active' },
        { label: 'Recently Added', value: all.filter(QUICK.recent).length, sub: 'last 30 days', act: 'quick', id: 'recent', active: ui.quick === 'recent' }
      ])}
      <section class="card">
        <div class="toolbar"><label class="search-box">${icon('search', 15)}<input id="co-q" type="search" value="${ui.q}" data-input="q" placeholder="Search companies" aria-label="Search companies"></label>
          ${filter('industry', 'Industry', K.INDUSTRIES)}${filter('companySize', 'Size', K.SIZES)}${filter('location', 'Location', locations)}${filter('status', 'Status', K.COMPANY_STATUSES)}
          ${filtered ? html`<button type="button" class="link" data-act="clear">Clear Filters</button>` : ''}</div>
        ${list.length ? html`<div class="table-scroll stack-mobile" data-scroll="co-table"><table class="data"><thead><tr><th>Company</th><th>Industry</th><th>Website</th><th>Employees</th><th>Location</th><th>Contacts</th><th>Account Status</th><th class="num">Opportunity Value</th></tr></thead>
          <tbody>${p.items.map(c => html`<tr><td data-label="Company" class="c-main"><a class="person" href="/app/companies/${c.id}" data-link>${avatar(c.name, { square: true, colour: c.colour })}<b>${c.name}</b></a></td><td data-label="Industry">${c.industry}</td><td data-label="Website">${c.website ? extLink(c.website) : '—'}</td><td data-label="Employees">${c.companySize}</td><td data-label="Location">${c.location || '—'}</td><td data-label="Contacts">${S.companyContacts(c.id).length}</td><td data-label="Status">${badge(c.status, statusTone(c.status))}</td><td data-label="Open value" class="num">${S.money(S.companyValue(c.id))}</td></tr>`)}</tbody></table></div>${pager(p, 'page')}`
          : emptyState(all.length ? { iconName: 'filter', title: 'No companies match', text: 'Adjust your search or filters.', action: button('Clear Filters', { act: 'clear', variant: 'primary' }) }
            : { iconName: 'building', title: 'No companies yet', text: 'Add an account to start connecting people to it.', action: button('Add Company', { act: 'add', variant: 'primary' }) })}
      </section>`;
  },
  on: {
    add: (_, { navigate }) => companyForm({ onDone: c => navigate(`/app/companies/${c.id}`) }),
    quick: (el, ctx) => { ui.quick = el.dataset.id; ui.page = 1; ctx.refresh(); },
    clear: (_, ctx) => { ui = fresh(); ctx.refresh(); },
    page: (el, ctx) => { ui.page = Number(el.dataset.id); ctx.refresh(); }
  },
  input: { q: (el, ctx) => { ui.q = el.value; ui.page = 1; ctx.refresh(); } },
  change: { filter: (el, ctx) => { ui[el.dataset.id] = el.value; ui.page = 1; ctx.refresh(); } }
};

let companyId = null;
let running = null;
let noteDraft = '';

export const companyDetail = {
  title: 'Companies',
  enter({ params }) { if (companyId !== params[0]) { running?.cancel(); running = null; noteDraft = ''; } companyId = params[0]; },
  render() {
    const c = S.company(companyId);
    if (!c) return emptyState({ iconName: 'building', title: 'Company not found', text: 'It may have been deleted, or it belongs to another demo workspace.', action: linkButton('Back to Companies', '/app/companies', { variant: 'primary' }) });
    const data = db();
    const people = S.companyContacts(c.id);
    const opps = S.companyOpps(c.id);
    const activity = data.activity.filter(a => a.companyId === c.id);
    const rep = data.research[c.id];
    return html`
      <a class="back" href="/app/companies" data-link>${icon('left', 14)} All companies</a>
      <div class="record-head">${avatar(c.name, { size: 'lg', square: true, colour: c.colour })}
        <div class="record-title"><h1 tabindex="-1" data-crumb="${c.name}">${c.name}</h1><p>${c.industry} · ${c.location || 'Location not set'}</p><p class="record-badges">${badge(c.status, statusTone(c.status))}<span class="muted">${S.money(S.companyValue(c.id))} open value</span>${demoTag('Demo record')}</p></div>
        <div class="head-actions">${button('Edit', { act: 'edit', iconName: 'edit' })}${button('Delete', { act: 'delete', iconName: 'trash', variant: 'danger' })}</div></div>
      <div class="action-bar">${button('Research Company', { act: 'research', iconName: 'spark', variant: 'primary' })}${button('Add Contact', { act: 'contact', iconName: 'user' })}${button('Create Opportunity', { act: 'opportunity', iconName: 'dollar' })}${button('Add Note', { act: 'note', iconName: 'note' })}</div>
      ${running === null ? '' : progress(running.step)}
      ${rep && !running ? reportView(rep) : ''}
      <div class="grid g-3-2">
        <div class="stack">
          ${card('Related contacts & leads', people.length ? html`<ul class="rows">${people.map(l => html`<li><a href="/app/leads/${l.id}" data-link>${avatar(S.fullName(l))}<span><b>${S.fullName(l)}</b><small>${l.jobTitle} · ${l.email}</small></span>${scoreBadge(l.score)}${stageBadge(l.status, S.stageLabel(l.status))}</a></li>`)}</ul>` : emptyState({ iconName: 'users', title: 'No contacts', text: 'Add the people you want to reach.', action: button('Add Contact', { act: 'contact', variant: 'primary' }) }), { flush: true })}
          ${card('Pipeline opportunities', opps.length ? html`<ul class="rows">${opps.map(o => html`<li><a href="/app/pipeline?open=${o.id}" data-link><span><b>${o.title}</b><small>${S.money(o.value)} · ${S.fullName(S.lead(o.leadId))}${o.expectedClose ? ` · close ${fmtDate(o.expectedClose)}` : ''}</small></span>${stageBadge(o.stage, S.stageLabel(o.stage))}</a></li>`)}</ul>` : emptyState({ iconName: 'pipeline', title: 'No opportunities', text: 'Create one when there is something to pursue.', action: button('Create Opportunity', { act: 'opportunity', variant: 'primary' }) }), { flush: true })}
          ${card('Activity timeline', timeline(activity.slice(0, 15).map(a => ({ type: a.type, text: a.description, time: fmtDateTime(a.timestamp) }))))}
        </div>
        <div class="stack">
          ${card('Company profile', html`<p class="desc">${c.description || 'No description yet.'}</p>${dl([['Website', c.website ? extLink(c.website) : ''], ['Industry', c.industry], ['Company size', c.companySize], ['Headquarters', c.location], ['Geography', c.geo], ['Added', fmtDate(c.createdAt, true)]])}`)}
          ${card('Notes', c.notes.length ? html`<ul class="notes-stack">${c.notes.map(n => html`<li><p>${n.text}</p><time>${fmtDateTime(n.at)}</time></li>`)}</ul>` : html`<p class="muted">No notes yet.</p>`, { actions: button('Add Note', { act: 'note', small: true }) })}
        </div></div>`;
  },
  on: {
    edit: () => companyForm({ company: S.company(companyId) }),
    delete: async (_, { navigate }) => {
      const c = S.company(companyId), people = S.companyContacts(c.id).length;
      if (!(await confirmDialog({ title: `Delete ${c.name}?`, danger: true, confirmLabel: 'Delete', message: `This also removes its ${people} contact${people === 1 ? '' : 's'} and all linked opportunities, outreach, conversations and tasks. This can’t be undone.` }))) return;
      A.deleteCompany(c.id); toast('Company deleted'); navigate('/app/companies', { replace: true });
    },
    research: (_, ctx) => {
      const id = companyId, previous = db().research[id];
      running?.cancel();
      running = { step: 0 };
      running.cancel = runSteps(i => { if (running) { running.step = i; ctx.refresh(); } }, () => {
        running = null;
        const c = S.company(id);
        if (!c) return;
        A.saveCompanyResearch(id, research({ name: c.name, website: c.website, industry: c.industry, companySize: c.companySize, location: c.location }, config(), previous ? previous.variant + 1 : 0));
        toast('Research generated');
      });
      ctx.refresh();
    },
    contact: () => leadForm({ companyId }),
    opportunity: () => opportunityForm({ defaults: { companyId, title: `${S.company(companyId).name} — New opportunity`, leadId: S.companyContacts(companyId)[0]?.id } }),
    note: () => noteForm({ title: 'Add company note', onSave: text => A.addCompanyNote(companyId, text) })
  }
};
