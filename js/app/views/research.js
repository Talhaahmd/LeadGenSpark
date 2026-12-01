import { html, pageHead, button, card, demoTag, emptyState, toast, copyText, downloadFile, formField, icon, openDialog, readForm, validateForm } from '../ui.js';
import { db, config, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { leadChoices, leadForm, outreachWizard } from '../forms.js';
import { research, reportText } from '../ai.js';
import { ago } from '../dates.js';
import { progress, report as reportView, runSteps } from './research-report.js';
import { discovery } from '../discovery/service.js';
import { skills, subjectFor } from '../discovery/skills.js';
import { openImport } from './discover-dialogs.js';

const blank = () => ({ prospectId: '', leadId: '', company: '', website: '', contact: '', objective: 'Prepare for a first conversation', industry: '', companySize: '', result: null, savedTo: '', error: '' });
let ui = blank();
let running = null;
let workspaceId = null;

function fillFrom(id) {
  const l = S.lead(id);
  if (!l) return Object.assign(ui, { leadId: '' });
  Object.assign(ui, { leadId: id, company: S.companyName(l.companyId), website: l.website, contact: S.fullName(l), industry: l.industry, companySize: l.companySize, error: '' });
}

function fillFromProspect(p) {
  const s = subjectFor(p, 'Prepare for a first conversation');
  ui = { ...blank(), prospectId: p.id, company: s.name, website: s.website, contact: s.contact, industry: s.industry, companySize: s.companySize };
  /* if this person is already a CRM lead, work against that record */
  if (p.duplicate.leadId) fillFrom(p.duplicate.leadId);
}

function run(ctx, variant) {
  if (!ui.company.trim()) { ui.error = 'Choose a lead or enter a company name.'; return ctx.refresh(); }
  ui.error = '';
  running?.cancel();
  const l = S.lead(ui.leadId);
  const prospect = ui.prospectId ? discovery.getProspectById(ui.prospectId) : null;
  const known = l || (prospect && { location: prospect.company.location, jobTitle: prospect.jobTitle, signal: prospect.signalNote });
  const subject = { name: ui.company.trim(), website: ui.website.trim(), industry: ui.industry, companySize: ui.companySize, location: known?.location, contact: ui.contact.trim(), jobTitle: known?.jobTitle, signal: known?.signal, objective: ui.objective.trim() };
  running = { step: 0 };
  running.cancel = runSteps(i => { if (running) { running.step = i; ctx.refresh(); } }, () => {
    running = null;
    ui.result = research(subject, config(), variant);
    ui.savedTo = '';
    /* kept with the prospect, so it moves across if they're imported */
    if (ui.prospectId) skills.record(ui.prospectId, 'lead-research', { report: ui.result });
    toast('Research generated');
    ctx.refresh();
  });
  ctx.refresh();
}

function save(leadId) {
  A.saveResearch(leadId, ui.result, true);
  ui.savedTo = leadId;
  ui.leadId = leadId;
  toast(`Research saved to ${S.fullName(S.lead(leadId))}`);
}

/* Reports for a typed-in company need a lead before they can be saved or used. */
function chooseLead(title, then) {
  openDialog({
    title, size: 'small', subtitle: 'Pick the lead this report belongs to.',
    body: html`<form data-submit="pick" novalidate>${formField({ name: 'leadId', label: 'Lead', choices: leadChoices(), emptyChoice: 'Select a lead', required: true })}<button type="button" class="link" data-act="new">Or add a new lead</button></form>`,
    footer: html`${button('Cancel', { act: 'dialog-close' })}${button('Continue', { act: 'go', variant: 'primary' })}`,
    on: {
      go: (_, d) => d.$('form').requestSubmit(),
      pick: (form, d) => { if (!validateForm(form)) return; const { leadId } = readForm(form); d.close(); then(leadId); },
      new: (_, d) => { d.close(); leadForm({ onDone: l => then(l.id) }); }
    }
  });
}

function importThen(title, then) {
  const p = discovery.getProspectById(ui.prospectId);
  if (p.duplicate.leadId) return then(p.duplicate.leadId);
  openImport([p.id], { title, onImported: r => { if (r.imported[0]) then(r.imported[0].leadId); } });
}

export default {
  title: 'Research',
  entered(ctx) {
    if (ctx.query.get('prospect') && ui.prospectId && !ui.result && !running) run(ctx, 0);
  },
  enter({ query }) {
    if (workspaceId !== getState().activeId) { running?.cancel(); running = null; ui = blank(); workspaceId = getState().activeId; }
    const pid = query.get('prospect');
    if (pid) {
      const p = discovery.getProspectById(pid);
      if (p) {
        running?.cancel(); running = null;
        fillFromProspect(p);
        const stored = skills.runs(pid)['lead-research'];
        ui.result = (ui.leadId && db().research[ui.leadId]) || stored?.output.report || null;
        ui.savedTo = ui.leadId && db().research[ui.leadId] ? ui.leadId : '';
      } else toast('That prospect is no longer available', 'bad');
    }
    const id = query.get('lead');
    if (id && S.lead(id)) { running?.cancel(); running = null; ui = blank(); fillFrom(id); ui.result = db().research[id] || null; ui.savedTo = ui.result ? id : ''; }
    if (ui.leadId && !S.lead(ui.leadId)) ui = blank();
  },
  render() {
    const recent = Object.entries(db().research).map(([id, r]) => ({ id, r, lead: S.lead(id) })).filter(x => x.lead).sort((a, b) => b.r.generatedAt.localeCompare(a.r.generatedAt)).slice(0, 5);
    return html`
      ${pageHead('AI Research', 'Understand your prospects before you start the conversation.', '', demoTag())}
      <div class="grid g-research">
        <div class="stack">
          ${card('Research input', html`<form data-submit="research" class="form-grid one" novalidate>
            <div class="ff"><label for="r-lead">Select a lead</label><select class="select" id="r-lead" data-change="lead"><option value="">Enter details manually</option>${leadChoices().map(([id, label]) => html`<option value="${id}" ${id === ui.leadId ? html`selected` : ''}>${label}</option>`)}</select></div>
            ${[['company', 'Company name', 'e.g. Acme Technologies'], ['website', 'Website', 'https://company.example'], ['contact', 'Contact', 'Name of the person']].map(([k, label, ph]) => html`<div class="ff"><label for="r-${k}">${label}</label><input class="input" id="r-${k}" data-input="field" data-id="${k}" value="${ui[k]}" placeholder="${ph}"></div>`)}
            <div class="ff"><label for="r-industry">Industry</label><select class="select" id="r-industry" data-change="field" data-id="industry"><option value="">Not specified</option>${K.INDUSTRIES.map(i => html`<option ${i === ui.industry ? html`selected` : ''}>${i}</option>`)}</select></div>
            <div class="ff"><label for="r-objective">Research objective</label><textarea class="input" id="r-objective" rows="3" data-input="field" data-id="objective">${ui.objective}</textarea></div>
            ${ui.error ? html`<p class="alert bad" role="alert">${ui.error}</p>` : ''}
            <button type="submit" class="btn primary block" ${running ? html`disabled` : ''}>${icon('spark', 15)}<span>${running ? 'Researching…' : 'Research Prospect'}</span></button>
            <p class="muted small">Reports are built in your browser from sample data and what you type. Websites aren’t visited.</p></form>`)}
          ${card('Saved to leads', recent.length ? html`<ul class="rows tight">${recent.map(x => html`<li><button type="button" data-act="load" data-id="${x.id}"><span><b>${x.r.subject}</b><small>${S.fullName(x.lead)} · ${ago(x.r.generatedAt)}</small></span></button></li>`)}</ul>` : html`<p class="muted">Saved reports will be listed here.</p>`, { flush: recent.length > 0 })}
        </div>
        <div class="stack">
          ${running ? progress(running.step) : ui.result ? html`
            <div class="row-actions end">${button(ui.savedTo ? 'Saved to Lead' : 'Save to Lead', { act: 'save', iconName: 'check', attrs: { disabled: ui.savedTo ? 'disabled' : undefined } })}${button('Create Outreach', { act: 'outreach', iconName: 'send', variant: 'primary' })}${button('Regenerate', { act: 'regenerate', iconName: 'refresh' })}${button('Copy Report', { act: 'copy', iconName: 'copy' })}${button('Export Report', { act: 'export', iconName: 'download' })}</div>
            ${ui.savedTo ? html`<p class="alert info">Saved. <a class="link" href="/app/leads/${ui.savedTo}?tab=research" data-link>Open the lead</a></p>` : ''}
            ${reportView(ui.result)}`
          : card('', emptyState({ iconName: 'spark', title: 'Your report will appear here', text: 'Choose a lead, or enter a company, then run a simulated research pass.', action: button('Try the top lead', { act: 'sample', variant: 'primary' }) }))}
        </div>
      </div>`;
  },
  on: {
    load: (el, ctx) => { running?.cancel(); running = null; ui = blank(); fillFrom(el.dataset.id); ui.result = db().research[el.dataset.id]; ui.savedTo = el.dataset.id; ctx.refresh(); },
    sample: (_, ctx) => { const top = S.priorityLeads(1)[0] || db().leads[0]; if (!top) return toast('Add a lead first', 'bad'); fillFrom(top.id); run(ctx, 0); },
    regenerate: (_, ctx) => run(ctx, ui.result.variant + 1),
    save: (_, ctx) => {
      if (ui.leadId && S.lead(ui.leadId) && S.companyName(S.lead(ui.leadId).companyId) === ui.result.subject) save(ui.leadId);
      else if (ui.prospectId && discovery.getProspectById(ui.prospectId)) importThen('Add to CRM to save research', id => { save(id); ctx.refresh(); });
      else chooseLead('Save to Lead', id => { save(id); ctx.refresh(); });
    },
    outreach: (_, { navigate }) => {
      const start = id => outreachWizard({ leadId: id, starter: ui.result.starter, onDone: o => navigate(`/app/outreach?id=${o.id}`) });
      if (ui.leadId && S.lead(ui.leadId)) { if (!ui.savedTo) save(ui.leadId); start(ui.leadId); }
      else if (ui.prospectId && discovery.getProspectById(ui.prospectId)) importThen('Add to CRM to create outreach', id => { save(id); start(id); });
      else chooseLead('Create Outreach', id => { save(id); start(id); });
    },
    copy: () => copyText(reportText(ui.result), 'Report copied'),
    export: () => { downloadFile(`leadspark-research-${ui.result.subject.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`, reportText(ui.result)); toast('Report exported'); }
  },
  input: { field: el => { ui[el.dataset.id] = el.value; if (el.dataset.id === 'company') { ui.leadId = ''; ui.prospectId = ''; } } },
  change: { lead: (el, ctx) => { ui.prospectId = ''; if (el.value) fillFrom(el.value); else Object.assign(ui, { leadId: '' }); ctx.refresh(); }, field: el => { ui[el.dataset.id] = el.value; } },
  submit: { research: (_, ctx) => run(ctx, 0) }
};
