/* Form behaviour: when errors appear, submit locking, Google button,
   and the optional "disabled until valid" gate used by sign up. */
import { bindPasswordToggles, setBusy, showNotice } from './components.js';

/* Keeps the loading state from flickering when a response is instant. */
const MIN_BUSY_MS = 350;
const settle = promise => Promise.all([promise, new Promise(r => setTimeout(r, MIN_BUSY_MS))]).then(([result]) => result);

/* Entering the sample-data portal is not a sign-in: only a name and email (never
   a password) are passed along, to personalise the greeting. */
function handOff(href, { name = '', email = '' }) {
  try { sessionStorage.setItem('leadspark.handoff', JSON.stringify({ name: name.trim(), email: email.trim(), enter: href === '/app' })); }
  catch { /* optional */ }
}

function demoLink({ href, label }, payload) {
  const link = Object.assign(document.createElement('a'), { className: 'link demo-link', href, textContent: label });
  link.addEventListener('click', () => handOff(href, payload));
  return link;
}

export function setupForm(root, { validators, submit, google, onSuccess, gate: wantsGate = false, onInput, demo, enter }) {
  /* with open demo access nothing is required, so nothing is gated or flagged */
  const gate = wantsGate && !enter;
  const form = root.querySelector('form');
  const submitBtn = form.querySelector('[type="submit"]');
  const googleBtn = root.querySelector('.google');
  const status = form.querySelector('.form-status');
  const alert = form.querySelector('.form-alert');
  const gateHint = form.querySelector('.gate-hint');
  const names = Object.keys(validators);
  const shown = new Set();
  const dirty = new Set();
  let busy = false;

  const input = name => form.elements[name];
  const values = () => Object.fromEntries(names.map(n => [n, input(n).type === 'checkbox' ? input(n).checked : input(n).value]));
  const errorFor = (name, v = values()) => validators[name](v[name], v);
  const isValid = () => { const v = values(); return names.every(n => !errorFor(n, v)); };

  function paint(name) {
    const message = shown.has(name) ? errorFor(name) : '';
    const el = input(name);
    const out = form.querySelector(`#e-${name}`);
    if (out.textContent !== message) out.textContent = message;
    el.setAttribute('aria-invalid', String(Boolean(message)));
    el.closest('.field').classList.toggle('invalid', Boolean(message));
  }

  function refreshGate() {
    if (!gate || busy) return;
    const ready = isValid();
    submitBtn.disabled = !ready;
    if (gateHint) gateHint.hidden = ready;
  }

  function clearNotices() {
    status.replaceChildren();
    alert.replaceChildren();
    form.classList.remove('failed');
  }

  function revealErrors() {
    names.forEach(n => { shown.add(n); paint(n); });
    const first = names.find(n => errorFor(n));
    if (first) input(first).focus();
    return !first;
  }

  function onEdit(event) {
    const name = event.target.name;
    if (!names.includes(name)) return;
    dirty.add(name);
    clearNotices();
    if (event.target.type === 'checkbox' && !enter) shown.add(name);
    paint(name);
    /* confirm depends on password, so repaint it too */
    if (name === 'password' && shown.has('confirm')) paint('confirm');
    onInput?.(values(), name);
    refreshGate();
  }
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  form.addEventListener('focusout', event => {
    const name = event.target.name;
    /* don't scold someone for tabbing past an untouched field */
    if (enter || !names.includes(name) || !dirty.has(name) || event.target.type === 'checkbox') return;
    shown.add(name);
    paint(name);
  });

  /* A disabled submit button also blocks Enter, so explain what is missing instead. */
  if (gate) form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT' || isValid()) return;
    event.preventDefault();
    revealErrors();
  });

  function lock(state, active) {
    busy = state;
    setBusy(active, state);
    const other = active === submitBtn ? googleBtn : submitBtn;
    if (other) other.disabled = state;
    names.forEach(n => {
      const el = input(n);
      el.type === 'checkbox' ? (el.disabled = state) : (el.readOnly = state);
    });
    form.setAttribute('aria-busy', String(state));
    if (!state) refreshGate();
  }

  async function perform(button, action, region) {
    if (busy) return;
    const payload = values();
    clearNotices();
    root.querySelector('.google-region')?.replaceChildren();
    lock(true, button);
    let result;
    try { result = await settle(action(payload)); }
    catch { result = { status: 'error', message: 'Something went wrong. Please try again.' }; }
    if (!form.isConnected) return; /* the person moved to another page meanwhile */
    if (result.status === 'redirect') return; /* provider is navigating away */
    lock(false, button);
    if (result.status === 'success' || result.status === 'confirm_email') return onSuccess(result, payload);
    if (result.status === 'error') {
      form.classList.toggle('failed', button === submitBtn);
      showNotice(region ?? alert, result, 'error');
    } else {
      const target = region ?? status;
      showNotice(target, result, 'info');
      if (demo) target.firstElementChild.append(demoLink(demo, payload));
    }
  }

  function enterDemo(button) {
    if (busy) return;
    const payload = values();
    lock(true, button);
    setTimeout(() => {
      if (!form.isConnected) return;
      handOff(enter.href, payload);
      location.assign(enter.href);
    }, MIN_BUSY_MS);
    /* unlock if the browser's Back button restores this page from cache */
    addEventListener('pageshow', e => { if (e.persisted && busy) lock(false, button); }, { once: true });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (enter) return enterDemo(submitBtn);
    if (busy || !revealErrors()) return;
    perform(submitBtn, submit);
  });
  googleBtn?.addEventListener('click', () => enter ? enterDemo(googleBtn) : perform(googleBtn, google, root.querySelector('.google-region')));

  if (enter) {
    form.querySelectorAll('[required]').forEach(el => el.removeAttribute('required'));
    submitBtn.removeAttribute('aria-describedby');
    const note = gateHint || submitBtn.insertAdjacentElement('afterend', Object.assign(document.createElement('p'), { className: 'gate-hint' }));
    note.id = 'demo-note';
    note.textContent = 'Demo access: no account needed. Any details work, and nothing is checked or sent.';
    submitBtn.setAttribute('aria-describedby', 'demo-note');
  }

  bindPasswordToggles(form);
  refreshGate();
  /* pick up values restored or autofilled after render */
  requestAnimationFrame(refreshGate);
}
