/* Prospect preview drawer, import confirmation and skill runs. */
import { html, openDialog, button, avatar, scoreBadge, badge, demoTag, dl, toast, copyText, icon } from '../ui.js';
import { db, subscribe } from '../store.js';
import * as A from '../actions.js';
import { outreachWizard } from '../forms.js';
import { reportText, scoreRationale } from '../ai.js';
import { discovery } from '../discovery/service.js';
import { skills, SKILLS, MAX_PER_RUN } from '../discovery/skills.js';
import { fmtDateTime } from '../dates.js';
import { report as reportView } from './research-report.js';

const go = href => window.dispatchEvent(new CustomEvent('app:navigate', { detail: href }));
export const personName = p => `${p.firstName} ${p.lastName}`;
export const crmBadge = p => p.duplicate.level === 'exact' ? badge('In CRM', 'good') : p.duplicate.level === 'likely' ? badge('Possible duplicate', 'warn') : '';

const list = items => html`<ul class="bullets">${items.map(i => html`<li>${i}</li>`)}</ul>`;

/* ── Import ── */
export function openImport(ids, { title = 'Add to CRM', onImported } = {}) {
  const rows = discovery.previewImport(ids);
  if (!rows.length) return toast('Those prospects are no longer available', 'bad');
  const chosen = new Set(rows.filter(r => r.duplicate.level === 'none').map(r => r.id));
  let result = null;

  const status = r => r.duplicate.level === 'none'
    ? html`${badge('New', 'info')}${r.duplicate.companyId ? html`<small>${r.duplicate.reason}</small>` : ''}`
    : html`${badge(r.duplicate.level === 'exact' ? 'Duplicate' : 'Possible duplicate', r.duplicate.level === 'exact' ? 'bad' : 'warn')}<small>${r.duplicate.reason}${r.duplicate.leadId ? html` · <a class="link" href="/app/leads/${r.duplicate.leadId}" data-link>View record</a>` : ''}</small>`;

  const preview = () => {
    const fresh = rows.filter(r => r.duplicate.level === 'none').length;
    const likely = rows.filter(r => r.duplicate.level === 'likely');
    return {
      title, subtitle: `${rows.length} selected · ${fresh} new · ${rows.length - fresh} duplicate${rows.length - fresh === 1 ? '' : 's'}`,
      body: html`<p class="alert info">These are fictional records from a simulated search. Imported leads get the source “Lead Discovery”.</p>
        <ul class="import-list">${rows.map(r => html`<li class="${chosen.has(r.id) ? '' : 'off'}">
          <input type="checkbox" id="imp-${r.id}" data-change="toggle" data-id="${r.id}" ${chosen.has(r.id) ? html`checked` : ''} ${r.duplicate.level === 'exact' ? html`disabled` : ''} aria-label="Import ${personName(r)}">
          <div><b>${personName(r)}</b><small>${r.jobTitle} · ${r.company.name}</small><small>${r.email || 'No email available'}</small></div>
          <div class="import-status">${status(r)}</div></li>`)}</ul>
        ${likely.length ? html`<p class="muted small">Possible duplicates are skipped unless you tick them. Exact duplicates can’t be imported.</p>` : ''}`,
      footer: html`${likely.some(r => chosen.has(r.id)) ? button('Skip duplicates', { act: 'skip-dupes' }) : ''}<span class="spacer"></span>${button('Cancel', { act: 'dialog-close' })}${button(chosen.size ? `Import ${chosen.size} prospect${chosen.size > 1 ? 's' : ''}` : 'Nothing to import', { act: 'run', variant: 'primary', attrs: { disabled: chosen.size ? undefined : 'disabled' } })}`
    };
  };

  const summary = () => ({
    title: 'Import complete', subtitle: `${result.imported.length} imported · ${result.skipped.length} skipped`,
    body: html`${result.imported.length ? html`<h3 class="first">Imported</h3><ul class="rows tight">${result.imported.map(r => html`<li><a href="/app/leads/${r.leadId}" data-link>${avatar(r.name)}<span><b>${r.name}</b><small>${r.company}</small></span>${badge('Added', 'good')}</a></li>`)}</ul>` : html`<p>No new records were added.</p>`}
      ${result.skipped.length ? html`<h3>Skipped</h3><ul class="rows tight">${result.skipped.map(r => html`<li>${r.leadId ? html`<a href="/app/leads/${r.leadId}" data-link><span><b>${r.name}</b><small>${r.company} · ${r.reason}</small></span></a>` : html`<div class="plain-row"><b>${r.name}</b><small>${r.company} · ${r.reason}</small></div>`}</li>`)}</ul>` : ''}`,
    footer: html`${result.imported.length ? html`<a class="btn" href="/app/leads?view=recent" data-link>View in Leads</a>` : ''}<span class="spacer"></span>${button('Done', { act: 'done', variant: 'primary' })}`
  });

  openDialog({
    title, size: 'wide',
    render: () => result ? summary() : preview(),
    on: {
      toggle: (el, d) => { el.checked ? chosen.add(el.dataset.id) : chosen.delete(el.dataset.id); d.paint(); },
      'skip-dupes': (_, d) => { rows.filter(r => r.duplicate.level === 'likely').forEach(r => chosen.delete(r.id)); d.paint(); },
      run: (_, d) => {
        if (result) return;
        const picked = rows.filter(r => chosen.has(r.id));
        try {
          result = discovery.importProspects(picked.map(r => r.id), { allow: picked.filter(r => r.duplicate.level === 'likely').map(r => r.id) });
        } catch (error) { console.error(error); return toast('The import couldn’t be completed. Nothing else was changed.', 'bad'); }
        for (const r of rows.filter(r => !chosen.has(r.id))) {
          result.skipped.push({ name: personName(r), company: r.company.name, reason: r.duplicate.level === 'none' ? 'Not selected' : r.duplicate.reason, leadId: r.duplicate.leadId });
        }
        toast(result.imported.length ? `${result.imported.length} lead${result.imported.length > 1 ? 's' : ''} imported to CRM` : 'No new leads imported');
        d.paint();
      },
      done: (_, d) => { d.close(); onImported?.(result); }
    }
  });
}

/* Outreach and saved research hang off CRM leads, so import first when needed. */
export function withCrmLead(prospectId, title, then) {
  const prospect = discovery.getProspectById(prospectId);
  if (!prospect) return toast('That prospect is no longer available', 'bad');
  if (prospect.duplicate.leadId) return then(prospect.duplicate.leadId);
  openImport([prospectId], { title, onImported: r => { if (r.imported[0]) then(r.imported[0].leadId); } });
}
export const startOutreach = id => withCrmLead(id, 'Add to CRM to create outreach', leadId => outreachWizard({ leadId, onDone: o => go(`/app/outreach?id=${o.id}`) }));

/* ── Skill output ── */
export function skillOutput(skillId, o, prospectId) {
  if (skillId === 'lead-research') return html`${reportView(o.report)}<div class="row-actions">${button('Copy Report', { act: 'copy-report', small: true, iconName: 'copy', attrs: { 'data-id': prospectId } })}</div>`;
  if (skillId === 'lead-qualification') return html`<p class="verdict"><b>${o.verdict}</b> ${scoreBadge(o.score)}</p><p>${o.rationale}</p><p class="muted">${o.nextStep}</p>${o.missing.length ? html`<p class="muted small">Missing: ${o.missing.join(', ')}.</p>` : ''}`;
  if (skillId === 'company-analysis') return html`<p>${o.summary}</p><h4>What they do</h4>${list(o.whatTheyDo)}<h4>Likely needs</h4>${list(o.likelyNeeds)}<h4>Signals (simulated)</h4>${list(o.signals)}<h4>Where your offer could fit</h4>${list(o.fit)}`;
  return html`<p><span class="muted">Subject:</span> <b>${o.draft.subject}</b></p><pre class="draft-preview">${o.draft.body}</pre>
    <div class="row-actions">${button('Copy', { act: 'copy-draft', small: true, iconName: 'copy', attrs: { 'data-id': prospectId } })}${button('Save as draft', { act: 'save-draft', small: true, iconName: 'send', attrs: { 'data-id': prospectId } })}</div>
    <p class="muted small">A draft for review. Saving it adds the prospect to your CRM first if needed. Nothing is sent.</p>`;
}

export const outputHandlers = {
  'copy-report': el => copyText(reportText(skills.runs(el.dataset.id)['lead-research'].output.report), 'Report copied'),
  'copy-draft': el => { const { draft } = skills.runs(el.dataset.id)['cold-outreach'].output; copyText(`Subject: ${draft.subject}\n\n${draft.body}`, 'Draft copied'); },
  'save-draft': el => {
    const { draft, tone } = skills.runs(el.dataset.id)['cold-outreach'].output;
    withCrmLead(el.dataset.id, 'Add to CRM to save this draft', leadId => {
      if (db().outreach.some(o => o.leadId === leadId && o.body === draft.body)) return toast('This draft is already saved');
      A.saveOutreach({ leadId, type: 'Cold Email', tone, subject: draft.subject, body: draft.body }, 'draft');
      toast('Outreach saved as draft');
    });
  }
};

export function runSkillDialog(skillId, ids) {
  const skill = SKILLS.find(s => s.id === skillId);
  const targets = ids.slice(0, MAX_PER_RUN).map(discovery.getProspectById).filter(Boolean);
  if (!targets.length) return toast('Choose at least one prospect', 'bad');
  const controller = new AbortController();
  let phase = 'confirm', at = 0, results = [];
  openDialog({
    title: skill.name, size: 'wide',
    onClose: () => controller.abort(),
    render: () => ({
      title: `${skill.name} skill`, subtitle: skill.about,
      body: phase === 'confirm' ? html`<p class="alert info">Demo skill: results are generated locally from sample data. No Claude Skill, model or website is called.</p>
          <ul class="rows tight">${targets.map(p => html`<li><div class="plain-row"><b>${personName(p)}</b><small>${p.jobTitle} · ${p.company.name}</small></div></li>`)}</ul>
          ${ids.length > MAX_PER_RUN ? html`<p class="muted small">A run is limited to ${MAX_PER_RUN} prospects. The first ${MAX_PER_RUN} of ${ids.length} will be processed.</p>` : ''}`
        : phase === 'running' ? html`<div role="status" class="skill-progress"><p>Running ${at + 1} of ${targets.length}: <b>${personName(targets[at])}</b></p><div class="bar"><i style="width:${(at + 1) / targets.length * 100}%"></i></div></div>`
        : html`<p class="muted small">Results are saved with each prospect and shown in its preview.</p>${results.map((r, i) => html`<details class="skill-result" ${i === 0 ? html`open` : ''}><summary>${r.prospect ? `${personName(r.prospect)} · ${r.prospect.company.name}` : 'Unavailable prospect'}</summary><div>${r.error ? html`<p class="alert bad">${r.error}</p>` : skillOutput(skillId, r.output, r.id)}</div></details>`)}`,
      footer: phase === 'confirm' ? html`${button('Cancel', { act: 'dialog-close' })}${button(`${skill.verb} (${targets.length})`, { act: 'start', variant: 'primary' })}`
        : phase === 'running' ? button('Cancel', { act: 'dialog-close' }) : button('Done', { act: 'dialog-close', variant: 'primary' })
    }),
    on: {
      ...outputHandlers,
      start: async (_, d) => {
        if (phase !== 'confirm') return;
        phase = 'running'; d.paint();
        results = await skills.run(skillId, targets.map(p => p.id), { signal: controller.signal, onProgress: i => { at = i; if (d.el.isConnected) d.paint(); } });
        if (controller.signal.aborted) return;
        phase = 'done'; d.paint();
        toast(`${skill.name} finished for ${results.filter(r => !r.error).length} prospect${results.length === 1 ? '' : 's'}`);
      }
    }
  });
}

/* ── Preview drawer ── */
export function prospectDrawer(id) {
  if (!discovery.getProspectById(id)) return toast('That prospect is no longer available', 'bad');
  let unsubscribe = null;
  const open = new Set();
  const dialog = openDialog({
    title: 'Prospect', drawer: true,
    onClose: () => unsubscribe?.(),
    render: () => {
      const p = discovery.getProspectById(id);
      if (!p) return { title: 'Prospect', body: html`<p>This prospect’s search was removed. Save a prospect to keep it.</p>`, footer: button('Close', { act: 'dialog-close' }) };
      const c = p.company;
      const runs = skills.runs(id);
      return {
        title: personName(p), subtitle: `${p.jobTitle} · ${c.name}`,
        body: html`
          <div class="record-badges">${scoreBadge(p.score)}${crmBadge(p)}${p.isSaved ? badge('Saved', 'accent') : ''}${demoTag('Fictional · simulated search')}</div>
          <h3>Contact information</h3>
          ${dl([['Name', personName(p)], ['Job title', p.jobTitle], ['Email', p.email || 'Not available'], ['Phone', p.phone || 'Not available'], ['LinkedIn', p.linkedin ? p.linkedin.replace('https://', '') : 'Not available']])}
          <h3>Company profile</h3><p class="desc">${c.description}</p>
          ${dl([['Company', c.name], ['Website', c.website ? c.website.replace('https://', '') : 'No website'], ['Industry', c.industry], ['Company type', c.companyType], ['Company size', `${c.companySize}${c.employees ? ` (${c.employees} employees)` : ''}`], ['Location', c.location], ['Keywords', c.keywords.length ? html`<span class="tags">${c.keywords.map(k => html`<span>${k}</span>`)}</span>` : ''], ['Signals', c.signals.length ? c.signals.join(', ') : '']])}
          <p class="muted small">Addresses ending in .example are fictional and don’t resolve.</p>
          <h3>ICP match score</h3>
          <div class="qual-score"><strong>${p.score}</strong><span>/ 100<br>simulated</span></div>
          <ul class="breakdown">${p.breakdown.map(b => html`<li><div><span>${b.label}</span><b>${b.points}/${b.max}</b></div><div class="bar"><i style="width:${b.max ? b.points / b.max * 100 : 0}%"></i></div><small>${b.why}</small></li>`)}</ul>
          <h3>Why this prospect matches</h3><p>${p.matchReason}</p><p class="muted">${scoreRationale(p)}</p>
          <h3>Potential sales opportunity</h3><p>${p.opportunity}</p>${p.painPoints.length ? list(p.painPoints) : ''}
          <h3>AI skills <span class="muted small">(demo)</span></h3>
          <div class="skill-buttons">${SKILLS.map(s => button(s.verb === 'Generate Outreach' ? 'Cold Outreach Skill' : s.verb, { act: 'skill', iconName: s.icon, small: true, attrs: { 'data-id': s.id } }))}</div>
          ${SKILLS.filter(s => runs[s.id]).map(s => html`<details class="skill-result" data-skill="${s.id}" ${open.has(s.id) ? html`open` : ''}><summary>${s.name}<time>${fmtDateTime(runs[s.id].at)}</time></summary><div>${skillOutput(s.id, runs[s.id].output, id)}</div></details>`)}`,
        footer: html`${button(p.isSaved ? 'Remove saved' : 'Save Prospect', { act: 'save-prospect', iconName: 'bookmark' })}${button('Research Prospect', { act: 'research', iconName: 'spark' })}${button('Generate Outreach', { act: 'outreach', iconName: 'send' })}${p.duplicate.leadId ? html`<a class="btn primary" href="/app/leads/${p.duplicate.leadId}" data-link>View in CRM</a>` : button('Add to CRM', { act: 'add', variant: 'primary', iconName: 'plus' })}`
      };
    },
    on: {
      ...outputHandlers,
      skill: el => runSkillDialog(el.dataset.id, [id]),
      'save-prospect': () => toast(discovery.toggleSavedProspect(id) ? 'Prospect saved' : 'Removed from saved prospects'),
      research: (_, d) => { d.close(); go(`/app/research?prospect=${encodeURIComponent(id)}`); },
      outreach: () => startOutreach(id),
      add: () => openImport([id])
    }
  });
  /* remember which results are expanded across repaints */
  dialog.el.addEventListener('toggle', e => { const k = e.target.dataset?.skill; if (k) e.target.open ? open.add(k) : open.delete(k); }, true);
  unsubscribe = subscribe(() => dialog.paint());
}
