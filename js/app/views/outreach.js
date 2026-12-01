import { html, pageHead, stats, tabs, button, linkButton, avatar, outreachBadge, emptyState, icon, card, dl, timeline, dropdown, menuItem, paginate, pager, openDialog, confirmDialog, copyText, toast, demoTag } from '../ui.js';
import { db, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { outreachWizard, templateForm, simulateSend, taskForm } from '../forms.js';
import { fmtDate, fmtDateTime, ago } from '../dates.js';

const TABS = {
  all: ['All', () => true], draft: ['Drafts', o => o.status === 'draft'], review: ['Review', o => o.status === 'review'],
  approved: ['Approved', o => o.status === 'approved'], sent: ['Sent', o => o.status === 'sent'], replies: ['Replies', o => Boolean(o.repliedAt)]
};
let tab = 'all', q = '', page = 1, detailId = null, noteDraft = '', workspaceId = null;

const copyMessage = o => copyText(`Subject: ${o.subject}\n\n${o.body}`, 'Message copied');
const edit = id => outreachWizard({ outreach: S.byId(db().outreach, id) });
const followUp = o => taskForm({ defaults: { leadId: o.leadId, type: 'Follow-up', title: `Follow up with ${S.lead(o.leadId).firstName}` } });
const setStatus = (id, status, message) => { A.setOutreachStatus(id, status); toast(message); };

async function remove(id) {
  if (!(await confirmDialog({ title: 'Delete outreach?', message: 'This message and its history will be removed. This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return false;
  A.deleteOutreach(id); toast('Outreach deleted');
  return true;
}

function templatesDialog() {
  openDialog({
    title: 'Templates', size: 'wide',
    render: () => ({
      title: 'Templates', subtitle: 'Apply these from the message step of a new outreach.',
      body: db().templates.length ? html`<ul class="templates">${db().templates.map(t => html`<li><div><b>${t.name}</b><small>${t.subject}</small><pre>${t.body}</pre></div>${button('Delete', { act: 'del', small: true, variant: 'danger', attrs: { 'data-id': t.id } })}</li>`)}</ul>` : emptyState({ iconName: 'note', title: 'No templates', text: 'Create a reusable starting point.', action: button('Create Template', { act: 'new', variant: 'primary' }) }),
      footer: html`${button('Close', { act: 'dialog-close' })}${button('Create Template', { act: 'new', variant: 'primary' })}`
    }),
    on: { del: (el, d) => { A.deleteTemplate(el.dataset.id); toast('Template deleted'); d.paint(); }, new: (_, d) => { d.close(); templateForm(); } }
  });
}

function detail(o) {
  const l = S.lead(o.leadId);
  const conversation = db().conversations.find(c => c.leadId === o.leadId);
  const history = o.history?.length ? o.history : [
    o.repliedAt && { text: 'Sample reply received', at: o.repliedAt }, o.sentAt && { text: 'Marked as sent (simulation)', at: o.sentAt },
    o.approvedAt && { text: 'Approved (demo)', at: o.approvedAt }, { text: 'Draft created', at: o.createdAt }].filter(Boolean);
  const primary = o.status === 'sent' ? '' : o.status === 'approved' ? button('Mark as Sent (Simulation)', { act: 'send', variant: 'primary', iconName: 'send' }) : button('Approve', { act: 'approve', variant: 'primary', iconName: 'check' });
  return html`
    <a class="back" href="/app/outreach" data-link>${icon('left', 14)} All outreach</a>
    <div class="record-head"><div class="record-title"><h1 tabindex="-1" data-crumb="${o.subject}">${o.subject}</h1><p><a href="/app/leads/${l.id}" data-link>${S.fullName(l)}</a> · <a href="/app/companies/${o.companyId}" data-link>${S.companyName(o.companyId)}</a></p><p class="record-badges">${outreachBadge(o.status, K.OUTREACH_STATUS[o.status])}${o.repliedAt ? html`<span class="badge accent">Sample reply</span>` : ''}${demoTag()}</p></div></div>
    <div class="action-bar">${primary}
      ${o.status !== 'sent' ? button('Edit', { act: 'edit', iconName: 'edit' }) : ''}
      ${o.status === 'draft' ? button('Send to review', { act: 'review' }) : ''}
      ${['review', 'approved'].includes(o.status) ? button('Back to draft', { act: 'unapprove', variant: 'ghost' }) : ''}
      ${button('Copy', { act: 'copy', iconName: 'copy' })}${button('Schedule Follow-up', { act: 'followup', iconName: 'calendar' })}
      ${o.status === 'sent' && !o.repliedAt ? button('Simulate a reply', { act: 'reply', iconName: 'mail' }) : ''}
      ${conversation && o.status === 'sent' ? linkButton('Open conversation', `/app/inbox?id=${conversation.id}`, { iconName: 'inbox' }) : ''}
      <span class="spacer"></span>${button('Delete', { act: 'remove', variant: 'danger', iconName: 'trash' })}</div>
    ${o.status !== 'sent' && o.status !== 'approved' ? html`<p class="alert info">Messages must be approved before they can be marked as sent. Nothing is ever delivered in this demo.</p>` : ''}
    <div class="grid g-3-2">
      <article class="email card"><header><dl><div><dt>To</dt><dd>${S.fullName(l)} &lt;${l.email}&gt;</dd></div><div><dt>Subject</dt><dd><b>${o.subject}</b></dd></div></dl></header><pre>${o.body}</pre></article>
      <div class="stack">
        ${card('Details', dl([['Prospect', S.fullName(l)], ['Company', S.companyName(o.companyId)], ['Channel', o.channel], ['Type', o.type], ['Tone', o.tone], ['Status', K.OUTREACH_STATUS[o.status]], ['Created date', fmtDate(o.createdAt, true)], ['Approved', o.approvedAt ? fmtDateTime(o.approvedAt) : ''], ['Simulated sent', o.sentAt ? fmtDateTime(o.sentAt) : '']]))}
        ${card('Timeline', timeline(history.map(h => ({ type: /sent/i.test(h.text) ? 'sent' : /reply/i.test(h.text) ? 'reply' : 'outreach', text: h.text, time: fmtDateTime(h.at) }))))}
        ${card('Notes', html`<form data-submit="note" class="note-form"><label class="sr" for="o-note">Add a note</label><textarea class="input" id="o-note" rows="2" data-input="note" placeholder="Add a note…">${noteDraft}</textarea><button type="submit" class="btn sm">Add Note</button></form>${o.notes.length ? html`<ul class="notes-stack">${o.notes.map(n => html`<li><p>${n.text}</p><time>${fmtDateTime(n.at)}</time></li>`)}</ul>` : ''}`)}
      </div></div>`;
}

export default {
  title: 'Outreach',
  enter({ query }) {
    if (workspaceId !== getState().activeId) { tab = 'all'; q = ''; page = 1; workspaceId = getState().activeId; }
    const next = query.get('id');
    if (next !== detailId) noteDraft = '';
    detailId = next;
    if (TABS[query.get('tab')]) { tab = query.get('tab'); page = 1; }
  },
  render() {
    const all = db().outreach;
    if (detailId) {
      const o = S.byId(all, detailId);
      return o ? detail(o) : emptyState({ iconName: 'send', title: 'Message not found', text: 'It may have been deleted.', action: linkButton('Back to Outreach', '/app/outreach', { variant: 'primary' }) });
    }
    const needle = q.trim().toLowerCase();
    const list = all.filter(o => TABS[tab][1](o) && (!needle || `${o.subject} ${S.fullName(S.lead(o.leadId))} ${S.companyName(o.companyId)}`.toLowerCase().includes(needle))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const p = paginate(list, page, 15);
    page = p.page;
    const count = key => all.filter(TABS[key][1]).length;
    return html`
      ${pageHead('Outreach', 'Create personalized outreach and organize your sales conversations.', html`${button(`Templates (${db().templates.length})`, { act: 'templates', iconName: 'note' })}${button('Create Template', { act: 'template' })}${button('New Outreach', { act: 'new', variant: 'primary', iconName: 'plus' })}`)}
      ${stats([['Drafts', 'draft'], ['Awaiting Review', 'review'], ['Approved', 'approved'], ['Sent (Simulated)', 'sent'], ['Replies', 'replies']].map(([label, id]) => ({ label, value: count(id), act: 'tab', id, active: tab === id })))}
      <section class="card">
        <div class="card-tabs">${tabs(Object.entries(TABS).map(([id, [label]]) => ({ id, label, count: count(id) })), tab, 'tab', 'Outreach status')}</div>
        <div class="toolbar"><label class="search-box">${icon('search', 15)}<input id="or-q" type="search" value="${q}" data-input="q" placeholder="Search subject, prospect or company" aria-label="Search outreach"></label></div>
        ${list.length ? html`<div class="table-scroll stack-mobile" data-scroll="or-table"><table class="data"><thead><tr><th>Prospect</th><th>Company</th><th>Channel</th><th>Subject</th><th>Status</th><th>Created</th><th>Last Updated</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody>${p.items.map(o => { const name = S.fullName(S.lead(o.leadId)); return html`<tr>
            <td data-label="Prospect" class="c-main"><a class="person" href="/app/outreach?id=${o.id}" data-link>${avatar(name)}<b>${name}</b></a></td><td data-label="Company">${S.companyName(o.companyId)}</td><td data-label="Channel">${o.channel}</td>
            <td data-label="Subject" class="c-clip"><a href="/app/outreach?id=${o.id}" data-link>${o.subject}</a></td><td data-label="Status">${outreachBadge(o.status, K.OUTREACH_STATUS[o.status])}${o.repliedAt ? html` <span class="badge accent">Reply</span>` : ''}</td>
            <td data-label="Created" class="muted">${fmtDate(o.createdAt)}</td><td data-label="Updated" class="muted">${ago(o.updatedAt)}</td>
            <td class="c-actions">${dropdown({ id: `or-${o.id}`, label: `Actions for ${o.subject}`, trigger: html`<span class="btn ghost icon-only">${icon('more', 16)}</span>`, items: html`${menuItem('Open', '', { iconName: 'external', href: `/app/outreach?id=${o.id}` })}${o.status !== 'sent' ? menuItem('Edit', 'row-edit', { iconName: 'edit', id: o.id }) : ''}${menuItem('Copy', 'row-copy', { iconName: 'copy', id: o.id })}${['draft', 'review'].includes(o.status) ? menuItem('Approve (Demo)', 'row-approve', { iconName: 'check', id: o.id }) : ''}${o.status === 'approved' ? menuItem('Mark as Sent (Simulation)', 'row-send', { iconName: 'send', id: o.id }) : ''}${menuItem('Delete', 'row-delete', { iconName: 'trash', id: o.id, tone: 'danger' })}` })}</td></tr>`; })}</tbody></table></div>${pager(p, 'page')}`
          : emptyState({ iconName: 'send', title: needle ? 'No messages match' : `Nothing in ${TABS[tab][0]}`, text: needle ? 'Try a different search.' : 'Create a message to fill this list.', action: needle ? button('Clear search', { act: 'clear', variant: 'primary' }) : button('New Outreach', { act: 'new', variant: 'primary' }) })}
      </section>`;
  },
  on: {
    new: (_, { navigate }) => outreachWizard({ onDone: o => navigate(`/app/outreach?id=${o.id}`) }),
    template: () => templateForm(),
    templates: () => templatesDialog(),
    tab: (el, ctx) => { tab = el.dataset.id; page = 1; ctx.refresh(); },
    clear: (_, ctx) => { q = ''; ctx.refresh(); },
    page: (el, ctx) => { page = Number(el.dataset.id); ctx.refresh(); },
    'row-edit': el => edit(el.dataset.id),
    'row-copy': el => copyMessage(S.byId(db().outreach, el.dataset.id)),
    'row-approve': el => setStatus(el.dataset.id, 'approved', 'Outreach approved (demo)'),
    'row-send': el => simulateSend(el.dataset.id),
    'row-delete': el => remove(el.dataset.id),
    edit: () => edit(detailId),
    approve: () => setStatus(detailId, 'approved', 'Outreach approved (demo)'),
    review: () => setStatus(detailId, 'review', 'Outreach sent to review'),
    unapprove: () => setStatus(detailId, 'draft', 'Moved back to draft'),
    send: () => simulateSend(detailId),
    copy: () => copyMessage(S.byId(db().outreach, detailId)),
    followup: () => followUp(S.byId(db().outreach, detailId)),
    reply: () => { A.simulateIncoming(detailId); toast('Sample reply added to the inbox (simulation)'); },
    remove: async (_, { navigate }) => { const id = detailId; if (await remove(id)) navigate('/app/outreach', { replace: true }); }
  },
  input: { q: (el, ctx) => { q = el.value; page = 1; ctx.refresh(); }, note: el => { noteDraft = el.value; } },
  submit: { note: () => { const text = noteDraft.trim(); if (!text) return toast('Write a note first', 'bad'); noteDraft = ''; A.addOutreachNote(detailId, text); toast('Note added'); } }
};
