/* DEMO AI. Deterministic templates over local sample data: no model, no network,
   no web research. Every surface that shows this output labels it as simulated. */
import { addDays, dayKey, fmtDate } from './dates.js';

export const hash = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pick = (list, seed, offset = 0) => list[(seed + offset) % list.length];
const take = (list, seed, n) => Array.from({ length: Math.min(n, list.length) }, (_, i) => pick(list, seed, i));
export const firstSentence = text => (String(text || '').trim().match(/^[^.!?\n]+[.!?]?/)?.[0] || '').trim();
/* lower-case an industry for mid-sentence use without breaking acronyms */
export const inProse = industry => industry === 'SaaS' ? 'SaaS' : String(industry || '').toLowerCase();
const article = word => /^[aeiou]/i.test(word) ? 'an' : 'a';
const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);
export const possessive = name => `${name}${/s$/i.test(name) ? '’' : '’s'}`;
const withStop = s => /[.!?]$/.test(s) ? s : `${s}.`;

const INDUSTRY = {
  SaaS: { does: 'Subscription software sold to business teams', market: 'B2B teams buying on annual and monthly plans', pains: ['Onboarding and support work grows faster than headcount', 'Pipeline data is split across several tools', 'Trial users are not followed up consistently'], area: 'customer onboarding' },
  Technology: { does: 'Technology products and implementation services', market: 'Mid-market IT and operations buyers', pains: ['Delivery handoffs rely on spreadsheets', 'Long evaluation cycles stall without follow-up', 'Reporting takes manual effort each week'], area: 'delivery operations' },
  Healthcare: { does: 'Services and software for care providers', market: 'Clinics and provider groups', pains: ['Administrative work takes time from patient-facing staff', 'Intake information is re-entered by hand', 'Compliance steps slow down new processes'], area: 'patient intake' },
  Finance: { does: 'Financial services for businesses', market: 'Finance teams at growing companies', pains: ['Document collection delays client onboarding', 'Review queues are managed by email', 'Audit trails are assembled manually'], area: 'client onboarding' },
  'Real Estate': { does: 'Property sales, leasing and management', market: 'Owners, tenants and investors', pains: ['Enquiries go cold when replies are slow', 'Listing updates are repeated across channels', 'Viewing schedules are coordinated by hand'], area: 'enquiry handling' },
  'E-commerce': { does: 'Online retail with direct-to-customer sales', market: 'Consumers and repeat buyers', pains: ['Support volume spikes around promotions', 'Catalogue updates are time-consuming', 'Retention follow-ups are inconsistent'], area: 'order support' },
  Education: { does: 'Training and learning programmes', market: 'Learners, schools and employers', pains: ['Enrolment questions are answered one at a time', 'Course administration is spread across tools', 'Prospective learners drop off before applying'], area: 'enrolment' },
  Manufacturing: { does: 'Industrial production and supply', market: 'Distributors and industrial buyers', pains: ['Quotes take days to prepare', 'Order status is chased by phone and email', 'Planning relies on disconnected spreadsheets'], area: 'quoting' },
  Marketing: { does: 'Campaign, content and growth services', market: 'Brands and in-house marketing teams', pains: ['Client reporting is rebuilt every month', 'New business outreach pauses during delivery', 'Briefs arrive in inconsistent formats'], area: 'client reporting' },
  'Professional Services': { does: 'Expert advisory and project work', market: 'Business leaders buying specialist help', pains: ['Proposal writing pulls senior people off delivery', 'Referrals are the main source of new work', 'Follow-ups depend on individual memory'], area: 'proposal preparation' },
  Retail: { does: 'Multi-location retail', market: 'Local shoppers and loyalty members', pains: ['Store reporting is collected manually', 'Supplier communication is slow', 'Staff scheduling takes repeated rework'], area: 'store operations' },
  Other: { does: 'Specialist business services', market: 'Business customers in its niche', pains: ['Key processes depend on manual coordination', 'Lead follow-up is inconsistent', 'Information is spread across tools'], area: 'day-to-day operations' }
};

export const SIGNALS = [
  'Recently expanded the sales team and may be reviewing how work gets done.',
  'Hiring for operations roles, which can point to process strain.',
  'Announced a new product line that will add onboarding work.',
  'Opened a second location and is likely standardising processes.',
  'New leader in the role who may be reassessing current tools.',
  'Described manual reporting as a bottleneck in this sample record.',
  'Visited the pricing page more than once in the demo scenario.',
  'Referred by an existing contact, so a warm introduction is possible.'
];

export function scoreLead(lead, config) {
  const { icp, workflow } = config;
  const w = workflow.weights;
  const title = (lead.jobTitle || '').toLowerCase();
  const roleHit = icp.roles.some(r => r !== 'Other' && title.includes(r.toLowerCase()));
  const roleNear = /head|director|founder|chief|owner|vp|lead|manager|president/.test(title);
  const geoHit = icp.geos.includes('Global') || icp.geos.includes(lead.geo);
  const sizeAt = ['Solo', '1–10', '11–50', '51–200', '201–500', '500+'].indexOf(lead.companySize);
  const sizeNear = icp.sizes.some(s => Math.abs(['Solo', '1–10', '11–50', '51–200', '201–500', '500+'].indexOf(s) - sizeAt) === 1);
  const seed = hash(lead.relevanceKey || lead.id);
  const rows = [
    ['industry', 'Industry match', icp.industries.includes(lead.industry) ? 1 : .35,
      icp.industries.includes(lead.industry) ? `${lead.industry} is a target industry.` : `${lead.industry || 'This industry'} is outside your target list.`],
    ['size', 'Company size', icp.sizes.includes(lead.companySize) ? 1 : sizeNear ? .6 : .25,
      icp.sizes.includes(lead.companySize) ? `${lead.companySize} employees is in range.` : `${lead.companySize || 'Unknown'} is ${sizeNear ? 'close to' : 'outside'} your target range.`],
    ['geography', 'Geography', geoHit ? 1 : .3, geoHit ? `${lead.geo} is in your target geography.` : `${lead.geo || 'This location'} is not a target geography.`],
    ['role', 'Role match', roleHit ? 1 : roleNear ? .65 : .3,
      roleHit ? 'Title matches a target decision-maker.' : roleNear ? 'Senior title, though not on your list.' : 'May not be the decision-maker.'],
    ['relevance', 'Business relevance', .55 + (seed % 46) / 100, 'Estimated from the sample signal on this record.']
  ];
  /* a criterion you haven't defined counts as half, rather than as a miss */
  const defined = { industry: icp.industries, size: icp.sizes, geography: icp.geos, role: icp.roles };
  for (const row of rows) {
    if (defined[row[0]] && !defined[row[0]].length) { row[2] = .5; row[3] = 'Not set in your ideal customer profile yet.'; }
  }
  const total = Object.values(w).reduce((a, b) => a + Number(b), 0) || 1;
  const breakdown = rows.map(([key, label, ratio, why]) => {
    const max = Math.round(Number(w[key]) / total * 100);
    return { key, label, max, points: Math.round(max * ratio), why };
  });
  return { score: Math.min(100, breakdown.reduce((a, b) => a + b.points, 0)), breakdown };
}

export function scoreRationale(lead) {
  const strong = lead.breakdown.filter(b => b.max && b.points / b.max >= .9).map(b => b.label.toLowerCase());
  const weak = lead.breakdown.filter(b => b.max && b.points / b.max < .6).map(b => b.label.toLowerCase());
  return `${strong.length ? `Strong on ${strong.join(', ')}.` : 'No criterion is a full match.'} ${weak.length ? `Weaker on ${weak.join(', ')}.` : 'No major gaps against your profile.'}`;
}

/* subject: { name, website, industry, companySize, location, contact, jobTitle, signal, objective } */
export function research(subject, config, variant = 0) {
  const info = INDUSTRY[subject.industry] || INDUSTRY.Other;
  const seed = hash(subject.name) + variant;
  const size = subject.companySize ? `${subject.companySize} employees` : 'size not recorded';
  const signal = subject.signal || pick(SIGNALS, seed);
  const offer = withStop(firstSentence(config.product) || 'We help teams work more efficiently');
  const opener = pick([
    `I was thinking about how ${info.does.startsWith('Online') ? 'online retailers' : `${inProse(subject.industry || 'growing')} teams`} handle ${info.area} as they grow, and wondered how ${subject.name} approaches it.`,
    `Many teams your size find ${info.area} gets harder before anyone has time to redesign it. Is that true at ${subject.name}?`,
    `If ${info.area} is on your list this quarter, I have one specific idea for ${subject.name}.`
  ], seed);
  return {
    subject: subject.name,
    contact: subject.contact || '',
    objective: subject.objective || 'Prepare for a first conversation',
    generatedAt: new Date().toISOString(),
    variant,
    overview: `${subject.name} is recorded as ${article(subject.industry || 'business')} ${inProse(subject.industry || 'business')} company${subject.location ? ` based in ${subject.location}` : ''}, with ${size}.`,
    whatTheyDo: [`${info.does}.`, `Likely market: ${lowerFirst(info.market)}.`, subject.website ? `Website on record: ${subject.website} (not visited).` : 'No website on record.'],
    challenges: take(info.pains, seed, 3),
    signals: [signal, pick(SIGNALS.filter(s => s !== signal), seed, 3)],
    decisionMakers: [...new Set([subject.jobTitle, ...take(config.icp.roles.filter(r => r !== 'Other'), seed, 3)].filter(Boolean))].slice(0, 4),
    opportunities: [
      `Start with ${info.area}: it connects directly to “${pick(info.pains, seed).toLowerCase()}”.`,
      `Frame your offer around that problem: ${offer}`,
      pick(['Offer a short audit of one workflow as a low-commitment first step.', 'Share a one-page example of the before and after for one process.', 'Propose a small pilot with a clear success measure agreed up front.'], seed, 1)
    ],
    starter: opener,
    confidence: 58 + (hash(subject.name + variant) % 30)
  };
}

export function reportText(r) {
  const list = items => items.map(i => `• ${i}`).join('\n');
  return `DEMO RESEARCH · GENERATED FROM SAMPLE DATA
${r.subject}${r.contact ? ` — ${r.contact}` : ''}
Objective: ${r.objective}
Generated: ${fmtDate(r.generatedAt, true)}

COMPANY OVERVIEW
${r.overview}

WHAT THEY DO
${list(r.whatTheyDo)}

POTENTIAL CHALLENGES
${list(r.challenges)}

GROWTH SIGNALS (SIMULATED)
${list(r.signals)}

RELEVANT DECISION-MAKERS (SUGGESTED ROLES)
${list(r.decisionMakers)}

OUTREACH OPPORTUNITIES
${list(r.opportunities)}

SUGGESTED CONVERSATION STARTER
${r.starter}

Research confidence (simulated): ${r.confidence}%
No web research was performed.`;
}

export function draftOutreach({ lead, company, type = 'Cold Email', tone = 'Professional', config, sender, report, variant = 0 }) {
  const info = INDUSTRY[lead.industry] || INDUSTRY.Other;
  const seed = hash(lead.id + type) + variant;
  const org = company?.name || 'your company';
  const pain = (report?.challenges?.[variant % report.challenges.length] || pick(info.pains, seed)).replace(/\.$/, '');
  const greet = { Professional: `Hello ${lead.firstName},`, Friendly: `Hi ${lead.firstName},`, Direct: `${lead.firstName},`, Consultative: `Hi ${lead.firstName},` }[tone];
  const sign = { Professional: 'Kind regards,', Friendly: 'All the best,', Direct: 'Thanks,', Consultative: 'Best regards,' }[tone];
  const context = `In ${lead.industry ? `${inProse(lead.industry)} teams` : 'teams'} of ${lead.companySize || 'your'} people, a common pressure point is this: ${pain.charAt(0).toLowerCase()}${pain.slice(1)}.`;
  const openings = {
    'Cold Email': [`I’m reaching out because your role as ${lead.jobTitle || 'a leader'} at ${org} likely puts ${info.area} on your desk.`, `I’ve been looking at how companies like ${org} manage ${info.area}, and your role stood out.`],
    'Follow-up': [`I wanted to follow up on my earlier note about ${info.area} at ${org}.`, `Circling back on ${info.area} at ${org}, in case my last message arrived at a busy time.`],
    Introduction: [`I’d like to introduce myself, since we work on problems close to your role at ${org}.`, `A quick introduction: I spend my time on ${info.area}, which I imagine matters at ${org}.`],
    'Meeting Request': [`I’d like to ask for a short meeting about ${info.area} at ${org}.`, `Could we find time to talk through how ${org} handles ${info.area}?`],
    Custom: [`I have a specific thought about ${info.area} at ${org}.`, `One idea for ${org} that may be worth a look.`]
  };
  const offer = firstSentence(config.product)
    ? `Here is what we do at ${config.companyName || config.workspaceName}: ${withStop(firstSentence(config.product))}`
    : '[Add one sentence about what you offer.]';
  const signature = sender === 'Me' ? '[Your name]' : sender;
  const bridge = { Professional: `A practical first step for ${org} would be to review one workflow in ${info.area} and identify where time is being lost.`, Friendly: `Happy to look at one part of ${info.area} with you and see whether there’s an easy win.`, Direct: `I can show you where I would start with ${info.area} at ${org}.`, Consultative: `Before suggesting anything, I’d want to understand how ${info.area} works at ${org} today. Where does it slow down?` }[tone];
  const cta = type === 'Meeting Request' ? `Would Tuesday or Thursday next week suit you for 20 minutes?` : config.prefs.cta;
  const subjects = {
    'Cold Email': [`An idea for ${info.area} at ${org}`, `Improving ${possessive(org)} ${info.area}`],
    'Follow-up': [`Following up: ${info.area} at ${org}`, `Still worth a look, ${lead.firstName}?`],
    Introduction: [`Introduction: ${config.companyName || config.workspaceName} and ${org}`, `Hello from ${config.companyName || config.workspaceName}`],
    'Meeting Request': [`20 minutes on ${info.area} at ${org}?`, `Time to talk next week, ${lead.firstName}?`],
    Custom: [`A thought for ${org}`, `${lead.firstName}, one idea about ${info.area}`]
  };
  const opening = pick(openings[type] || openings.Custom, variant);
  const parts = tone === 'Direct' ? [greet, `${opening} ${context}`, offer, `${bridge} ${cta}`] : [greet, opening, context, offer, bridge, cta];
  return { subject: pick(subjects[type] || subjects.Custom, variant), body: `${parts.join('\n\n')}\n\n${sign}\n${signature}` };
}

export const fillTemplate = (text, { lead, company, config, sender }) => String(text).replace(/\{\{(\w+)\}\}/g, (whole, key) =>
  ({ firstName: lead?.firstName, lastName: lead?.lastName, company: company?.name, jobTitle: lead?.jobTitle, cta: config.prefs.cta, sender: sender === 'Me' ? '[Your name]' : sender }[key] ?? whole));

export function suggestFollowUp(lead, { lastOutreach, hasReply } = {}) {
  const gap = hasReply ? 1 : lead.score >= 80 ? 3 : lead.score >= 60 ? 5 : 8;
  let date = addDays(gap);
  while ([0, 6].includes(date.getDay())) date = addDays(1, date);
  const reason = hasReply ? 'There is an unanswered reply, so respond while the conversation is fresh.'
    : lastOutreach ? `A message was marked as sent; with a score of ${lead.score}, a follow-up in about ${gap} days keeps momentum without crowding.`
    : `No outreach is recorded yet. With a score of ${lead.score}, plan a first touch within ${gap} days.`;
  return { date: dayKey(date), reason };
}

export function dailyBrief(summary) {
  const { topLeads, pending, unread, dueToday, overdue, atRisk, openValue } = summary;
  const lines = [];
  if (topLeads[0]) lines.push({ label: 'Top lead', text: `${topLeads[0].name} (${topLeads[0].score}) at ${topLeads[0].company}.`, href: `/app/leads/${topLeads[0].id}` });
  lines.push({ label: 'Approvals', text: pending ? `${pending} outreach draft${pending > 1 ? 's' : ''} awaiting your review.` : 'No outreach waiting for review.', href: '/app/outreach?tab=review' });
  lines.push({ label: 'Replies', text: unread ? `${unread} unread conversation${unread > 1 ? 's' : ''}.` : 'The inbox is clear.', href: '/app/inbox?tab=unread' });
  lines.push({ label: 'Follow-ups', text: `${dueToday} due today, ${overdue} overdue.`, href: '/app/tasks' });
  lines.push({ label: 'Pipeline', text: `${openValue} open. ${atRisk} opportunit${atRisk === 1 ? 'y' : 'ies'} may need attention.`, href: '/app/pipeline' });
  return lines;
}
