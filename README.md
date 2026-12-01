# LeadSpark

**An AI sales and client acquisition workspace.** LeadSpark takes a prospect from discovery to a real sales conversation: find them, research them, score them, draft outreach you approve, and keep track of replies, follow-ups and deals.

![LeadSpark homepage](docs/images/home-hero.jpg)

> [!IMPORTANT]
> **This is a frontend demo.** There is no backend, database or external integration. AI research, lead scoring, prospect discovery, outreach drafts, email sending and replies are all **simulated in the browser**. No email is ever sent, no website is searched, and every discovered person and company is fictional. Sign-in is not real either (see [Authentication](#authentication)).

## What it does

LeadSpark is built around one workflow:

**Discover → Research → Enrich → Qualify → Outreach → Reply → Follow-up → Convert**

| Area | What you can do |
|---|---|
| **Discover Leads** | Describe who you want in plain language, add filters, preview matches and import them into the CRM with duplicate detection |
| **Leads and Companies** | Add, edit, search, filter, sort, bulk-update, and import or export CSV |
| **AI Research** | Generate a report on a prospect: overview, challenges, signals, decision-makers and a conversation starter |
| **Lead scoring** | See a 0–100 fit score against your ideal customer profile, with a breakdown that explains it |
| **Outreach** | Draft personalized emails, edit them, approve them, then mark them as sent in simulation |
| **Inbox** | Work through simulated conversations and add demo replies |
| **Pipeline** | Move deals across nine stages by drag and drop or a stage menu |
| **Tasks and Follow-ups** | Use list, board and calendar views with due dates and priorities |
| **Analytics** | Charts and insights calculated from the records you have |
| **Onboarding and Settings** | Describe your business, offer, ideal customers and goals; choose a light or dark theme |

Outreach must be **approved by a person** before it can be marked as sent.

## Screenshots

The app **starts empty**. These screenshots use the fictional test records from `tests/fixtures/` so the screens have something to show.

### Dashboard

KPIs, activity over time, a daily brief, the pipeline and the leads worth attention.

![Dashboard](docs/images/dashboard.jpg)

### Discover Leads

A simulated prospecting engine. It shows how your search was understood before you run it.

![Discover Leads search](docs/images/discover-search.jpg)

| Results | Prospect preview |
|---|---|
| ![Discovery results](docs/images/discover-results.jpg) | ![Prospect preview drawer](docs/images/discover-preview.jpg) |

### Leads and pipeline

| Leads | Sales pipeline |
|---|---|
| ![Leads table](docs/images/leads.jpg) | ![Kanban pipeline](docs/images/pipeline.jpg) |

### Research, inbox and analytics

| AI research (simulated) | Inbox (simulated) |
|---|---|
| ![Research report](docs/images/research.jpg) | ![Inbox](docs/images/inbox.jpg) |

![Analytics](docs/images/analytics.jpg)

### Marketing site

A three-section landing page with a 3D robot, built in Three.js, that moves with the scroll.

| The product | The system |
|---|---|
| ![Product section](docs/images/home-product.jpg) | ![System section](docs/images/home-system.jpg) |

### Sign up and onboarding

| Sign up | Onboarding |
|---|---|
| ![Sign up](docs/images/auth-signup.jpg) | ![Onboarding](docs/images/onboarding.jpg) |

### Mobile

<p>
  <img src="docs/images/mobile-login.jpg" width="30%" alt="Login on a phone">
  <img src="docs/images/mobile-dashboard.jpg" width="30%" alt="Dashboard on a phone">
  <img src="docs/images/mobile-pipeline.jpg" width="30%" alt="Pipeline on a phone">
</p>

## Quick start

You need [Node.js](https://nodejs.org) (tested with version 20). There is nothing to install.

```bash
git clone https://github.com/Talhaahmd/LeadGenSpark.git
```

```bash
cd LeadGenSpark
```

```bash
node server.js
```

Open http://localhost:4173. Click **Login** (any details work in demo mode) to enter the app.

Use this server rather than opening the files directly: the pages load ES modules from absolute paths, and `/login`, `/app` and the other routes need rewrites.

### Tests

```bash
node --test tests/
```

## Tech

- Plain HTML, CSS and JavaScript (ES modules). **No framework, no build step, no packages.**
- [Three.js 0.160.0](https://threejs.org) for the robot, loaded from a CDN. Fonts come from Google Fonts.
- Data is saved in your browser's `localStorage`. Erase it under **Settings → Data**.
- Charts are hand-built SVG. The local server uses only Node's standard library.

## Project structure

| Path | What it is |
|---|---|
| `index.html` | Marketing homepage |
| `auth.html` | Shared layout for `/login`, `/signup`, `/forgot-password`, `/terms`, `/privacy` |
| `app.html` | The app: `/onboarding` and `/app/*` |
| `404.html` | Unknown routes |
| `server.js`, `vercel.json` | Local server and Vercel route rewrites |
| `css/` | Brand tokens, auth styles and app styles, including dark theme |
| `js/robot.js` | The 3D robot, shared by the homepage, auth and onboarding |
| `js/auth/` | Auth router, pages, validation and the auth service layer |
| `js/app/store.js`, `seed.js` | Saved state and the empty starting workspace |
| `js/app/actions.js`, `selectors.js` | All writes (keeping records linked) and derived metrics |
| `js/app/ai.js` | Deterministic mock research, scoring, drafts and suggestions |
| `js/app/ui.js`, `charts.js`, `forms.js`, `shell.js` | Shared components, charts, dialogs and app shell |
| `js/app/views/` | One module per screen |
| `js/app/discovery/` | Lead Discovery: provider interface, mock provider, search parser, duplicate detection and skills |
| `tests/` | Automated tests and their fictional fixtures |

## Connecting real services

The UI talks to small interfaces, so real services can replace the simulations without rebuilding screens. **Keep API keys and secrets on a server you control, never in this browser code or in the repository.**

### Authentication

There is no backend, and **demo access is on**: Log In, Create Account and Continue with Google go straight into the app, whatever is typed. Nothing is checked or sent, no account is created, and passwords are never saved or passed on. A name and email, if typed, are used for the greeting.

Set `DEMO_ACCESS = false` in `js/auth/config.js` to get form validation and "not connected" messages. Demo access switches off automatically once `authProvider` is set. **It is not a security measure, so don't put real data behind these pages.** There are no OAuth credentials in this project; the Google button is a placeholder.

To connect a provider, replace `authProvider = null` in `js/auth/config.js` with an object that follows the contract at the top of `js/auth/auth-service.js`. A method signals failure by throwing an object with a `code`.

```js
export const authProvider = {
  async signIn({ email, password }) { /* return { session } or throw { code: 'INVALID_CREDENTIALS' } */ },
  async signUp({ name, email, password }) { /* return { session } or { needsEmailConfirmation: true } */ },
  async requestPasswordReset({ email }) { /* resolve when the request is accepted */ },
  async signInWithGoogle() { /* start OAuth, then return { redirected: true } */ },
  async getSession() { /* return the current session or null */ }
};
export const AFTER_AUTH_PATH = '/app';
```

### Prospect data

`MockProspectProvider` invents fictional companies and people (`.example` domains). Search text is read with keyword rules, not an AI model. Include "simulate error" in a search to see the error state.

To use a real source, extend `ProspectProvider` (`js/app/discovery/provider.js`) with `searchCompanies`, `searchContacts`, `enrichProspect` and `getCompanyDetails`, returning the shapes in `types.js`, then pass it to `createDiscoveryService()` at the bottom of `service.js`. Also update the "simulated" labels, and check the vendor's terms and the privacy laws that apply to storing and contacting people.

### AI skills

`js/app/discovery/skills.js` defines Lead Research, Lead Qualification, Cold Outreach and Company Analysis. The default runner is a local simulation. To connect real ones, implement `run(skillId, context)` against your own server and pass it to `createSkillService()`. Skills run only when someone starts them, on at most 10 prospects at a time.

## Hosting

`vercel.json` contains the route rewrites for Vercel. On another host, rewrite the auth routes to `/auth.html`, and `/onboarding`, `/app` and `/app/*` to `/app.html`, and serve `404.html` for unknown paths. Serve the site from the root of a domain, because asset paths are absolute. Plain GitHub Pages project sites don't support these routes.

## Before accepting real users

- Connect real authentication and turn demo access off.
- Enforce password rules, rate limits and email verification on the backend. Browser validation is for usability only.
- Make password reset responses the same whether or not an account exists.
- Let the provider manage sessions, preferably in secure, HttpOnly cookies. Don't store passwords or tokens in `localStorage`.
- Check the session on the server for every protected page and API call.
- Build the page for choosing a new password from a reset link.
- Publish reviewed Terms of Service and a Privacy Policy. `/terms` and `/privacy` are placeholders.
