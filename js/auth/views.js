/* One function per route. Each renders into `root` and wires its own form. */
import * as ui from './components.js';
import * as rules from './validation.js';
import { setupForm } from './form.js';
import { authProvider, DEMO_ACCESS } from './config.js';

/* never active once a real provider is connected */
const openAccess = href => DEMO_ACCESS && !authProvider ? { href } : null;

/* Name and email survive moving between auth pages. Kept in memory only;
   passwords are never carried over or stored anywhere. */
const draft = { name: '', email: '' };

function keepDraft(root) {
  for (const key of Object.keys(draft)) {
    const el = root.querySelector(`input[name="${key}"]`);
    if (!el) continue;
    el.value = draft[key];
    el.addEventListener('input', () => { draft[key] = el.value; });
  }
}

export function login(root, { auth, signedIn }) {
  root.innerHTML = `
    ${ui.header('Welcome back', 'Pick up where you left off.')}
    ${ui.googleBlock('Or continue with email')}
    <form novalidate method="post">
      ${ui.emailField()}
      ${ui.field({
        name: 'password', label: 'Password', type: 'password', placeholder: 'Enter your password', autocomplete: 'current-password',
        after: '<a class="link forgot" href="/forgot-password" data-link>Forgot password?</a>'
      })}
      ${ui.formNotices()}
      ${ui.submitButton('Log In', 'Logging in…')}
    </form>
    ${ui.switchLine('Don’t have an account?', '/signup', 'Sign up')}`;
  keepDraft(root);
  setupForm(root, {
    validators: { email: rules.validateEmail, password: rules.validateCurrentPassword },
    submit: v => auth.signIn(v),
    google: () => auth.signInWithGoogle(),
    onSuccess: signedIn,
    enter: openAccess('/app'),
    demo: { href: '/app', label: 'Explore the demo workspace →' }
  });
}

export function signup(root, { auth, signedIn, showState }) {
  root.innerHTML = `
    ${ui.header('Create your account', 'Your next customer starts here.')}
    ${ui.googleBlock('Or sign up with email')}
    <form novalidate method="post">
      ${ui.field({ name: 'name', label: 'Full name', placeholder: 'Your name', autocomplete: 'name' })}
      ${ui.emailField()}
      ${ui.field({
        name: 'password', label: 'Password', type: 'password', placeholder: 'Create a password', autocomplete: 'new-password',
        describedBy: 'pw-hint', extra: ui.strengthMeter(rules.passwordRules)
      })}
      ${ui.field({ name: 'confirm', label: 'Confirm password', type: 'password', placeholder: 'Re-enter your password', autocomplete: 'new-password' })}
      <div class="field terms" data-field="terms">
        <div class="check">
          <input type="checkbox" id="f-terms" name="terms" required aria-describedby="e-terms">
          <label for="f-terms">I agree to the
            <a class="link" href="/terms" target="_blank" rel="noopener">Terms of Service<span class="sr"> (opens in a new tab)</span></a> and
            <a class="link" href="/privacy" target="_blank" rel="noopener">Privacy Policy<span class="sr"> (opens in a new tab)</span></a>.</label>
        </div>
        <p class="field-error" id="e-terms" aria-live="polite"></p>
      </div>
      ${ui.formNotices()}
      ${ui.submitButton('Create Account', 'Creating account…')}
      <p class="gate-hint" id="gate-hint">Complete every field and accept the terms to continue.</p>
    </form>
    ${ui.switchLine('Already have an account?', '/login', 'Log in')}`;
  root.querySelector('[type="submit"]').setAttribute('aria-describedby', 'gate-hint');
  keepDraft(root);

  const meter = root.querySelector('.strength');
  const hint = root.querySelector('#pw-hint');
  function paintStrength(password) {
    const { score, label } = rules.passwordStrength(password);
    meter.hidden = !password;
    hint.classList.toggle('sr', Boolean(password));
    meter.dataset.score = score;
    const out = meter.querySelector('.strength-label');
    const text = label && `Strength: ${label}`;
    if (out.textContent !== text) out.textContent = text;
    for (const rule of rules.passwordRules) {
      const li = meter.querySelector(`[data-rule="${rule.id}"]`);
      const met = rule.test(password);
      li.classList.toggle('met', met);
      li.querySelector('.sr').textContent = met ? ': met' : ': not met';
    }
  }

  setupForm(root, {
    gate: true,
    enter: openAccess('/onboarding'),
    demo: { href: '/onboarding', label: 'Continue to demo setup →' },
    validators: {
      name: rules.validateName,
      email: rules.validateEmail,
      password: rules.validateNewPassword,
      confirm: (value, all) => rules.validateConfirm(value, all.password),
      terms: rules.validateTerms
    },
    onInput: v => paintStrength(v.password),
    submit: v => auth.signUp(v),
    google: () => auth.signInWithGoogle(),
    onSuccess: result => result.status === 'confirm_email'
      ? showState({
        title: 'Check your inbox',
        text: 'Follow the instructions in the email we sent to confirm your address.',
        action: { href: '/login', label: 'Back to Login' }
      })
      : signedIn(result)
  });
}

export function forgotPassword(root, { auth, showState }) {
  root.innerHTML = `
    ${ui.header('Forgot your password?', 'Don’t worry. It happens. Enter your email and we’ll help you get back into your account.')}
    <form novalidate method="post">
      ${ui.emailField()}
      ${ui.formNotices()}
      ${ui.submitButton('Send Reset Link', 'Sending…')}
    </form>
    <p class="switch"><a class="link back" href="/login" data-link><span aria-hidden="true">←</span> Back to Login</a></p>`;
  keepDraft(root);
  setupForm(root, {
    validators: { email: rules.validateEmail },
    submit: v => auth.requestPasswordReset(v),
    /* only reached when a connected backend accepts the request */
    onSuccess: () => showState({
      title: 'Check your inbox',
      text: 'If an account exists for this email, you’ll receive instructions to reset your password.',
      action: { href: '/login', label: 'Back to Login' }
    })
  });
}

/* Full-panel state: reset accepted, email confirmation, signed in. */
export function state(root, { title, text, action }) {
  root.innerHTML = `
    <div class="state">
      <span class="state-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      ${ui.header(title, text)}
      <a class="button primary" href="${action.href}" ${action.external ? '' : 'data-link'}><span class="label">${action.label}</span></a>
    </div>`;
}

/* Clearly-marked stand-ins until real legal documents exist. */
const legal = name => root => {
  root.innerHTML = `
    <div class="legal">
      <p class="mono placeholder-tag">Placeholder · not yet published</p>
      ${ui.header(name, `LeadSpark’s ${name} hasn’t been published yet.`)}
      <div class="legal-slot"><p class="mono">Final document goes here</p>
        <p>This page is not a legal agreement. Replace it with reviewed text before accepting real sign-ups.</p></div>
      <a class="button secondary" href="/signup" data-link><span class="label">Back to Sign up</span></a>
    </div>`;
};

export const terms = legal('Terms of Service');
export const privacy = legal('Privacy Policy');

export function notFound(root) {
  root.innerHTML = `
    <div class="state">
      ${ui.header('Page not found', 'That page doesn’t exist.')}
      <a class="button primary" href="/login" data-link><span class="label">Go to Login</span></a>
    </div>`;
}
