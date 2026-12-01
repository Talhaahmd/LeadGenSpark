/* Small SVG charts: one axis, thin marks, legend for 2+ series, hover tooltips,
   and a table view. Series colours (--c1…--c6) are validated for both themes. */
import { html, trusted } from './ui.js';
import { fmtDate } from './dates.js';

const specs = new Map();
export const resetCharts = () => specs.clear();

export const legend = series => html`<ul class="legend">${series.map((s, i) => html`<li><i style="background:var(--c${s.slot || i + 1})"></i>${s.label}</li>`)}</ul>`;

const bucketLabel = r => r.size > 1 ? `Week of ${fmtDate(r.date)}` : fmtDate(r.date);

/* type: 'line' | 'bar' */
export function chart(id, { type = 'line', rows, series, height = 230, label }) {
  specs.set(id, { type, rows, series, height, label });
  return html`<div class="chart-wrap">
    ${series.length > 1 ? legend(series) : ''}
    <div class="chart" data-chart="${id}" style="height:${height}px" role="img" aria-label="${label}: ${series.map(s => `${s.label} total ${rows.reduce((a, r) => a + (s.cumulative ? 0 : r[s.key]), 0) || rows.at(-1)?.[s.key] || 0}`).join(', ')}"></div>
    <details class="chart-table" data-dd="table-${id}"><summary>View data table</summary><div class="table-scroll"><table><thead><tr><th>Period</th>${series.map(s => html`<th>${s.label}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr><td>${bucketLabel(r)}</td>${series.map(s => html`<td>${r[s.key]}</td>`)}</tr>`)}</tbody></table></div></details>
  </div>`;
}

const niceMax = v => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 2, 4, 5, 8, 10]) if (v <= m * p) return m * p; return 10 * p; };

function draw(host, spec) {
  const W = host.clientWidth, H = spec.height;
  if (!W) return;
  const { rows, series, type } = spec;
  const m = { l: 30, r: 8, t: 8, b: 20 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const max = niceMax(Math.max(1, ...rows.flatMap(r => series.map(s => r[s.key]))));
  const step = iw / rows.length;
  const x = i => m.l + step * i + step / 2;
  const y = v => m.t + ih - v / max * ih;
  let svg = '';
  for (let g = 0; g <= 4; g++) {
    const v = max / 4 * g;
    svg += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 7}" y="${y(v) + 3}" text-anchor="end">${Math.round(v * 10) / 10}</text>`;
  }
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(iw / 62))));
  rows.forEach((r, i) => { if ((rows.length - 1 - i) % every === 0) svg += `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${fmtDate(r.date)}</text>`; });
  svg += `<line class="crosshair" y1="${m.t}" y2="${m.t + ih}" x1="-9" x2="-9"/>`;
  if (type === 'bar') {
    const bw = Math.max(2, Math.min(14, (step * .74 - (series.length - 1) * 2) / series.length));
    rows.forEach((r, i) => series.forEach((s, k) => {
      const v = r[s.key];
      if (!v) return;
      const left = x(i) - (series.length * bw + (series.length - 1) * 2) / 2 + k * (bw + 2);
      const h = Math.max(2, v / max * ih), rad = Math.min(4, bw / 2, h);
      svg += `<path style="fill:var(--c${s.slot || k + 1})" d="M${left} ${m.t + ih}v${-(h - rad)}q0 ${-rad} ${rad} ${-rad}h${bw - 2 * rad}q${rad} 0 ${rad} ${rad}v${h - rad}z"/>`;
    }));
  } else {
    series.forEach((s, k) => {
      const pts = rows.map((r, i) => `${x(i)},${y(r[s.key])}`).join(' ');
      if (series.length === 1) svg += `<polygon class="area" style="fill:var(--c${s.slot || 1})" points="${x(0)},${y(0)} ${pts} ${x(rows.length - 1)},${y(0)}"/>`;
      svg += `<polyline class="line" style="stroke:var(--c${s.slot || k + 1})" points="${pts}"/>`;
      svg += `<circle class="point" r="4" cx="-9" cy="-9" style="fill:var(--c${s.slot || k + 1})"/>`;
    });
  }
  host.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${svg}</svg><div class="tooltip" hidden></div>`;
  const tip = host.querySelector('.tooltip'), cross = host.querySelector('.crosshair'), points = [...host.querySelectorAll('.point')];
  const hide = () => { host.classList.remove('hovering'); tip.hidden = true; cross.setAttribute('x1', -9); cross.setAttribute('x2', -9); points.forEach(p => p.setAttribute('cx', -9)); };
  host.onpointermove = host.onpointerdown = e => {
    const px = e.clientX - host.getBoundingClientRect().left;
    const i = Math.floor((px - m.l) / step);
    if (i < 0 || i >= rows.length) return hide();
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    points.forEach((p, k) => { p.setAttribute('cx', x(i)); p.setAttribute('cy', y(rows[i][series[k].key])); });
    tip.innerHTML = String(html`<b>${bucketLabel(rows[i])}</b>${series.map((s, k) => html`<span><i style="background:var(--c${trusted(String(s.slot || k + 1))})"></i>${s.label}<em>${rows[i][s.key]}</em></span>`)}`);
    tip.hidden = false;
    host.classList.add('hovering');
    tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, x(i) + 12 + tip.offsetWidth > W ? x(i) - tip.offsetWidth - 12 : x(i) + 12))}px`;
  };
  host.onpointerleave = hide;
}

let observer = null;
export function mountCharts(root) {
  observer?.disconnect();
  observer = new ResizeObserver(entries => entries.forEach(e => { const spec = specs.get(e.target.dataset.chart); if (spec) draw(e.target, spec); }));
  root.querySelectorAll('[data-chart]').forEach(host => { const spec = specs.get(host.dataset.chart); if (spec) { draw(host, spec); observer.observe(host); } });
}

export function donut(items, centreLabel) {
  const total = items.reduce((a, i) => a + i.value, 0);
  const R = 54, C = 2 * Math.PI * R;
  let offset = 0;
  const arcs = total ? items.map((item, i) => {
    if (!item.value) return '';
    const len = item.value / total * C;
    const arc = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--c${i + 1})" stroke-width="18" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"><title>${String(html`${item.label}`)}: ${item.value}</title></circle>`;
    offset += len;
    return arc;
  }).join('') : `<circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--line)" stroke-width="18"/>`;
  return html`<div class="donut"><svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="${items.map(i => `${i.label} ${i.value}`).join(', ')}">${trusted(arcs)}<text x="70" y="70" class="donut-total">${total}</text><text x="70" y="86" class="donut-label">${centreLabel}</text></svg>
    <ul class="donut-legend">${items.map((item, i) => html`<li><i style="background:var(--c${i + 1})"></i><span>${item.label}</span><b>${item.value}</b><em>${total ? Math.round(item.value / total * 100) : 0}%</em></li>`)}</ul></div>`;
}

/* Horizontal magnitude bars in a single hue. */
export function bars(items) {
  const max = Math.max(1, ...items.map(i => i.value));
  return html`<ul class="hbars">${items.map(i => html`<li><a href="${i.href}" data-link title="${i.label}: ${i.value}${i.detail ? ` · ${i.detail}` : ''}"><span>${i.label}</span><span class="hbar"><i style="width:${i.value / max * 100}%"></i></span><b>${i.value}</b><em>${i.detail || ''}</em></a></li>`)}</ul>`;
}
