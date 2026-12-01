/* Data structures for Lead Discovery.

   @typedef {Object} SearchCriteria   What a provider is asked to find.
   @property {string}   query         The person's own words.
   @property {string[]} countries     e.g. ['United States'] or ['Europe']
   @property {string}   city          City or region.
   @property {string[]} industries    From the CRM industry list.
   @property {string[]} companySizes  From the CRM size bands.
   @property {?number}  minEmployees
   @property {?number}  maxEmployees
   @property {string[]} jobTitles
   @property {string}   seniority
   @property {string[]} keywords      Company keywords.
   @property {string}   companyType
   @property {''|'yes'|'no'} website
   @property {boolean}  requireEmail
   @property {boolean}  requireLinkedin
   @property {string}   signal        Buying signal.
   @property {number}   minScore
   @property {boolean}  excludeExisting  Hide people already in the CRM.

   @typedef {Object} CompanyProfile
   @property {string} id
   @property {string} name
   @property {string} website     '' when the provider has none
   @property {string} industry
   @property {string} companyType
   @property {number} employees
   @property {string} companySize
   @property {string} city
   @property {string} country
   @property {string} geo         CRM geography bucket
   @property {string} location
   @property {string} description
   @property {string[]} keywords
   @property {string[]} signals

   @typedef {Object} Prospect
   @property {string} id
   @property {string} firstName
   @property {string} lastName
   @property {string} jobTitle
   @property {string} seniority
   @property {string} email       '' when unavailable
   @property {string} phone       '' when unavailable
   @property {string} linkedin    '' when unavailable
   @property {CompanyProfile} company
   @property {string[]} painPoints
   @property {string} opportunity
   @property {string[]} matched   Search criteria this prospect satisfied.
   @property {boolean} simulated
   @property {string} providerId

   @typedef {Object} SearchRecord
   @property {string} id
   @property {string} name
   @property {SearchCriteria} criteria
   @property {string} createdAt
   @property {string} lastRunAt
   @property {number} count
   @property {boolean} saved
*/

export const emptyDiscovery = () => ({
  searches: [],     /* SearchRecord[], newest run first */
  results: {},      /* searchId -> Prospect[] (cached for recent and saved searches) */
  seen: [],         /* unique prospect ids ever returned */
  saved: [],        /* Prospect snapshots saved by the person */
  imports: [],      /* { at, imported, skipped } */
  skillRuns: {},    /* prospectId -> { skillId: { at, output } } */
  activeId: null
});

export function isDiscovery(d) {
  const object = v => v && typeof v === 'object' && !Array.isArray(v);
  return object(d) && object(d.results) && object(d.skillRuns)
    && ['searches', 'seen', 'saved', 'imports'].every(k => Array.isArray(d[k]))
    && d.searches.every(s => object(s) && s.id && object(s.criteria))
    && Object.values(d.results).every(list => Array.isArray(list) && list.every(p => p?.id && p.company))
    && d.saved.every(p => p?.id && p.company);
}

export const EMPTY_CRITERIA = Object.freeze({
  query: '', countries: [], city: '', industries: [], companySizes: [], minEmployees: null, maxEmployees: null,
  jobTitles: [], seniority: '', keywords: [], companyType: '', website: '', requireEmail: false,
  requireLinkedin: false, signal: '', minScore: 0, excludeExisting: true
});

export const COUNTRIES = ['United States', 'United Kingdom', 'United Arab Emirates', 'Canada', 'Australia', 'Pakistan', 'Germany', 'France', 'Netherlands', 'Spain', 'Ireland', 'Singapore', 'Europe'];
export const SENIORITIES = ['Founder / Owner', 'C-level', 'VP', 'Director', 'Head', 'Manager'];
export const COMPANY_TYPES = ['Startup', 'Agency', 'Clinic', 'Consultancy', 'Product company', 'Local business', 'Enterprise'];
export const BUYING_SIGNALS = ['Hiring sales team', 'Hiring', 'Recently funded', 'Multiple locations', 'New leadership', 'May need AI automation'];
export const SIZE_RANGES = { Solo: [1, 1], '1–10': [2, 10], '11–50': [11, 50], '51–200': [51, 200], '201–500': [201, 500], '500+': [501, 5000] };
export const sizeBand = employees => Object.keys(SIZE_RANGES).find(k => employees >= SIZE_RANGES[k][0] && employees <= SIZE_RANGES[k][1]) || '500+';

const list = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(Boolean))].slice(0, 12);
const num = v => v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v)));

export function normalizeCriteria(input = {}) {
  return {
    query: String(input.query || '').trim().slice(0, 600),
    countries: list(input.countries), city: String(input.city || '').trim().slice(0, 60),
    industries: list(input.industries), companySizes: list(input.companySizes),
    minEmployees: num(input.minEmployees), maxEmployees: num(input.maxEmployees),
    jobTitles: list(input.jobTitles), seniority: input.seniority || '', keywords: list(input.keywords),
    companyType: input.companyType || '', website: ['yes', 'no'].includes(input.website) ? input.website : '',
    requireEmail: Boolean(input.requireEmail), requireLinkedin: Boolean(input.requireLinkedin),
    signal: input.signal || '', minScore: Math.min(100, num(input.minScore) || 0),
    excludeExisting: input.excludeExisting !== false
  };
}

/* True when there is something to search for. */
export const hasIntent = c => Boolean(c.query || c.city || c.seniority || c.companyType || c.website || c.signal
  || c.countries.length || c.industries.length || c.companySizes.length || c.jobTitles.length || c.keywords.length
  || c.minEmployees !== null || c.maxEmployees !== null);
