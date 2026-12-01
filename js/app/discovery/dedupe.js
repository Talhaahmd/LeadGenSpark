/* Duplicate detection between discovered prospects and CRM records.
   'exact'    : same discovery record, email, LinkedIn or phone. Never imported twice.
   'likely'   : same person name at the same company or website. Skipped unless chosen.
   companyId  : the company already exists; the new contact is linked to it. */

export const normText = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
export const normCompany = v => normText(v).replace(/\b(inc|llc|ltd|limited|gmbh|co|company|corp|plc|group)\b/g, '').replace(/\s+/g, ' ').trim();
export const domainOf = v => String(v || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
const normUrl = v => domainOf(v) ? String(v).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#]+$/, '') : '';
const normEmail = v => String(v || '').trim().toLowerCase();
const normPhone = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 7 ? d : ''; };

export function findCompanyMatch(company, crmCompanies) {
  const domain = domainOf(company.website), name = normCompany(company.name);
  return (domain && crmCompanies.find(c => domainOf(c.website) === domain))
    || (name && crmCompanies.find(c => normCompany(c.name) === name)) || null;
}

export function checkDuplicate(prospect, data) {
  const companyMatch = findCompanyMatch(prospect.company, data.companies);
  const companies = new Map(data.companies.map(c => [c.id, c]));
  const email = normEmail(prospect.email), linkedin = normUrl(prospect.linkedin), phone = normPhone(prospect.phone);
  const person = normText(`${prospect.firstName} ${prospect.lastName}`);
  const company = normCompany(prospect.company.name), domain = domainOf(prospect.company.website);
  const found = (level, lead, reason) => ({ level, leadId: lead.id, reason, companyId: companyMatch?.id || null });

  for (const l of data.leads) {
    if (l.prospectId && l.prospectId === prospect.id) return found('exact', l, 'Already imported from Lead Discovery');
    if (email && normEmail(l.email) === email) return found('exact', l, 'Same email address');
    if (linkedin && normUrl(l.linkedin) === linkedin) return found('exact', l, 'Same LinkedIn URL');
  }
  for (const l of data.leads) {
    if (normText(`${l.firstName} ${l.lastName}`) !== person) continue;
    const theirs = companies.get(l.companyId);
    if (theirs && normCompany(theirs.name) === company) return found('likely', l, 'Same name at the same company');
    if (domain && domain === domainOf(l.website || theirs?.website)) return found('likely', l, 'Same name with the same company website');
  }
  /* a shared switchboard number is common, so a phone match alone isn't conclusive */
  const byPhone = phone && data.leads.find(l => normPhone(l.phone) === phone);
  if (byPhone) return found('likely', byPhone, 'Same phone number');
  return { level: 'none', leadId: null, reason: companyMatch ? 'Company already in CRM; contact will be linked to it' : '', companyId: companyMatch?.id || null };
}
