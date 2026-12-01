/* Auth router. One document serves every auth route, so the brand panel and
   robot stay in place while the form side changes. */
import * as views from './views.js';
import { createAuthService } from './auth-service.js';
import { authProvider, AFTER_AUTH_PATH } from './config.js';
import { startPanel } from './panel.js';

const routes = {
  '/login': { view: views.login, title: 'Log in' },
  '/signup': { view: views.signup, title: 'Create your account' },
  '/forgot-password': { view: views.forgotPassword, title: 'Reset your password' },
  '/terms': { view: views.terms, title: 'Terms of Service' },
  '/privacy': { view: views.privacy, title: 'Privacy Policy' }
};

const auth = createAuthService(authProvider);
const host = document.getElementById('view');
const normalize = path => path.replace(/\/+$/, '') || '/';

/* Each render gets a fresh node, so listeners and late responses from the
   previous page can't touch the new one. */
function mount(draw, focus) {
  const root = document.createElement('div');
  root.className = 'view';
  host.replaceChildren(root);
  draw(root);
  scrollTo(0, 0);
  if (focus) root.querySelector('h1')?.focus({ preventScroll: true });
}

const showState = content => mount(root => views.state(root, content), true);

function signedIn() {
  if (AFTER_AUTH_PATH) return location.assign(AFTER_AUTH_PATH);
  showState({
    title: 'You’re signed in',
    text: 'The LeadSpark workspace isn’t available yet. This is a temporary stop until it is.',
    action: { href: '/', label: 'Visit the LeadSpark site', external: true }
  });
}

function render({ focus = false } = {}) {
  const path = normalize(location.pathname);
  const route = routes[path] ?? { view: views.notFound, title: 'Page not found' };
  if (path !== location.pathname) history.replaceState(null, '', path + location.search);
  document.title = `${route.title} — LeadSpark`;
  document.body.dataset.route = path.slice(1);
  mount(root => route.view(root, { auth, signedIn, showState }), focus);
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-link]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (normalize(link.pathname) !== normalize(location.pathname)) history.pushState(null, '', link.pathname);
  render({ focus: true });
});
addEventListener('popstate', () => render({ focus: true }));

if (location.pathname === '/auth.html') history.replaceState(null, '', '/login');
render();
startPanel();

/* Already signed in with a real provider? Skip the forms. */
auth.getSession().then(session => {
  if (session && ['/login', '/signup'].includes(location.pathname)) signedIn();
});
