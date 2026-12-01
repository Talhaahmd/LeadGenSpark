/* UI primitives. `html` escapes every interpolated value unless it is already
   markup produced by `html`, so names, notes and CSV imports can't inject. */
import { getState } from './store.js';

class Markup { constructor(s) { this.s = s; } toString() { return this.s; } }
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const out = v => v === null || v === undefined || v === false || v === true ? ''
  : Array.isArray(v) ? v.map(out).join('')
  : v instanceof Markup ? v.s
  : String(v).replace(/[&<>"']/g, c => ENTITIES[c]);
export const html = (strings, ...values) => new Markup(strings.reduce((acc, s, i) => acc + s + (i < values.length ? out(values[i]) : ''), ''));
export const trusted = s => new Markup(s);

/* Only http(s) links are made clickable. */
export const safeUrl = url => /^https?:\/\/[^\s]+$/i.test(String(url || '')) ? url : null;
export const extLink = url => safeUrl(url) ? html`<a class="link" href="${url}" target="_blank" rel="noopener noreferrer">${url.replace(/^https?:\/\//, '')}</a>` : html`<span>${url || '—'}</span>`;

/* ── Icons (24px, 1.6 stroke) ── */
const ICONS = {
  dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z', users: 'M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-6A3.5 3.5 0 0 0 3 18.500V20M9.500 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M21 20v-1.500a3.500 3.500 0 0 0-2.600-3.400M15.500 4.200a3.500 3.500 0 0 1 0 6.600',
  building: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3', pipeline: 'M4 4h4v16H4zM10 4h4v11h-4zM16 4h4v7h-4z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4', send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z', inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1.500 2.500h5L16 13h5',
  check: 'M5 12.500l4.500 4.500L19 7.500', tasks: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 1.500-2M4 12l1 1 1.500-2M4 18l1 1 1.500-2', chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M15.500 8.500l-2 5-5 2 2-5z', bookmark: 'M6 4h12v16l-6-4-6 4z', columns: 'M4 4h16v16H4zM9.300 4v16M14.700 4v16',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 12l2-1-1.500-3.500-2.100.600-1.500-1.500.600-2.100L13 3l-1 2-1-2-3.500 1.500.600 2.100-1.500 1.500-2.100-.600L3 11l2 1-2 1 1.500 3.500 2.100-.600 1.500 1.500-.600 2.100L11 21l1-2 1 2 3.500-1.500-.600-2.100 1.500-1.500 2.100.600L21 13z',
  plus: 'M12 5v14M5 12h14', bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', help: 'M9.500 9a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.010M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',
  menu: 'M4 7h16M4 12h16M4 17h16', x: 'M6 6l12 12M18 6 6 18', chevron: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', arrow: 'M4 12h15M13 6l6 6-6 6',
  more: 'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', upload: 'M12 16V5M7 9l5-5 5 5M5 20h14', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  spark: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16v4M17 18h4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2', calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  mail: 'M3 6h18v13H3zM3 7l9 7 9-7', note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5', flag: 'M5 21V4h12l-2 4 2 4H5', refresh: 'M20 11a8 8 0 0 0-14.500-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 4L20 15M20 20v-5h-5',
  archive: 'M3 5h18v4H3zM5 9v11h14V9M9 13h6', logout: 'M9 4H4v16h5M15 8l4 4-4 4M19 12H9', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0', panel: 'M4 4h16v16H4zM9 4v16',
  list: 'M4 6h16M4 12h16M4 18h16', table: 'M3 5h18v14H3zM3 10h18M9 5v14', external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', trend: 'M4 17l6-6 4 4 6-7M15 8h5v5', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v6M12 7h.010', dollar: 'M12 3v18M16.500 7.500C15.500 6 14 5.500 12 5.500c-2.500 0-4 1.200-4 3s1.500 2.600 4 3.200 4.500 1.400 4.500 3.500-2 3.300-4.500 3.300c-2.200 0-3.800-.700-4.800-2.200'
};
export const icon = (name, size = 16) => trusted(`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.info}"/></svg>`);

export const logo = () => html`<span class="mark" aria-hidden="true"><span class="shape"></span><svg viewBox="0 0 32 32"><circle class="eye" cx="12.2" cy="16" r="2.1"/><circle class="eye" cx="19.8" cy="16" r="2.1"/></svg></span>`;

/* ── Badges, avatar, buttons ── */
const hue = text => { let n = 0; for (const c of String(text)) n = (n * 31 + c.charCodeAt(0)) % 7; return n; };
export const initials = name => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
export const avatar = (name, { size = '', square = false, colour } = {}) => html`<span class="avatar ${size} ${square ? 'square' : ''} a${hue(name)}" ${colour ? trusted(`style="background:${/^#[0-9a-f]{6}$/i.test(colour) ? colour : '#4c5a6b'}"`) : ''} aria-hidden="true">${initials(name)}</span>`;
export const badge = (text, tone = 'neutral') => html`<span class="badge ${tone}">${text}</span>`;
export const stageBadge = (stage, label) => badge(label, { new: 'neutral', researching: 'info', qualified: 'info', contacted: 'warn', replied: 'accent', meeting: 'accent', proposal: 'accent', won: 'good', lost: 'bad' }[stage] || 'neutral');
export const priorityBadge = p => badge(p, { High: 'bad', Medium: 'warn', Low: 'neutral' }[p]);
export const outreachBadge = (status, label) => badge(label, { draft: 'neutral', review: 'warn', approved: 'info', sent: 'good' }[status]);
export const scoreBadge = score => html`<span class="score ${score >= 80 ? 'hi' : score >= 60 ? 'mid' : 'lo'}" title="Simulated ICP score"><i style="--p:${Math.max(0, Math.min(100, Number(score) || 0))}%"></i>${score}</span>`;
export const demoTag = (text = 'DEMO AI') => html`<span class="demo-tag mono">${text}</span>`;

export const button = (label, { act, variant = '', iconName, attrs = {}, type = 'button', small = false } = {}) => html`<button type="${type}" class="btn ${variant} ${small ? 'sm' : ''}" ${act ? html`data-act="${act}"` : ''} ${Object.entries(attrs).map(([k, v]) => v === false || v === undefined ? '' : html` ${trusted(k)}="${v}"`)}>${iconName ? icon(iconName, small ? 14 : 15) : ''}${label ? html`<span>${label}</span>` : ''}</button>`;
export const iconButton = (iconName, label, act, attrs = {}) => button('', { act, iconName, variant: 'ghost icon-only', attrs: { 'aria-label': label, title: label, ...attrs } });
export const linkButton = (label, href, { variant = '', iconName } = {}) => html`<a class="btn ${variant}" href="${href}" data-link>${iconName ? icon(iconName, 15) : ''}<span>${label}</span></a>`;

export const pageHead = (title, description, actions, tag) => html`<div class="page-head"><div><div class="title-row"><h1 tabindex="-1">${title}</h1>${tag}</div>${description ? html`<p>${description}</p>` : ''}</div>${actions ? html`<div class="head-actions">${actions}</div>` : ''}</div>`;
export const card = (title, body, { actions, tag, cls = '', flush = false } = {}) => html`<section class="card ${cls}">${title ? html`<header class="card-head"><h2>${title}</h2>${tag}<span class="spacer"></span>${actions}</header>` : ''}<div class="card-body ${flush ? 'flush' : ''}">${body}</div></section>`;
export const stats = items => html`<div class="stat-row">${items.map(s => html`<${trusted(s.act || s.href ? (s.href ? 'a' : 'button') : 'div')} class="stat ${s.active ? 'on' : ''}" ${s.href ? html`href="${s.href}" data-link` : ''} ${s.act ? html`type="button" data-act="${s.act}" data-id="${s.id}"` : ''}><span class="stat-label">${s.label}</span><strong>${s.value}</strong>${s.sub ? html`<small class="${s.subTone || ''}">${s.sub}</small>` : ''}</${trusted(s.act || s.href ? (s.href ? 'a' : 'button') : 'div')}>`)}</div>`;
export const emptyState = ({ iconName = 'search', title, text, action }) => html`<div class="empty"><span class="empty-icon">${icon(iconName, 22)}</span><h3>${title}</h3><p>${text}</p>${action}</div>`;
export const tabs = (items, active, act, label = 'Views') => html`<div class="tabs" role="tablist" aria-label="${label}">${items.map(t => html`<button type="button" role="tab" id="tab-${act}-${t.id}" aria-selected="${t.id === active}" class="${t.id === active ? 'on' : ''}" data-act="${act}" data-id="${t.id}">${t.label}${t.count !== undefined ? html`<em>${t.count}</em>` : ''}</button>`)}</div>`;
export const skeleton = (rows = 4) => html`<div class="skeleton" aria-hidden="true">${Array.from({ length: rows }, (_, i) => html`<i style="width:${90 - (i % 3) * 18}%"></i>`)}</div>`;
export const dl = rows => html`<dl class="facts">${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v === '' || v === undefined || v === null ? '—' : v}</dd></div>`)}</dl>`;

export const options = (list, selected, placeholder) => html`${placeholder !== undefined ? html`<option value="">${placeholder}</option>` : ''}${list.map(item => {
  const [value, label] = Array.isArray(item) ? item : [item, item];
  return html`<option value="${value}" ${String(value) === String(selected) ? trusted('selected') : ''}>${label}</option>`;
})}`;
export const select = (name, list, selected, { placeholder, label, id, cls = '', attrs = '' } = {}) => html`<select class="select ${cls}" name="${name}" id="${id || name}" ${label ? html`aria-label="${label}"` : ''} ${attrs}>${options(list, selected, placeholder)}</select>`;

export function formField({ name, label, value = '', type = 'text', required = false, placeholder = '', list, wide = false, rows, choices, emptyChoice, attrs = {} }) {
  const id = `ff-${name}`;
  const extra = Object.entries(attrs).map(([k, v]) => html` ${trusted(k)}="${v}"`);
  const control = choices ? html`<select class="select" id="${id}" name="${name}" ${required ? trusted('required') : ''} ${extra}>${options(choices, value, emptyChoice)}</select>`
    : rows ? html`<textarea class="input" id="${id}" name="${name}" rows="${rows}" placeholder="${placeholder}" ${required ? trusted('required') : ''} ${extra}>${value}</textarea>`
    : html`<input class="input" id="${id}" name="${name}" type="${type}" value="${value}" placeholder="${placeholder}" ${required ? trusted('required') : ''} ${list ? html`list="${id}-list"` : ''} ${extra}>${list ? html`<datalist id="${id}-list">${list.map(v => html`<option value="${v}"></option>`)}</datalist>` : ''}`;
  return html`<div class="ff ${wide ? 'wide' : ''}"><label for="${id}">${label}${required ? html`<b aria-hidden="true"> *</b>` : ''}</label>${control}<p class="ff-error" id="${id}-error" aria-live="polite"></p></div>`;
}

/* Chips used for single or multiple choice. */
export const chips = (name, list, selected, { multi = true, label } = {}) => html`<fieldset class="chips" data-chips="${name}">${label ? html`<legend>${label}</legend>` : ''}<div>${list.map(item => {
  const [value, text] = Array.isArray(item) ? item : [item, item];
  const on = multi ? (selected || []).includes(value) : selected === value;
  return html`<label class="chip"><input type="${multi ? 'checkbox' : 'radio'}" name="${name}" value="${value}" ${on ? trusted('checked') : ''}><span>${text}</span></label>`;
})}</div></fieldset>`;

/* Reads a form; checkbox groups named in `multi` become arrays. */
export function readForm(form, multi = []) {
  const data = new FormData(form);
  const result = {};
  for (const key of new Set(data.keys())) result[key] = multi.includes(key) ? data.getAll(key) : String(data.get(key)).trim();
  for (const key of multi) result[key] ||= [];
  return result;
}

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;
export function validateForm(form, custom = {}) {
  let first = null;
  for (const el of form.querySelectorAll('.ff .input, .ff .select')) {
    const value = el.value.trim();
    const label = el.closest('.ff').querySelector('label').textContent.replace(/\s*\*$/, '');
    let message = '';
    if (el.required && !value) message = `${label} is required.`;
    else if (value && el.type === 'email' && !EMAIL.test(value)) message = 'Enter a valid email address.';
    else if (value && el.type === 'url' && !safeUrl(value)) message = 'Start with http:// or https://';
    else if (value && el.type === 'number' && (!Number.isFinite(Number(value)) || Number(value) < 0)) message = 'Enter a number of 0 or more.';
    else if (custom[el.name]) message = custom[el.name](value) || '';
    el.setAttribute('aria-invalid', String(Boolean(message)));
    if (message) el.setAttribute('aria-describedby', `${el.id}-error`);
    const slot = el.closest('.ff').querySelector('.ff-error');
    slot.textContent = message;
    if (message && !first) first = el;
  }
  first?.focus();
  return !first;
}

/* ── Toasts ── */
export function toast(message, tone = 'good') {
  let host = document.getElementById('toasts');
  if (!host) { host = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toasts' })); host.setAttribute('role', 'status'); }
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.innerHTML = String(html`${icon(tone === 'bad' ? 'info' : 'check', 15)}<span>${message}</span>`);
  host.append(el);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => el.remove(), 3800);
}

export async function copyText(text, done = 'Copied to clipboard') {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    document.body.append(area); area.select();
    const ok = document.execCommand?.('copy');
    area.remove();
    toast(ok ? done : 'Copy isn’t available in this browser', ok ? 'good' : 'bad');
  }
}

export function downloadFile(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ── Modals and drawers (native <dialog>: focus trap and Escape built in) ── */
export function openDialog({ title, subtitle, body, footer, size = '', drawer = false, on = {}, onClose, render }) {
  const dialog = document.createElement('dialog');
  dialog.className = drawer ? 'drawer' : `modal ${size}`;
  dialog.setAttribute('aria-label', title);
  const api = {
    el: dialog,
    close: () => dialog.close(),
    $: sel => dialog.querySelector(sel),
    paint() {
      const view = render ? render() : { title, subtitle, body, footer };
      const scroll = dialog.querySelector('.dialog-body')?.scrollTop || 0;
      dialog.innerHTML = String(html`<div class="dialog-frame"><header class="dialog-head"><div><h2>${view.title}</h2>${view.subtitle ? html`<p>${view.subtitle}</p>` : ''}</div>${iconButton('x', 'Close', 'dialog-close')}</header><div class="dialog-body">${view.body}</div>${view.footer ? html`<footer class="dialog-foot">${view.footer}</footer>` : ''}</div>`);
      dialog.querySelector('.dialog-body').scrollTop = scroll;
    }
  };
  const run = (kind, event) => {
    const attr = { click: 'data-act', input: 'data-input', change: 'data-change', submit: 'data-submit' }[kind];
    const target = event.target.closest(`[${attr}]`);
    if (!target) return;
    if (kind === 'submit') event.preventDefault();
    const name = target.getAttribute(attr);
    if (name === 'dialog-close') return api.close();
    on[name]?.(target, api, event);
  };
  for (const kind of ['click', 'input', 'change', 'submit']) dialog.addEventListener(kind, e => { e.stopPropagation(); run(kind, e); });
  /* clicking the dimmed backdrop closes drawers only, so form input isn't lost by accident */
  dialog.addEventListener('mousedown', e => { if (drawer && e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.remove(); onClose?.(); });
  dialog.addEventListener('click', e => { if (e.target.closest('a[data-link]')) { api.close(); window.dispatchEvent(new CustomEvent('app:navigate', { detail: e.target.closest('a').getAttribute('href') })); e.preventDefault(); } });
  api.paint();
  document.body.append(dialog);
  dialog.showModal();
  dialog.dataset.theme = getState().ui.theme;
  (dialog.querySelector('[autofocus]') || dialog.querySelector('.dialog-body input:not([type=hidden]), .dialog-body textarea, .dialog-body select') || dialog.querySelector('.dialog-foot .btn:last-child'))?.focus();
  return api;
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    let answer = false;
    openDialog({
      title, size: 'small',
      body: html`<p class="confirm-text">${message}</p>`,
      footer: html`${button('Cancel', { act: 'dialog-close' })}${button(confirmLabel, { act: 'yes', variant: danger ? 'danger' : 'primary', attrs: { autofocus: 'autofocus' } })}`,
      on: { yes: (_, d) => { answer = true; d.close(); } },
      onClose: () => resolve(answer)
    });
  });
}

/* A <details> based dropdown: keyboard accessible without extra scripting. */
export const dropdown = ({ id, trigger, items, align = 'right', cls = '', label }) => html`<details class="dd ${cls}" data-dd="${id}"><summary aria-label="${label || ''}">${trigger}</summary><div class="dd-menu ${align}">${items}</div></details>`;
export const menuItem = (label, act, { iconName, id, tone = '', href } = {}) => href
  ? html`<a class="dd-item ${tone}" href="${href}" data-link>${iconName ? icon(iconName, 15) : ''}<span>${label}</span></a>`
  : html`<button type="button" class="dd-item ${tone}" data-act="${act}" ${id !== undefined ? html`data-id="${id}"` : ''}>${iconName ? icon(iconName, 15) : ''}<span>${label}</span></button>`;

export function paginate(list, page, size) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { items: list.slice((current - 1) * size, current * size), page: current, pages, total: list.length, from: list.length ? (current - 1) * size + 1 : 0, to: Math.min(current * size, list.length) };
}
export const pager = (p, act) => html`<div class="pager"><span>${p.from}–${p.to} of ${p.total}</span><div>${button('Previous', { act, small: true, attrs: { 'data-id': p.page - 1, disabled: p.page <= 1 ? 'disabled' : undefined } })}<span class="mono">${p.page} / ${p.pages}</span>${button('Next', { act, small: true, attrs: { 'data-id': p.page + 1, disabled: p.page >= p.pages ? 'disabled' : undefined } })}</div></div>`;

export const timeline = (entries, empty = 'No activity yet.') => entries.length ? html`<ol class="timeline">${entries.map(e => html`<li><span class="tl-dot ${e.type || ''}">${icon({ lead: 'user', research: 'spark', stage: 'pipeline', outreach: 'edit', sent: 'send', reply: 'mail', task: 'check', note: 'note', company: 'building', opportunity: 'dollar' }[e.type] || 'clock', 12)}</span><div><p>${e.text}</p><time>${e.time}</time></div></li>`)}</ol>` : html`<p class="muted">${empty}</p>`;
