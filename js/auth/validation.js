/* Pure form validators. Each returns an error message, or '' when valid.
   These are for usability only; a backend must enforce its own rules. */

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

export const validateName = value => value.trim() ? '' : 'Enter your full name.';

export function validateEmail(value) {
  const email = value.trim();
  if (!email) return 'Enter your email address.';
  return EMAIL.test(email) ? '' : 'Enter a valid email, like you@company.com.';
}

/* Login only checks presence: older passwords may not match today's rules. */
export const validateCurrentPassword = value => value ? '' : 'Enter your password.';

export const passwordRules = [
  { id: 'length', label: '8+ characters', test: v => v.length >= 8 },
  { id: 'letter', label: 'A letter', test: v => /\p{L}/u.test(v) },
  { id: 'number', label: 'A number', test: v => /\d/.test(v) }
];

export function validateNewPassword(value) {
  if (!value) return 'Create a password.';
  return passwordRules.every(r => r.test(value)) ? '' : 'Use at least 8 characters, with a letter and a number.';
}

export function validateConfirm(value, password) {
  if (!value) return 'Re-enter your password.';
  return value === password ? '' : 'Passwords don’t match.';
}

export const validateTerms = checked => checked ? '' : 'Accept the terms to continue.';

/* 0 empty · 1 Weak · 2 Fair · 3 Good (meets rules) · 4 Strong */
export function passwordStrength(value) {
  if (!value) return { score: 0, label: '' };
  const met = passwordRules.filter(r => r.test(value)).length;
  let score = met < 2 ? 1 : met === 2 ? 2 : 3;
  const varied = /[^\p{L}\d]/u.test(value) || (/\p{Ll}/u.test(value) && /\p{Lu}/u.test(value));
  if (score === 3 && value.length >= 12 && varied) score = 4;
  return { score, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][score] };
}
