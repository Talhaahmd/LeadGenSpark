/* The seam between LeadSpark and any prospect data source. The discovery
   service, UI and CRM only know this interface, so a real provider (business
   data, web search, enrichment) can replace the mock without changing them.

   Real providers need API keys: call them from a server you control, never from
   this browser code. All methods are async and should honour `signal`. */
export class ProspectProvider {
  /** Stable id stored on each prospect. */
  get id() { throw new Error('ProspectProvider.id is required'); }
  get name() { return this.id; }
  /** true while results are invented; the UI labels them as simulated. */
  get isSimulated() { return false; }

  /** @returns {Promise<import('./types.js').CompanyProfile[]>} */
  async searchCompanies(criteria, options) { throw new Error('searchCompanies() not implemented'); }

  /** People at the given companies who match the criteria, without enrichment. */
  async searchContacts(companies, criteria, options) { throw new Error('searchContacts() not implemented'); }

  /** Adds contact details and context. @returns {Promise<import('./types.js').Prospect>} */
  async enrichProspect(prospect, criteria, options) { throw new Error('enrichProspect() not implemented'); }

  /** @returns {Promise<?import('./types.js').CompanyProfile>} */
  async getCompanyDetails(companyId) { throw new Error('getCompanyDetails() not implemented'); }
}

export class ProviderError extends Error {
  constructor(code, message) { super(message); this.code = code; this.name = 'ProviderError'; }
}
