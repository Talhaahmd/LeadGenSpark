/* Shared vocabulary for the portal. Stage ids are fixed; labels can be renamed in settings. */
export const STAGES = ['new', 'researching', 'qualified', 'contacted', 'replied', 'meeting', 'proposal', 'won', 'lost'];
export const STAGE_LABELS = { new: 'New', researching: 'Researching', qualified: 'Qualified', contacted: 'Contacted', replied: 'Replied', meeting: 'Meeting', proposal: 'Proposal', won: 'Won', lost: 'Lost' };
export const STAGE_PROBABILITY = { new: 5, researching: 10, qualified: 25, contacted: 35, replied: 45, meeting: 60, proposal: 75, won: 100, lost: 0 };
export const WORKFLOW = ['Discover', 'Research', 'Enrich', 'Qualify', 'Outreach', 'Reply', 'Follow-up', 'Convert'];

export const INDUSTRIES = ['SaaS', 'Technology', 'Healthcare', 'Finance', 'Real Estate', 'E-commerce', 'Education', 'Manufacturing', 'Marketing', 'Professional Services', 'Retail', 'Other'];
export const SIZES = ['Solo', '1–10', '11–50', '51–200', '201–500', '500+'];
export const GEOS = ['United States', 'United Kingdom', 'United Arab Emirates', 'Canada', 'Australia', 'Pakistan', 'Europe', 'Global', 'Other'];
export const DECISION_MAKERS = ['Founder', 'CEO', 'CTO', 'COO', 'Head of Sales', 'Marketing Director', 'Operations Manager', 'HR Director', 'Other'];
export const ROLES = ['Founder / Owner', 'Sales', 'Business Development', 'Marketing', 'Agency', 'Consultant', 'Other'];
export const BUSINESS_MODELS = ['SaaS', 'Agency / Services', 'Consulting', 'E-commerce', 'Software Development', 'AI Products', 'Other'];
export const DEAL_VALUES = ['Under $100', '$100–$500', '$500–$1,000', '$1,000–$5,000', '$5,000–$10,000', '$10,000+', 'Not sure yet'];
export const SALES_CYCLES = ['Less than 1 week', '1–4 weeks', '1–3 months', '3+ months'];
export const GOALS = ['Find more qualified leads', 'Book more meetings', 'Improve outbound sales', 'Build a predictable pipeline', 'Automate prospect research', 'Improve follow-ups', 'Grow my agency', 'Find clients for freelancing', 'Launch a new product'];
export const OUTREACH_TARGETS = ['50 prospects', '100 prospects', '250 prospects', '500 prospects', '1,000+ prospects'];
export const TEAM_SIZES = ['Just me', '2–5 people', '6–10 people', '10+ people'];
export const PRIORITIZATION = { score: 'Focus on highest-scoring leads', newest: 'Focus on newest leads', icp: 'Focus on companies matching my ICP' };
export const OUTREACH_STYLES = ['Professional', 'Friendly', 'Direct', 'Consultative', 'Personalized'];
export const FOLLOWUP_PREFS = { manual: 'Remind me manually', suggest: 'Suggest follow-ups', schedule: 'Organize a follow-up schedule' };
export const AI_LEVELS = { suggest: 'Suggestions only', draft: 'Draft everything for review', prepare: 'Automate workflow preparation, but require approval before outreach' };

/* order fixes each source's chart colour, so new sources go at the end */
export const SOURCES = ['LinkedIn', 'Website', 'Referral', 'Cold Outreach', 'Manual', 'Other', 'Lead Discovery'];
export const OUTREACH_TYPES = ['Cold Email', 'Follow-up', 'Introduction', 'Meeting Request', 'Custom'];
export const TONES = ['Professional', 'Friendly', 'Direct', 'Consultative'];
export const OUTREACH_STATUS = { draft: 'Draft', review: 'Awaiting Review', approved: 'Approved', sent: 'Sent (Simulated)' };
export const PRIORITIES = ['High', 'Medium', 'Low'];
export const TASK_TYPES = ['Follow-up', 'Research', 'Outreach', 'Meeting', 'Proposal', 'Other'];
export const COMPANY_STATUSES = ['Target', 'Prospect', 'Active Opportunity', 'Customer', 'Inactive'];
/* the placeholder name until someone enters their own */
export const DEFAULT_USER_NAME = 'Me';
export const TIMEZONES = ['America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Karachi', 'Australia/Sydney', 'UTC'];
export const AVATAR_COLORS = ['#c2562a', '#b0356a', '#2f6f8f', '#3f7a54', '#6a57a8', '#8a6a1f', '#4c5a6b'];

export const DEFAULT_CONFIG = {
  workspaceName: 'My Workspace',
  companyName: '',
  website: '',
  industry: 'Other',
  description: '',
  role: '',
  product: '',
  businessModels: [],
  dealValue: 'Not sure yet',
  salesCycle: '1–4 weeks',
  icp: { industries: [], sizes: [], geos: [], roles: [] },
  goals: [],
  outreachTarget: '',
  teamSize: '',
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
