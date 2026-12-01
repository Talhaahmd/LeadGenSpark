import { html, pageHead, tabs, card, demoTag, button, emptyState, linkButton } from '../ui.js';
import { chart, donut, bars } from '../charts.js';
import { db, config } from '../store.js';
import * as S from '../selectors.js';
import { leadForm } from '../forms.js';

let range = '30';
const RANGES = [['7', '7 Days'], ['30', '30 Days'], ['90', '90 Days'], ['all', 'All Time']];

export default {
  title: 'Analytics',
  render() {
    const days = range === 'all' ? null : Number(range);
    const head = pageHead('Sales Analytics', 'Understand your sales activity and where opportunities are moving.', tabs(RANGES.map(([id, label]) => ({ id, label })), range, 'range', 'Date range'), demoTag('Demo analytics'));
    if (!db().leads.length) return html`${head}${emptyState({ iconName: 'chart', title: 'Nothing to measure yet', text: 'Add leads and activity to see analytics.', action: button('Add Lead', { act: 'add', variant: 'primary' }) })}`;
    const s = S.periodStats(days);
    const i = S.insights(days);
    const period = days ? `last ${days} days` : 'all time';
    const kpis = [
      ['Leads Added', s.leadsAdded, period],
      ['Qualified Leads', s.qualified, 'of leads added'],
      ['Outreach', s.outreach, 'marked sent (simulation)'],
      ['Reply Rate', `${s.replyRate}%`, `${s.replies} of ${s.outreach} with a sample reply`],
      ['Meetings', s.meetings, 'reached Meeting stage'],
      ['Conversion Rate', `${s.conversion}%`, 'leads added that are Won']
    ];
    const pipe = S.pipelineSummary().filter(p => !config().workflow.hiddenStages.includes(p.stage) || p.count);
    const facts = [
      ['Best-performing source', i.bestSource?.name || '—', i.bestSource?.detail || 'Needs two or more leads from a source'],
      ['Highest-converting stage', i.bestStage?.name || '—', i.bestStage?.detail || 'Needs more opportunities'],
      ['Average lead score', i.avgScore || '—', 'Simulated ICP score'],
      ['Outstanding follow-ups', i.followUps, `${i.overdue} tasks overdue`],
      ['Opportunities at risk', i.risk.length, `Overdue follow-up or no update in ${config().workflow.riskDays} days`]
    ];
    return html`${head}
      <div class="stat-row six">${kpis.map(([label, value, sub]) => html`<div class="stat"><span class="stat-label">${label}</span><strong>${value}</strong><small>${sub}</small></div>`)}</div>
      <div class="grid g-2">
        ${card('Lead Growth', chart('growth', { rows: S.leadGrowth(days), series: [{ key: 'total', label: 'Total leads', cumulative: true }], label: `Total leads, ${period}` }))}
        ${card('Pipeline Distribution', html`${bars(pipe.map(p => ({ label: p.label, value: p.count, detail: S.compactMoney(p.value), href: `/app/pipeline?stage=${p.stage}` })))}<p class="muted small">Current opportunities. Not affected by the date range.</p>`)}
        ${card('Outreach Performance', chart('performance', { type: 'bar', rows: S.performanceSeries(days), series: [{ key: 'outreach', label: 'Outreach' }, { key: 'replies', label: 'Replies' }, { key: 'meetings', label: 'Meetings' }], label: `Outreach, replies and meetings, ${period}` }))}
        ${card('Lead Sources', donut(S.sourceBreakdown(days), 'leads'))}
      </div>
      <div class="grid g-3-2">
        ${card('Additional Insights', html`<dl class="insights">${facts.map(([k, v, d]) => html`<div><dt>${k}</dt><dd>${v}</dd><small>${d}</small></div>`)}</dl>`)}
        ${card('Opportunities at risk', i.risk.length ? html`<ul class="rows tight">${i.risk.slice(0, 6).map(o => html`<li><a href="/app/pipeline?open=${o.id}" data-link><span><b>${o.title}</b><small>${S.stageLabel(o.stage)} · ${S.money(o.value)}</small></span></a></li>`)}</ul>` : emptyState({ iconName: 'check', title: 'Nothing at risk', text: 'All open opportunities are current.', action: linkButton('Open pipeline', '/app/pipeline') }), { flush: i.risk.length > 0 })}
      </div>
      <p class="muted small">Every figure is calculated from the records saved in this browser. Sending and replies are simulated.</p>`;
  },
  on: {
    range: (el, ctx) => { range = el.dataset.id; ctx.refresh(); },
    add: () => leadForm({})
  }
};
