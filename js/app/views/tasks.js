import { html, pageHead, stats, tabs, button, priorityBadge, emptyState, icon, dropdown, menuItem, openDialog, confirmDialog, dl, toast } from '../ui.js';
import { db, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import * as K from '../constants.js';
import { taskForm } from '../forms.js';
import { relativeDay, fmtDate, dayKey, dayFromNow, parseDay, addDays } from '../dates.js';

const BUCKETS = { today: 'Due Today', overdue: 'Overdue', upcoming: 'Upcoming', completed: 'Completed' };
let view = 'list', filter = 'open', priority = '', month = null, dragId = null, workspaceId = null;

const byDue = (a, b) => a.dueDate.localeCompare(b.dueDate) || K.PRIORITIES.indexOf(a.priority) - K.PRIORITIES.indexOf(b.priority);
const visible = () => db().tasks.filter(t => (!priority || t.priority === priority)).sort(byDue);

function toggle(id) { toast(A.toggleTask(id) ? 'Task completed' : 'Task reopened'); }
async function remove(id) {
  if (!(await confirmDialog({ title: 'Delete task?', message: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return false;
  A.deleteTask(id); toast('Task deleted'); return true;
}

function details(id) {
  const t = S.byId(db().tasks, id);
  if (!t) return;
  openDialog({
    title: t.title, subtitle: `${t.type} · ${t.status === 'completed' ? 'Completed' : BUCKETS[S.taskBucket(t)]}`,
    body: html`${t.description ? html`<p>${t.description}</p>` : ''}${dl([['Related lead', t.leadId ? html`<a class="link" href="/app/leads/${t.leadId}" data-link>${S.fullName(S.lead(t.leadId))}</a>` : ''], ['Related company', t.companyId ? html`<a class="link" href="/app/companies/${t.companyId}" data-link>${S.companyName(t.companyId)}</a>` : ''], ['Due date', fmtDate(t.dueDate, true)], ['Priority', priorityBadge(t.priority)], ['Owner', t.owner], ['Created', fmtDate(t.createdAt, true)]])}`,
    footer: html`${button('Delete', { act: 'del', variant: 'danger' })}<span class="spacer"></span>${button('Edit', { act: 'edit' })}${button(t.status === 'completed' ? 'Reopen task' : 'Complete task', { act: 'done', variant: 'primary' })}`,
    on: {
      del: async (_, d) => { if (await remove(id)) d.close(); },
      edit: (_, d) => { d.close(); taskForm({ task: S.byId(db().tasks, id) }); },
      done: (_, d) => { d.close(); toggle(id); }
    }
  });
}

const tick = t => html`<button type="button" class="tick" data-act="toggle" data-id="${t.id}" aria-pressed="${t.status === 'completed'}" aria-label="${t.status === 'completed' ? 'Reopen' : 'Complete'} ${t.title}"></button>`;
const menu = t => dropdown({ id: `tk-${t.id}`, label: `Actions for ${t.title}`, trigger: html`<span class="btn ghost icon-only">${icon('more', 16)}</span>`, items: html`${menuItem('View', 'view-task', { iconName: 'external', id: t.id })}${menuItem('Edit', 'edit', { iconName: 'edit', id: t.id })}${menuItem(t.status === 'completed' ? 'Reopen' : 'Complete', 'toggle', { iconName: 'check', id: t.id })}${menuItem('Delete', 'delete', { iconName: 'trash', id: t.id, tone: 'danger' })}` });

function listView(tasks) {
  const list = tasks.filter(t => filter === 'all' ? true : filter === 'open' ? t.status !== 'completed' : S.taskBucket(t) === filter);
  if (filter === 'completed') list.reverse();
  if (!list.length) return emptyState({ iconName: 'tasks', title: 'No tasks here', text: 'Create a task or change the filter.', action: button('Create Task', { act: 'new', variant: 'primary', iconName: 'plus' }) });
  return html`<div class="table-scroll stack-mobile" data-scroll="tasks"><table class="data tasks"><thead><tr><th class="c-check"><span class="sr">Done</span></th><th>Task</th><th>Related Lead</th><th>Related Company</th><th>Due Date</th><th>Priority</th><th>Status</th><th>Owner</th><th><span class="sr">Actions</span></th></tr></thead>
    <tbody>${list.map(t => { const b = S.taskBucket(t); return html`<tr class="${t.status === 'completed' ? 'done' : ''}"><td class="c-check">${tick(t)}</td>
      <td data-label="Task" class="c-main"><button type="button" class="cell-link" data-act="view-task" data-id="${t.id}">${t.title}</button><small class="muted">${t.type}</small></td>
      <td data-label="Lead">${t.leadId ? html`<a href="/app/leads/${t.leadId}" data-link>${S.fullName(S.lead(t.leadId))}</a>` : '—'}</td>
      <td data-label="Company">${t.companyId ? html`<a href="/app/companies/${t.companyId}" data-link>${S.companyName(t.companyId)}</a>` : '—'}</td>
      <td data-label="Due"><input type="date" class="inline-input ${b === 'overdue' ? 'bad-text' : ''}" id="due-${t.id}" value="${t.dueDate}" data-change="due" data-id="${t.id}" aria-label="Due date for ${t.title}"></td>
      <td data-label="Priority"><select class="inline-input p-${t.priority}" id="pri-${t.id}" data-change="priority" data-id="${t.id}" aria-label="Priority for ${t.title}">${K.PRIORITIES.map(p => html`<option ${p === t.priority ? html`selected` : ''}>${p}</option>`)}</select></td>
      <td data-label="Status"><span class="badge ${b === 'completed' ? 'good' : b === 'overdue' ? 'bad' : b === 'today' ? 'warn' : 'neutral'}">${b === 'completed' ? 'Completed' : b === 'overdue' ? 'Overdue' : b === 'today' ? 'Due today' : 'Open'}</span></td>
      <td data-label="Owner">${t.owner}</td><td class="c-actions">${menu(t)}</td></tr>`; })}</tbody></table></div>`;
}

function boardView(tasks) {
  return html`<div class="board tasks-board" data-scroll="task-board">${['overdue', 'today', 'upcoming', 'completed'].map(b => {
    let list = tasks.filter(t => S.taskBucket(t) === b);
    if (b === 'completed') list = list.reverse().slice(0, 12);
    return html`<section class="column" data-bucket="${b}" aria-label="${BUCKETS[b]}"><header><h2>${BUCKETS[b]}</h2><span class="count">${tasks.filter(t => S.taskBucket(t) === b).length}</span></header><ul>${list.map(t => html`<li class="deal task-card" draggable="true" data-task="${t.id}"><div class="task-top">${tick(t)}<button type="button" class="cell-link" data-act="view-task" data-id="${t.id}">${t.title}</button>${menu(t)}</div><p>${t.leadId ? S.fullName(S.lead(t.leadId)) : 'No related lead'}</p><p class="deal-value"><span class="${b === 'overdue' ? 'bad-text' : 'muted'}">${relativeDay(t.dueDate)}</span>${priorityBadge(t.priority)}</p></li>`)}</ul>${list.length ? '' : html`<p class="column-empty">${b === 'overdue' ? 'Nothing overdue' : 'Drop a task here'}</p>`}</section>`;
  })}</div>`;
}

function calendarView(tasks) {
  month ||= dayKey().slice(0, 7);
  const first = parseDay(`${month}-01`);
  const start = addDays(-((first.getDay() + 6) % 7), first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(i, start));
  const title = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const agenda = tasks.filter(t => t.dueDate.startsWith(month));
  return html`<div class="cal-head">${button('', { act: 'month', iconName: 'left', variant: 'icon-only', attrs: { 'data-id': '-1', 'aria-label': 'Previous month' } })}<h2>${title}</h2>${button('', { act: 'month', iconName: 'right', variant: 'icon-only', attrs: { 'data-id': '1', 'aria-label': 'Next month' } })}${button('This month', { act: 'month', small: true, attrs: { 'data-id': '0' } })}</div>
    <div class="calendar">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => html`<div class="cal-dow mono">${d}</div>`)}${cells.map(d => { const key = dayKey(d); const items = tasks.filter(t => t.dueDate === key); return html`<div class="cal-day ${key.startsWith(month) ? '' : 'out'} ${key === dayKey() ? 'today' : ''}"><button type="button" class="cal-num" data-act="new-on" data-id="${key}" aria-label="Create task on ${fmtDate(key)}">${d.getDate()}</button>${items.slice(0, 3).map(t => html`<button type="button" class="cal-task p-${t.priority} ${t.status === 'completed' ? 'done' : ''}" data-act="view-task" data-id="${t.id}">${t.title}</button>`)}${items.length > 3 ? html`<span class="muted small">+${items.length - 3} more</span>` : ''}</div>`; })}</div>
    <ul class="cal-agenda rows tight">${agenda.length ? agenda.map(t => html`<li><button type="button" data-act="view-task" data-id="${t.id}"><span><b>${t.title}</b><small>${fmtDate(t.dueDate)} · ${t.status === 'completed' ? 'Completed' : t.priority}</small></span></button></li>`) : html`<li class="muted">No tasks this month.</li>`}</ul>`;
}

document.addEventListener('dragstart', e => { const card = e.target.closest?.('[data-task]'); if (card) { dragId = card.dataset.task; e.dataTransfer.setData('text/plain', dragId); } });
document.addEventListener('dragover', e => { if (dragId && e.target.closest?.('[data-bucket]')) e.preventDefault(); });
document.addEventListener('dragend', () => { dragId = null; });
document.addEventListener('drop', e => {
  const column = e.target.closest?.('[data-bucket]');
  if (!column || !dragId) return;
  e.preventDefault();
  const t = S.byId(db().tasks, dragId), to = column.dataset.bucket;
  dragId = null;
  if (!t || S.taskBucket(t) === to) return;
  if (to === 'completed') return toggle(t.id);
  if (to === 'overdue') return toast('Choose a past due date to mark a task overdue', 'bad');
  if (t.status === 'completed') A.toggleTask(t.id);
  A.saveTask({ ...t, dueDate: to === 'today' ? dayKey() : dayFromNow(3) });
  toast('Task rescheduled');
});

export default {
  title: 'Tasks & Follow-ups',
  enter() { if (workspaceId !== getState().activeId) { view = 'list'; filter = 'open'; priority = ''; month = null; workspaceId = getState().activeId; } },
  entered({ query }) { if (query.get('id')) details(query.get('id')); },
  render() {
    const counts = S.taskCounts();
    const tasks = visible();
    return html`
      ${pageHead('Tasks & Follow-ups', 'Keep every opportunity moving forward.', html`${button('View Calendar', { act: 'calendar', iconName: 'calendar' })}${button('Create Task', { act: 'new', variant: 'primary', iconName: 'plus' })}`)}
      ${stats(Object.entries(BUCKETS).map(([id, label]) => ({ label, value: counts[id], act: 'bucket', id, active: view === 'list' && filter === id })))}
      <section class="card">
        <div class="card-tabs">${tabs([{ id: 'list', label: 'List' }, { id: 'board', label: 'Board' }, { id: 'calendar', label: 'Calendar' }], view, 'view', 'Task views')}</div>
        <div class="toolbar">
          ${view === 'list' ? html`<select class="select auto" id="tk-filter" data-change="filter" aria-label="Filter tasks">${[['open', 'All open'], ['today', 'Today'], ['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['completed', 'Completed'], ['all', 'Everything']].map(([v, t]) => html`<option value="${v}" ${v === filter ? html`selected` : ''}>${t}</option>`)}</select>` : ''}
          <select class="select auto" id="tk-priority" data-change="priority-filter" aria-label="Filter by priority"><option value="">Priority: all</option>${K.PRIORITIES.map(p => html`<option ${p === priority ? html`selected` : ''}>${p}</option>`)}</select>
        </div>
        ${view === 'list' ? listView(tasks) : view === 'board' ? boardView(tasks) : calendarView(tasks)}
      </section>`;
  },
  on: {
    new: () => taskForm(),
    'new-on': el => taskForm({ defaults: { dueDate: el.dataset.id } }),
    calendar: (_, ctx) => { view = 'calendar'; ctx.refresh(); },
    view: (el, ctx) => { view = el.dataset.id; ctx.refresh(); },
    bucket: (el, ctx) => { view = 'list'; filter = el.dataset.id; ctx.refresh(); },
    month: (el, ctx) => { const step = Number(el.dataset.id); month = step ? dayKey(new Date(parseDay(`${month}-01`).getFullYear(), parseDay(`${month}-01`).getMonth() + step, 1)).slice(0, 7) : dayKey().slice(0, 7); ctx.refresh(); },
    toggle: el => toggle(el.dataset.id),
    edit: el => taskForm({ task: S.byId(db().tasks, el.dataset.id) }),
    delete: el => remove(el.dataset.id),
    'view-task': el => details(el.dataset.id)
  },
  change: {
    filter: (el, ctx) => { filter = el.value; ctx.refresh(); },
    'priority-filter': (el, ctx) => { priority = el.value; ctx.refresh(); },
    due: el => { if (!el.value) return; A.saveTask({ ...S.byId(db().tasks, el.dataset.id), dueDate: el.value }); toast('Due date updated'); },
    priority: el => { A.saveTask({ ...S.byId(db().tasks, el.dataset.id), priority: el.value }); toast('Priority updated'); }
  }
};
