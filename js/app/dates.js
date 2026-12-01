/* Calendar dates are 'YYYY-MM-DD' in local time; moments are ISO strings. */
export const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
export const addDays = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };
export const dayFromNow = n => dayKey(addDays(n));
export const parseDay = key => { const [y, m, d] = String(key).split('-').map(Number); return new Date(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((parseDay(dayKey(b)) - parseDay(dayKey(a))) / DAY);
const asDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? parseDay(v) : new Date(v);
export function fmtDate(value, withYear = false) {
  if (!value) return '—';
  const d = asDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear || d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const fmtDateTime = v => v ? `${fmtDate(v)}, ${new Date(v).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : '—';
export function ago(value) {
  if (!value) return '—';
  const mins = Math.round((Date.now() - new Date(value)) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  const days = Math.floor(mins / 1440);
  return days === 1 ? 'Yesterday' : days < 30 ? `${days}d ago` : fmtDate(value);
}
/* lower-cases leading words for mid-sentence use, leaving month names alone */
export const inSentence = text => text.replace(/^(Today|Tomorrow|Yesterday|Just now|In )/, m => m.toLowerCase());
export function relativeDay(key) {
  if (!key) return 'No date';
  const n = daysBetween(new Date(), parseDay(key));
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n < 0 ? `${-n} days ago` : n < 7 ? `In ${n} days` : fmtDate(key);
}
