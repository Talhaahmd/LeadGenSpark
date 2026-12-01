import { html, pageHead, button, linkButton, avatar, scoreBadge, stageBadge, priorityBadge, outreachBadge, emptyState, openDialog, confirmDialog, dl, timeline, toast, icon, readForm } from '../ui.js';
import { db, config, getState, subscribe } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { opportunityForm, ownerList } from '../forms.js';
import { fmtDate, fmtDateTime, ago, relativeDay, inSentence, dayKey, DAY } from '../dates.js';

const fresh = () => ({ owner: '', priority: '', value: '', date: '', stage: '' });
let ui = fresh();
let workspaceId = null;
let dragId = null;

const VALUE = { small: ['Under $5,000', v => v < 5000], mid: ['$5,000–$10,000', v => v >= 5000 && v <= 10000], large: ['Over $10,000', v => v > 10000] };
const DATE = { 7: 'Updated in 7 days', 30: 'Updated in 30 days', stale: 'No update in 14+ days', closing: 'Closing within 30 days' };
const dateTest = (o, v) => v === 'stale' ? Date.now() - new Date(o.updatedAt) > 14 * DAY : v === 'closing' ? S.isOpenOpp(o) && o.expectedClose && o.expectedClose <= dayKey(Date.now() + 30 * DAY) : Date.now() - new Date(o.updatedAt) <= Number(v) * DAY;

const matches = o => (!ui.owner || o.owner === ui.owner) && (!ui.priority || o.priority === ui.priority) && (!ui.value || VALUE[ui.value][1](o.value)) && (!ui.date || dateTest(o, ui.date));

function move(id, stage) {
  const o = S.byId(db().opportunities, id);
  if (!o || o.stage === stage) return;
  A.moveOpportunity(id, stage);
  toast(`Opportunity moved to ${S.stageLabel(stage)}`);
}

function card(o) {
  const l = S.lead(o.leadId);
  const last = db().activity.find(a => a.leadId === o.leadId);
  return html`<li class="deal" draggable="true" data-deal="${o.id}">
    <button type="button" class="deal-open" data-act="open" data-id="${o.id}" aria-label="Open ${o.title}">
      <span class="deal-top">${avatar(S.fullName(l))}<span><b>${S.fullName(l)}</b><small>${S.companyName(o.companyId)}</small></span>${scoreBadge(l.score)}</span>
      <span class="deal-value"><strong>${S.money(o.value)}</strong>${priorityBadge(o.priority)}</span>
      <span class="deal-meta">${icon('clock', 12)} ${last ? `Activity ${inSentence(ago(last.timestamp))}` : 'No activity'}</span>
      <span class="deal-meta ${o.nextFollowUp && o.nextFollowUp < dayKey() ? 'bad-text' : ''}">${icon('calendar', 12)} ${o.nextFollowUp ? `Follow-up ${inSentence(relativeDay(o.nextFollowUp))}` : 'No follow-up set'}</span>
    </button>
    <label class="deal-move"><span class="sr">Move ${o.title} to stage</span><select id="move-${o.id}" data-change="move" data-id="${o.id}">${K.STAGES.map(s => html`<option value="${s}" ${s === o.stage ? html`selected` : ''}>${S.stageLabel(s)}</option>`)}</select></label>
  </li>`;
}

function drawer(id, onClosed) {
  let note = '';
  let unsubscribe = null;
  const dialog = openDialog({
    title: 'Opportunity', drawer: true,
    onClose: () => { unsubscribe?.(); onClosed?.(); },
    render: () => {
      const o = S.byId(db().opportunities, id);
      if (!o) return { title: 'Opportunity', body: html`<p>This opportunity no longer exists.</p>` };
      const l = S.lead(o.leadId);
      const outreach = db().outreach.filter(x => x.leadId === o.leadId).slice(0, 4);
      const events = db().activity.filter(a => a.leadId === o.leadId).slice(0, 10);
      return {
        title: o.title, subtitle: `${S.companyName(o.companyId)} · ${S.money(o.value)}`,
        body: html`
          <div class="drawer-stage"><label for="d-stage">Stage</label><select class="select" id="d-stage" data-change="stage">${K.STAGES.map(s => html`<option value="${s}" ${s === o.stage ? html`selected` : ''}>${S.stageLabel(s)}</option>`)}</select></div>
          ${dl([['Contact', html`<a class="link" href="/app/leads/${l.id}" data-link>${S.fullName(l)}</a> · ${l.jobTitle}`], ['Company', html`<a class="link" href="/app/companies/${o.companyId}" data-link>${S.companyName(o.companyId)}</a>`], ['Deal value', S.money(o.value)], ['Probability', `${o.probability}%`], ['Priority', priorityBadge(o.priority)], ['Owner', o.owner], ['Expected close', fmtDate(o.expectedClose, true)], ['Next step', o.nextAction], ['Next follow-up', o.nextFollowUp ? relativeDay(o.nextFollowUp) : '']])}
          <h3>Notes</h3><form data-submit="note" class="note-form"><label class="sr" for="d-note">Add a note</label><textarea class="input" id="d-note" rows="2" placeholder="Add a note…" data-input="note">${note}</textarea><button type="submit" class="btn sm">Add Note</button></form>
          ${o.notes.length ? html`<ul class="notes-stack">${o.notes.map(n => html`<li><p>${n.text}</p><time>${fmtDateTime(n.at)}</time></li>`)}</ul>` : ''}
          <h3>Related outreach</h3>${outreach.length ? html`<ul class="rows tight">${outreach.map(x => html`<li><a href="/app/outreach?id=${x.id}" data-link><span><b>${x.subject}</b><small>${ago(x.updatedAt)}</small></span>${outreachBadge(x.status, K.OUTREACH_STATUS[x.status])}</a></li>`)}</ul>` : html`<p class="muted">No outreach for this contact yet.</p>`}
          <h3>Timeline</h3>${timeline(events.map(a => ({ type: a.type, text: a.description, time: fmtDateTime(a.timestamp) })))}`,
        footer: html`${button('Delete', { act: 'remove', variant: 'danger', iconName: 'trash' })}<span class="spacer"></span>${button('Edit', { act: 'edit', variant: 'primary', iconName: 'edit' })}`
      };
    },
    on: {
      stage: el => move(id, el.value),
      note: el => { note = el.tagName === 'FORM' ? note : el.value; },
      edit: () => opportunityForm({ opportunity: S.byId(db().opportunities, id) }),
      remove: async (_, d) => {
        if (!(await confirmDialog({ title: 'Delete opportunity?', message: 'The contact stays in your leads. This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
        d.close(); A.deleteOpportunity(id); toast('Opportunity deleted');
      }
    }
  });
  /* the note form's submit shares the name with its input handler */
  dialog.el.addEventListener('submit', e => {
    e.preventDefault();
    const text = note.trim();
    if (!text) return;
    note = '';
    A.addOpportunityNote(id, text);
    toast('Note added');
  });
  unsubscribe = subscribe(() => dialog.paint());
}

function settingsDialog() {
  const w = config().workflow;
  openDialog({
    title: 'Pipeline Settings', size: 'wide', subtitle: 'Rename stages, set default probabilities and choose which columns show.',
    body: html`<form data-submit="save" novalidate><table class="stage-table"><thead><tr><th>Stage name</th><th>Probability %</th><th>Show column</th></tr></thead><tbody>${K.STAGES.map(s => {
      const count = db().opportunities.filter(o => o.stage === s).length;
      return html`<tr><td><input class="input" name="label-${s}" value="${w.stageLabels[s]}" maxlength="24" aria-label="Name for ${K.STAGE_LABELS[s]} stage" required></td><td><input class="input" type="number" min="0" max="100" name="prob-${s}" value="${w.probabilities[s]}" aria-label="Probability for ${K.STAGE_LABELS[s]}"></td><td><label class="check"><input type="checkbox" name="show-${s}" ${w.hiddenStages.includes(s) ? '' : html`checked`} ${count ? html`disabled` : ''}><span>${count ? `${count} cards` : 'Empty'}</span></label></td></tr>`;
    })}</tbody></table><p class="muted">Columns that contain cards can’t be hidden.</p></form>`,
    footer: html`${button('Reset names', { act: 'defaults', variant: 'ghost' })}<span class="spacer"></span>${button('Cancel', { act: 'dialog-close' })}${button('Save', { act: 'go', variant: 'primary' })}`,
    on: {
      go: (_, d) => d.$('form').requestSubmit(),
      defaults: (_, d) => K.STAGES.forEach(s => { d.$(`[name="label-${s}"]`).value = K.STAGE_LABELS[s]; d.$(`[name="prob-${s}"]`).value = K.STAGE_PROBABILITY[s]; }),
      save: (form, d) => {
        const v = readForm(form);
        const stageLabels = {}, probabilities = {}, hiddenStages = [];
        for (const s of K.STAGES) {
          stageLabels[s] = v[`label-${s}`] || K.STAGE_LABELS[s];
          probabilities[s] = Math.min(100, Math.max(0, Number(v[`prob-${s}`]) || 0));
          const box = form.elements[`show-${s}`];
          if (!box.disabled && !box.checked) hiddenStages.push(s);
        }
        d.close();
        A.updateConfig({ workflow: { ...config().workflow, stageLabels, probabilities, hiddenStages } });
        toast('Pipeline settings saved');
      }
    }
  });
}

/* Drag and drop is delegated once; the stage menu on each card covers touch and keyboard. */
document.addEventListener('dragstart', e => {
  const deal = e.target.closest?.('[data-deal]');
  if (!deal) return;
  dragId = deal.dataset.deal;
  e.dataTransfer.setData('text/plain', dragId);
  e.dataTransfer.effectAllowed = 'move';
  deal.classList.add('dragging');
});
document.addEventListener('dragend', e => { e.target.closest?.('[data-deal]')?.classList.remove('dragging'); dragId = null; document.querySelectorAll('.column.over').forEach(c => c.classList.remove('over')); });
document.addEventListener('dragover', e => {
  const column = e.target.closest?.('[data-column]');
  if (!column || !dragId) return;
  e.preventDefault();
  document.querySelectorAll('.column.over').forEach(c => c !== column && c.classList.remove('over'));
  column.classList.add('over');
});
document.addEventListener('drop', e => {
  const column = e.target.closest?.('[data-column]');
  if (!column || !dragId) return;
  e.preventDefault();
  column.classList.remove('over');
  move(dragId, column.dataset.column);
  dragId = null;
});

export default {
  title: 'Pipeline',
  enter({ query }) {
    if (workspaceId !== getState().activeId) { ui = fresh(); workspaceId = getState().activeId; }
    const stage = query.get('stage');
    ui.stage = K.STAGES.includes(stage) ? stage : '';
    if (ui.stage) Object.assign(ui, { owner: '', priority: '', value: '', date: '' });
  },
  entered({ query, navigate }) {
    const id = query.get('open');
    if (id && S.byId(db().opportunities, id)) drawer(id);
  },
  render() {
    const all = db().opportunities;
    const list = all.filter(matches);
    const summary = S.pipelineSummary(list).filter(s => ui.stage ? s.stage === ui.stage : !config().workflow.hiddenStages.includes(s.stage) || s.count);
    const open = list.filter(S.isOpenOpp);
    const filtered = ui.owner || ui.priority || ui.value || ui.date || ui.stage;
    const filter = (key, label, choices) => html`<select class="select auto" id="pl-${key}" data-change="filter" data-id="${key}" aria-label="Filter by ${label}"><option value="">${label}: all</option>${choices.map(([v, t]) => html`<option value="${v}" ${ui[key] === v ? html`selected` : ''}>${t}</option>`)}</select>`;
    return html`
      ${pageHead('Sales Pipeline', 'Track opportunities from first contact to closed deal.', html`${button('Pipeline Settings', { act: 'settings', iconName: 'settings' })}${button('Add Opportunity', { act: 'add', variant: 'primary', iconName: 'plus' })}`)}
      <div class="toolbar bare">
        ${filter('owner', 'Owner', ownerList().map(o => [o, o]))}${filter('priority', 'Priority', K.PRIORITIES.map(p => [p, p]))}${filter('value', 'Deal value', Object.entries(VALUE).map(([k, v]) => [k, v[0]]))}${filter('date', 'Date', Object.entries(DATE))}
        ${ui.stage ? html`<button type="button" class="filter-chip" data-act="unstage">Stage: ${S.stageLabel(ui.stage)} ${icon('x', 12)}</button>` : ''}
        ${filtered ? html`<button type="button" class="link" data-act="clear">Clear Filters</button>` : ''}
        <span class="spacer"></span><span class="mono muted">${list.length} deals · ${S.money(open.reduce((a, o) => a + o.value, 0))} open · ${S.money(Math.round(open.reduce((a, o) => a + o.value * o.probability / 100, 0)))} weighted</span>
      </div>
      ${!list.length ? emptyState(all.length ? { iconName: 'filter', title: 'No opportunities match', text: 'Try different filters.', action: button('Clear Filters', { act: 'clear', variant: 'primary' }) } : { iconName: 'pipeline', title: 'Your pipeline is empty', text: 'Add an opportunity for one of your leads.', action: button('Add Opportunity', { act: 'add', variant: 'primary' }) })
      : html`<div class="board ${ui.stage ? 'single' : ''}" data-scroll="board">${summary.map(s => {
        const items = list.filter(o => o.stage === s.stage).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return html`<section class="column s-${s.stage}" data-column="${s.stage}" aria-label="${s.label}"><header><h2>${s.label}</h2><span class="count">${s.count}</span><small>${S.money(s.value)}</small></header><ul>${items.map(card)}</ul>${items.length ? '' : html`<p class="column-empty">Drop a card here</p>`}</section>`;
      })}</div>`}`;
  },
  on: {
    add: () => opportunityForm({ defaults: ui.stage ? { stage: ui.stage } : {} }),
    settings: () => settingsDialog(),
    open: el => drawer(el.dataset.id),
    clear: (_, ctx) => { const hadStage = ui.stage; ui = fresh(); hadStage ? ctx.navigate('/app/pipeline', { replace: true }) : ctx.refresh(); },
    unstage: (_, { navigate }) => navigate('/app/pipeline', { replace: true })
  },
  change: {
    filter: (el, ctx) => { ui[el.dataset.id] = el.value; ctx.refresh(); },
    move: el => move(el.dataset.id, el.value)
  }
};
