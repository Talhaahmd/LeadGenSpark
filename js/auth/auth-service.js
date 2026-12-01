/* Auth service: the only thing the UI talks to. It never touches the DOM and
   never stores credentials or sessions; a real provider owns both.

   Provider contract (all methods async; throw `{ code }` on failure):
     signIn({ email, password })        -> { session }
     signUp({ name, email, password })  -> { session } | { needsEmailConfirmation: true }
     requestPasswordReset({ email })    -> anything (resolving means "accepted")
     signInWithGoogle()                 -> { session } | { redirected: true }
     getSession()                       -> session | null            (optional)

   Codes understood: INVALID_CREDENTIALS, EMAIL_IN_USE, EMAIL_NOT_CONFIRMED,
   WEAK_PASSWORD, RATE_LIMITED, NETWORK, CANCELLED, USER_NOT_FOUND.
   Raw backend messages are never shown to people. */

const NOT_CONFIGURED = {
  signIn: {
    title: 'Sign-in isn’t connected yet',
    message: 'This is a preview with no authentication service, so you haven’t been signed in. Your details weren’t sent or saved.'
  },
  signUp: {
    title: 'Account creation isn’t connected yet',
    message: 'This is a preview with no authentication service, so no account was created. Your details weren’t sent or saved.'
  },
  requestPasswordReset: {
    title: 'Password reset isn’t connected yet',
    message: 'This is a preview with no authentication service, so no email was sent.'
  },
  signInWithGoogle: { message: 'Google sign-in will be available soon.' }
};

const ERRORS = {
  INVALID_CREDENTIALS: 'That email and password don’t match. Check them and try again.',
  EMAIL_IN_USE: 'We couldn’t create an account with those details. Try logging in or resetting your password.',
  EMAIL_NOT_CONFIRMED: 'Confirm your email address first, then log in.',
  WEAK_PASSWORD: 'Choose a stronger password and try again.',
  RATE_LIMITED: 'Too many attempts. Wait a few minutes, then try again.',
  NETWORK: 'We couldn’t reach the server. Check your connection and try again.',
  CANCELLED: 'Sign-in was cancelled.',
  UNKNOWN: 'Something went wrong on our side. Please try again.'
};

const failure = code => {
  const known = Object.hasOwn(ERRORS, code) ? code : 'UNKNOWN';
  return { status: 'error', code: known, message: ERRORS[known] };
};

export function createAuthService(provider = null) {
  const supports = method => typeof provider?.[method] === 'function';

  async function run(method, payload, interpret) {
    if (!supports(method)) return { status: 'not_configured', ...NOT_CONFIGURED[method] };
    try {
      return interpret(await provider[method](payload));
    } catch (error) {
      /* never reveal whether an address is registered */
      if (method === 'requestPasswordReset' && error?.code === 'USER_NOT_FOUND') return { status: 'success' };
      const code = error?.code === 'USER_NOT_FOUND' ? 'INVALID_CREDENTIALS'
        : error instanceof TypeError ? 'NETWORK'
        : error?.code;
      return failure(code);
    }
  }

  /* Success needs proof. An empty or unexpected response is treated as a failure. */
  const needsSession = result => result?.session ? { status: 'success', session: result.session } : failure('UNKNOWN');

  return {
    signIn: ({ email, password }) => run('signIn', { email: email.trim(), password }, needsSession),
    signUp: ({ name, email, password }) =>
      run('signUp', { name: name.trim(), email: email.trim(), password }, result =>
        result?.needsEmailConfirmation ? { status: 'confirm_email' } : needsSession(result)),
    requestPasswordReset: ({ email }) =>
      run('requestPasswordReset', { email: email.trim() }, () => ({ status: 'success' })),
    signInWithGoogle: () =>
      run('signInWithGoogle', undefined, result => result?.redirected ? { status: 'redirect' } : needsSession(result)),
    async getSession() {
      if (!supports('getSession')) return null;
      try { return (await provider.getSession()) || null; }
      catch { return null; }
    }
  };
}
