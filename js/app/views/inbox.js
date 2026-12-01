import { html, pageHead, tabs, button, linkButton, avatar, stageBadge, scoreBadge, emptyState, icon, card, dl, confirmDialog, copyText, toast, demoTag, iconButton } from '../ui.js';
import { db, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import { taskForm, outreachWizard } from '../forms.js';
import { fmtDateTime, ago } from '../dates.js';

const TABS = {
  all: ['All', c => c.status !== 'archived'],
  unread: ['Unread', c => c.unread && c.status !== 'archived'],
  replies: ['Replies', c => c.status !== 'archived' && c.messages.some(m => m.from === 'them')],
  archived: ['Archived', c => c.status === 'archived']
};
let tab = 'all', q = '', selected = null, showDetails = true, workspaceId = null;
const drafts = new Map();

function matches(c) {
  const needle = q.trim().toLowerCase();
  return TABS[tab][1](c) && (!needle || `${c.subject} ${S.fullName(S.lead(c.leadId))} ${S.companyName(c.companyId)} ${c.messages.map(m => m.body).join(' ')}`.toLowerCase().includes(needle));
}
const sorted = () => [...db().conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
function open(id) {
  selected = id;
  const c = S.byId(db().conversations, id);
  if (c?.unread) A.patchConversation(id, { unread: false });
}

export default {
  title: 'Inbox',
  enter({ query }) {
    if (workspaceId !== getState().activeId) { tab = 'all'; q = ''; selected = null; drafts.clear(); workspaceId = getState().activeId; }
    if (TABS[query.get('tab')]) tab = query.get('tab');
    selected = query.get('id') || null;
  },
  entered() { if (selected) open(selected); },
  render() {
    const all = sorted();
    const list = all.filter(matches);
    /* keep the open conversation visible even after it is read or filtered */
    const c = selected && S.byId(all, selected);
    const l = c && S.lead(c.leadId);

    return html`
      ${pageHead('Inbox', 'A simulated email workspace. No mailbox is connected and nothing is sent.', '', demoTag('Simulated inbox'))}
      <div class="inbox ${c ? 'viewing' : ''} ${c && showDetails ? 'with-details' : ''}">
        <section class="inbox-list" aria-label="Conversations">
          ${tabs(Object.entries(TABS).map(([id, [label, test]]) => ({ id, label, count: all.filter(test).length })), tab, 'tab', 'Inbox folders')}
          <label class="search-box">${icon('search', 15)}<input id="in-q" type="search" value="${q}" data-input="q" placeholder="Search conversations" aria-label="Search conversations"></label>
          <ul data-scroll="conversations">${list.length ? list.map(x => { const lead = S.lead(x.leadId), name = S.fullName(lead); return html`<li><button type="button" data-act="open" data-id="${x.id}" class="${x.id === selected ? 'on' : ''} ${x.unread ? 'unread' : ''}" aria-current="${x.id === selected}">
            ${avatar(name)}<span class="conv-main"><span class="conv-top"><b>${name}</b><time>${ago(x.updatedAt)}</time></span><small>${S.companyName(x.companyId)}</small><span class="conv-subject">${x.subject}</span><span class="conv-preview">${x.messages.at(-1)?.body.replace(/\s+/g, ' ').slice(0, 90)}</span>${stageBadge(lead.status, S.stageLabel(lead.status))}</span>${x.unread ? html`<i class="unread-dot" aria-label="Unread"></i>` : ''}</button></li>`; })
            : html`<li>${emptyState({ iconName: 'inbox', title: q ? 'No matches' : `Nothing in ${TABS[tab][0]}`, text: q ? 'Try another search.' : 'Mark outreach as sent in simulation to start a conversation.', action: q ? button('Clear search', { act: 'clear' }) : linkButton('Open Outreach', '/app/outreach?tab=approved') })}</li>`}</ul>
        </section>

        <section class="inbox-thread" aria-label="Conversation">
          ${c ? html`
            <header>
              <button type="button" class="btn ghost icon-only inbox-back" data-act="back" aria-label="Back to conversations">${icon('left', 18)}</button>
              ${avatar(S.fullName(l))}<div><h2>${c.subject}</h2><p><a href="/app/leads/${l.id}" data-link>${S.fullName(l)}</a> · ${S.companyName(c.companyId)}</p></div>
              <span class="spacer"></span>
              ${iconButton('mail', 'Mark as unread', 'mark-unread')}${iconButton('archive', c.status === 'archived' ? 'Move to inbox' : 'Archive', 'archive')}${iconButton('panel', showDetails ? 'Hide contact details' : 'Show contact details', 'details', { 'aria-pressed': String(showDetails) })}
            </header>
            <div class="messages" data-scroll="messages-${c.id}">${c.messages.map(m => html`<article class="message ${m.from}"><header><b>${m.author}</b>${m.from === 'me' ? html`<span class="mono">Not delivered · demo</span>` : html`<span class="mono">Sample message</span>`}<time>${fmtDateTime(m.at)}</time></header><pre>${m.body}</pre></article>`)}</div>
            <form class="composer" data-submit="send">
              <label class="sr" for="reply-box">Reply to ${S.fullName(l)}</label>
              <textarea class="input" id="reply-box" rows="4" data-input="reply" placeholder="Write a reply to ${l.firstName}…">${drafts.get(c.id) || ''}</textarea>
              <div class="row-actions">${button('Create Follow-up', { act: 'followup', iconName: 'calendar' })}${button('Copy', { act: 'copy', iconName: 'copy' })}<span class="spacer"></span><button type="submit" class="btn primary">${icon('send', 15)}<span>Send Reply (Simulation)</span></button></div>
            </form>`
          : emptyState({ iconName: 'mail', title: 'Select a conversation', text: 'Pick one from the list to read it and draft a reply.', action: list[0] ? button('Open the latest', { act: 'open', variant: 'primary', attrs: { 'data-id': list[0].id } }) : button('New Outreach', { act: 'new', variant: 'primary' }) })}
        </section>

        ${c && showDetails ? html`<aside class="inbox-details" aria-label="Contact details">
          <div class="contact-card">${avatar(S.fullName(l), { size: 'lg' })}<b>${S.fullName(l)}</b><small>${l.jobTitle}</small><p>${scoreBadge(l.score)}${stageBadge(l.status, S.stageLabel(l.status))}</p></div>
          ${dl([['Email', l.email], ['Company', S.companyName(l.companyId)], ['Industry', l.industry], ['Location', l.location], ['Owner', l.owner], ['Open tasks', db().tasks.filter(t => t.leadId === l.id && t.status !== 'completed').length]])}
          ${linkButton('View lead', `/app/leads/${l.id}`)}</aside>` : ''}
      </div>`;
  },
  on: {
    tab: (el, ctx) => { tab = el.dataset.id; selected = null; ctx.refresh(); },
    open: (el, ctx) => { open(el.dataset.id); ctx.refresh(); },
    back: (_, ctx) => { selected = null; ctx.refresh(); },
    clear: (_, ctx) => { q = ''; ctx.refresh(); },
    new: () => outreachWizard({}),
    details: (_, ctx) => { showDetails = !showDetails; ctx.refresh(); },
    'mark-unread': (_, ctx) => { const id = selected; selected = null; A.patchConversation(id, { unread: true }); toast('Marked as unread'); ctx.refresh(); },
    archive: (_, ctx) => {
      const c = S.byId(db().conversations, selected);
      const archived = c.status === 'archived';
      selected = null;
      A.patchConversation(c.id, { status: archived ? 'open' : 'archived', unread: false });
      toast(archived ? 'Moved to inbox' : 'Conversation archived');
      ctx.refresh();
    },
    followup: () => { const c = S.byId(db().conversations, selected); taskForm({ defaults: { leadId: c.leadId, type: 'Follow-up', title: `Follow up with ${S.lead(c.leadId).firstName}` } }); },
    copy: () => {
      const c = S.byId(db().conversations, selected);
      const draft = drafts.get(c.id)?.trim();
      copyText(draft || c.messages.map(m => `${m.author} — ${fmtDateTime(m.at)}\n${m.body}`).join('\n\n---\n\n'), draft ? 'Reply copied' : 'Conversation copied');
    }
  },
  input: { q: (el, ctx) => { q = el.value; ctx.refresh(); }, reply: el => drafts.set(selected, el.value) },
  submit: {
    send: async () => {
      const id = selected;
      const body = drafts.get(id)?.trim();
      if (!body) return toast('Write a reply first', 'bad');
      if (!(await confirmDialog({ title: 'Send reply (simulation)', message: 'Demo mode — this reply will not be sent to a real recipient. It will be added to this conversation only.', confirmLabel: 'Add demo reply' }))) return;
      drafts.delete(id);
      A.sendReply(id, body);
      toast('Demo reply added');
    }
  }
};
