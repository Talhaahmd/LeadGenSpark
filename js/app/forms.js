/* Create / edit dialogs shared by pages, Quick Create and detail screens. */
import { html, openDialog, confirmDialog, formField, button, icon, avatar, scoreBadge, chips, select, toast, copyText, downloadFile, validateForm, readForm, demoTag } from './ui.js';
import { db, config, getState } from './store.js';
import * as A from './actions.js';
import * as S from './selectors.js';
import * as K from './constants.js';
import { draftOutreach, fillTemplate, suggestFollowUp } from './ai.js';
import { readLeadCsv, toCsv } from './csv.js';
import { dayFromNow, fmtDate } from './dates.js';

const owners = () => [...new Set([getState().user.name, ...db().leads.map(l => l.owner)])];
export const ownerList = owners;
export const leadChoices = () => [...db().leads].sort((a, b) => S.fullName(a).localeCompare(S.fullName(b))).map(l => [l.id, `${S.fullName(l)} — ${S.companyName(l.companyId)}`]);
const go = href => window.dispatchEvent(new CustomEvent('app:navigate', { detail: href }));

function formDialog({ title, subtitle, fields, submitLabel, onSubmit, custom, size = '' }) {
  return openDialog({
    title, subtitle, size,
    body: html`<form class="form-grid" id="dialog-form" data-submit="save" novalidate>${fields}<button type="submit" hidden></button></form>`,
    footer: html`${button('Cancel', { act: 'dialog-close' })}<button type="button" class="btn primary" data-act="submit-form"><span>${submitLabel}</span></button>`,
    on: {
      'submit-form': (_, d) => d.$('form').requestSubmit(),
      save: (form, d) => {
        if (form.dataset.done || !validateForm(form, custom)) return;
        form.dataset.done = '1';
        const values = readForm(form);
        d.close();
        onSubmit(values);
      }
    }
  });
}

export function leadForm({ lead, companyId, onDone } = {}) {
  const co = S.company(lead?.companyId || companyId);
  const v = lead || { source: 'Manual', industry: co?.industry || '', companySize: co?.companySize || '', location: co?.location || '', geo: co?.geo || '', website: co?.website || '', owner: getState().user.name, status: 'new' };
  formDialog({
    title: lead ? 'Edit lead' : 'Add lead', size: 'wide', submitLabel: lead ? 'Save changes' : 'Add Lead',
    subtitle: 'The ICP score is simulated from your ideal customer profile.',
    fields: html`
      ${formField({ name: 'firstName', label: 'First Name', value: v.firstName, required: true })}
      ${formField({ name: 'lastName', label: 'Last Name', value: v.lastName, required: true })}
      ${formField({ name: 'email', label: 'Email', type: 'email', value: v.email, required: !lead || Boolean(lead.email), placeholder: 'name@company.example' })}
      ${formField({ name: 'phone', label: 'Phone', value: v.phone, type: 'tel' })}
      ${formField({ name: 'jobTitle', label: 'Job Title', value: v.jobTitle, required: true })}
      ${formField({ name: 'companyName', label: 'Company', value: co?.name || '', required: true, list: db().companies.map(c => c.name) })}
      ${formField({ name: 'website', label: 'Website', type: 'url', value: v.website, placeholder: 'https://' })}
      ${formField({ name: 'industry', label: 'Industry', value: v.industry, choices: K.INDUSTRIES, emptyChoice: 'Select industry', required: true })}
      ${formField({ name: 'companySize', label: 'Company Size', value: v.companySize, choices: K.SIZES, emptyChoice: 'Select size' })}
      ${formField({ name: 'location', label: 'Location', value: v.location, placeholder: 'City' })}
      ${formField({ name: 'geo', label: 'Geography', value: v.geo, choices: K.GEOS, emptyChoice: 'Select region' })}
      ${formField({ name: 'linkedin', label: 'LinkedIn URL', type: 'url', value: v.linkedin, placeholder: 'https://' })}
      ${formField({ name: 'source', label: 'Source', value: v.source, choices: K.SOURCES })}
      ${formField({ name: 'owner', label: 'Owner', value: v.owner, choices: owners() })}
      ${lead ? formField({ name: 'status', label: 'Status', value: v.status, choices: K.STAGES.map(s => [s, S.stageLabel(s)]) }) : formField({ name: 'notes', label: 'Notes', rows: 3, wide: true })}`,
    custom: { email: value => db().leads.some(l => l.id !== lead?.id && l.email.toLowerCase() === value.toLowerCase()) ? 'A lead with this email already exists.' : '' },
    onSubmit(values) {
      if (lead) { A.updateLead(lead.id, values); toast('Lead updated'); onDone?.(S.lead(lead.id)); }
      else { const created = A.addLead(values); toast('Lead created successfully'); onDone?.(created); }
    }
  });
}

export function companyForm({ company, onDone } = {}) {
  const v = company || { status: 'Prospect' };
  formDialog({
    title: company ? 'Edit company' : 'Add company', size: 'wide', submitLabel: company ? 'Save changes' : 'Add Company',
    fields: html`
      ${formField({ name: 'name', label: 'Company name', value: v.name, required: true })}
      ${formField({ name: 'website', label: 'Website', type: 'url', value: v.website, placeholder: 'https://' })}
      ${formField({ name: 'industry', label: 'Industry', value: v.industry, choices: K.INDUSTRIES, emptyChoice: 'Select industry', required: true })}
      ${formField({ name: 'companySize', label: 'Company size', value: v.companySize, choices: K.SIZES, emptyChoice: 'Select size', required: true })}
      ${formField({ name: 'location', label: 'Headquarters', value: v.location })}
      ${formField({ name: 'geo', label: 'Geography', value: v.geo, choices: K.GEOS, emptyChoice: 'Select region' })}
      ${formField({ name: 'status', label: 'Account status', value: v.status, choices: K.COMPANY_STATUSES })}
      ${formField({ name: 'description', label: 'Description', value: v.description, rows: 3, wide: true })}`,
    custom: { name: value => db().companies.some(c => c.id !== company?.id && c.name.toLowerCase() === value.toLowerCase()) ? 'A company with this name already exists.' : '' },
    onSubmit(values) {
      if (company) { A.updateCompany(company.id, values); toast('Company updated'); onDone?.(S.company(company.id)); }
      else { const created = A.addCompany(values); toast('Company added'); onDone?.(created); }
    }
  });
}

export function taskForm({ task, defaults = {}, onDone } = {}) {
  const v = task || { dueDate: dayFromNow(1), priority: 'Medium', type: 'Follow-up', owner: getState().user.name, ...defaults };
  const suggestion = !task && v.leadId && S.lead(v.leadId) && suggestFollowUp(S.lead(v.leadId), { lastOutreach: db().outreach.some(o => o.leadId === v.leadId && o.status === 'sent'), hasReply: db().conversations.some(c => c.leadId === v.leadId && c.unread) });
  formDialog({
    title: task ? 'Edit task' : v.type === 'Follow-up' && v.leadId ? 'Add follow-up' : 'Create task', size: 'wide', submitLabel: task ? 'Save changes' : 'Create Task',
    subtitle: suggestion ? `Demo AI suggestion: ${fmtDate(suggestion.date)}. ${suggestion.reason}` : '',
    fields: html`
      ${formField({ name: 'title', label: 'Task Title', value: v.title, required: true, wide: true })}
      ${formField({ name: 'description', label: 'Description', value: v.description, rows: 2, wide: true })}
      ${formField({ name: 'leadId', label: 'Related Lead', value: v.leadId, choices: leadChoices(), emptyChoice: 'None' })}
      ${formField({ name: 'companyId', label: 'Related Company', value: v.companyId || S.lead(v.leadId)?.companyId, choices: db().companies.map(c => [c.id, c.name]), emptyChoice: 'None' })}
      ${formField({ name: 'dueDate', label: 'Due Date', type: 'date', value: task ? v.dueDate : suggestion?.date || v.dueDate, required: true })}
      ${formField({ name: 'priority', label: 'Priority', value: v.priority, choices: K.PRIORITIES })}
      ${formField({ name: 'type', label: 'Task Type', value: v.type, choices: K.TASK_TYPES })}
      ${formField({ name: 'owner', label: 'Owner', value: v.owner, choices: owners() })}`,
    onSubmit(values) {
      const saved = A.saveTask(task ? { ...values, id: task.id } : values);
      toast(task ? 'Task updated' : 'Task created');
      onDone?.(saved);
    }
  });
}

export function opportunityForm({ opportunity, defaults = {}, onDone } = {}) {
  const v = opportunity || { stage: 'new', priority: 'Medium', value: 5000, expectedClose: dayFromNow(45), nextFollowUp: dayFromNow(3), ...defaults };
  const choices = defaults.companyId ? leadChoices().filter(([id]) => S.lead(id).companyId === defaults.companyId) : leadChoices();
  if (!choices.length) return toast(defaults.companyId ? 'Add a contact to this company first' : 'Add a lead first', 'bad');
  formDialog({
    title: opportunity ? 'Edit opportunity' : 'Add opportunity', size: 'wide', submitLabel: opportunity ? 'Save changes' : 'Add Opportunity',
    fields: html`
      ${formField({ name: 'title', label: 'Title', value: v.title, required: true, wide: true, placeholder: 'e.g. Automation pilot' })}
      ${opportunity ? '' : formField({ name: 'leadId', label: 'Contact', value: v.leadId, choices, emptyChoice: 'Select a lead', required: true })}
      ${formField({ name: 'value', label: 'Deal value (USD)', type: 'number', value: v.value, required: true, attrs: { min: 0, step: 100 } })}
      ${formField({ name: 'stage', label: 'Stage', value: v.stage, choices: K.STAGES.map(s => [s, S.stageLabel(s)]) })}
      ${formField({ name: 'priority', label: 'Priority', value: v.priority, choices: K.PRIORITIES })}
      ${formField({ name: 'owner', label: 'Owner', value: v.owner || getState().user.name, choices: owners() })}
      ${formField({ name: 'expectedClose', label: 'Expected close', type: 'date', value: v.expectedClose })}
      ${formField({ name: 'nextFollowUp', label: 'Next follow-up', type: 'date', value: v.nextFollowUp })}
      ${formField({ name: 'nextAction', label: 'Next step', value: v.nextAction, wide: true })}`,
    onSubmit(values) {
      values.value = Number(values.value);
      if (opportunity) {
        if (values.stage === opportunity.stage) delete values.stage;
        A.updateOpportunity(opportunity.id, values); toast('Opportunity updated'); onDone?.();
      } else { const o = A.addOpportunity(values); toast('Opportunity created'); onDone?.(o); }
    }
  });
}

export function noteForm({ title, onSave }) {
  formDialog({ title, submitLabel: 'Add Note', fields: formField({ name: 'text', label: 'Note', rows: 4, required: true, wide: true }), onSubmit: v => { onSave(v.text); toast('Note added'); } });
}

export async function confirmDeleteLeads(ids) {
  const n = A.linkedCounts(ids);
  const ok = await confirmDialog({
    title: ids.length > 1 ? `Delete ${ids.length} leads?` : `Delete ${S.fullName(S.lead(ids[0]))}?`, danger: true, confirmLabel: 'Delete',
    message: `This also removes linked records: ${n.opportunities} opportunities, ${n.outreach} outreach items, ${n.conversations} conversations and ${n.tasks} tasks. This can’t be undone.`
  });
  if (ok) { A.deleteLeads(ids); toast(ids.length > 1 ? `${ids.length} leads deleted` : 'Lead deleted'); }
  return ok;
}

export function exportLeads(list, filename = 'leadspark-leads.csv') {
  const headers = ['First Name', 'Last Name', 'Email', 'Phone', 'Job Title', 'Company', 'Website', 'Industry', 'Company Size', 'Location', 'Geography', 'LinkedIn URL', 'Source', 'Score', 'Status', 'Owner', 'Added'];
  downloadFile(filename, toCsv(headers, list.map(l => [l.firstName, l.lastName, l.email, l.phone, l.jobTitle, S.companyName(l.companyId), l.website, l.industry, l.companySize, l.location, l.geo, l.linkedin, l.source, l.score, S.stageLabel(l.status), l.owner, l.createdAt.slice(0, 10)])), 'text/csv');
  toast(`Data exported: ${list.length} lead${list.length === 1 ? '' : 's'}`);
}

export function importDialog() {
  let parsed = null, fileName = '';
  const SAMPLE = toCsv(['First Name', 'Last Name', 'Email', 'Job Title', 'Company', 'Industry', 'Company Size', 'Location', 'Geography', 'Source'], [
    ['Jordan', 'Pike', 'jordan.pike@fernworks.example', 'COO', 'Fernworks', 'SaaS', '11–50', 'Boston, MA', 'United States', 'Website'],
    ['Mira', 'Holt', 'mira.holt@sableridge.example', 'Head of Sales', 'Sable Ridge', 'Technology', '51–200', 'London', 'United Kingdom', 'Referral']]);
  const load = (text, name, d) => {
    parsed = readLeadCsv(text, db().leads.map(l => l.email), { industries: K.INDUSTRIES, sizes: K.SIZES, sources: K.SOURCES, geos: K.GEOS });
    fileName = name; d.paint();
  };
  openDialog({
    title: 'Import leads', size: 'wide',
    render: () => ({
      title: 'Import leads', subtitle: 'The file is read in your browser. Nothing is uploaded.',
      body: html`
        <label class="dropzone">${icon('upload', 22)}<strong>${fileName || 'Choose a CSV file'}</strong><span>Needs name, email and company columns. Up to 500 rows.</span><input type="file" accept=".csv,text/csv" data-change="file"></label>
        <div class="row-actions">${button('Use sample rows', { act: 'sample', small: true })}${button('Download sample CSV', { act: 'template', small: true, iconName: 'download' })}</div>
        ${parsed?.error ? html`<p class="alert bad" role="alert">${parsed.error}</p>` : ''}
        ${parsed?.valid ? html`<p class="alert info" role="status">${parsed.valid.length} ready to import · ${parsed.skipped.length} skipped${parsed.truncated ? ' · only the first 500 rows were read' : ''}</p>
          ${parsed.valid.length ? html`<div class="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Company</th></tr></thead><tbody>${parsed.valid.slice(0, 6).map(r => html`<tr><td>${r.firstName} ${r.lastName}</td><td>${r.email}</td><td>${r.companyName}</td></tr>`)}</tbody></table></div>` : ''}
          ${parsed.skipped.length ? html`<ul class="skip-list">${parsed.skipped.slice(0, 5).map(s => html`<li>Line ${s.line}: ${s.reason}</li>`)}</ul>` : ''}` : ''}`,
      footer: html`${button('Cancel', { act: 'dialog-close' })}${button(parsed?.valid?.length ? `Import ${parsed.valid.length} leads` : 'Import', { act: 'run', variant: 'primary', attrs: { disabled: parsed?.valid?.length ? undefined : 'disabled' } })}`
    }),
    on: {
      file: async (input, d) => {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 1_000_000) { parsed = { error: 'Choose a file smaller than 1 MB.' }; return d.paint(); }
        try { load(await file.text(), file.name, d); } catch { parsed = { error: 'That file couldn’t be read.' }; d.paint(); }
      },
      sample: (_, d) => load(SAMPLE, 'sample-leads.csv', d),
      template: () => downloadFile('leadspark-sample.csv', SAMPLE, 'text/csv'),
      run: (_, d) => { const n = A.importLeads(parsed.valid); d.close(); toast(`${n} leads imported`); }
    }
  });
}

/* ── Outreach: five-step composer (also used to edit) ── */
export function outreachWizard({ leadId, outreach, type, starter, onDone } = {}) {
  const prefTone = K.TONES.includes(config().prefs.tone) ? config().prefs.tone : 'Professional';
  const state = {
    step: outreach ? 4 : leadId ? 2 : 1, query: '', leadId: outreach?.leadId || leadId || '',
    type: outreach?.type || type || 'Cold Email', tone: outreach?.tone || prefTone,
    subject: outreach?.subject || '', body: outreach?.body || '', variant: 0, key: outreach ? 'existing' : '', dirty: false, error: ''
  };
  const NAMES = ['Prospect', 'Type', 'Tone', 'Message', 'Review'];
  const context = () => { const lead = S.lead(state.leadId); return { lead, company: S.company(lead?.companyId), config: config(), sender: getState().user.name }; };
  function generate() {
    const draft = draftOutreach({ ...context(), type: state.type, tone: state.tone, report: db().research[state.leadId], variant: state.variant });
    if (starter && state.variant === 0) draft.body = draft.body.replace(/^(.*\n\n)/, `$1${starter}\n\n`);
    Object.assign(state, draft, { dirty: false });
  }
  /* "Suggestions only" leaves the message blank until you ask for a draft */
  function prepare() {
    const key = `${state.leadId}|${state.type}|${state.tone}`;
    if (state.key === key || state.key === 'existing') return;
    state.key = key;
    if (config().prefs.aiLevel === 'suggest') Object.assign(state, { subject: '', body: '', dirty: false });
    else generate();
  }
  const results = () => {
    const q = state.query.toLowerCase();
    return db().leads.filter(l => !q || `${S.fullName(l)} ${S.companyName(l.companyId)} ${l.email}`.toLowerCase().includes(q)).sort((a, b) => b.score - a.score).slice(0, 7);
  };
  const pickList = () => { const list = results(); if (!db().leads.length) return html`<p class="muted">You have no leads yet. Add one under Leads, or import some from Discover Leads, then create outreach.</p>`;
    return list.length ? list.map(l => html`<button type="button" class="pick ${l.id === state.leadId ? 'on' : ''}" data-act="pick" data-id="${l.id}" aria-pressed="${l.id === state.leadId}">${avatar(S.fullName(l))}<span><b>${S.fullName(l)}</b><small>${l.jobTitle} · ${S.companyName(l.companyId)}</small></span>${scoreBadge(l.score)}</button>`) : html`<p class="muted">No leads match “${state.query}”.</p>`; };

  const steps = {
    1: () => html`<input class="input" type="search" placeholder="Search leads by name, company or email" value="${state.query}" data-input="query" aria-label="Search leads" autofocus><div class="pick-list">${pickList()}</div>`,
    2: () => chips('type', K.OUTREACH_TYPES, state.type, { multi: false, label: 'Outreach type' }),
    3: () => chips('tone', K.TONES, state.tone, { multi: false, label: 'Tone' }),
    4: () => {
      const { lead, company } = context();
      const templates = db().templates;
      return html`<div class="composer-meta"><span>To <b>${S.fullName(lead)}</b> · ${company?.name}</span>${demoTag()}</div>
        <div class="row-actions">${templates.length ? html`<select class="select" data-change="template" aria-label="Apply a template"><option value="">Apply a template…</option>${templates.map(t => html`<option value="${t.id}">${t.name}</option>`)}</select>` : ''}${button(state.body ? 'Regenerate' : 'Generate draft', { act: 'regen', small: true, iconName: 'spark' })}</div>
        <div class="ff"><label for="ow-subject">Subject</label><input class="input" id="ow-subject" value="${state.subject}" data-input="subject" placeholder="Subject line"></div>
        <div class="ff"><label for="ow-body">Email body</label><textarea class="input mail" id="ow-body" rows="13" data-input="body" placeholder="Write your message, or generate a demo draft.">${state.body}</textarea></div>`;
    },
    5: () => html`<div class="composer-meta"><span>To <b>${S.fullName(context().lead)}</b> · ${context().lead.email}</span><span class="mono">${state.type} · ${state.tone}</span></div>
      <div class="ff"><label for="ow-subject">Subject</label><input class="input" id="ow-subject" value="${state.subject}" data-input="subject"></div>
      <div class="ff"><label for="ow-body">Email body (editable)</label><textarea class="input mail" id="ow-body" rows="12" data-input="body">${state.body}</textarea></div>
      <p class="alert info">Approving in demo mode records your review. Nothing is sent.</p>`
  };

  async function overwrite() {
    return !state.dirty || confirmDialog({ title: 'Replace your edits?', message: 'This replaces the subject and message you have edited.', confirmLabel: 'Replace' });
  }
  function save(status, d) {
    if (!state.subject.trim() || !state.body.trim()) { state.error = 'Add a subject and a message first.'; return d.paint(); }
    const saved = A.saveOutreach({ ...(outreach ? { id: outreach.id } : {}), leadId: state.leadId, type: state.type, tone: state.tone, subject: state.subject.trim(), body: state.body.trim() }, status);
    d.close();
    toast({ draft: 'Outreach saved as draft', review: 'Outreach sent to review', approved: 'Outreach approved (demo)' }[status]);
    onDone?.(saved);
  }

  if (state.step === 4) prepare();
  openDialog({
    title: 'New outreach', size: 'wide',
    render: () => ({
      title: outreach ? 'Edit outreach' : 'New outreach',
      subtitle: outreach?.status === 'approved' ? 'Editing an approved message means it needs approval again.' : `Step ${state.step} of 5 · ${NAMES[state.step - 1]}`,
      body: html`<ol class="wizard-steps">${NAMES.map((n, i) => html`<li class="${i + 1 === state.step ? 'on' : i + 1 < state.step ? 'done' : ''}"><b>${i + 1}</b><span>${n}</span></li>`)}</ol>${steps[state.step]()}${state.error ? html`<p class="alert bad" role="alert">${state.error}</p>` : ''}`,
      footer: state.step < 5
        ? html`${button('Cancel', { act: 'dialog-close' })}<span class="spacer"></span>${state.step > (outreach ? 4 : 1) ? button('Back', { act: 'back' }) : ''}${button('Continue', { act: 'next', variant: 'primary' })}`
        : html`${button('Cancel', { act: 'dialog-close', variant: 'ghost' })}<span class="spacer"></span>${button('Back', { act: 'back' })}${button('Regenerate', { act: 'regen', iconName: 'refresh' })}${button('Copy', { act: 'copy', iconName: 'copy' })}${button('Save Draft', { act: 'draft' })}${button('Send to review', { act: 'review' })}${button('Approve (Demo)', { act: 'approve', variant: 'primary' })}`
    }),
    on: {
      query: (el, d) => { state.query = el.value; d.$('.pick-list').innerHTML = String(html`${pickList()}`); },
      pick: (el, d) => { state.leadId = el.dataset.id; state.error = ''; d.paint(); },
      type: () => {}, tone: () => {},
      subject: el => { state.subject = el.value; state.dirty = true; },
      body: el => { state.body = el.value; state.dirty = true; },
      template: async (el, d) => {
        const t = S.byId(db().templates, el.value);
        if (!t || !(await overwrite())) return;
        Object.assign(state, { subject: fillTemplate(t.subject, context()), body: fillTemplate(t.body, context()), dirty: false });
        d.paint();
      },
      regen: async (_, d) => {
        if (!(await overwrite())) return;
        if (state.body) state.variant++;
        if (state.key === 'existing') state.key = 'regenerated';
        generate(); d.paint();
      },
      next: (_, d) => {
        state.error = '';
        const chosen = d.el.querySelector('[data-chips] input:checked')?.value;
        if (state.step === 1 && !state.leadId) state.error = 'Choose a prospect to continue.';
        else if (state.step === 4 && (!state.subject.trim() || !state.body.trim())) state.error = 'Add a subject and a message to continue.';
        else {
          if (state.step === 2) state.type = chosen;
          if (state.step === 3) state.tone = chosen;
          state.step++;
          if (state.step === 4) prepare();
        }
        d.paint();
      },
      back: (_, d) => { const chosen = d.el.querySelector('[data-chips] input:checked')?.value; if (state.step === 2) state.type = chosen; if (state.step === 3) state.tone = chosen; state.step--; state.error = ''; d.paint(); },
      copy: () => copyText(`Subject: ${state.subject}\n\n${state.body}`, 'Message copied'),
      draft: (_, d) => save('draft', d),
      review: (_, d) => save('review', d),
      approve: (_, d) => save('approved', d)
    }
  });
}

export function templateForm() {
  formDialog({
    title: 'Create template', size: 'wide', submitLabel: 'Save template', subtitle: 'Placeholders: {{firstName}} {{lastName}} {{company}} {{jobTitle}} {{cta}} {{sender}}',
    fields: html`${formField({ name: 'name', label: 'Template name', required: true, wide: true })}${formField({ name: 'subject', label: 'Subject', required: true, wide: true })}${formField({ name: 'body', label: 'Message', rows: 8, required: true, wide: true, value: 'Hi {{firstName}},\n\n\n\n{{cta}}\n\nBest,\n{{sender}}' })}`,
    onSubmit: v => { A.addTemplate(v); toast('Template saved'); }
  });
}

/* The explicit "nothing is really sent" gate. */
export async function simulateSend(outreachId) {
  const o = S.byId(db().outreach, outreachId);
  if (o.status !== 'approved') return toast('Approve this message first', 'bad');
  const ok = await confirmDialog({ title: 'Mark as sent (simulation)', message: 'Demo mode — this message will not be sent to a real recipient.', confirmLabel: 'Mark as Sent (Simulation)' });
  if (!ok) return;
  A.setOutreachStatus(outreachId, 'sent');
  toast('Marked as sent (simulation). No email was sent.');
  const lead = S.lead(o.leadId);
  const pref = config().prefs.followUp;
  if (pref === 'manual') return;
  const s = suggestFollowUp(lead, { lastOutreach: true });
  const title = `Follow up with ${lead.firstName}`;
  if (pref === 'schedule') {
    A.saveTask({ title, leadId: lead.id, dueDate: s.date, priority: lead.score >= 80 ? 'High' : 'Medium', type: 'Follow-up', description: s.reason });
    toast(`Follow-up scheduled for ${fmtDate(s.date)}`);
  } else if (await confirmDialog({ title: 'Schedule a follow-up?', message: `Demo AI suggests ${fmtDate(s.date)}. ${s.reason}`, confirmLabel: 'Review follow-up' })) {
    taskForm({ defaults: { title, leadId: lead.id, description: s.reason, dueDate: s.date } });
  }
}

export const quickCreate = {
  lead: () => leadForm({ onDone: l => go(`/app/leads/${l.id}`) }),
  company: () => companyForm({ onDone: c => go(`/app/companies/${c.id}`) }),
  outreach: () => outreachWizard({ onDone: o => go(`/app/outreach?id=${o.id}`) }),
  task: () => taskForm(),
  research: () => go('/app/research')
};
