import { html, card, button, linkButton, avatar, scoreBadge, stageBadge, outreachBadge, priorityBadge, demoTag, emptyState, tabs, dl, extLink, timeline, dropdown, menuItem, icon, toast, copyText } from '../ui.js';
import { db, config, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { leadForm, noteForm, taskForm, outreachWizard, confirmDeleteLeads } from '../forms.js';
import { research, reportText, scoreRationale, suggestFollowUp } from '../ai.js';
import { fmtDate, fmtDateTime, ago, relativeDay } from '../dates.js';
import { progress, report as reportView, runSteps } from './research-report.js';

let tab = 'overview';
let leadId = null;
let running = null;   /* { id, step, cancel } */
let noteDraft = '';

export const subjectFromLead = (l, objective) => ({ name: S.companyName(l.companyId), website: l.website, industry: l.industry, companySize: l.companySize, location: l.location, contact: S.fullName(l), jobTitle: l.jobTitle, signal: l.signal, objective });

function generate(ctx) {
  const l = S.lead(leadId);
  running?.cancel();
  tab = 'research';
  const id = l.id, previous = db().research[id];
  running = { id, step: 0 };
  running.cancel = runSteps(
    i => { if (running) { running.step = i; ctx.refresh(); } },
    () => {
      running = null;
      if (!S.lead(id)) return;
      A.saveResearch(id, research(subjectFromLead(S.lead(id)), config(), previous ? previous.variant + 1 : 0));
      toast('Research generated');
    });
  ctx.refresh();
}

export default {
  title: 'Leads',
  enter({ params, query }) {
    if (leadId !== params[0]) { running?.cancel(); running = null; noteDraft = ''; tab = 'overview'; }
    leadId = params[0];
    if (query.get('tab')) tab = query.get('tab');
  },
  render() {
    const l = S.lead(leadId);
    if (!l) return emptyState({ iconName: 'users', title: 'Lead not found', text: 'It may have been deleted, or it belongs to another demo workspace.', action: linkButton('Back to Leads', '/app/leads', { variant: 'primary' }) });
    const data = db();
    const co = S.company(l.companyId);
    const name = S.fullName(l);
    const outreach = data.outreach.filter(o => o.leadId === l.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const tasks = data.tasks.filter(t => t.leadId === l.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const opps = data.opportunities.filter(o => o.leadId === l.id);
    const activity = data.activity.filter(a => a.leadId === l.id);
    const rep = data.research[l.id];
    const next = suggestFollowUp(l, { lastOutreach: outreach.some(o => o.status === 'sent'), hasReply: data.conversations.some(c => c.leadId === l.id && c.unread) });
    const conversation = data.conversations.find(c => c.leadId === l.id);

    const qualification = card('AI Qualification', html`
      <div class="qual-score"><strong>${l.score}</strong><span>/ 100<br>ICP score</span></div>
      <ul class="breakdown">${l.breakdown.map(b => html`<li><div><span>${b.label}</span><b>${b.points}/${b.max}</b></div><div class="bar"><i style="width:${b.max ? b.points / b.max * 100 : 0}%"></i></div><small>${b.why}</small></li>`)}</ul>
      <p class="rationale">${scoreRationale(l)}</p>`, { tag: demoTag('Simulated AI analysis') });

    const panels = {
      overview: () => html`<div class="grid g-3-2">
        <div class="stack">
          ${card('Contact information', dl([['Email', l.email], ['Phone', l.phone], ['LinkedIn', l.linkedin ? extLink(l.linkedin) : ''], ['Job title', l.jobTitle]]))}
          ${card('Company information', dl([['Company', html`<a class="link" href="/app/companies/${l.companyId}" data-link>${co?.name}</a>`], ['Website', l.website ? extLink(l.website) : ''], ['Location', l.location], ['Geography', l.geo], ['Industry', l.industry], ['Company size', l.companySize]]))}
          ${card('Record', dl([['Lead source', l.source], ['Owner', l.owner], ['Created date', fmtDate(l.createdAt, true)], ['Last updated', ago(l.updatedAt)], ['Sample signal', l.signal]]))}
        </div>
        <div class="stack">${qualification}
          ${card('Suggested follow-up', html`<p><b>${fmtDate(next.date)}</b></p><p class="muted">${next.reason}</p>${button('Schedule it', { act: 'suggested', small: true, iconName: 'calendar' })}`, { tag: demoTag() })}
        </div></div>`,
      research: () => running?.id === l.id ? progress(running.step)
        : rep ? html`<div class="row-actions end">${button('Copy Report', { act: 'copy-report', iconName: 'copy' })}${button('Open in Research', { act: 'open-research', iconName: 'external' })}${button('Generate Research', { act: 'generate', variant: 'primary', iconName: 'spark' })}</div>${reportView(rep)}`
        : emptyState({ iconName: 'spark', title: 'No research yet', text: 'Generate a demo report from this lead’s sample data: overview, challenges, signals and an outreach angle.', action: button('Generate Research', { act: 'generate', variant: 'primary', iconName: 'spark' }) }),
      activity: () => html`<div class="grid g-3-2">
        ${card('Activity timeline', timeline([...activity.map(a => ({ type: a.type, text: a.description, time: fmtDateTime(a.timestamp) }))]))}
        ${card('Notes', html`<form data-submit="note" class="note-form"><label class="sr" for="lead-note">Add a note</label><textarea class="input" id="lead-note" rows="3" placeholder="Add a note about this lead…" data-input="note">${noteDraft}</textarea><button type="submit" class="btn primary sm">Add Note</button></form>
          ${l.notes.length ? html`<ul class="notes-stack">${l.notes.map(n => html`<li><p>${n.text}</p><time>${fmtDateTime(n.at)}</time></li>`)}</ul>` : html`<p class="muted">No notes yet.</p>`}`)}</div>`,
      outreach: () => card('Outreach history', outreach.length ? html`<ul class="rows">${outreach.map(o => html`<li><a href="/app/outreach?id=${o.id}" data-link><span><b>${o.subject}</b><small>${o.type} · ${o.tone} · updated ${ago(o.updatedAt)}${o.sentAt ? ` · marked sent ${fmtDate(o.sentAt)} (simulation)` : ''}${o.repliedAt ? ' · sample reply received' : ''}</small></span>${outreachBadge(o.status, K.OUTREACH_STATUS[o.status])}</a></li>`)}</ul>`
        : emptyState({ iconName: 'send', title: 'No outreach yet', text: 'Draft a personalized message for review.', action: button('Create Outreach', { act: 'outreach', variant: 'primary' }) }),
        { actions: conversation ? html`<a class="link" href="/app/inbox?id=${conversation.id}" data-link>Open conversation</a>` : '' }),
      tasks: () => html`<div class="grid g-2">
        ${card('Follow-ups and tasks', tasks.length ? html`<ul class="task-mini">${tasks.map(t => html`<li class="${t.status === 'completed' ? 'done' : ''}"><button type="button" class="tick" data-act="toggle" data-id="${t.id}" aria-pressed="${t.status === 'completed'}" aria-label="${t.status === 'completed' ? 'Reopen' : 'Complete'} ${t.title}"></button><a href="/app/tasks?id=${t.id}" data-link><b>${t.title}</b><small>${relativeDay(t.dueDate)} · ${t.type}</small></a>${priorityBadge(t.priority)}</li>`)}</ul>`
          : emptyState({ iconName: 'tasks', title: 'Nothing scheduled', text: 'Add a follow-up so this lead isn’t forgotten.', action: button('Add Follow-up', { act: 'followup', variant: 'primary' }) }), { flush: true })}
        ${card('Opportunities', opps.length ? html`<ul class="rows">${opps.map(o => html`<li><a href="/app/pipeline?open=${o.id}" data-link><span><b>${o.title}</b><small>${S.money(o.value)} · ${o.probability}% probability</small></span>${stageBadge(o.stage, S.stageLabel(o.stage))}</a></li>`)}</ul>` : html`<p class="muted">No opportunity yet. Add one from the Pipeline or the company page.</p>`)}</div>`
    };
    if (!panels[tab]) tab = 'overview';

    return html`
      <a class="back" href="/app/leads" data-link>${icon('left', 14)} All leads</a>
      <div class="record-head">
        ${avatar(name, { size: 'lg' })}
        <div class="record-title"><h1 tabindex="-1" data-crumb="${name}">${name}</h1><p>${l.jobTitle} · <a href="/app/companies/${l.companyId}" data-link>${co?.name}</a></p><p class="record-badges">${scoreBadge(l.score)}${stageBadge(l.status, S.stageLabel(l.status))}${demoTag('Demo record')}</p></div>
        <div class="head-actions">${button('Edit', { act: 'edit', iconName: 'edit' })}${button('Delete', { act: 'delete', iconName: 'trash', variant: 'danger' })}</div>
      </div>
      <div class="action-bar">
        ${button('Research Lead', { act: 'generate', iconName: 'spark' })}${button('Create Outreach', { act: 'outreach', iconName: 'send', variant: 'primary' })}${button('Add Follow-up', { act: 'followup', iconName: 'calendar' })}
        ${dropdown({ id: 'status', align: 'left', label: 'Change Status', trigger: html`<span class="btn">${icon('flag', 15)}<span>Change Status</span>${icon('chevron', 13)}</span>`, items: K.STAGES.map(s => menuItem(`${S.stageLabel(s)}${s === l.status ? ' (current)' : ''}`, 'status', { id: s })) })}
      </div>
      ${tabs([{ id: 'overview', label: 'Overview' }, { id: 'research', label: 'Research' }, { id: 'activity', label: 'Activity', count: activity.length }, { id: 'outreach', label: 'Outreach History', count: outreach.length }, { id: 'tasks', label: 'Tasks & Deals', count: tasks.filter(t => t.status !== 'completed').length }], tab, 'tab', 'Lead sections')}
      <div role="tabpanel">${panels[tab]()}</div>`;
  },
  on: {
    tab: (el, ctx) => { tab = el.dataset.id; ctx.refresh(); },
    edit: () => leadForm({ lead: S.lead(leadId) }),
    delete: async (_, { navigate }) => { const id = leadId; if (await confirmDeleteLeads([id])) navigate('/app/leads', { replace: true }); },
    generate: (_, ctx) => generate(ctx),
    outreach: (_, { navigate }) => outreachWizard({ leadId, onDone: o => navigate(`/app/outreach?id=${o.id}`) }),
    followup: () => taskForm({ defaults: { leadId, type: 'Follow-up', title: `Follow up with ${S.lead(leadId).firstName}` } }),
    suggested: () => { const l = S.lead(leadId); taskForm({ defaults: { leadId, type: 'Follow-up', title: `Follow up with ${l.firstName}` } }); },
    status: el => { A.setLeadStatus([leadId], el.dataset.id); toast(`Status changed to ${S.stageLabel(el.dataset.id)}`); },
    toggle: el => toast(A.toggleTask(el.dataset.id) ? 'Task completed' : 'Task reopened'),
    'copy-report': () => copyText(reportText(db().research[leadId]), 'Report copied'),
    'open-research': (_, { navigate }) => navigate(`/app/research?lead=${leadId}`)
  },
  input: { note: el => { noteDraft = el.value; } },
  submit: {
    note: (_, ctx) => {
      const text = noteDraft.trim();
      if (!text) return toast('Write a note first', 'bad');
      noteDraft = '';
      A.addLeadNote(leadId, text);
      toast('Note added');
    }
  }
};
