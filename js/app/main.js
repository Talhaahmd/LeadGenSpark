/* Router and render loop for /onboarding and /app/*.
   A view is { title, render(ctx), enter?(ctx), entered?(ctx), on?, input?, change?, submit? }.
   Views re-render from the store after every change; focus, caret, open menus
   and scroll positions are carried across. */
import { load, getState, subscribe, takeProblem, saveHasFailed, reloadFromStorage, STORAGE_KEY } from './store.js';
import { updateUser, saveOnboarding } from './actions.js';
import { html, toast, emptyState, linkButton } from './ui.js';
import { mountCharts, resetCharts } from './charts.js';
import { createShell } from './shell.js';
import { onboarding } from './views/onboarding.js';
import dashboard from './views/dashboard.js';
import leads from './views/leads.js';
import leadDetail from './views/lead.js';
import { companies, companyDetail } from './views/companies.js';
import pipeline from './views/pipeline.js';
import research from './views/research.js';
import outreach from './views/outreach.js';
import inbox from './views/inbox.js';
import tasks from './views/tasks.js';
import analytics from './views/analytics.js';
import settings from './views/settings.js';
import discover from './views/discover.js';

const ROUTES = [
  [/^\/app$/, dashboard], [/^\/app\/discover$/, discover], [/^\/app\/leads$/, leads], [/^\/app\/leads\/([^/]+)$/, leadDetail],
  [/^\/app\/companies$/, companies], [/^\/app\/companies\/([^/]+)$/, companyDetail], [/^\/app\/pipeline$/, pipeline],
  [/^\/app\/research$/, research], [/^\/app\/outreach$/, outreach], [/^\/app\/inbox$/, inbox], [/^\/app\/tasks$/, tasks],
  [/^\/app\/analytics$/, analytics], [/^\/app\/settings(?:\/(profile|workspace|preferences|data|about))?$/, settings]
];

const missing = { title: 'Not found', render: () => emptyState({ iconName: 'search', title: 'Page not found', text: 'That screen doesn’t exist in this workspace.', action: linkButton('Go to Dashboard', '/app', { variant: 'primary' }) }) };

const root = document.getElementById('root');
let shell = null;
let current = null;
let stopOnboarding = null;
let queued = false;

const path = () => location.pathname.replace(/\/+$/, '') || '/';

export function navigate(href, { replace = false } = {}) {
  const url = new URL(href, location.origin);
  if (!/^\/(app|onboarding)(\/|$)/.test(url.pathname)) return location.assign(url.href);
  history[replace ? 'replaceState' : 'pushState'](null, '', url.pathname + url.search);
  route(true);
}

export function applyTheme() {
  document.documentElement.dataset.theme = getState().ui.theme;
}

function route(focus = false) {
  document.querySelectorAll('dialog').forEach(d => d.close());
  const here = path();
  applyTheme();
  if (here === '/onboarding') {
    shell?.destroy(); shell = null; current = null;
    document.title = 'Set up your workspace — LeadSpark';
    if (!stopOnboarding) stopOnboarding = onboarding(root, { navigate });
    return;
  }
  stopOnboarding?.(); stopOnboarding = null;
  if (!getState().onboarding.completed) return navigate('/onboarding', { replace: true });
  shell ||= createShell(root, { navigate });

  let view = missing, params = [];
  for (const [pattern, candidate] of ROUTES) {
    const match = here.match(pattern);
    if (match) { view = candidate; params = match.slice(1).map(v => v && decodeURIComponent(v)); break; }
  }
  const ctx = { params, query: new URLSearchParams(location.search), navigate, refresh: () => paint() };
  current = { view, ctx };
  view.enter?.(ctx);
  paint(true);
  window.scrollTo(0, 0);
  shell.routed(here);
  if (focus) shell.main.querySelector('h1')?.focus({ preventScroll: true });
  view.entered?.(ctx);
}

function paint(fresh = false) {
  if (!current || !shell) return;
  const main = shell.main;
  const active = !fresh && main.contains(document.activeElement) ? document.activeElement : null;
  const focusId = active?.id;
  const caret = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  const open = fresh ? [] : [...main.querySelectorAll('details[open]')].map(d => d.dataset.dd);
  const scrolls = fresh ? [] : [...main.querySelectorAll('[data-scroll]')].map(el => [el.dataset.scroll, el.scrollLeft, el.scrollTop]);

  resetCharts();
  let content;
  try { content = String(current.view.render(current.ctx)); }
  catch (error) {
    console.error(error);
    content = String(emptyState({ iconName: 'info', title: 'This screen couldn’t be shown', text: 'Something in the demo data is unexpected. Resetting demo data in Settings usually fixes it.', action: linkButton('Open Settings', '/app/settings/data', { variant: 'primary' }) }));
  }
  main.innerHTML = content;
  mountCharts(main);

  open.forEach(id => { const d = main.querySelector(`details[data-dd="${id}"]`); if (d) d.open = true; });
  scrolls.forEach(([key, left, top]) => { const el = main.querySelector(`[data-scroll="${key}"]`); if (el) { el.scrollLeft = left; el.scrollTop = top; } });
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) { el.focus({ preventScroll: true }); if (caret && caret[0] !== null) try { el.setSelectionRange(...caret); } catch { /* not a text field */ } }
  }
  const h1 = main.querySelector('h1');
  document.title = `${h1 ? h1.textContent : current.view.title} — LeadSpark`;
  shell.update(current.view.title, h1?.dataset.crumb);
}

/* ── Delegated events for page content ── */
const KINDS = { click: ['data-act', 'on'], input: ['data-input', 'input'], change: ['data-change', 'change'], submit: ['data-submit', 'submit'], keydown: ['data-keydown', 'keydown'] };
for (const [type, [attr, key]] of Object.entries(KINDS)) {
  root.addEventListener(type, event => {
    if (!current || !shell?.main.contains(event.target)) return;
    const target = event.target.closest(`[${attr}]`);
    if (!target || !shell.main.contains(target)) return;
    if (type === 'submit') event.preventDefault();
    if (type === 'click') {
      const menu = target.closest('.dd-menu');
      if (menu) menu.parentElement.open = false;
    }
    current.view[key]?.[target.getAttribute(attr)]?.(target, current.ctx, event);
  });
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-link]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.getAttribute('href'));
});
addEventListener('popstate', () => route(true));
addEventListener('app:navigate', e => navigate(e.detail));
addEventListener('storage', e => { if (e.key === STORAGE_KEY) reloadFromStorage(); });

subscribe(() => {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    applyTheme();
    paint();
    if (saveHasFailed()) toast('Changes couldn’t be saved in this browser. Storage may be full or blocked.', 'bad');
  });
});

load();
const problem = takeProblem();

/* Optional hand-off from the login and sign-up screens: name and email for the
   greeting, and whether to go straight to the dashboard (login). */
try {
  const handoff = JSON.parse(sessionStorage.getItem('leadspark.handoff') || 'null');
  sessionStorage.removeItem('leadspark.handoff');
  if (handoff) {
    const user = {};
    if (handoff.name) user.name = String(handoff.name).slice(0, 80);
    if (String(handoff.email || '').includes('@')) user.email = String(handoff.email).slice(0, 120);
    if (Object.keys(user).length) updateUser(user);
    if (handoff.enter && !getState().onboarding.completed) saveOnboarding({ completed: true, skipped: true, step: 1, draft: null });
  }
} catch { /* the hand-off is a convenience only */ }

route();
if (problem === 'corrupt') toast('Saved demo data was unreadable, so the original demo data was restored.', 'bad');
if (problem === 'unavailable') toast('Browser storage is blocked, so changes won’t persist after a refresh.', 'bad');
