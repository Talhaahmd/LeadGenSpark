import { html, pageHead, card, button, formField, chips, avatar, readForm, validateForm, toast, dl, linkButton, icon, logo, demoTag } from '../ui.js';
import { db, config, getState, ws } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { resetDemo } from '../shell.js';

const NAV = [['', 'General', 'building'], ['profile', 'Profile', 'user'], ['workspace', 'Sales & Workflow', 'pipeline'], ['preferences', 'Outreach & Appearance', 'send'], ['data', 'Data', 'refresh'], ['about', 'About', 'info']];
let section = '';

const form = (id, title, description, fields, label = 'Save changes') => card(title, html`<form data-submit="${id}" novalidate>${description ? html`<p class="muted">${description}</p>` : ''}<div class="form-grid">${fields}</div><div class="form-foot"><button type="submit" class="btn primary">${label}</button></div></form>`);
const wide = content => html`<div class="wide">${content}</div>`;

const sections = {
  '': () => {
    const c = config();
    return html`${form('general', 'General', 'How this workspace is identified.', html`
      ${formField({ name: 'workspaceName', label: 'Workspace name', value: c.workspaceName, required: true })}
      ${formField({ name: 'companyName', label: 'Company name', value: c.companyName, required: true })}
      ${formField({ name: 'website', label: 'Website', type: 'url', value: c.website })}
      ${formField({ name: 'industry', label: 'Industry', value: c.industry, choices: K.INDUSTRIES })}
      ${formField({ name: 'description', label: 'Company description', value: c.description, rows: 3, wide: true })}`)}
      ${card('Onboarding', html`<p class="muted">Walk through setup again to change your business, offer, ideal customers and goals. Your records are kept.</p>${linkButton('Edit onboarding answers', '/onboarding', { iconName: 'flag' })}`)}`;
  },
  profile: () => {
    const u = getState().user;
    return form('profile', 'Profile', 'Used for your greeting, record ownership and message signatures. This demo has no account.', html`
      <div class="wide avatar-picker">${avatar(u.name, { size: 'lg', colour: u.colour })}${chips('colour', K.AVATAR_COLORS.map(c => [c, html`<i class="swatch" style="background:${c}"></i><span class="sr">Colour ${c}</span>`]), u.colour, { multi: false, label: 'Profile avatar colour' })}</div>
      ${formField({ name: 'name', label: 'Full name', value: u.name, required: true })}
      ${formField({ name: 'email', label: 'Email', type: 'email', value: u.email, required: true })}
      ${formField({ name: 'role', label: 'Role', value: u.role, choices: [...new Set([...K.ROLES, u.role])] })}
      ${formField({ name: 'timezone', label: 'Timezone', value: u.timezone, choices: [...new Set([u.timezone, ...K.TIMEZONES])] })}`);
  },
  workspace: () => {
    const c = config(), w = c.workflow;
    return html`${form('sales', 'Sales Preferences', 'Saving recalculates every simulated lead score.', html`
      ${wide(formField({ name: 'product', label: 'Product or service', value: c.product, rows: 3 }))}
      ${wide(chips('industries', K.INDUSTRIES, c.icp.industries, { label: 'Ideal customer profile: industries' }))}
      ${wide(chips('sizes', K.SIZES, c.icp.sizes, { label: 'Company size' }))}
      ${wide(chips('geos', K.GEOS, c.icp.geos, { label: 'Target locations' }))}
      ${wide(chips('roles', K.DECISION_MAKERS, c.icp.roles, { label: 'Decision-maker roles' }))}
      ${formField({ name: 'dealValue', label: 'Deal value', value: c.dealValue, choices: K.DEAL_VALUES })}
      ${formField({ name: 'salesCycle', label: 'Sales cycle', value: c.salesCycle, choices: K.SALES_CYCLES })}`)}
      ${form('workflow', 'Workflow Preferences', 'Lead scoring weights are normalised to 100.', html`
      ${[['industry', 'Industry match weight'], ['size', 'Company size weight'], ['geography', 'Geography weight'], ['role', 'Role match weight'], ['relevance', 'Business relevance weight']].map(([k, label]) => formField({ name: `w-${k}`, label, type: 'number', value: w.weights[k], attrs: { min: 0, max: 100 } }))}
      ${formField({ name: 'highThreshold', label: 'Priority rule: high priority from score', type: 'number', value: w.highThreshold, attrs: { min: 0, max: 100 } })}
      ${formField({ name: 'riskDays', label: 'Priority rule: at risk after days without update', type: 'number', value: w.riskDays, attrs: { min: 1, max: 365 } })}
      ${formField({ name: 'prioritization', label: 'Lead prioritization', value: c.prefs.prioritization, choices: Object.entries(K.PRIORITIZATION) })}
      ${formField({ name: 'aiLevel', label: 'AI assistance (demo)', value: c.prefs.aiLevel, choices: Object.entries(K.AI_LEVELS) })}
      <div class="wide"><p class="ff-label">Pipeline stages</p><p class="tags">${K.STAGES.map(s => html`<span class="${w.hiddenStages.includes(s) ? 'off' : ''}">${S.stageLabel(s)}</span>`)}</p><a class="link" href="/app/pipeline" data-link>Rename or hide stages in Pipeline Settings</a></div>`)}`;
  },
  preferences: () => {
    const p = config().prefs, theme = getState().ui.theme;
    return html`${form('outreach', 'Outreach Preferences', 'Applied to new demo drafts.', html`
      ${formField({ name: 'tone', label: 'Tone', value: p.tone, choices: K.OUTREACH_STYLES })}
      ${formField({ name: 'emailStyle', label: 'Email style', value: p.emailStyle, choices: [...new Set(['Short and specific', 'Detailed', 'Conversational', p.emailStyle])] })}
      ${formField({ name: 'followUp', label: 'Follow-up preferences', value: p.followUp, choices: Object.entries(K.FOLLOWUP_PREFS) })}
      ${formField({ name: 'cta', label: 'Default CTA', value: p.cta, wide: true, required: true })}`)}
      ${card('Appearance', html`<div class="theme-picker" role="radiogroup" aria-label="Theme">${[['light', 'Light theme'], ['dark', 'Dark theme'], ['system', 'System']].map(([id, label]) => html`<button type="button" role="radio" aria-checked="${theme === id}" class="theme-option t-${id}" data-act="theme" data-id="${id}"><span class="swatch-ui"><i></i><i></i></span>${label}</button>`)}</div>`)}`;
  },
  data: () => {
    const d = db();
    return html`${card('Workspace data', html`<p>Everything in this workspace is stored only in this browser.</p>${dl([['Leads', d.leads.length], ['Companies', d.companies.length], ['Opportunities', d.opportunities.length], ['Outreach records', d.outreach.length], ['Conversations', d.conversations.length], ['Tasks', d.tasks.length], ['Activity events', d.activity.length], ['Notifications', d.notifications.length]])}
      <div class="danger-zone"><div><b>Erase All Data</b><p class="muted">Removes every record and setting, including onboarding answers.</p></div>${button('Erase All Data', { act: 'reset', variant: 'danger', iconName: 'refresh' })}</div>`, { tag: demoTag('Local only') })}`;
  },
  about: () => card('About', html`<div class="about">${logo()}<div><h3>LeadSpark</h3><p>AI Sales &amp; Client Acquisition System</p><p class="mono">Frontend Demo · Version 1.0</p></div></div><p class="muted">AI research, scoring, outreach, inbox activity and integrations are simulated. No emails are sent and no external services are connected.</p>`)
};

const clamp = (v, lo, hi, fallback) => Number.isFinite(Number(v)) && v !== '' ? Math.min(hi, Math.max(lo, Number(v))) : fallback;
const save = (el, apply, multi) => { if (!validateForm(el)) return; apply(readForm(el, multi)); };

export default {
  title: 'Settings',
  enter({ params }) { section = params[0] || ''; },
  render() {
    return html`${pageHead('Settings', `Configure ${config().workspaceName}.`)}
      <div class="settings"><nav class="settings-nav" aria-label="Settings sections">${NAV.map(([id, label, glyph]) => html`<a href="/app/settings${id ? `/${id}` : ''}" data-link class="${id === section ? 'on' : ''}" ${id === section ? html`aria-current="page"` : ''}>${icon(glyph, 15)}<span>${label}</span></a>`)}</nav>
      <div class="stack">${sections[section]()}</div></div>`;
  },
  on: {
    theme: el => { A.setUi({ theme: el.dataset.id }); toast('Appearance updated'); },
    reset: (_, { navigate }) => resetDemo(navigate)
  },
  submit: {
    general: el => save(el, v => { A.updateConfig(v); toast('Workspace settings saved'); }),
    profile: el => save(el, v => { A.updateUser({ ...v, colour: v.colour || getState().user.colour }); toast('Profile saved'); }),
    sales: el => save(el, v => {
      const { industries, sizes, geos, roles, ...rest } = v;
      A.updateConfig({ ...rest, icp: { industries, sizes, geos, roles } });
      toast('Sales preferences saved and scores recalculated');
    }, ['industries', 'sizes', 'geos', 'roles']),
    workflow: el => save(el, v => {
      const c = config();
      const weights = Object.fromEntries(['industry', 'size', 'geography', 'role', 'relevance'].map(k => [k, clamp(v[`w-${k}`], 0, 100, c.workflow.weights[k])]));
      if (!Object.values(weights).some(Boolean)) return toast('At least one weight must be above 0', 'bad');
      A.updateConfig({
        workflow: { ...c.workflow, weights, highThreshold: clamp(v.highThreshold, 0, 100, 80), riskDays: clamp(v.riskDays, 1, 365, 14) },
        prefs: { ...c.prefs, prioritization: v.prioritization, aiLevel: v.aiLevel }
      });
      toast('Workflow preferences saved');
    }),
    outreach: el => save(el, v => { A.updateConfig({ prefs: { ...config().prefs, ...v } }); toast('Outreach preferences saved'); })
  }
};
