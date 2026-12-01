/* Report layout and the staged "research" progress shared by the research and detail screens. */
import { html, icon } from '../ui.js';
import { fmtDateTime } from '../dates.js';

export const STEPS = ['Reviewing company profile', 'Identifying products and services', 'Understanding target market', 'Finding potential challenges', 'Identifying outreach opportunities'];
const STEP_MS = 520;

/* Calls onStep(i) for each stage, then done(). Returns a cancel function. */
export function runSteps(onStep, done) {
  const timers = STEPS.map((_, i) => setTimeout(() => onStep(i), i * STEP_MS));
  timers.push(setTimeout(done, STEPS.length * STEP_MS));
  return () => timers.forEach(clearTimeout);
}

export const progress = active => html`<div class="progress-card" role="status">
  <p class="mono">Simulated research · no web requests</p>
  <ol class="research-steps">${STEPS.map((s, i) => html`<li class="${i < active ? 'done' : i === active ? 'on' : ''}"><span>${i < active ? icon('check', 12) : ''}</span>${s}</li>`)}</ol>
  <div class="bar"><i style="width:${(active + 1) / STEPS.length * 100}%"></i></div></div>`;

const list = items => html`<ul>${items.map(i => html`<li>${i}</li>`)}</ul>`;

export const report = r => html`<article class="report">
  <header><span class="demo-tag mono">Demo research · generated from sample data</span><span class="muted">${fmtDateTime(r.generatedAt)}</span></header>
  <div class="report-grid">
    <section class="wide"><h3>Company Overview</h3><p>${r.overview}</p></section>
    <section><h3>What They Do</h3>${list(r.whatTheyDo)}</section>
    <section><h3>Potential Challenges</h3>${list(r.challenges)}</section>
    <section><h3>Growth Signals</h3>${list(r.signals)}</section>
    <section><h3>Relevant Decision-Makers</h3><p class="tags">${r.decisionMakers.map(d => html`<span>${d}</span>`)}</p></section>
    <section class="wide"><h3>Outreach Opportunities</h3>${list(r.opportunities)}</section>
    <section class="wide starter"><h3>Suggested Conversation Starter</h3><blockquote>${r.starter}</blockquote></section>
    <section class="wide"><h3>Research Confidence <span class="muted">(simulated)</span></h3><div class="confidence"><div class="bar"><i style="width:${Number(r.confidence)}%"></i></div><b>${r.confidence}%</b></div><p class="muted">An illustrative value. It doesn’t measure accuracy, and no web research was performed.</p></section>
  </div></article>`;
