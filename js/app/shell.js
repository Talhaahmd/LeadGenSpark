/* Sidebar, top bar, global search, quick create, notifications and help. */
import { html, icon, logo, avatar, dropdown, menuItem, button, openDialog, confirmDialog, toast, emptyState } from './ui.js';
import { getState, db, config, reset } from './store.js';
import * as A from './actions.js';
import { search } from './selectors.js';
import { quickCreate } from './forms.js';
import { ago } from './dates.js';

const NAV = [
  ['Overview', [['/app', 'Dashboard', 'dashboard']]],
  ['Sales', [['/app/discover', 'Discover Leads', 'compass'], ['/app/leads', 'Leads', 'users'], ['/app/companies', 'Companies', 'building'], ['/app/pipeline', 'Pipeline', 'pipeline']]],
  ['AI Workspace', [['/app/research', 'Research', 'spark'], ['/app/outreach', 'Outreach', 'send'], ['/app/inbox', 'Inbox', 'inbox']]],
  ['Productivity', [['/app/tasks', 'Tasks & Follow-ups', 'tasks']]],
  ['Reporting', [['/app/analytics', 'Analytics', 'chart']]],
  ['Preferences', [['/app/settings', 'Settings', 'settings']]]
];
const DEMO_COPY = 'LeadSpark is a frontend demo and your records stay in this browser. Lead Discovery results are fictional, and AI research, outreach, inbox activity and integrations are simulated. No emails are sent and no external services are connected.';

export async function resetDemo(navigate) {
  const ok = await confirmDialog({ title: 'Erase all data', message: 'This removes every lead, company, deal, message, task, search and setting saved in this browser. It can’t be undone.', confirmLabel: 'Erase All Data', danger: true });
  if (!ok) return;
  reset();
  navigate('/onboarding');
  toast('All data erased');
}

export function createShell(root, { navigate }) {
  const abort = new AbortController();
  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: abort.signal });
  let here = location.pathname;
  let searchIndex = -1;

  root.innerHTML = String(html`
    <div class="app">
      <a class="skip" href="#main">Skip to content</a>
      <div class="scrim" data-shell="close-drawer"></div>
      <aside class="sidebar" id="sidebar" aria-label="Main"></aside>
      <div class="workspace">
        <header class="topbar">
          <button type="button" class="btn ghost icon-only menu-btn" data-shell="open-drawer" aria-label="Open navigation" aria-controls="sidebar">${icon('menu', 18)}</button>
          <nav class="crumbs" aria-label="Breadcrumb"></nav>
          <div class="search" role="search">
            ${icon('search', 15)}
            <input id="global-search" type="search" placeholder="Search leads, companies, tasks..." autocomplete="off" aria-label="Search leads, companies, tasks, outreach and conversations" aria-controls="search-results" aria-expanded="false" role="combobox">
            <kbd>/</kbd>
            <div class="search-results" id="search-results" hidden></div>
          </div>
          <div class="top-actions"></div>
        </header>
        <main id="main" class="page" tabindex="-1"></main>
      </div>
    </div>`);

  const el = sel => root.querySelector(sel);
  const app = el('.app'), sidebar = el('.sidebar'), main = el('#main'), actions = el('.top-actions'), crumbs = el('.crumbs'), input = el('#global-search'), results = el('#search-results');

  function renderSidebar() {
    const s = getState(), data = db();
    const counts = { '/app/inbox': data.conversations.filter(c => c.unread && c.status !== 'archived').length, '/app/outreach': data.outreach.filter(o => o.status === 'review').length };
    const active = href => href === '/app' ? here === '/app' : here === href || here.startsWith(href + '/');
    app.classList.toggle('collapsed', s.ui.sidebarCollapsed);
    sidebar.innerHTML = String(html`
      <div class="side-top">
        <a class="side-brand" href="/app" data-link aria-label="LeadSpark dashboard">${logo()}<b>LeadSpark</b></a>
        <button type="button" class="btn ghost icon-only drawer-close" data-shell="close-drawer" aria-label="Close navigation">${icon('x', 18)}</button>
      </div>
      ${dropdown({
        id: 'workspace', align: 'left', cls: 'ws-switch', label: 'Switch workspace',
        trigger: html`<span class="ws-badge">${config().workspaceName.slice(0, 1).toUpperCase()}</span><span class="ws-name">${config().workspaceName}</span>${icon('chevron', 14)}`,
        items: html`<p class="dd-label">Workspaces</p>${Object.values(s.workspaces).map(w => html`<button type="button" class="dd-item" data-shell="workspace" data-id="${w.id}"><span class="ws-badge">${w.config.workspaceName.slice(0, 1).toUpperCase()}</span><span>${w.config.workspaceName}</span>${w.id === s.activeId ? icon('check', 14) : ''}</button>`)}`
      })}
      <nav class="side-nav">${NAV.map(([group, items]) => html`<div class="nav-group"><p>${group}</p>${items.map(([href, label, glyph]) => html`<a href="${href}" data-link class="${active(href) ? 'on' : ''}" ${active(href) ? html`aria-current="page"` : ''} title="${label}">${icon(glyph, 17)}<span>${label}</span>${counts[href] ? html`<em aria-label="${counts[href]} need attention">${counts[href]}</em>` : ''}</a>`)}</div>`)}</nav>
      <div class="side-foot">
        ${dropdown({
          id: 'profile', align: 'up', cls: 'profile', label: 'Account menu',
          trigger: html`${avatar(s.user.name, { colour: s.user.colour })}<span class="who"><b>${s.user.name}</b><small>${s.user.email || 'Add your details'}</small></span>`,
          items: html`${menuItem('Profile', '', { iconName: 'user', href: '/app/settings/profile' })}${menuItem('Preferences', '', { iconName: 'settings', href: '/app/settings/preferences' })}<button type="button" class="dd-item" data-shell="reset">${icon('refresh', 15)}<span>Erase all data</span></button><button type="button" class="dd-item" data-shell="logout">${icon('logout', 15)}<span>Log out (demo)</span></button>`
        })}
        <div class="side-tools">
          <a class="btn ghost icon-only" href="/app/settings" data-link aria-label="Settings" title="Settings">${icon('settings', 16)}</a>
          <button type="button" class="btn ghost icon-only collapse" data-shell="collapse" aria-label="${s.ui.sidebarCollapsed ? 'Expand' : 'Collapse'} sidebar" aria-pressed="${s.ui.sidebarCollapsed}" title="${s.ui.sidebarCollapsed ? 'Expand' : 'Collapse'} sidebar">${icon('panel', 16)}</button>
        </div>
      </div>`);
  }

  function renderActions() {
    const notes = db().notifications;
    const unread = notes.filter(n => !n.read).length;
    actions.innerHTML = String(html`
      ${dropdown({ id: 'demo', cls: 'demo-pop', label: 'About demo mode', trigger: html`<span class="demo-tag mono">Demo mode</span>`, items: html`<p class="pop-text">${DEMO_COPY}</p>` })}
      ${dropdown({
        id: 'create', cls: 'create', label: 'Create',
        trigger: html`<span class="btn primary">${icon('plus', 15)}<span class="create-label">Create</span></span>`,
        items: [['lead', 'Add Lead', 'users'], ['company', 'Add Company', 'building'], ['outreach', 'New Outreach', 'send'], ['task', 'Create Task', 'tasks'], ['research', 'Research Prospect', 'spark']].map(([id, label, glyph]) => html`<button type="button" class="dd-item" data-shell="create" data-id="${id}">${icon(glyph, 15)}<span>${label}</span></button>`)
      })}
      ${dropdown({
        id: 'notifications', cls: 'notes', label: `Notifications, ${unread} unread`,
        trigger: html`<span class="btn ghost icon-only">${icon('bell', 17)}${unread ? html`<i class="dot"></i>` : ''}</span>`,
        items: html`<div class="notes-head"><b>Notifications</b><span class="mono">${unread} unread</span>${unread ? html`<button type="button" class="link" data-shell="read-all">Mark all as read</button>` : ''}</div>
          <div class="notes-list">${notes.length ? notes.map(n => html`<div class="note ${n.read ? '' : 'unread'}"><button type="button" class="note-open" data-shell="open-note" data-id="${n.id}"><span class="note-icon ${n.type}">${icon({ review: 'users', followup: 'clock', approval: 'edit', reply: 'mail', moved: 'pipeline', task: 'check' }[n.type] || 'bell', 14)}</span><span><b>${n.title}</b><small>${n.description}</small><time>${ago(n.timestamp)}</time></span></button><span class="note-actions">${n.read ? '' : html`<button type="button" class="btn ghost icon-only" data-shell="read" data-id="${n.id}" aria-label="Mark as read" title="Mark as read">${icon('check', 13)}</button>`}<button type="button" class="btn ghost icon-only" data-shell="remove-note" data-id="${n.id}" aria-label="Remove notification" title="Remove">${icon('x', 13)}</button></span></div>`) : emptyState({ iconName: 'bell', title: 'You’re all caught up', text: 'New demo activity will show here.', action: html`<a class="btn sm" href="/app" data-link>Go to Dashboard</a>` })}</div>`
      })}
      ${dropdown({
        id: 'help', cls: 'help', label: 'Help',
        trigger: html`<span class="btn ghost icon-only">${icon('help', 17)}</span>`,
        items: html`<button type="button" class="dd-item" data-shell="help" data-id="start">${icon('flag', 15)}<span>Getting started</span></button><button type="button" class="dd-item" data-shell="help" data-id="keys">${icon('list', 15)}<span>Keyboard shortcuts</span></button><button type="button" class="dd-item" data-shell="help" data-id="demo">${icon('info', 15)}<span>Demo information</span></button>`
      })}`);
  }

  function helpDialog(kind) {
    const views = {
      start: { title: 'Getting started', body: html`<ol class="steps-list">${[['/app/discover', 'Find or add leads', 'Run a simulated search, or add a lead yourself.'], ['/app/leads', 'Open a lead', 'Start with the highest simulated score.'], ['/app/research', 'Research the prospect', 'Generate a demo report from sample data.'], ['/app/outreach', 'Draft and review outreach', 'Edit, approve, then mark as sent in simulation.'], ['/app/tasks', 'Schedule a follow-up', 'Keep the conversation moving.'], ['/app/pipeline', 'Move the opportunity', 'Drag a card or use its stage menu.'], ['/app/analytics', 'Review analytics', 'Numbers update from your demo changes.']].map(([href, title, text]) => html`<li><a href="${href}" data-link><b>${title}</b><span>${text}</span></a></li>`)}</ol>` },
      keys: { title: 'Keyboard shortcuts', body: html`<dl class="keys">${[['/', 'Focus search'], ['↑ ↓ Enter', 'Move through search results and open one'], ['Esc', 'Close menus, search and dialogs'], ['c', 'Open the Create menu'], ['g then d', 'Go to Dashboard'], ['g then l', 'Go to Leads'], ['g then p', 'Go to Pipeline']].map(([k, v]) => html`<div><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`)}</dl><p class="muted">Shortcuts are off while you’re typing in a field.</p>` },
      demo: { title: 'Demo information', body: html`<p>${DEMO_COPY}</p><p class="muted">Your records are stored in this browser’s local storage.</p>` }
    };
    openDialog({ ...views[kind], footer: button('Close', { act: 'dialog-close', variant: 'primary' }) });
  }

  /* ── Search ── */
  function renderSearch() {
    const q = input.value.trim();
    searchIndex = -1;
    if (!q) return closeSearch();
    const groups = search(q);
    results.innerHTML = String(groups.length
      ? html`${groups.map(g => html`<div class="sr-group"><p>${g.label}<span>${g.total > g.items.length ? `${g.items.length} of ${g.total}` : g.total}</span></p>${g.items.map(i => html`<a href="${i.href}" data-link role="option" class="sr-item"><b>${i.title}</b><small>${i.sub}</small></a>`)}</div>`)}`
      : html`<p class="sr-empty">No results for “${q}”.</p>`);
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function closeSearch() { results.hidden = true; input.setAttribute('aria-expanded', 'false'); }
  listen(input, 'input', renderSearch);
  listen(input, 'focus', renderSearch);
  listen(input, 'keydown', e => {
    const items = [...results.querySelectorAll('.sr-item')];
    if (e.key === 'Escape') { e.preventDefault(); closeSearch(); input.blur(); return; }
    if (!items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      searchIndex = (searchIndex + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((a, i) => a.classList.toggle('active', i === searchIndex));
      items[searchIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); items[Math.max(0, searchIndex)].click(); }
  });
  listen(results, 'click', e => { if (e.target.closest('a')) { input.value = ''; closeSearch(); input.blur(); } });

  /* ── Menus ── */
  const closeMenus = except => root.querySelectorAll('details.dd[open]').forEach(d => { if (d !== except) d.open = false; });
  listen(document, 'click', e => {
    closeMenus(e.target.closest('details.dd'));
    if (!e.target.closest('.search')) closeSearch();
    if (e.target.closest('.dd-menu a')) closeMenus();
  });

  const drawer = open => {
    app.classList.toggle('drawer-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) sidebar.querySelector('.drawer-close')?.focus();
  };

  listen(root, 'click', e => {
    const target = e.target.closest('[data-shell]');
    if (!target) return;
    const { shell: act, id } = target.dataset;
    if (['workspace', 'reset', 'logout', 'create', 'help', 'open-note'].includes(act)) closeMenus();
    if (act === 'open-drawer') drawer(true);
    if (act === 'close-drawer') drawer(false);
    if (act === 'collapse') A.setUi({ sidebarCollapsed: !getState().ui.sidebarCollapsed });
    if (act === 'workspace' && id !== getState().activeId) { A.switchWorkspace(id); drawer(false); navigate('/app'); toast(`Switched to ${config().workspaceName}`); }
    if (act === 'reset') { drawer(false); resetDemo(navigate); }
    if (act === 'logout') confirmDialog({ title: 'Log out (demo)', message: 'There is no real session in this demo. You’ll return to the login screen, and your demo data stays in this browser.', confirmLabel: 'Log out' }).then(ok => ok && location.assign('/login'));
    if (act === 'create') quickCreate[id]();
    if (act === 'help') helpDialog(id);
    /* keep the notification panel open while managing items */
    if (act === 'read' || act === 'read-all' || act === 'remove-note') {
      e.stopPropagation();
      if (act === 'read') A.readNotification(id);
      if (act === 'read-all') A.readAllNotifications();
      if (act === 'remove-note') A.removeNotification(id);
      queueMicrotask(() => { const d = root.querySelector('[data-dd="notifications"]'); if (d) d.open = true; });
    }
    if (act === 'open-note') {
      const note = db().notifications.find(n => n.id === id);
      A.readNotification(id);
      if (note?.link) navigate(note.link);
    }
  });

  let chord = 0;
  listen(document, 'keydown', e => {
    if (e.key === 'Escape') {
      const open = root.querySelector('details.dd[open]');
      if (open) { open.open = false; open.querySelector('summary').focus(); }
      drawer(false);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === '/') { e.preventDefault(); input.focus(); }
    else if (e.key === 'c') { e.preventDefault(); closeMenus(); const d = root.querySelector('[data-dd="create"]'); d.open = true; d.querySelector('.dd-item').focus(); }
    else if (e.key === 'g') chord = Date.now();
    else if (Date.now() - chord < 1200) {
      const to = { d: '/app', l: '/app/leads', p: '/app/pipeline' }[e.key];
      if (to) { chord = 0; navigate(to); }
    }
  });

  let signature = '';
  return {
    main,
    routed(next) { here = next; signature = ''; drawer(false); closeSearch(); closeMenus(); renderSidebar(); renderActions(); },
    update(title, crumb) {
      const parent = here.split('/').length > 3 && !here.startsWith('/app/settings') ? title : null;
      const parentHref = here.split('/').slice(0, 3).join('/');
      crumbs.innerHTML = String(html`<span class="crumb-ws">Workspace</span><span aria-hidden="true">/</span>${parent && crumb ? html`<a href="${parentHref}" data-link>${parent}</a><span aria-hidden="true">/</span><b aria-current="page">${crumb}</b>` : html`<b aria-current="page">${title}</b>`}`);
      /* rebuild chrome only when something it shows has changed */
      const s = getState(), d = db();
      const next = JSON.stringify([s.activeId, s.user, s.ui.sidebarCollapsed, config().workspaceName, d.notifications.map(n => n.id + n.read), d.conversations.filter(c => c.unread).length, d.outreach.filter(o => o.status === 'review').length, here]);
      if (next !== signature) {
        const open = [...root.querySelectorAll('details.dd[open]')].map(x => x.dataset.dd).filter(id => !main.querySelector(`[data-dd="${id}"]`));
        signature = next; renderSidebar(); renderActions();
        open.forEach(id => { const x = root.querySelector(`[data-dd="${id}"]`); if (x) x.open = true; });
      }
    },
    destroy() { abort.abort(); document.body.style.overflow = ''; root.innerHTML = ''; }
  };
}
