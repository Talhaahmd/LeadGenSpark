/* The four skills a person can run on discovered prospects. Nothing runs
   automatically. The default runner is a local simulation: no Claude Skill or
   model is called from this browser app.

   To connect real skills, implement `run(skillId, context)` on your own server
   (skills and API keys can't live in browser code) and pass that runner to
   createSkillService(). `context` is { prospect, config, sender }. Return the
   same output shapes as below. */
import { commit, getState } from '../store.js';
import { research, draftOutreach, scoreRationale, inProse } from '../ai.js';
import { discovery } from './service.js';

export const SKILLS = [
  { id: 'lead-research', name: 'Lead Research', verb: 'Run Lead Research', icon: 'spark', about: 'Builds a research report: overview, challenges, signals and a conversation starter.' },
  { id: 'lead-qualification', name: 'Lead Qualification', verb: 'Run Lead Qualification', icon: 'check', about: 'Explains the ICP score and recommends whether to pursue.' },
  { id: 'cold-outreach', name: 'Cold Outreach', verb: 'Generate Outreach', icon: 'send', about: 'Writes a personalized first email for your review. Nothing is sent.' },
  { id: 'company-analysis', name: 'Company Analysis', verb: 'Run Company Analysis', icon: 'building', about: 'Summarizes the company, likely needs and where your offer could fit.' }
];
export const MAX_PER_RUN = 10;

export const subjectFor = (p, objective) => ({ name: p.company.name, website: p.company.website, industry: p.company.industry, companySize: p.company.companySize, location: p.company.location, contact: `${p.firstName} ${p.lastName}`, jobTitle: p.jobTitle, signal: p.signalNote, objective });

export const demoRunner = {
  isSimulated: true,
  async run(skillId, { prospect, config, sender }) {
    if (skillId === 'lead-research') return { report: research(subjectFor(prospect), config) };
    if (skillId === 'company-analysis') {
      const r = research(subjectFor(prospect, 'Company analysis'), config, 1);
      const c = prospect.company;
      return {
        summary: `${c.name} is a fictional ${inProse(c.industry)} ${c.companyType ? c.companyType.toLowerCase() : 'company'} in ${c.location}${c.employees ? ` with about ${c.employees} employees` : ''}.`,
        whatTheyDo: r.whatTheyDo, likelyNeeds: r.challenges, signals: c.signals.length ? c.signals : ['No sample signal recorded.'], fit: r.opportunities
      };
    }
    if (skillId === 'lead-qualification') {
      const verdict = prospect.score >= config.workflow.highThreshold ? 'Pursue now' : prospect.score >= 60 ? 'Worth a look' : 'Low priority';
      return {
        score: prospect.score, verdict, breakdown: prospect.breakdown, rationale: scoreRationale(prospect),
        nextStep: verdict === 'Pursue now' ? 'Research the company, then draft a first message.' : verdict === 'Worth a look' ? 'Confirm the weaker criteria before spending time on outreach.' : 'Keep it saved and focus on closer matches.',
        missing: [!prospect.email && 'email address', !prospect.company.website && 'company website', !prospect.linkedin && 'LinkedIn URL'].filter(Boolean)
      };
    }
    if (skillId === 'cold-outreach') {
      const lead = { id: prospect.id, firstName: prospect.firstName, jobTitle: prospect.jobTitle, industry: prospect.company.industry, companySize: prospect.company.companySize };
      const tone = ['Professional', 'Friendly', 'Direct', 'Consultative'].includes(config.prefs.tone) ? config.prefs.tone : 'Professional';
      return { tone, draft: draftOutreach({ lead, company: prospect.company, type: 'Cold Email', tone, config, sender, report: discoveryRuns(prospect.id)['lead-research']?.output.report }) };
    }
    throw new Error(`Unknown skill: ${skillId}`);
  }
};

export const discoveryRuns = prospectId => getState().workspaces[getState().activeId].data.discovery.skillRuns[prospectId] || {};

export function createSkillService(runner) {
  return {
    isSimulated: Boolean(runner.isSimulated),
    runs: discoveryRuns,
    record: (prospectId, skillId, output) => commit(s => {
      (s.workspaces[s.activeId].data.discovery.skillRuns[prospectId] ||= {})[skillId] = { at: new Date().toISOString(), output };
    }),
    /* Runs one skill on the chosen prospects, one at a time. */
    async run(skillId, prospectIds, { onProgress, signal, delay = 450 } = {}) {
      const wsId = getState().activeId;
      const results = [];
      for (const [i, id] of prospectIds.slice(0, MAX_PER_RUN).entries()) {
        if (signal?.aborted) break;
        const prospect = discovery.getProspectById(id);
        if (!prospect) { results.push({ id, error: 'This prospect is no longer available.' }); continue; }
        onProgress?.(i, prospect);
        await new Promise(r => setTimeout(r, delay));
        if (signal?.aborted || getState().activeId !== wsId) break;
        try {
          const ws = getState().workspaces[wsId];
          const output = await runner.run(skillId, { prospect, config: ws.config, sender: getState().user.name });
          commit(() => { (ws.data.discovery.skillRuns[id] ||= {})[skillId] = { at: new Date().toISOString(), output }; });
          results.push({ id, prospect, output });
        } catch { results.push({ id, prospect, error: 'The skill couldn’t finish for this prospect.' }); }
      }
      return results;
    }
  };
}

export const skills = createSkillService(demoRunner);
