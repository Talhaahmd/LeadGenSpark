/* Keyword-based reading of a natural language search. It is deliberately simple
   (no model); the UI shows what was understood so people can correct it. */
import { normalizeCriteria, EMPTY_CRITERIA } from './types.js';

export const CITIES = {
  'new york': ['New York', 'United States'], 'san francisco': ['San Francisco', 'United States'], austin: ['Austin', 'United States'], chicago: ['Chicago', 'United States'], boston: ['Boston', 'United States'], seattle: ['Seattle', 'United States'], denver: ['Denver', 'United States'], 'los angeles': ['Los Angeles', 'United States'], miami: ['Miami', 'United States'],
  london: ['London', 'United Kingdom'], manchester: ['Manchester', 'United Kingdom'], leeds: ['Leeds', 'United Kingdom'], birmingham: ['Birmingham', 'United Kingdom'], edinburgh: ['Edinburgh', 'United Kingdom'],
  dubai: ['Dubai', 'United Arab Emirates'], 'abu dhabi': ['Abu Dhabi', 'United Arab Emirates'], sharjah: ['Sharjah', 'United Arab Emirates'],
  toronto: ['Toronto', 'Canada'], vancouver: ['Vancouver', 'Canada'], montreal: ['Montreal', 'Canada'],
  sydney: ['Sydney', 'Australia'], melbourne: ['Melbourne', 'Australia'], brisbane: ['Brisbane', 'Australia'],
  karachi: ['Karachi', 'Pakistan'], lahore: ['Lahore', 'Pakistan'], islamabad: ['Islamabad', 'Pakistan'],
  berlin: ['Berlin', 'Germany'], munich: ['Munich', 'Germany'], hamburg: ['Hamburg', 'Germany'], paris: ['Paris', 'France'], lyon: ['Lyon', 'France'], amsterdam: ['Amsterdam', 'Netherlands'], rotterdam: ['Rotterdam', 'Netherlands'], madrid: ['Madrid', 'Spain'], barcelona: ['Barcelona', 'Spain'], dublin: ['Dublin', 'Ireland'], singapore: ['Singapore', 'Singapore']
};

const COUNTRY_WORDS = [
  [/\b(united states|usa|u\.s\.a?\.?|america)\b|\bin the us\b/i, 'United States'],
  /* case-sensitive, so the pronoun "us" isn't read as a country */
  [/\bUS\b/, 'United States'],
  [/\b(united kingdom|britain|england|scotland)\b|\bUK\b|\bin the uk\b/i, 'United Kingdom'],
  [/\b(united arab emirates|emirates)\b|\bUAE\b|\bin the uae\b/i, 'United Arab Emirates'],
  [/\bcanada\b/i, 'Canada'], [/\baustralia\b/i, 'Australia'], [/\bpakistan\b/i, 'Pakistan'], [/\bgermany\b/i, 'Germany'], [/\bfrance\b/i, 'France'], [/\b(netherlands|holland)\b/i, 'Netherlands'], [/\bspain\b/i, 'Spain'], [/\bireland\b/i, 'Ireland'], [/\beurope(an)?\b/i, 'Europe']
];

/* [pattern, industry, keyword added to the company, company type] */
const INDUSTRY_WORDS = [
  [/\bsaas\b|software[- ]as[- ]a[- ]service/i, 'SaaS'],
  [/\bfin[- ]?tech\b/i, 'Finance', 'fintech'], [/\b(finance|financial|banking|insurance|accounting|accountancy)\b/i, 'Finance'],
  [/\bdental|dentists?\b/i, 'Healthcare', 'dental', 'Clinic'], [/\b(health ?tech)\b/i, 'Healthcare', 'healthtech'], [/\b(healthcare|health care|medical|clinics?|physio\w*)\b/i, 'Healthcare'],
  [/\bmarketing (agenc\w+|firms?|companies)|digital agenc\w+|\bad(vertising)? agenc\w+/i, 'Marketing', 'agency', 'Agency'], [/\bmarketing (industry|sector|companies)\b/i, 'Marketing'],
  [/\breal[- ]estate|property (management|agenc\w+)|realtors?|brokerages?\b/i, 'Real Estate'],
  [/\be[- ]?commerce\b|online (stores?|shops?|retail\w*)|\bd2c\b/i, 'E-commerce'],
  [/\b(education|ed[- ]?tech|schools?|training providers?|universit\w+)\b/i, 'Education'],
  [/\bmanufactur\w+|factor(y|ies)|industrial\b/i, 'Manufacturing'],
  [/\blogistics|freight|supply chain|warehous\w+/i, 'Professional Services', 'logistics'],
  [/\b(law firms?|legal)\b/i, 'Professional Services', 'legal'], [/\b(consultanc\w+|consulting|professional services)\b/i, 'Professional Services', 'consulting', 'Consultancy'],
  [/\brestaurants?|caf[eé]s?|hospitality\b/i, 'Retail', 'restaurant', 'Local business'], [/\bretail(ers?)?\b/i, 'Retail'],
  [/\b(tech(nology)? (companies|firms|startups)|software (companies|firms|development)|it services|cyber ?security)\b/i, 'Technology']
];

const TITLE_WORDS = [
  [/\bco[- ]?founders?\b/i, 'Co-Founder'], [/(?<!co[- ])(?<!co)\bfounders?\b/i, 'Founder'], [/\bowners?\b/i, 'Owner'],
  [/\bceos?\b|chief executives?/i, 'CEO'], [/\bctos?\b|chief technology/i, 'CTO'], [/\bcoos?\b|chief operating/i, 'COO'], [/\bcmos?\b|chief marketing/i, 'CMO'], [/\bcfos?\b|chief financial/i, 'CFO'],
  [/\b(heads? of sales|sales (leaders?|heads?))\b/i, 'Head of Sales'], [/\bsales directors?\b/i, 'Sales Director'], [/\bsales managers?\b/i, 'Sales Manager'],
  [/\bmarketing directors?\b/i, 'Marketing Director'], [/\bmarketing managers?\b/i, 'Marketing Manager'],
  [/\boperations managers?\b|\bops managers?\b/i, 'Operations Manager'], [/\bpractice managers?\b/i, 'Practice Manager'],
  [/\bhr (directors?|managers?|leaders?)\b|heads? of (hr|people)/i, 'HR Director'], [/\bheads? of operations\b/i, 'Head of Operations'], [/\bvps? of sales\b|\bsales vps?\b/i, 'VP of Sales']
];

const SENIORITY_WORDS = [[/\bc[- ](level|suite)\b|executives?\b/i, 'C-level'], [/\bdecision[- ]makers?\b/i, ''], [/\bdirectors\b/i, 'Director'], [/\bmanagers\b/i, 'Manager'], [/\bvps\b|vice presidents?/i, 'VP']];

const SIGNAL_WORDS = [
  [/hiring (a |their |new )?(sales|sdr|account exec\w*|business development)|currently hiring sales|growing (their )?sales team/i, 'Hiring sales team'],
  [/\b(are |currently |actively )?hiring\b|recruiting/i, 'Hiring'], [/\b(funded|funding|raised|series [a-d]|seed round)\b/i, 'Recently funded'],
  [/multiple (locations|branches|sites)|multi[- ](location|site|branch)|several locations/i, 'Multiple locations'],
  [/new (leader|leadership|ceo|hire in leadership)|recently appointed/i, 'New leadership'],
  [/(need|needs|benefit from|looking for|interested in|might need|could use)\b[^.]*\b(ai|automation|automate)/i, 'May need AI automation']
];

const KEYWORD_WORDS = [[/\bai automation\b/i, 'AI automation'], [/\bartificial intelligence\b|\bai (startups?|companies|products?)\b/i, 'AI'], [/\bautomation\b/i, 'automation'], [/\bcloud\b/i, 'cloud'], [/\banalytics\b/i, 'analytics'], [/\bcyber ?security\b/i, 'security'], [/\bb2b\b/i, 'B2B']];

function parseSize(text) {
  const n = s => Number(s.replace(/,/g, ''));
  const NUM = '(\\d[\\d,]{0,6})';
  const unit = '\\s*(?:employees?|people|staff|person)';
  let m;
  if ((m = text.match(new RegExp(`(?:between\\s+)?${NUM}\\s*(?:-|–|to|and)\\s*${NUM}${unit}`, 'i')))) return [n(m[1]), n(m[2])];
  if ((m = text.match(new RegExp(`(?:under|fewer than|less than|up to|below|at most)\\s+${NUM}${unit}`, 'i')))) return [null, n(m[1])];
  if ((m = text.match(new RegExp(`(?:over|more than|above|at least)\\s+${NUM}${unit}`, 'i')))) return [n(m[1]), null];
  if ((m = text.match(new RegExp(`${NUM}\\s*\\+${unit}`, 'i')))) return [n(m[1]), null];
  if (/\bsmall (business\w*|compan\w+|teams?)|\bsmbs?\b/i.test(text)) return [2, 50];
  if (/\bmid[- ]?(size|sized|market)\b/i.test(text)) return [51, 500];
  return [null, null];
}

/* Returns only what the text actually mentions. */
export function parseQuery(query) {
  const text = String(query || '');
  const found = { countries: [], industries: [], jobTitles: [], keywords: [], city: '', seniority: '', companyType: '', signal: '', website: '', minEmployees: null, maxEmployees: null };
  for (const [key, [city, country]] of Object.entries(CITIES)) {
    if (new RegExp(`\\b${key}\\b`, 'i').test(text)) { found.city = city; found.countries.push(country); break; }
  }
  if (!found.city) for (const [pattern, country] of COUNTRY_WORDS) if (pattern.test(text) && !found.countries.includes(country)) found.countries.push(country);
  for (const [pattern, industry, keyword, type] of INDUSTRY_WORDS) {
    if (!pattern.test(text) || found.industries.includes(industry)) continue;
    found.industries.push(industry);
    if (keyword) found.keywords.push(keyword);
    if (type) found.companyType ||= type;
  }
  /* "marketing directors" names a person, not the Marketing industry */
  for (const [pattern, title] of TITLE_WORDS) if (pattern.test(text)) found.jobTitles.push(title);
  if (!found.jobTitles.length) found.seniority = SENIORITY_WORDS.find(([p]) => p.test(text))?.[1] || '';
  found.signal = SIGNAL_WORDS.find(([p]) => p.test(text))?.[1] || '';
  for (const [pattern, keyword] of KEYWORD_WORDS) if (pattern.test(text) && !found.keywords.some(k => k.toLowerCase().includes(keyword.toLowerCase()))) found.keywords.push(keyword);
  if (/\bstart[- ]?ups?\b/i.test(text)) found.companyType ||= 'Startup';
  else if (/\benterprises?\b/i.test(text)) found.companyType ||= 'Enterprise';
  else if (/\bagenc(y|ies)\b/i.test(text)) found.companyType ||= 'Agency';
  if (/without (a )?websites?|no websites?/i.test(text)) found.website = 'no';
  else if (/with (a )?websites?/i.test(text)) found.website = 'yes';
  [found.minEmployees, found.maxEmployees] = parseSize(text);
  return found;
}

/* Explicit filters win over the same field read from the text. */
export function resolveCriteria(input) {
  const filters = normalizeCriteria(input);
  const parsed = parseQuery(filters.query);
  const out = { ...EMPTY_CRITERIA, ...filters };
  const fromText = [];
  const empty = v => Array.isArray(v) ? !v.length : v === '' || v === null;
  const sizeFiltered = filters.companySizes.length || filters.minEmployees !== null || filters.maxEmployees !== null;
  const placeFiltered = filters.countries.length || filters.city;
  for (const [key, value] of Object.entries(parsed)) {
    if (empty(value)) continue;
    if (!empty(filters[key])) continue;
    if (sizeFiltered && (key === 'minEmployees' || key === 'maxEmployees')) continue;
    if (placeFiltered && (key === 'countries' || key === 'city')) continue;
    if (key === 'seniority' && filters.jobTitles.length) continue;
    if (key === 'jobTitles' && filters.seniority) continue;
    out[key] = value;
    fromText.push(key);
  }
  return { criteria: out, fromText };
}

export function describeCriteria(c) {
  const parts = [];
  if (c.jobTitles.length) parts.push(['Titles', c.jobTitles.join(', ')]);
  if (c.seniority) parts.push(['Seniority', c.seniority]);
  if (c.industries.length) parts.push(['Industry', c.industries.join(', ')]);
  if (c.city) parts.push(['City', c.city]);
  if (c.countries.length) parts.push(['Country', c.countries.join(', ')]);
  if (c.companySizes.length) parts.push(['Size', c.companySizes.join(', ')]);
  if (c.minEmployees !== null || c.maxEmployees !== null) parts.push(['Employees', c.minEmployees !== null && c.maxEmployees !== null ? `${c.minEmployees}–${c.maxEmployees}` : c.minEmployees !== null ? `${c.minEmployees}+` : `up to ${c.maxEmployees}`]);
  if (c.companyType) parts.push(['Company type', c.companyType]);
  if (c.keywords.length) parts.push(['Keywords', c.keywords.join(', ')]);
  if (c.signal) parts.push(['Signal', c.signal]);
  if (c.website) parts.push(['Website', c.website === 'yes' ? 'Has website' : 'No website']);
  if (c.requireEmail) parts.push(['Email', 'Required']);
  if (c.requireLinkedin) parts.push(['LinkedIn', 'Required']);
  if (c.minScore) parts.push(['Min. score', String(c.minScore)]);
  return parts;
}

export function searchName(c) {
  if (c.query) return c.query.length > 64 ? `${c.query.slice(0, 61).trim()}…` : c.query;
  const who = c.jobTitles[0] || c.seniority || 'Contacts';
  const what = c.industries[0] || c.companyType || c.keywords[0] || 'companies';
  const where = c.city || c.countries[0];
  return `${who} · ${what}${where ? ` · ${where}` : ''}`;
}
