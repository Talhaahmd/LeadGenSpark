import { html, pageHead, card, button, linkButton, demoTag, avatar, scoreBadge, stageBadge, priorityBadge, timeline, tabs, emptyState, iconButton, toast } from '../ui.js';
import { chart } from '../charts.js';
import { db, config, getState } from '../store.js';
import * as S from '../selectors.js';
import * as A from '../actions.js';
import { leadForm } from '../forms.js';
import { dailyBrief } from '../ai.js';
import { ago, relativeDay } from '../dates.js';

let range = 30;
const SERIES = [{ key: 'leads', label: 'Leads added' }, { key: 'outreach', label: 'Outreach (simulated)' }, { key: 'replies', label: 'Replies (sample)' }];

export default {
  title: 'Dashboard',
  render({ navigate }) {
    const data = db();
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const name = getState().user.name;
    const first = name === 'Me' ? '' : name.split(' ')[0];
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const pipe = S.pipelineSummary().filter(p => !config().workflow.hiddenStages.includes(p.stage));
    const top = S.priorityLeads(5);
    const todo = data.tasks.filter(t => t.status !== 'completed').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const due = todo.filter(t => S.taskBucket(t) !== 'upcoming');
    const doneToday = data.tasks.filter(t => t.completedAt && new Date(t.completedAt).toDateString() === new Date().toDateString());
    const shown = [...(due.length >= 4 ? due : todo).slice(0, 5), ...doneToday].slice(0, 7);

    return html`
      ${pageHead(first ? `${greeting}, ${first}` : greeting, html`Here’s what’s happening in your sales workspace. <span class="mono today">${today}</span>`,
        html`${linkButton('View Pipeline', '/app/pipeline', { iconName: 'pipeline' })}${button('Add Lead', { act: 'add', variant: 'primary', iconName: 'plus' })}`, demoTag('Demo mode'))}

      <div class="stat-row kpis">${S.dashboardKpis().map(k => html`<a class="stat" href="${k.href}" data-link><span class="stat-label">${k.label}${k.note ? html` <i>(${k.note})</i>` : ''}</span><strong>${k.value.toLocaleString('en-US')}</strong><small class="${k.delta === null ? '' : k.delta >= 0 ? 'up' : 'down'}">${k.delta === null ? 'No earlier period to compare' : `${k.delta >= 0 ? '+' : ''}${k.delta}% vs previous 30 days`}</small></a>`)}</div>

      <div class="grid g-2-1">
        ${card('Sales activity', data.leads.length ? chart('activity', { rows: S.activitySeries(range), series: SERIES, label: `Sales activity over ${range} days` }) : emptyState({ iconName: 'chart', title: 'No activity yet', text: 'Add a lead to start building your activity history.', action: button('Add Lead', { act: 'add', variant: 'primary' }) }),
          { actions: tabs([7, 30, 90].map(n => ({ id: String(n), label: `${n} days` })), String(range), 'range', 'Date range') })}
        ${card('Daily brief', html`<ul class="brief">${dailyBrief(S.briefSummary()).map(line => html`<li><a href="${line.href}" data-link><span class="mono">${line.label}</span><p>${line.text}</p></a></li>`)}</ul>`, { tag: demoTag() })}
      </div>

      ${card('Pipeline overview', html`<div class="pipe-strip" data-scroll="pipe-strip">${pipe.map(p => html`<a href="/app/pipeline?stage=${p.stage}" data-link class="s-${p.stage}"><span>${p.label}</span><strong>${p.count}</strong><small>${S.compactMoney(p.value)}</small></a>`)}</div>`, { actions: html`<a class="link" href="/app/pipeline" data-link>Open pipeline</a>` })}

      <div class="grid g-3-2">
        ${card('Leads worth your attention', top.length ? html`<ul class="priority">${top.map(l => html`<li><a href="/app/leads/${l.id}" data-link>
            ${avatar(S.fullName(l))}
            <span class="p-main"><b>${S.fullName(l)}</b><small>${l.jobTitle} · ${S.companyName(l.companyId)}</small><em>${l.signal || 'Matches parts of your ideal customer profile.'}</em></span>
            <span class="p-side">${scoreBadge(l.score)}${stageBadge(l.status, S.stageLabel(l.status))}</span></a></li>`)}</ul>`
          : emptyState({ iconName: 'users', title: 'No open leads', text: 'Add a lead to see who deserves attention.', action: button('Add Lead', { act: 'add', variant: 'primary' }) }),
          { tag: demoTag('Simulated insights'), flush: true })}
        <div class="stack">
          ${card('Today’s tasks', shown.length ? html`<ul class="task-mini">${shown.map(t => html`<li class="${t.status === 'completed' ? 'done' : ''}"><button type="button" class="tick" data-act="toggle" data-id="${t.id}" aria-pressed="${t.status === 'completed'}" aria-label="${t.status === 'completed' ? 'Reopen' : 'Complete'} ${t.title}"></button><a href="/app/tasks?id=${t.id}" data-link><b>${t.title}</b><small class="${S.taskBucket(t) === 'overdue' ? 'bad-text' : ''}">${t.status === 'completed' ? 'Completed' : `${S.taskBucket(t) === 'overdue' ? 'Overdue · ' : ''}${relativeDay(t.dueDate)}`}</small></a>${priorityBadge(t.priority)}</li>`)}</ul>`
            : emptyState({ iconName: 'tasks', title: 'Nothing due', text: 'Your task list is clear.', action: linkButton('Open Tasks', '/app/tasks') }),
            { actions: html`<a class="link" href="/app/tasks" data-link>All tasks</a>`, flush: true })}
          ${card('Recent activity', timeline(data.activity.slice(0, 7).map(a => ({ type: a.type, text: a.description, time: ago(a.timestamp) })), 'Your demo actions will show here.'))}
        </div>
      </div>`;
  },
  on: {
    add: (_, { navigate }) => leadForm({ onDone: l => navigate(`/app/leads/${l.id}`) }),
    range: (el, ctx) => { range = Number(el.dataset.id); ctx.refresh(); },
    toggle: el => toast(A.toggleTask(el.dataset.id) ? 'Task completed' : 'Task reopened')
  }
};
