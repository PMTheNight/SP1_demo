/*
 * AU SmartBike — dependency-free chart renderers.
 *
 * Every function returns an HTML string. Marks are keyboard-focusable and carry a
 * `data-tip` attribute; ui.js shows a shared tooltip for hover AND keyboard focus.
 * Colour is never the only carrier of meaning: legends and tooltips always include
 * the label and the value.
 */
(function (root) {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const PALETTE = {
    available: '#087e55', ready: '#087e55', 'on rent': '#4670a0', 'in transfer': '#8db4e0', maintenance: '#d28b1d', offline: '#ad3f31',
    reserved: '#7bc4a0', away: '#9aa8a3', 'needs assignment': '#ad3f31', 'awaiting pickup': '#d28b1d', 'in transit': '#4670a0',
    completed: '#087e55', cancelled: '#9aa8a3', used: '#087e55', idle: '#c5d3cc', active: '#4670a0', overdue: '#ad3f31'
  };
  const color = name => PALETTE[String(name).toLowerCase()] || '#087e55';

  /**
   * Column chart or line chart over categories.
   * items: [{ label, value, tip, display?, highlight? }]  display = text above the mark (defaults to value)
   */
  function bars({ items, ariaLabel, type = 'bar', max, showValues = true, compact = false }) {
    if (!items.length) return '<p class="chart-empty">No activity to display.</p>';
    const top = Math.max(1, max || Math.max(...items.map(i => i.value)));
    const n = items.length;
    const pct = v => (v / top) * 100;
    const line = type === 'line' && n > 1
      ? (() => {
        const pts = items.map((it, i) => [((i + 0.5) / n) * 100, 100 - pct(it.value)]);
        const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' ');
        return `<svg class="chart__line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="chart__area" d="${path} L${pts.at(-1)[0].toFixed(2)} 100 L${pts[0][0].toFixed(2)} 100 Z"/><path class="chart__stroke" d="${path}" vector-effect="non-scaling-stroke"/></svg>`;
      })() : '';
    return `<div class="chart chart--${type}${compact ? ' chart--compact' : ''}" role="group" aria-label="${esc(ariaLabel)}">
      <div class="chart__plot" style="--n:${n}">${line}${items.map((it, i) => {
        const label = it.tip || `${it.label}: ${it.value}`;
        const mark = type === 'line'
          ? `<div class="chart__track"><span class="chart__dot" style="bottom:${pct(it.value)}%"></span></div>`
          : `<div class="chart__track"><div class="chart__bar" style="height:${pct(it.value)}%"></div></div>`;
        const skip = n > 8 && i % 2 === 1 ? ' chart__label--skip' : '';
        return `<div class="chart__col${it.highlight ? ' chart__col--highlight' : ''}" tabindex="0" data-tip="${esc(label)}" aria-label="${esc(label)}"><span class="chart__value">${showValues ? esc(it.display ?? it.value) : ''}</span>${mark}<span class="chart__label${skip}">${esc(it.label)}</span></div>`;
      }).join('')}</div></div>`;
  }

  /** Ring chart. segments: [{ label, value }]; centre text shows the total. */
  function donut({ segments, centerValue, centerLabel, ariaLabel }) {
    const total = segments.reduce((n, s) => n + s.value, 0);
    const R = 15.9155; // circumference = 100, so dash lengths are percentages
    let offset = 25;
    const arcs = segments.filter(s => s.value > 0).map(s => {
      const len = (s.value / total) * 100;
      const tip = `${s.label}: ${s.value} (${Math.round(len)}%)`;
      const out = `<circle class="donut__seg" cx="21" cy="21" r="${R}" fill="none" stroke="${color(s.label)}" stroke-width="5.2" stroke-dasharray="${len.toFixed(3)} ${(100 - len).toFixed(3)}" stroke-dashoffset="${offset.toFixed(3)}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"/>`;
      offset -= len;
      return out;
    }).join('');
    return `<div class="donut" role="group" aria-label="${esc(ariaLabel)}"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="${R}" fill="none" stroke="#edf3ef" stroke-width="5.2"/>${total ? arcs : ''}</svg><div class="donut__center"><strong>${esc(centerValue ?? total)}</strong><span>${esc(centerLabel || 'total')}</span></div></div>`;
  }

  function legend(segments, total) {
    const sum = total ?? segments.reduce((n, s) => n + s.value, 0);
    return `<ul class="legend">${segments.map(s => `<li><i style="background:${color(s.label)}" aria-hidden="true"></i><span>${esc(s.label)}</span><strong>${s.value}</strong><small>${sum ? Math.round(s.value / sum * 100) : 0}%</small></li>`).join('')}</ul>`;
  }

  /** Horizontal stacked bars sharing one scale. rows: [{ label, sub?, segments: [{ label, value }] }] */
  function stacked({ rows, ariaLabel, max }) {
    const top = Math.max(1, max || Math.max(...rows.map(r => r.segments.reduce((n, s) => n + s.value, 0))));
    return `<div class="stacked" role="group" aria-label="${esc(ariaLabel)}">${rows.map(r => {
      const total = r.segments.reduce((n, s) => n + s.value, 0);
      return `<div class="stacked__row"><div class="stacked__head"><strong>${esc(r.label)}</strong><span>${esc(r.sub ?? total + ' bicycles')}</span></div><div class="stacked__bar" style="width:${(total / top) * 100}%">${r.segments.filter(s => s.value > 0).map(s => {
        const tip = `${r.label} · ${s.label}: ${s.value}`;
        return `<span class="stacked__seg" style="flex:${s.value};background:${color(s.label)}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"></span>`;
      }).join('')}</div></div>`;
    }).join('')}</div>`;
  }

  /** Colour key without numbers (for charts whose marks already carry values). */
  function key(labels) {
    return `<ul class="legend legend--inline">${labels.map(l => `<li><i style="background:${color(l)}" aria-hidden="true"></i><span>${esc(l)}</span></li>`).join('')}</ul>`;
  }

  /** Simple labelled progress rows (used for top-bike ranking and per-station comparison). */
  function meter({ rows, ariaLabel, max }) {
    const top = Math.max(1, max || Math.max(...rows.map(r => r.value)));
    return `<ul class="meter" aria-label="${esc(ariaLabel)}">${rows.map(r => `<li data-tip="${esc(r.tip || r.label + ': ' + r.value)}" tabindex="0"><span>${esc(r.label)}</span><div class="capacity-track"><span style="width:${(r.value / top) * 100}%;${r.color ? 'background:' + r.color : ''}"></span></div><strong>${esc(r.display ?? r.value)}</strong></li>`).join('')}</ul>`;
  }

  const api = { bars, donut, legend, key, stacked, meter, color, PALETTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmartBikeCharts = api;
})(typeof window === 'undefined' ? globalThis : window);
