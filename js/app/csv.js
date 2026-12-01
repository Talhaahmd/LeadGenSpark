/* CSV in and out. */
export function toCsv(headers, rows) {
  const cell = value => {
    let text = String(value ?? '');
    /* stop spreadsheet apps treating a cell as a formula */
    if (/^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [headers, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}

const COLUMNS = {
  firstName: ['first name', 'firstname', 'first'], lastName: ['last name', 'lastname', 'last'], name: ['name', 'full name'],
  email: ['email', 'email address'], phone: ['phone'], jobTitle: ['job title', 'title', 'role'], companyName: ['company', 'company name'],
  website: ['website'], industry: ['industry'], companySize: ['company size', 'size', 'employees'], location: ['location', 'city'],
  geo: ['geography', 'country', 'region'], linkedin: ['linkedin', 'linkedin url'], source: ['source'], notes: ['notes']
};

/* Returns { valid, skipped: [{ line, reason }] } */
export function readLeadCsv(text, existingEmails, { industries, sizes, sources, geos }) {
  const [head, ...body] = parseCsv(text);
  if (!head) return { error: 'The file is empty.' };
  const names = head.map(h => h.trim().toLowerCase());
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, aliases]) => [key, names.findIndex(n => aliases.includes(n))]));
  if (at.email < 0 || at.companyName < 0 || (at.firstName < 0 && at.name < 0)) return { error: 'The file needs columns for first name (or name), email and company.' };
  const seen = new Set(existingEmails.map(e => e.toLowerCase()));
  const match = (list, value, fallback) => list.find(x => x.toLowerCase() === value.toLowerCase().replace(/-/g, '–')) || list.find(x => x.toLowerCase() === value.toLowerCase()) || fallback;
  const valid = [], skipped = [];
  body.slice(0, 500).forEach((cells, i) => {
    const get = key => at[key] >= 0 ? (cells[at[key]] || '').trim().replace(/^'(?=[=+\-@])/, '') : '';
    const [first, ...rest] = get('name').split(/\s+/);
    const record = Object.fromEntries(Object.keys(COLUMNS).filter(k => k !== 'name').map(k => [k, get(k)]));
    record.firstName ||= first || '';
    record.lastName ||= rest.join(' ');
    const line = i + 2;
    if (!record.firstName || !record.companyName) return skipped.push({ line, reason: 'Missing name or company' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(record.email)) return skipped.push({ line, reason: 'Invalid email' });
    if (seen.has(record.email.toLowerCase())) return skipped.push({ line, reason: 'Email already exists' });
    seen.add(record.email.toLowerCase());
    record.industry = match(industries, record.industry, record.industry ? 'Other' : '');
    record.companySize = match(sizes, record.companySize, '');
    record.source = match(sources, record.source, 'Other');
    record.geo = match(geos, record.geo, 'Other');
    valid.push(record);
  });
  return { valid, skipped, truncated: body.length > 500 };
}
