/* ─────────────────────────────────────────────────────────────
   Authentication integration point. This is the only file you
   need to change to connect a real backend. See README.md.
   ───────────────────────────────────────────────────────────── */

/* No backend is connected yet. While this is null, nothing is sent anywhere,
   no account is created and nobody is signed in. */
export const authProvider = null;

/* Demo access: Log In, Create Account and Google go straight into the sample-data
   portal, whatever is typed. Nothing is checked, so this is not authentication.
   It only applies while authProvider is null; connecting a provider turns it off.
   Set to false to show the "not connected" messages and validation instead. */
export const DEMO_ACCESS = true;

/* Where to send people after a real sign-in, e.g. '/app'.
   null shows a small "workspace not available yet" screen instead. */
export const AFTER_AUTH_PATH = null;
