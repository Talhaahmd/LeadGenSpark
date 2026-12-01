/* TEST FIXTURE ONLY. The app ships empty; this builds linked, fictional records
   so the automated tests have something to work on. Never imported by the app. */
import { SOURCES, STAGES, TONES, STAGE_PROBABILITY, STAGE_LABELS, AVATAR_COLORS } from '../../js/app/constants.js';
import { scoreLead, draftOutreach, SIGNALS } from '../../js/app/ai.js';
import { addDays, dayFromNow, DAY } from '../../js/app/dates.js';
import { emptyDiscovery } from '../../js/app/discovery/types.js';

export const OWNERS = ['Alex Morgan', 'Priya Nair', 'Daniel Okafor'];

export const SAMPLE_CONFIG = {
  workspaceName: 'Acme Growth',
  companyName: 'Acme Growth Studio',
  website: 'https://acmegrowth.example',
  industry: 'Professional Services',
  description: 'A small studio helping teams automate repetitive operational work.',
  role: 'Founder / Owner',
  product: 'We build AI automation services that remove repetitive manual work from sales and operations teams.',
  businessModels: ['Agency / Services', 'AI Products'],
  dealValue: '$5,000–$10,000',
  salesCycle: '1–3 months',
  icp: {
    industries: ['SaaS', 'Technology', 'Professional Services'],
    sizes: ['11–50', '51–200', '201–500'],
    geos: ['United States', 'United Kingdom', 'United Arab Emirates'],
    roles: ['Founder', 'CEO', 'COO', 'Head of Sales', 'Operations Manager']
  },
  goals: ['Find more qualified leads', 'Book more meetings'],
  outreachTarget: '250 prospects',
  teamSize: '2–5 people',
  prefs: { prioritization: 'score', tone: 'Professional', emailStyle: 'Short and specific', followUp: 'suggest', aiLevel: 'draft', cta: 'Would a 20-minute conversation next week be useful?' },
  workflow: {
    weights: { industry: 25, size: 20, geography: 20, role: 20, relevance: 15 },
    highThreshold: 80,
    riskDays: 14,
    stageLabels: { ...STAGE_LABELS },
    probabilities: { ...STAGE_PROBABILITY },
    hiddenStages: []
  }
};

const COMPANIES = [
  ['Acme Technologies', 'SaaS', '51–200', 'Austin, TX', 'United States', 'Workflow software for field service teams.'],
  ['NovaTech', 'Technology', '11–50', 'London', 'United Kingdom', 'Cloud integration and implementation partner.'],
  ['Greenline Logistics', 'Professional Services', '201–500', 'Dubai', 'United Arab Emirates', 'Freight coordination and warehousing services.'],
  ['Brightpath Health', 'Healthcare', '51–200', 'Toronto', 'Canada', 'Practice management support for clinic groups.'],
  ['Ledgerwise', 'Finance', '11–50', 'New York, NY', 'United States', 'Outsourced finance operations for startups.'],
  ['Harbor & Finch Realty', 'Real Estate', '11–50', 'Sydney', 'Australia', 'Commercial leasing and property management.'],
  ['Cartwell Goods', 'E-commerce', '1–10', 'Manchester', 'United Kingdom', 'Direct-to-consumer home goods store.'],
  ['Lumen Academy', 'Education', '51–200', 'Karachi', 'Pakistan', 'Professional upskilling programmes.'],
  ['Forgepoint Industrial', 'Manufacturing', '500+', 'Hamburg', 'Europe', 'Precision components for industrial equipment.'],
  ['Signal Orchard', 'Marketing', '11–50', 'Denver, CO', 'United States', 'Demand generation agency.'],
  ['Cedar Peak Advisory', 'Professional Services', '1–10', 'Abu Dhabi', 'United Arab Emirates', 'Operations consulting boutique.'],
  ['Vantage Loop', 'SaaS', '201–500', 'San Francisco, CA', 'United States', 'Customer analytics platform.'],
  ['Marlowe Retail Co.', 'Retail', '500+', 'Leeds', 'United Kingdom', 'Regional specialty retail chain.'],
  ['Quillstack', 'SaaS', '11–50', 'Vancouver', 'Canada', 'Document automation for legal teams.'],
  ['Helio Grid Systems', 'Technology', '51–200', 'Dubai', 'United Arab Emirates', 'Monitoring software for energy sites.'],
  ['Northwind Clinics', 'Healthcare', '201–500', 'Chicago, IL', 'United States', 'Multi-site outpatient clinics.'],
  ['Tandem Works', 'Technology', 'Solo', 'Lahore', 'Pakistan', 'Independent software development practice.'],
  ['Bluefin Capital Services', 'Finance', '51–200', 'Singapore', 'Other', 'Back-office services for investment firms.']
];

const PEOPLE = 'Sarah Chen,Marcus Reid,Amira Haddad,Jonas Weber,Priyanka Rao,Tom Ellery,Nadia Farouk,Leo Martins,Hana Sato,Owen Brightwell,Zainab Qureshi,Felix Andersson,Maya Thornton,Idris Bello,Clara Nguyen,Rafael Ortiz,Elena Petrova,Sam Whitlock,Aisha Rahman,Noah Kessler,Ingrid Holm,Kofi Mensah,Lucia Bianchi,Bilal Siddiqui,Grace Okoro,Ethan Vale,Sofia Lindqvist,Omar Nasser,Chloe Duval,Arjun Mehta,Freya Collins,Mateo Silva,Yuki Tanabe,Hamza Malik,Olivia Hart,Daniel Kovac,Leila Amari,Ryan Costello,Mei Lin,Andre Fontaine,Ruth Adeyemi,Victor Salgado,Anya Sokolov,Callum Fraser,Dina Mansour,Peter Yoon,Isla Monroe,Tariq Aziz,Julia Brandt,Neil Carver,Samira Khoury,Gabriel Rossi,Tessa Wren,Imran Shah'.split(',').map(n => n.split(' '));

const TITLES = ['Founder', 'Head of Sales', 'COO', 'Operations Manager', 'CEO', 'Marketing Director', 'CTO', 'HR Director', 'Revenue Operations Lead', 'VP Customer Success', 'Business Development Manager', 'Office Manager'];

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* variant 0 is the main workspace; others are smaller, different datasets. */
export function seedData(config = SAMPLE_CONFIG, { variant = 0, sender = 'Alex Morgan' } = {}) {
  const rand = rng(1207 + variant * 97);
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const one = list => list[int(0, list.length - 1)];
  const now = Date.now();
  const ago = (days, hours = int(1, 9)) => new Date(now - days * DAY - hours * 3600000).toISOString();
  const nCompanies = [18, 12, 12][variant] ?? 12;
  const nLeads = [54, 28, 26][variant] ?? 26;
  const owners = [sender, ...OWNERS.slice(1)];

  const companies = Array.from({ length: nCompanies }, (_, i) => {
    const [name, industry, size, location, geo, description] = COMPANIES[(i + variant * 5) % COMPANIES.length];
    const domain = name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '') + '.example';
    return { id: `CO-${101 + i}`, name, website: `https://${domain}`, domain, industry, companySize: size, location, geo, description, status: i % 7 === 3 ? 'Target' : 'Prospect', notes: [], createdAt: ago(int(2, 150)) };
  });

  const leads = Array.from({ length: nLeads }, (_, i) => {
    const [firstName, lastName] = PEOPLE[(i + variant * 17) % PEOPLE.length];
    const co = companies[i < nCompanies ? i : int(0, nCompanies - 1)];
    /* newest leads sit at the end of the list, beyond the ones that already have deals */
    const age = i >= nLeads - 7 ? int(0, 6) : i >= nLeads - 20 ? int(7, 29) : int(24, 112);
    const lead = {
      id: `LD-${1001 + i}`, firstName, lastName, email: `${firstName}.${lastName}@${co.domain}`.toLowerCase(),
      phone: `+1 555 01${String(10 + i).padStart(2, '0')}`, jobTitle: TITLES[(i + variant) % TITLES.length], companyId: co.id,
      website: co.website, industry: co.industry, companySize: co.companySize, location: co.location, geo: co.geo,
      linkedin: `https://linkedin.example/in/${firstName}-${lastName}`.toLowerCase(),
      source: SOURCES[[0, 0, 0, 1, 1, 2, 3, 3, 4, 5][int(0, 9)]], status: 'new', owner: owners[int(0, 9) < 6 ? 0 : int(1, 2)],
      signal: SIGNALS[int(0, SIGNALS.length - 1)], notes: [], createdAt: ago(age), updatedAt: ago(Math.min(age, int(0, 12)))
    };
    Object.assign(lead, scoreLead(lead, config));
    return lead;
  });
  /* the first record is the walkthrough prospect */
  Object.assign(leads[0], { jobTitle: 'Head of Sales', source: 'LinkedIn', owner: sender, signal: SIGNALS[0] });
  Object.assign(leads[0], scoreLead(leads[0], config));
  const companyOf = l => companies.find(c => c.id === l.companyId);

  /* ── Opportunities drive lead status ── */
  const plan = ['new', 'new', 'researching', 'researching', 'researching', 'qualified', 'qualified', 'qualified', 'qualified', 'contacted', 'contacted', 'contacted', 'contacted', 'replied', 'replied', 'replied', 'meeting', 'meeting', 'meeting', 'proposal', 'proposal', 'proposal', 'won', 'won', 'won', 'lost', 'lost'];
  const nOpps = [27, 16, 15][variant] ?? 15;
  const opportunities = Array.from({ length: nOpps }, (_, i) => {
    const lead = leads[i];
    const stage = plan[(i + variant * 3) % plan.length];
    const created = Math.max(1, Math.floor((now - new Date(lead.createdAt)) / DAY) - 1);
    const updated = int(0, Math.min(created, i % 5 === 0 ? 30 : 11));
    lead.status = stage;
    lead.updatedAt = ago(updated);
    const at = STAGES.indexOf(stage);
    return {
      id: `OP-${2001 + i}`, leadId: lead.id, companyId: lead.companyId, title: `${companyOf(lead).name} — ${one(['Automation pilot', 'Workflow rollout', 'Operations audit', 'Annual engagement', 'Team onboarding'])}`,
      stage, value: int(3, 38) * 500, probability: STAGE_PROBABILITY[stage], priority: lead.score >= 82 ? 'High' : lead.score >= 62 ? 'Medium' : 'Low',
      owner: lead.owner, nextAction: stage === 'won' || stage === 'lost' ? '' : one(['Send a short follow-up', 'Confirm meeting time', 'Share a one-page proposal', 'Research the operations team', 'Ask about current process']),
      nextFollowUp: stage === 'won' || stage === 'lost' ? '' : dayFromNow(int(-3, 12)),
      expectedClose: dayFromNow(stage === 'won' || stage === 'lost' ? -updated : int(10, 90)),
      meetingAt: stage !== 'lost' && at >= STAGES.indexOf('meeting') ? ago(i % 5 < 2 ? Math.max(updated, Math.min(created, int(31, 55))) : updated) : null,
      notes: [], createdAt: ago(created), updatedAt: ago(updated)
    };
  });
  /* leads without an opportunity are early-stage */
  leads.slice(nOpps).forEach((l, i) => { l.status = ['new', 'new', 'new', 'researching', 'qualified'][i % 5]; });

  /* ── Outreach, spread over the last 90 days ── */
  const reached = leads.filter(l => !['new', 'researching'].includes(l.status));
  const statuses = ['draft', 'draft', 'draft', 'review', 'review', 'review', 'approved', 'approved'];
  const nOut = [46, 28, 28][variant] ?? 28;
  const outreach = Array.from({ length: nOut }, (_, i) => {
    const pending = i < statuses.length;
    const lead = pending ? leads[[0, 6, 8, 2, 5, 10, 7, 9][i]] : reached[(i - statuses.length) % reached.length];
    const status = pending ? statuses[i] : 'sent';
    const age = pending ? int(0, 5) : Math.min(88, Math.floor((i - statuses.length) * (88 / Math.max(1, nOut - statuses.length))) + int(0, 2));
    const type = i % 4 === 3 ? 'Follow-up' : i % 9 === 5 ? 'Meeting Request' : 'Cold Email';
    const tone = TONES[i % TONES.length];
    const draft = draftOutreach({ lead, company: companyOf(lead), type, tone, config, sender: lead.owner, variant: i % 2 });
    const replied = status === 'sent' && ['replied', 'meeting', 'proposal', 'won'].includes(lead.status) && i % 3 !== 1;
    return {
      id: `OR-${3001 + i}`, leadId: lead.id, companyId: lead.companyId, channel: 'Email', type, tone, ...draft, status, notes: [],
      createdAt: ago(age, 8), updatedAt: ago(age, 4), approvedAt: ['approved', 'sent'].includes(status) ? ago(age, 3) : null,
      sentAt: status === 'sent' ? ago(age, 2) : null, repliedAt: replied ? ago(Math.max(0, age - int(1, 3)), 1) : null
    };
  });

  /* ── Conversations ── */
  const replyLines = ['Thanks for the note. This is relevant for us. Can you share what a first step would look like?', 'Interesting timing. We are reviewing this process now. Do you have time next week?', 'Could you send a short summary I can forward to our operations lead?', 'Not a priority this month, but please check back after our planning cycle.', 'Happy to take a quick call. What does your availability look like on Thursday?'];
  const replied = outreach.filter(o => o.repliedAt).sort((a, b) => b.repliedAt.localeCompare(a.repliedAt));
  const seen = new Set();
  const conversations = [];
  for (const o of replied.concat(outreach.filter(o => o.status === 'sent' && !o.repliedAt))) {
    if (seen.has(o.leadId) || conversations.length >= [14, 10, 10][variant]) continue;
    seen.add(o.leadId);
    const lead = leads.find(l => l.id === o.leadId);
    const messages = [{ id: `${o.id}-a`, from: 'me', author: lead.owner, body: o.body, at: o.sentAt }];
    if (o.repliedAt) messages.push({ id: `${o.id}-b`, from: 'them', author: `${lead.firstName} ${lead.lastName}`, body: replyLines[conversations.length % replyLines.length], at: o.repliedAt });
    conversations.push({ id: `CV-${4001 + conversations.length}`, leadId: lead.id, companyId: lead.companyId, outreachId: o.id, subject: o.subject, messages, unread: Boolean(o.repliedAt) && conversations.length < 4, status: 'open', updatedAt: messages.at(-1).at });
  }
  if (conversations.length > 8) conversations.at(-1).status = 'archived';

  /* ── Tasks ── */
  const T = (title, i, due, priority, type, done = false, description = '') => {
    const lead = leads[i % leads.length];
    return { title, description, leadId: lead.id, companyId: lead.companyId, opportunityId: opportunities.find(o => o.leadId === lead.id)?.id || null, dueDate: dayFromNow(due), priority, type, status: done ? 'completed' : 'open', owner: lead.owner, createdAt: ago(int(3, 20)), completedAt: done ? ago(int(0, 6)) : null };
  };
  const nameAt = i => leads[i].firstName;
  const coAt = i => companyOf(leads[i]).name;
  const tasks = [
    T(`Follow up with ${nameAt(0)}`, 0, 0, 'High', 'Follow-up', false, 'Reference the workflow review idea.'),
    T(`Review outreach draft for ${coAt(0)}`, 0, 0, 'High', 'Outreach'),
    T(`Research ${coAt(1)}`, 1, 0, 'Medium', 'Research'),
    T(`Send proposal to ${coAt(2)}`, 2, 1, 'High', 'Proposal'),
    T(`Confirm meeting time with ${nameAt(16)}`, 16, -1, 'High', 'Meeting'),
    T(`Share case notes with ${nameAt(13)}`, 13, -3, 'Medium', 'Follow-up'),
    T(`Re-check ${coAt(25 % leads.length)} timing`, 25, -6, 'Low', 'Follow-up'),
    T(`Prepare discovery questions for ${coAt(17 % leads.length)}`, 17, 2, 'Medium', 'Meeting'),
    T(`Second touch for ${nameAt(9)}`, 9, 3, 'Medium', 'Follow-up'),
    T(`Qualify ${coAt(5)}`, 5, 4, 'Low', 'Research'),
    T(`Draft proposal outline for ${coAt(19 % leads.length)}`, 19, 5, 'High', 'Proposal'),
    T(`Write introduction to ${nameAt(7)}`, 7, 6, 'Medium', 'Outreach'),
    T(`Check in with ${nameAt(11)}`, 11, 8, 'Low', 'Follow-up'),
    T(`Review lead list from webinar`, 4, 11, 'Low', 'Other'),
    T(`Quarterly account review: ${coAt(12)}`, 12, 15, 'Medium', 'Meeting'),
    T(`Log call notes for ${nameAt(3)}`, 3, -1, 'Low', 'Other', true),
    T(`Send recap to ${nameAt(22 % leads.length)}`, 22, -2, 'Medium', 'Follow-up', true),
    T(`Research ${coAt(6)}`, 6, -4, 'Medium', 'Research', true),
    T(`Approve outreach for ${nameAt(8)}`, 8, -5, 'High', 'Outreach', true),
    T(`Book kickoff with ${coAt(23 % leads.length)}`, 23, -8, 'High', 'Meeting', true),
    T(`Update ICP notes`, 14, -12, 'Low', 'Other', true),
    T(`Follow up with ${nameAt(15)}`, 15, 1, 'Medium', 'Follow-up')
  ].map((t, i) => ({ id: `TK-${5001 + i}`, ...t }));

  /* ── Activity derived from the records above ── */
  const activity = [];
  const log = (type, description, rec, at) => activity.push({ type, description, leadId: rec.leadId ?? rec.id, companyId: rec.companyId, timestamp: at });
  const full = l => `${l.firstName} ${l.lastName}`;
  leads.forEach(l => log('lead', `New lead added: ${full(l)}`, l, l.createdAt));
  opportunities.filter(o => o.stage !== 'new').forEach(o => { const l = leads.find(x => x.id === o.leadId); log('stage', `${full(l)} moved to ${config.workflow.stageLabels[o.stage]}`, o, o.updatedAt); });
  leads.slice(0, 14).forEach((l, i) => log('research', `Demo research completed for ${companyOf(l).name}`, l, ago(i, 5)));
  outreach.forEach(o => { const l = leads.find(x => x.id === o.leadId); log('outreach', `Outreach draft created for ${full(l)}`, o, o.createdAt); if (o.sentAt) log('sent', `Outreach to ${full(l)} marked as sent (simulation)`, o, o.sentAt); if (o.repliedAt) log('reply', `Sample reply from ${full(l)}`, o, o.repliedAt); });
  tasks.filter(t => t.completedAt).forEach(t => log('task', `Task completed: ${t.title}`, t, t.completedAt));
  activity.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  activity.forEach((a, i) => { a.id = `AC-${6001 + i}`; });

  const N = (type, title, description, link, relatedId, hours, read = false) => ({ type, title, description, link, relatedId, read, timestamp: new Date(now - hours * 3600000).toISOString() });
  const conv = conversations.find(c => c.unread) || conversations[0];
  const rev = outreach.find(o => o.status === 'review');
  const moved = opportunities.find(o => o.stage === 'meeting') || opportunities[0];
  const notifications = [
    N('review', '3 leads need review', 'New records are waiting to be qualified.', '/app/leads?view=recent', null, 1),
    N('followup', '2 follow-ups due today', 'Keep these conversations moving.', '/app/tasks', null, 2),
    N('approval', '1 outreach draft awaiting approval', rev.subject, `/app/outreach?id=${rev.id}`, rev.id, 3),
    N('reply', 'New reply (sample)', conv.subject, `/app/inbox?id=${conv.id}`, conv.id, 4),
    N('moved', 'Opportunity moved', `${moved.title} is in Meeting.`, `/app/pipeline?open=${moved.id}`, moved.id, 7),
    N('task', 'Task completed', tasks[15].title, `/app/tasks?id=${tasks[15].id}`, tasks[15].id, 20, true),
    N('review', 'Lead needs review', `${full(leads[3])} has a new sample signal.`, `/app/leads/${leads[3].id}`, leads[3].id, 26),
    N('followup', 'Follow-up due', tasks[5].title, `/app/tasks?id=${tasks[5].id}`, tasks[5].id, 30),
    N('approval', 'Outreach awaiting approval', outreach[4].subject, `/app/outreach?id=${outreach[4].id}`, outreach[4].id, 44, true),
    N('reply', 'New reply (sample)', conversations[1].subject, `/app/inbox?id=${conversations[1].id}`, conversations[1].id, 52, true),
    N('moved', 'Opportunity moved', `${opportunities[19 % opportunities.length].title} changed stage.`, `/app/pipeline?open=${opportunities[19 % opportunities.length].id}`, opportunities[19 % opportunities.length].id, 70, true)
  ].map((n, i) => ({ id: `NT-${7001 + i}`, ...n }));

  const templates = [
    { id: 'TP-1', name: 'Short introduction', subject: 'Introduction for {{company}}', body: 'Hi {{firstName}},\n\nI work with teams like {{company}} on repetitive operational work, and your role as {{jobTitle}} stood out.\n\n{{cta}}\n\nBest,\n{{sender}}' },
    { id: 'TP-2', name: 'Gentle follow-up', subject: 'Following up, {{firstName}}', body: 'Hi {{firstName}},\n\nFollowing up on my note about {{company}}. If the timing is off, tell me and I will close the loop.\n\n{{cta}}\n\nThanks,\n{{sender}}' }
  ];
  companies.forEach(c => { c.colour = AVATAR_COLORS[Number(c.id.slice(3)) % AVATAR_COLORS.length]; });
  return { leads, companies, opportunities, outreach, conversations, tasks, activity, notifications, templates, research: {}, discovery: emptyDiscovery(), counter: 9000 };
}

/* Fills a freshly reset store with three populated workspaces. */
export function loadSample(store) {
  const workspace = (id, name, variant) => {
    const config = { ...JSON.parse(JSON.stringify(SAMPLE_CONFIG)), ...(name ? { workspaceName: name, companyName: name } : {}) };
    return { id, config, data: seedData(config, { variant }) };
  };
  store.commit(s => {
    Object.assign(s.user, { name: 'Alex Morgan', email: 'alex@acmegrowth.example' });
    s.activeId = 'ws-1';
    s.workspaces = { 'ws-1': workspace('ws-1', '', 0), 'ws-2': workspace('ws-2', 'Northstar Consulting', 1), 'ws-3': workspace('ws-3', 'Side Project Lab', 2) };
  });
}
