/* Markup builders shared by the auth views. Only static strings are
   interpolated here; anything a person types is set through DOM properties. */

const EYE = '<svg class="eye-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' +
  '<svg class="eye-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20L20 4"/></svg>';

const GOOGLE_ICON = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">' +
  '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
  '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
  '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
  '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

export const header = (title, subtitle) => `
  <header class="view-head">
    <h1 tabindex="-1">${title}</h1>
    <p>${subtitle}</p>
  </header>`;

export function field({ name, label, type = 'text', placeholder, autocomplete, extra = '', after = '', describedBy = '', attrs = '' }) {
  const isPassword = type === 'password';
  return `
  <div class="field${isPassword ? ' has-toggle' : ''}" data-field="${name}">
    <label for="f-${name}">${label}</label>
    <div class="control">
      <input id="f-${name}" name="${name}" type="${type}" placeholder="${placeholder}" autocomplete="${autocomplete}"
        required aria-describedby="e-${name}${describedBy ? ' ' + describedBy : ''}" ${attrs}>
      ${isPassword ? `<button type="button" class="toggle" aria-controls="f-${name}" aria-pressed="false" aria-label="Show ${label.toLowerCase()}">${EYE}</button>` : ''}
    </div>
    <p class="field-error" id="e-${name}" aria-live="polite"></p>
    ${extra}${after}
  </div>`;
}

export const emailField = () => field({
  name: 'email', label: 'Email address', type: 'email', placeholder: 'you@company.com',
  autocomplete: 'email', attrs: 'inputmode="email" autocapitalize="none" spellcheck="false"'
});

export const strengthMeter = rules => `
  <p class="hint" id="pw-hint">At least 8 characters, with a letter and a number.</p>
  <div class="strength" hidden>
    <div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <p class="mono strength-label" aria-live="polite"></p>
    <ul class="rules mono">${rules.map(r => `<li data-rule="${r.id}">${r.label}<span class="sr">: not met</span></li>`).join('')}</ul>
  </div>`;

export const submitButton = (label, busyLabel) => `
  <button type="submit" class="button primary" data-busy-label="${busyLabel}">
    <span class="spinner" aria-hidden="true"></span><span class="label">${label}</span>
  </button>`;

export const googleBlock = dividerText => `
  <button type="button" class="button google" data-busy-label="Connecting…">
    <span class="spinner" aria-hidden="true"></span>${GOOGLE_ICON}<span class="label">Continue with Google</span>
  </button>
  <div class="notice-region google-region" role="status"></div>
  <div class="divider mono"><span>${dividerText}</span></div>`;

export const formNotices = () => `
  <div class="notice-region form-status" role="status"></div>
  <div class="notice-region form-alert" role="alert"></div>`;

export const switchLine = (text, href, label) => `
  <p class="switch">${text} <a class="link" href="${href}" data-link>${label}</a></p>`;

export function showNotice(region, { title, message }, tone = 'info') {
  const box = document.createElement('div');
  box.className = `notice ${tone}`;
  if (title) box.append(Object.assign(document.createElement('strong'), { textContent: title }));
  box.append(Object.assign(document.createElement('span'), { textContent: message }));
  region.replaceChildren(box);
}

export function setBusy(button, busy) {
  const label = button.querySelector('.label');
  if (busy) {
    button.dataset.idleLabel = label.textContent;
    label.textContent = button.dataset.busyLabel;
  } else if (button.dataset.idleLabel) {
    label.textContent = button.dataset.idleLabel;
  }
  button.classList.toggle('busy', busy);
  button.setAttribute('aria-busy', String(busy));
  button.disabled = busy;
}

export function bindPasswordToggles(root) {
  root.querySelectorAll('.toggle').forEach(button => button.addEventListener('click', () => {
    const input = root.querySelector('#' + button.getAttribute('aria-controls'));
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', button.getAttribute('aria-label').replace(show ? 'Show' : 'Hide', show ? 'Hide' : 'Show'));
  }));
}
