/* MockProspectProvider: invents fictional companies and people that fit the
   criteria. Deterministic for the same criteria. It performs no network
   requests and searches nothing. Domains use the reserved .example suffix. */
import { ProspectProvider, ProviderError } from './provider.js';
import { SIZE_RANGES, sizeBand, COUNTRIES } from './types.js';
import { CITIES } from './parser.js';
import { hash, inProse } from '../ai.js';

const ROOTS = 'Lumo,Cedar,Nimbus,Harbor,Vertex,Kite,Quartz,Solace,Orbit,Maple,Falcon,Indigo,Summit,Pebble,Atlas,Juniper,Copper,Willow,Beacon,Tidal,Aster,Birch,Cobalt,Drift,Ember,Fable,Glint,Hollow,Ivory,Jetty,Keystone,Larch,Meridian,Nectar,Onyx,Prism,Quill,Ridgeline,Saffron,Thistle,Umber,Verdant,Wren,Yarrow,Zephyr,Alder,Bramble,Cinder,Dune,Everly,Fjord,Garnet,Heron,Isle,Kestrel,Linden,Marlin,Northgate,Oriel,Poppy'.split(',');

const KINDS = {
  SaaS: { suffix: ['Cloud', 'Stack', 'Flow', 'HQ', 'Desk', 'Loop', 'Metrics'], type: 'Product company', about: ['workflow software for service teams', 'a customer onboarding platform', 'reporting software for operations leads', 'scheduling software for field teams'], keywords: ['B2B', 'cloud', 'automation', 'analytics'] },
  Technology: { suffix: ['Labs', 'Systems', 'Technologies', 'Digital', 'Networks', 'Works'], type: 'Product company', about: ['cloud implementation services', 'managed IT and security services', 'custom software development', 'data integration tooling'], keywords: ['cloud', 'security', 'integration', 'AI'] },
  Healthcare: { suffix: ['Health', 'Care Group', 'Medical', 'Clinics', 'Wellness'], type: 'Clinic', about: ['outpatient clinics', 'a multi-practice care group', 'patient services for private clinics'], keywords: ['patients', 'clinic', 'wellness'] },
  Finance: { suffix: ['Capital', 'Ledger', 'Pay', 'Finance', 'Treasury', 'Wealth'], type: 'Product company', about: ['payments tooling for small businesses', 'outsourced finance operations', 'lending software', 'bookkeeping services'], keywords: ['payments', 'compliance', 'B2B'] },
  'Real Estate': { suffix: ['Realty', 'Estates', 'Property Group', 'Living', 'Spaces'], type: 'Local business', about: ['commercial leasing', 'residential property management', 'a property brokerage'], keywords: ['leasing', 'property', 'listings'] },
  'E-commerce': { suffix: ['Goods', 'Market', 'Supply Co.', 'Store', 'Collective'], type: 'Product company', about: ['a direct-to-consumer brand', 'an online specialty store', 'a subscription commerce business'], keywords: ['D2C', 'retention', 'fulfilment'] },
  Education: { suffix: ['Academy', 'Learning', 'Institute', 'Education'], type: 'Local business', about: ['professional training programmes', 'an online learning platform', 'a private learning centre'], keywords: ['courses', 'enrolment', 'training'] },
  Manufacturing: { suffix: ['Industries', 'Fabrication', 'Components', 'Manufacturing', 'Forge'], type: 'Enterprise', about: ['precision components', 'packaging production', 'industrial equipment assembly'], keywords: ['supply', 'quoting', 'production'] },
  Marketing: { suffix: ['Media', 'Studio', 'Creative', 'Growth Co.', 'Agency', 'Digital'], type: 'Agency', about: ['a performance marketing agency', 'a content and brand studio', 'a demand generation agency'], keywords: ['agency', 'campaigns', 'content', 'SEO'] },
  'Professional Services': { suffix: ['Advisory', 'Partners', 'Consulting', 'Associates', '& Co.'], type: 'Consultancy', about: ['operations consulting', 'a specialist advisory practice', 'business process services'], keywords: ['consulting', 'advisory', 'B2B'] },
  Retail: { suffix: ['Retail', 'Stores', 'Trading Co.', 'House', 'Market'], type: 'Local business', about: ['a regional retail chain', 'specialty shops', 'a multi-site retail business'], keywords: ['stores', 'loyalty', 'inventory'] },
  Other: { suffix: ['Group', 'Services', 'Company', 'Collective'], type: 'Local business', about: ['specialist business services', 'a niche services company'], keywords: ['services', 'B2B'] }
};
/* names and wording for narrower searches */
const NICHES = {
  dental: { suffix: ['Dental', 'Dental Care', 'Smile Clinic', 'Dental Group', 'Orthodontics'], about: ['dental clinics', 'a family and cosmetic dental practice'] },
  fintech: { suffix: ['Pay', 'Ledger', 'Capital', 'Fi', 'Money'], about: ['payments infrastructure', 'embedded finance tooling', 'spend management software'] },
  logistics: { suffix: ['Logistics', 'Freight', 'Cargo', 'Supply Chain'], about: ['freight coordination', 'warehousing and last-mile delivery'] },
  legal: { suffix: ['Legal', 'Law', 'Chambers', 'Counsel'], about: ['commercial legal services', 'a boutique law practice'] },
  restaurant: { suffix: ['Kitchen', 'Dining Group', 'Café Co.', 'Table'], about: ['a restaurant group', 'neighbourhood cafés'] },
  healthtech: { suffix: ['Health Tech', 'Care Cloud', 'MedStack'], about: ['software for care providers'] }
};

const FIRST = 'Amara,Bastian,Celine,Darius,Elif,Fabian,Gia,Hassan,Ines,Jasper,Kiran,Lena,Mikael,Noor,Orla,Pavel,Rania,Soren,Talia,Umar,Vera,Wes,Ximena,Yusuf,Zara,Adrian,Beatriz,Cyrus,Delia,Emmett,Farah,Goran,Helena,Idrees,Juno,Kasper,Layla,Matteo,Nia,Oskar,Petra,Quentin,Rosa,Samir,Thea,Ulrich,Vikram,Willa,Yara,Zane'.split(',');
const LAST = 'Abbott,Bashir,Castell,Devlin,Eriksen,Farouqi,Galloway,Hadley,Iqbal,Jovanovic,Keller,Lombardi,Marquez,Novak,Ostrowski,Pellerin,Quraishi,Rasmussen,Sheridan,Takahashi,Ulloa,Varga,Whitaker,Xavier,Yilmaz,Zimmer,Arden,Boone,Calder,Duarte,Ellison,Frost,Greer,Holloway,Ives,Jansen,Kovalenko,Larkin,Mercer,Nadeem,Okonkwo,Prescott,Rahim,Solberg,Thorne,Underhill,Voss,Winslow,Yeo,Zahir'.split(',');

const TITLE_SENIORITY = title => /founder|owner/i.test(title) ? 'Founder / Owner' : /^c[a-z]o$|chief/i.test(title) ? 'C-level' : /\bvp\b|vice president/i.test(title) ? 'VP' : /director/i.test(title) ? 'Director' : /head of/i.test(title) ? 'Head' : 'Manager';
const BY_SENIORITY = { 'Founder / Owner': ['Founder', 'Co-Founder', 'Owner'], 'C-level': ['CEO', 'COO', 'CTO', 'CMO'], VP: ['VP of Sales', 'VP of Operations', 'VP of Marketing'], Director: ['Marketing Director', 'Sales Director', 'HR Director', 'Operations Director'], Head: ['Head of Sales', 'Head of Operations', 'Head of Growth'], Manager: ['Operations Manager', 'Sales Manager', 'Marketing Manager', 'Practice Manager'] };
const DEFAULT_TITLES = ['Founder', 'CEO', 'COO', 'Head of Sales', 'Operations Manager', 'Marketing Director', 'CTO'];

const CITIES_BY_COUNTRY = Object.values(CITIES).reduce((acc, [city, country]) => ((acc[country] ||= []).push(city), acc), {});
const EUROPE = ['United Kingdom', 'Germany', 'France', 'Netherlands', 'Spain', 'Ireland'];
const geoFor = country => ['United States', 'United Kingdom', 'United Arab Emirates', 'Canada', 'Australia', 'Pakistan'].includes(country) ? country : EUROPE.includes(country) ? 'Europe' : 'Other';

const SIGNAL_TEXT = {
  'Hiring sales team': 'Hiring for sales roles (simulated signal).',
  Hiring: 'Several open roles listed (simulated signal).',
  'Recently funded': 'Announced a funding round (simulated signal).',
  'Multiple locations': 'Operates from more than one location (simulated signal).',
  'New leadership': 'Recently appointed a new leader (simulated signal).',
  'May need AI automation': 'Describes manual, repetitive processes that automation could address (simulated signal).'
};
const PAINS = ['Manual follow-ups slip when the team is busy', 'Information is re-entered across several tools', 'Reporting is assembled by hand each week', 'Enquiries wait too long for a first reply', 'Onboarding steps depend on individual memory', 'Pipeline visibility is limited'];

const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const wait = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new ProviderError('CANCELLED', 'Search cancelled.'));
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new ProviderError('CANCELLED', 'Search cancelled.')); }, { once: true });
});
const pick = (list, n) => list[n % list.length];

/* What makes two searches different. Result-display options are left out, so
   toggling them doesn't invent a different set of companies. */
const seedKey = c => JSON.stringify([c.query.toLowerCase(), c.countries, c.city.toLowerCase(), c.industries, c.companySizes, c.minEmployees, c.maxEmployees, c.jobTitles, c.seniority, c.keywords, c.companyType, c.signal, c.website]);

export function employeeRanges(c) {
  const lo = c.minEmployees ?? 1, hi = c.maxEmployees ?? 5000;
  const bands = (c.companySizes.length ? c.companySizes : Object.keys(SIZE_RANGES)).map(b => SIZE_RANGES[b]).filter(Boolean);
  return bands.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => a <= b);
}

export class MockProspectProvider extends ProspectProvider {
  constructor({ latency = 1500 } = {}) {
    super();
    this.latency = latency;
    this.companies = new Map();
  }
  get id() { return 'mock'; }
  get name() { return 'LeadSpark Mock Provider'; }
  get isSimulated() { return true; }

  async searchCompanies(criteria, { signal } = {}) {
    await wait(this.latency * .55, signal);
    /* lets the error state be seen on demand */
    if (/\bsimulate (an )?error\b/i.test(criteria.query)) throw new ProviderError('PROVIDER_UNAVAILABLE', 'The simulated provider returned an error. Run the search again with different wording.');
    const ranges = employeeRanges(criteria);
    if (!ranges.length) return [];
    /* filters that contradict each other find nothing */
    if (criteria.companyType === 'Enterprise' && ranges.every(([, max]) => max < 51)) return [];
    const base = hash(seedKey(criteria));
    const constraints = [criteria.city, criteria.countries.length, criteria.industries.length, criteria.companySizes.length, criteria.minEmployees !== null || criteria.maxEmployees !== null, criteria.jobTitles.length || criteria.seniority, criteria.keywords.length, criteria.companyType, criteria.signal].filter(Boolean).length;
    const total = Math.max(10, 42 - constraints * 4 + base % 15);

    const industries = criteria.industries.length ? criteria.industries
      : criteria.companyType === 'Agency' ? ['Marketing'] : criteria.companyType === 'Clinic' ? ['Healthcare'] : criteria.companyType === 'Consultancy' ? ['Professional Services']
      : ['SaaS', 'Technology', 'Professional Services', 'Marketing', 'Finance', 'Healthcare', 'E-commerce', 'Real Estate'];
    const wanted = criteria.countries.flatMap(c => c === 'Europe' ? EUROPE : [c]);
    const cityHit = Object.values(CITIES).find(([name]) => name.toLowerCase() === criteria.city.toLowerCase());
    const countries = cityHit ? [cityHit[1]] : wanted.length ? wanted : COUNTRIES.filter(c => c !== 'Europe');
    const niche = criteria.keywords.map(k => NICHES[k.toLowerCase()]).find(Boolean);
    const names = new Set();
    const out = [];

    for (let i = 0; i < total * 2 && out.length < total; i++) {
      const h = hash(`${base}:${i}`);
      const industry = pick(industries, h >>> 3);
      const kind = KINDS[industry] || KINDS.Other;
      const suffix = pick(niche?.suffix || kind.suffix, h >>> 7);
      const name = `${pick(ROOTS, (base % 997) + i * 7 + (h % 3))} ${suffix}`;
      if (names.has(name)) continue;
      names.add(name);
      const country = pick(countries, h >>> 11);
      const city = criteria.city ? (cityHit?.[0] || criteria.city.replace(/\b\w/g, ch => ch.toUpperCase())) : pick(CITIES_BY_COUNTRY[country] || [country], h >>> 13);
      /* most companies sit in the lower part of the chosen range, like real lists */
      let usable = ranges;
      if (criteria.companyType === 'Startup') usable = ranges.filter(r => r[0] <= 200);
      if (criteria.companyType === 'Enterprise') usable = ranges.filter(r => r[1] >= 51);
      if (!usable.length) usable = ranges;
      /* skip slivers where the requested range barely overlaps a size band */
      const roomy = usable.filter(([a, b]) => b - a >= 5);
      if (roomy.length) usable = roomy;
      const common = usable.filter(r => r[0] <= 200);
      const [lo, hi] = pick(common.length && h % 5 ? common : usable, h >>> 17);
      const cap = Math.min(hi, criteria.companyType === 'Startup' ? Math.max(lo, 200) : hi, lo + 900);
      const employees = lo + (h >>> 5) % (cap - lo + 1);
      const hasWebsite = criteria.website === 'yes' ? true : criteria.website === 'no' ? false : h % 9 !== 0;
      const domain = `${slug(name)}.example`;
      const about = pick(niche?.about || kind.about, h >>> 19);
      const signals = [...new Set([criteria.signal, h % 3 === 0 ? 'Hiring' : '', h % 4 === 1 ? 'Multiple locations' : '', h % 7 === 2 ? 'Recently funded' : ''].filter(Boolean))];
      if (criteria.signal === 'Hiring sales team') signals.splice(1, signals.length, ...signals.slice(1).filter(s => s !== 'Hiring'));
      const company = {
        id: `PCO-${hash(name + city).toString(36)}`, name, website: hasWebsite ? `https://${domain}` : '', domain,
        industry, companyType: criteria.companyType || (employees > 500 ? 'Enterprise' : employees <= 80 && h % 3 === 0 ? 'Startup' : kind.type),
        employees, companySize: sizeBand(employees), city, country, geo: geoFor(country), location: city === country ? city : `${city}, ${country}`,
        description: `Fictional ${inProse(industry)} company offering ${about} in ${city}.`,
        keywords: [...new Set([...criteria.keywords, pick(kind.keywords, h >>> 9), pick(kind.keywords, h >>> 15)])],
        signals
      };
      this.companies.set(company.id, company);
      out.push(company);
    }
    return out;
  }

  async searchContacts(companies, criteria, { signal } = {}) {
    await wait(this.latency * .3, signal);
    const titles = criteria.jobTitles.length ? criteria.jobTitles : criteria.seniority ? BY_SENIORITY[criteria.seniority] || DEFAULT_TITLES : DEFAULT_TITLES;
    const people = [];
    for (const [i, company] of companies.entries()) {
      const h = hash(company.id + seedKey(criteria));
      const count = i % 5 === 0 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const title = pick(titles, (h >>> 4) + j);
        if (j && titles.length === 1 && !/co-founder|founder/i.test(title)) continue;
        const jobTitle = j && title === 'Founder' ? 'Co-Founder' : title;
        const firstName = pick(FIRST, (h >>> 6) + j * 13), lastName = pick(LAST, (h >>> 12) + j * 29);
        people.push({ id: `PR-${hash(`${company.name}|${firstName}|${lastName}|${jobTitle}`).toString(36)}`, firstName, lastName, jobTitle, seniority: TITLE_SENIORITY(jobTitle), company, simulated: true, providerId: this.id });
      }
    }
    return people;
  }

  async enrichProspect(prospect, criteria, { signal } = {}) {
    if (signal?.aborted) throw new ProviderError('CANCELLED', 'Search cancelled.');
    const h = hash(prospect.id);
    const first = prospect.firstName.toLowerCase(), last = prospect.lastName.toLowerCase();
    const email = criteria?.requireEmail || h % 7 !== 0 ? `${first}.${last}@${prospect.company.domain}` : '';
    const linkedin = criteria?.requireLinkedin || h % 8 !== 1 ? `https://linkedin.example/in/${first}-${last}-${(h % 9000 + 1000).toString()}` : '';
    const painPoints = [pick(PAINS, h >>> 3), pick(PAINS, (h >>> 3) + 2)];
    const lead = prospect.company.signals[0];
    return {
      ...prospect, email, linkedin, phone: h % 3 === 0 ? `+1 555 01${String(h % 100).padStart(2, '0')}` : '', painPoints,
      signalNote: lead ? SIGNAL_TEXT[lead] : '',
      opportunity: `${lead ? `${SIGNAL_TEXT[lead].replace(' (simulated signal).', '')}. ` : ''}A first conversation could explore whether “${painPoints[0].toLowerCase()}” applies at ${prospect.company.name}.`
    };
  }

  async getCompanyDetails(companyId) { return this.companies.get(companyId) || null; }
}
