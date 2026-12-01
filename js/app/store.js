/* Single source of truth, persisted to localStorage. Holds demo data and
   preferences only; never passwords, tokens or session credentials. */
import { DEFAULT_CONFIG, DEFAULT_USER_NAME } from './constants.js';
import { emptyData } from './seed.js';
import { emptyDiscovery, isDiscovery } from './discovery/types.js';

export const STORAGE_KEY = 'leadspark.v2';
const VERSION = 2;
/* earlier versions held generated sample records; they are erased on load */
const LEGACY_KEYS = ['leadspark.demo.v1', 'leadspark.demo.v1.corrupt'];
const clone = v => JSON.parse(JSON.stringify(v));
const COLLECTIONS = ['leads', 'companies', 'opportunities', 'outreach', 'conversations', 'tasks', 'activity', 'notifications', 'templates'];

const storage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export function initialState() {
  return {
    version: VERSION,
    activeId: 'ws-1',
    user: { name: DEFAULT_USER_NAME, email: '', role: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', colour: '#c2562a' },
    ui: { theme: 'light', sidebarCollapsed: false, leadView: 'table' },
    onboarding: { completed: false, skipped: false, step: 1 },
    workspaces: { 'ws-1': { id: 'ws-1', config: clone(DEFAULT_CONFIG), data: emptyData() } }
  };
}

/* Throws if saved data doesn't have the shape the app relies on. */
export function validate(s) {
  const ok = c => c && typeof c === 'object';
  if (!ok(s) || s.version !== VERSION || !ok(s.user) || !ok(s.ui) || !ok(s.onboarding) || !ok(s.workspaces) || !s.workspaces[s.activeId]) throw new Error('shape');
  for (const w of Object.values(s.workspaces)) {
    if (!ok(w.config?.icp) || !ok(w.config?.prefs) || !ok(w.config?.workflow?.weights) || !ok(w.data)) throw new Error('workspace');
    for (const key of COLLECTIONS) if (!Array.isArray(w.data[key]) || w.data[key].some(r => !ok(r) || !r.id)) throw new Error(key);
    if (!ok(w.data.research)) throw new Error('research');
    /* data saved before Lead Discovery existed, or with a damaged discovery section,
       gets a fresh one without touching the CRM records */
    if (!isDiscovery(w.data.discovery)) w.data.discovery = emptyDiscovery();
  }
  return s;
}

let state = null;
let problem = null;
let saveFailed = false;
const listeners = new Set();

export function load() {
  problem = null;
  let raw = null;
  try { LEGACY_KEYS.forEach(key => storage()?.removeItem(key)); } catch { /* storage blocked */ }
  try { raw = storage()?.getItem(STORAGE_KEY) ?? null; } catch { problem = 'unavailable'; }
  if (raw) {
    try { state = validate(JSON.parse(raw)); return state; }
    catch {
      problem = 'corrupt';
      try { storage().setItem(`${STORAGE_KEY}.corrupt`, raw); } catch { /* nothing else to do */ }
    }
  }
  state = initialState();
  save();
  return state;
}

export function save() {
  try { storage()?.setItem(STORAGE_KEY, JSON.stringify(state)); saveFailed = false; }
  catch { saveFailed = true; }
}

export const getState = () => state ?? load();
export const takeProblem = () => { const p = problem; problem = null; return p; };
export const saveHasFailed = () => saveFailed;
export const ws = () => getState().workspaces[getState().activeId];
export const db = () => ws().data;
export const config = () => ws().config;

export function commit(change) {
  const result = change(getState());
  save();
  listeners.forEach(fn => fn());
  return result;
}
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };

export function reset() {
  state = initialState();
  save();
  listeners.forEach(fn => fn());
}

/* Pick up changes made in another tab. */
export function reloadFromStorage() { load(); listeners.forEach(fn => fn()); }
