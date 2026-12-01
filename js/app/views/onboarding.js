/* Seven-step setup. Answers are saved as you type, and applied to the first
   demo workspace when you finish. */
import { html, formField, chips, button, icon, logo, readForm, validateForm } from '../ui.js';
import { getState, commit } from '../store.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { startPanel } from '../../auth/panel.js';

const STEPS = [
  { key: 'welcome', label: 'Welcome', aside: 'A few questions shape your workspace. It takes about three minutes, and you can change anything later.' },
  { key: 'workspace', label: 'Your workspace', aside: 'Names appear in your workspace switcher and message signatures.' },
  { key: 'offer', label: 'What you sell', aside: 'Your description is used inside demo outreach drafts, so write it the way you’d say it.' },
  { key: 'icp', label: 'Ideal customer', aside: 'These choices drive the simulated lead score for every prospect.' },
  { key: 'goals', label: 'Sales goals', aside: 'Pick what matters now. You can change focus whenever you like.' },
  { key: 'workflow', label: 'Workflow', aside: 'These are preferences only. There is no real AI or automation engine in this demo.' },
  { key: 'done', label: 'Ready', aside: 'Your workspace starts empty. Add leads or run a simulated discovery search.' }
];
const MULTI = ['businessModels', 'industries', 'sizes', 'geos', 'roles', 'goals'];

function defaults() {
  const s = getState();
  const c = s.workspaces['ws-1'].config;
  const done = s.onboarding.completed && !s.onboarding.skipped;
  /* first run starts blank so nothing is presented as the person's answer */
  const text = k => done ? c[k] : '';
  return {
    workspaceName: text('workspaceName'), companyName: text('companyName'), website: text('website'), role: done ? c.role : '',
    product: text('product'), businessModels: done ? c.businessModels : [], dealValue: done ? c.dealValue : '', salesCycle: done ? c.salesCycle : '',
    industries: done ? c.icp.industries : [], sizes: done ? c.icp.sizes : [], geos: done ? c.icp.geos : [], roles: done ? c.icp.roles : [],
    goals: done ? c.goals : [], outreachTarget: done ? c.outreachTarget : '', teamSize: done ? c.teamSize : '',
    prioritization: c.prefs.prioritization, tone: c.prefs.tone, followUp: c.prefs.followUp, aiLevel: c.prefs.aiLevel
  };
}

function apply(answers) {
  const c = getState().workspaces['ws-1'].config;
  const kept = (value, fallback) => (Array.isArray(value) ? value.length : value) ? value : fallback;
  commit(s => { s.activeId = 'ws-1'; if (answers.role) s.user.role = answers.role; });
  const company = kept(answers.companyName, c.companyName);
  A.updateConfig({
    workspaceName: kept(answers.workspaceName, c.workspaceName), companyName: company, website: kept(answers.website, c.website),
    role: kept(answers.role, c.role), product: kept(answers.product, c.product), businessModels: kept(answers.businessModels, c.businessModels),
    dealValue: kept(answers.dealValue, c.dealValue), salesCycle: kept(answers.salesCycle, c.salesCycle),
    icp: { industries: kept(answers.industries, c.icp.industries), sizes: kept(answers.sizes, c.icp.sizes), geos: kept(answers.geos, c.icp.geos), roles: kept(answers.roles, c.icp.roles) },
    goals: kept(answers.goals, c.goals), outreachTarget: kept(answers.outreachTarget, c.outreachTarget), teamSize: kept(answers.teamSize, c.teamSize),
    prefs: { ...c.prefs, prioritization: answers.prioritization, tone: answers.tone, followUp: answers.followUp, aiLevel: answers.aiLevel }
  });
}

export function onboarding(root, { navigate }) {
  const saved = getState().onboarding;
  const editing = saved.completed;
  let step = editing ? 2 : Math.min(6, Math.max(1, saved.step || 1));
  const answers = { ...defaults(), ...(saved.draft || {}) };
  const persist = () => A.saveOnboarding({ draft: answers, step });

  root.innerHTML = String(html`
    <div class="ob">
      <aside class="ob-side">
        <div class="ob-brand"><a href="/" aria-label="LeadSpark — home">${logo()}<b>LeadSpark</b></a><span class="demo-tag mono">Demo mode</span></div>
        <div class="ob-bot" aria-hidden="true"><div class="ob-glow"></div><div class="bot" id="bot"><img src="/assets/robot-fallback.svg" alt=""></div></div>
        <p class="ob-aside" aria-live="polite"></p>
        <ol class="ob-steps"></ol>
      </aside>
      <main class="ob-main"><div id="view" class="ob-view"></div></main>
    </div>`);
  const view = root.querySelector('#view');
  const list = root.querySelector('.ob-steps');
  const aside = root.querySelector('.ob-aside');
  const robot = startPanel();

  const head = (title, text) => html`<header><h1 tabindex="-1">${title}</h1><p>${text}</p></header>`;
  const wrap = (title, text, body, next = 'Continue') => html`${head(title, text)}<form novalidate id="ob-form">${body}<div class="ob-actions">${button('Back', { act: 'back' })}<span class="spacer"></span><button type="submit" class="btn primary lg"><span>${next}</span>${icon('arrow', 15)}</button></div></form>`;
  const pick = (name, items, label, multi = false) => chips(name, items, answers[name], { multi, label });

  const screens = {
    1: () => html`${head('Let’s build your sales engine.', 'LeadSpark helps you discover the right prospects, understand their businesses, and turn your outreach into meaningful opportunities.')}
      <ol class="ob-preview">${[['search', 'Find prospects', 'Organize the people worth reaching.'], ['spark', 'Research opportunities', 'Understand context before you write.'], ['send', 'Personalize outreach', 'Draft, review and approve.'], ['calendar', 'Manage follow-ups', 'Keep conversations moving.']].map(([g, t, d], i) => html`<li style="--i:${i}"><span>${icon(g, 17)}</span><div><b>${t}</b><small>${d}</small></div></li>`)}</ol>
      <div class="ob-actions">${button('Skip setup', { act: 'skip', variant: 'ghost' })}<span class="spacer"></span><button type="button" class="btn primary lg" data-act="start"><span>Let’s get started</span>${icon('arrow', 15)}</button></div>
      <p class="muted small">This is a frontend demo. No account, AI service or email connection is involved.</p>`,
    2: () => wrap('Tell us about your business.', 'This helps LeadSpark understand who you’re selling to.', html`<div class="form-grid">
      ${formField({ name: 'workspaceName', label: 'Workspace Name', value: answers.workspaceName, placeholder: 'e.g. Acme Growth', required: true, wide: true })}
      ${formField({ name: 'companyName', label: 'Company / Business Name', value: answers.companyName, placeholder: 'Your company name', required: true })}
      ${formField({ name: 'website', label: 'Website', type: 'url', value: answers.website, placeholder: 'https://yourcompany.com' })}</div>${pick('role', K.ROLES, 'Your Role')}`),
    3: () => wrap('What are you offering?', 'Give LeadSpark a little context about your product or service.', html`
      ${formField({ name: 'product', label: 'Product or Service', rows: 4, value: answers.product, placeholder: 'Describe what you sell, the problem you solve, and why customers choose you...', required: true })}
      ${pick('businessModels', K.BUSINESS_MODELS, 'Business Model (choose any)', true)}${pick('dealValue', K.DEAL_VALUES, 'Average Deal Value')}${pick('salesCycle', K.SALES_CYCLES, 'Sales Cycle')}`),
    4: () => wrap('Who do you want to sell to?', 'Define your ideal customers so you can focus on prospects worth pursuing.', html`
      ${pick('industries', K.INDUSTRIES, 'Target Industries', true)}${pick('sizes', K.SIZES, 'Company Size', true)}${pick('geos', K.GEOS, 'Target Geography', true)}${pick('roles', K.DECISION_MAKERS, 'Decision-Makers', true)}`),
    5: () => wrap('What are you trying to achieve?', 'Tell us what success looks like.', html`
      ${pick('goals', K.GOALS, 'Goals (choose any)', true)}${pick('outreachTarget', K.OUTREACH_TARGETS, 'Monthly Outreach Target')}${pick('teamSize', K.TEAM_SIZES, 'Sales Team Size')}`),
    6: () => wrap('How should LeadSpark work?', 'Customize your workspace before you start.', html`
      ${pick('prioritization', Object.entries(K.PRIORITIZATION), 'Lead Prioritization')}${pick('tone', K.OUTREACH_STYLES, 'Outreach Style')}${pick('followUp', Object.entries(K.FOLLOWUP_PREFS), 'Follow-Up Preference')}${pick('aiLevel', Object.entries(K.AI_LEVELS), 'AI Assistance')}`, 'Complete Setup'),
    7: () => {
      const c = getState().workspaces['ws-1'].config;
      return html`<div class="ob-done"><span class="done-mark">${icon('check', 26)}</span>${head('Your workspace is ready.', 'LeadSpark is ready to help you organize prospects and build your sales pipeline.')}
        <dl class="ob-summary">${[['Business name', c.companyName], ['Target industries', c.icp.industries.join(', ')], ['Target geography', c.icp.geos.join(', ')], ['Sales goal', c.goals.join(', ')]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v || 'Not set'}</dd></div>`)}</dl>
        <ol class="flow mono" aria-label="Your sales workflow">${K.WORKFLOW.map((w, i) => html`<li style="--i:${i}">${w}</li>`)}</ol>
        <div class="ob-actions">${button('Back', { act: 'back' })}<span class="spacer"></span><button type="button" class="btn primary lg" data-act="enter"><span>Enter LeadSpark</span>${icon('arrow', 15)}</button></div></div>`;
    }
  };

  function show(focus = true) {
    view.innerHTML = String(html`<div class="ob-step"><p class="mono ob-count">Step ${String(step).padStart(2, '0')} of 07</p><div class="ob-bar" role="progressbar" aria-valuemin="1" aria-valuemax="7" aria-valuenow="${step}" aria-label="Setup progress"><i style="width:${step / 7 * 100}%"></i></div>${screens[step]()}</div>`);
    list.innerHTML = String(html`${STEPS.map((s, i) => html`<li class="${i + 1 === step ? 'on' : i + 1 < step ? 'done' : ''}" ${i + 1 === step ? html`aria-current="step"` : ''}><b>${i + 1 < step ? icon('check', 11) : String(i + 1).padStart(2, '0')}</b><span>${s.label}</span></li>`)}`);
    aside.textContent = STEPS[step - 1].aside;
    window.scrollTo(0, 0);
    if (focus) view.querySelector('h1').focus({ preventScroll: true });
  }
  const go = next => { step = next; persist(); show(); };

  function collect() {
    const form = view.querySelector('#ob-form');
    if (!form) return;
    const values = readForm(form);
    for (const field of form.querySelectorAll('[data-chips]')) {
      const name = field.dataset.chips;
      const checked = [...field.querySelectorAll('input:checked')].map(i => i.value);
      values[name] = MULTI.includes(name) ? checked : checked[0] || '';
    }
    Object.assign(answers, values);
  }

  const abort = new AbortController();
  const listen = (type, fn) => view.addEventListener(type, fn, { signal: abort.signal });
  listen('input', () => { collect(); persist(); });
  listen('change', () => { collect(); persist(); });
  listen('submit', e => {
    e.preventDefault();
    if (!validateForm(e.target)) return;
    collect();
    if (step < 6) return go(step + 1);
    apply(answers);
    go(7);
  });
  listen('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'start') go(2);
    if (act === 'back') { collect(); go(step - 1); }
    if (act === 'skip') { A.saveOnboarding({ completed: true, skipped: true, step: 1, draft: null }); navigate('/app'); }
    if (act === 'enter') { A.saveOnboarding({ completed: true, skipped: false, step: 1, draft: null }); navigate('/app'); }
  });

  show(false);
  return () => { abort.abort(); robot?.stop(); root.innerHTML = ''; };
}
