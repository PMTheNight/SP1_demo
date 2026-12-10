/*
 * AU SmartBike — shared UI building blocks (no framework, no dependencies).
 * Everything returns HTML strings except the modal, toast and tooltip helpers,
 * which own a little DOM state. All user-controlled text goes through esc().
 */
(function (root) {
  'use strict';
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "\"": '&quot;', "'": '&#39;' })[c]);

  /* ---------------------------------------------------------------- icons */
  const paths = {
    bike: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="m6 16 5-9h4l3 9M11 7l4 9H6M9 4h4m2 3h3"/>',
    station: '<path d="M5 21V3h14v18M3 21h18M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-5h4v5"/>',
    transfer: '<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>',
    chart: '<path d="M4 20h17M7 16v-5m5 5V4m5 12V8"/>',
    bell: '<path d="M18 9a6 6 0 0 0-12 0c0 6-2 6-2 9h16c0-3-2-3-2-9M10 21h4"/>',
    user: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="m12 3 10 18H2L12 3ZM12 9v4m0 4h.01"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3.5 17.2a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z"/>',
    back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
    flag: '<path d="M5 21V4m0 1h12l-2 4 2 4H5"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.bike) + '</svg>';

  /* ----------------------------------------------------------- formatters */
  const money = n => new Intl.NumberFormat('en-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 0 }).format(n);
  const date = d => (d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z')) : '—');
  const shortDate = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  const dateTime = iso => (iso ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(new Date(iso)) : '—');
  const timeOf = iso => (iso ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(new Date(iso)) : '');
  const duration = m => (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''));
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const dayOffset = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const bucketLabel = b => (b.start === b.end ? shortDate(b.start) : shortDate(b.start) + '–' + shortDate(b.end));

  /* ----------------------------------------------------------- components */
  const button = (label, action, data = '', kind = 'secondary-button') => `<button type="button" class="${kind}" data-action="${action}" ${data}>${label}</button>`;
  const option = (value, label, selected) => `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
  const select = (id, label, values, selected, group) => `<label class="select-field"><span class="visually-hidden">${esc(label)}</span><select id="${id}" ${group ? `data-filter="${group}"` : ''}>${values.map(v => option(Array.isArray(v) ? v[0] : v, Array.isArray(v) ? v[1] : v, selected)).join('')}</select></label>`;
  const search = (group, label, value) => `<label class="search-field">${icon('search')}<span class="visually-hidden">${esc(label)}</span><input type="search" id="${group}-search" data-filter="${group}" placeholder="${esc(label)}" value="${esc(value)}" autocomplete="off"></label>`;
  const metric = (label, value, note, name = 'bike', style = '') => `<article class="metric-card ${style}"><div class="metric-card__top"><span>${label}</span><span class="metric-icon">${icon(name)}</span></div><strong class="metric-card__value">${value}</strong><p>${note}</p></article>`;
  const statusClass = value => String(value).toLowerCase().replaceAll(' ', '-');
  const status = (value, prefix = '') => `<span class="status status--${prefix}${esc(statusClass(value))}"><i aria-hidden="true"></i>${esc(value)}</span>`;
  const severity = value => status(value, 'sev-');
  const ticketStatus = value => status(value, 'ticket-');
  const details = rows => `<dl class="detail-list">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const field = (label, input, extra = '') => `<label class="form-field ${extra}"><span>${label}</span>${input}</label>`;
  const formSelect = (name, values, value, attrs = '') => `<select name="${name}" required ${attrs}>${values.map(v => option(Array.isArray(v) ? v[0] : v, Array.isArray(v) ? v[1] : v, value)).join('')}</select>`;
  const formFooter = (label, cancel = 'Cancel') => `<p class="form-error" role="alert" tabindex="-1" hidden></p><div class="form-actions">${button(cancel, 'close-modal')}<button type="submit" class="button button--primary">${label}</button></div>`;
  const note = text => `<p class="page-note">${text}</p>`;

  function pagination(group, r) {
    const first = r.total ? (r.page - 1) * r.pageSize + 1 : 0;
    const last = Math.min(r.page * r.pageSize, r.total);
    return `<div class="pagination"><span>${r.total ? `${first}–${last} of ${r.total}` : '0 records'}</span><div><button type="button" class="secondary-button" data-action="page" data-group="${group}" data-page="${r.page - 1}" ${r.page === 1 ? 'disabled' : ''}>Previous</button><span>Page ${r.page} of ${r.pages}</span><button type="button" class="secondary-button" data-action="page" data-group="${group}" data-page="${r.page + 1}" ${r.page === r.pages ? 'disabled' : ''}>Next</button></div></div>`;
  }
  /** One data table. `rows` are already-rendered <tr> strings for the current page. */
  function dataTable({ group, eyebrow, heading, columns, rows, result, summary, tableClass = '', empty = {}, filtered = true, controls = '' }) {
    return `<section class="panel data-panel"><div class="panel__heading"><div><p class="panel__eyebrow">${esc(eyebrow)}</p><h2>${esc(heading)}</h2></div><div class="panel__tools">${controls}<span class="result-summary" role="status">${summary || result.total + ' matching records'}</span></div></div><div class="table-scroll" role="region" aria-label="${esc(heading)}" tabindex="0"><table class="data-table ${tableClass}"><caption class="visually-hidden">${esc(heading)}</caption><thead><tr>${columns.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr class="empty-row"><td colspan="${columns.length}"><strong>${esc(empty.title || 'No matching records')}</strong><p>${esc(empty.text || 'Try a different search or clear the filters.')}</p>${filtered ? button('Clear filters', 'clear-filters', `data-group="${group}"`) : ''}</td></tr>`}</tbody></table></div>${pagination(group, result)}</section>`;
  }
  function skeleton() {
    return '<div class="loading-state" role="status" aria-live="polite"><span class="visually-hidden">Loading…</span><div class="summary-grid summary-grid--four">' + '<div class="skeleton skeleton--card"></div>'.repeat(4) + '</div><div class="skeleton skeleton--panel"></div></div>';
  }
  function emptyState({ title, text, action = '' }) { return `<section class="panel empty-state"><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</section>`; }
  function errorState(error) {
    const offline = error && (error.status === 0 || error.status === 503);
    return `<section class="panel empty-state error-state" role="alert"><p class="panel__eyebrow">${offline ? 'Connection problem' : 'Something went wrong'}</p><h2>${offline ? 'We could not load this screen' : 'This screen could not be loaded'}</h2><p>${esc((error && error.message) || 'Unexpected error.')}</p>${button('Try again', 'retry', '', 'button button--primary button--inline')}</section>`;
  }

  /* ---------------------------------------------------------------- toast */
  function toast(message, kind = 'success') {
    const region = $('.toast-region');
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'error' ? ' toast--error' : '');
    el.textContent = message;
    region.append(el);
    while (region.children.length > 4) region.firstElementChild.remove();
    setTimeout(() => el.remove(), kind === 'error' ? 8000 : 5000);
  }

  /* ---------------------------------------------------------------- modal */
  const modal = () => $('#modal-backdrop');
  let lastFocus;
  const isModalOpen = () => !modal().hidden;
  function openModal({ title, description = '', content, name = 'bike', wide = false, eyebrow = 'AU SmartBike admin', focus = true }) {
    const m = modal();
    if (m.hidden) lastFocus = document.activeElement;
    $('#modal-title').textContent = title; $('#modal-description').textContent = description;
    $('#modal-icon').innerHTML = icon(name); $('#modal-eyebrow').textContent = eyebrow;
    $('#modal-content').innerHTML = content;
    $('.modal', m).classList.toggle('modal--wide', wide);
    m.hidden = false; document.body.style.overflow = 'hidden'; $('.app-shell').inert = true;
    if (focus) { const first = $('input:not([readonly]):not([type="checkbox"]), select, textarea', m) || $('[data-action="close-modal"]', m); first.focus(); }
  }
  /** Re-render the open dialog in place (after an action inside it) and keep keyboard focus inside. */
  function refreshModal(options) {
    openModal({ ...options, focus: false });
    const target = $('.form-error:not([hidden])', modal()) || $('h2#modal-title', modal());
    $('#modal-title').setAttribute('tabindex', '-1'); (target || $('#modal-title')).focus({ preventScroll: true });
  }
  function closeModal() {
    const m = modal();
    if (m.hidden) return false;
    m.hidden = true; document.body.style.overflow = ''; $('.app-shell').inert = false;
    if (lastFocus && lastFocus.isConnected && !lastFocus.closest('[inert]')) lastFocus.focus(); else { const h1 = $('h1', $('#screen-root')); if (h1) h1.focus({ preventScroll: true }); }
    return true;
  }
  function confirmation({ title, description, action, id = '', confirmLabel = 'Confirm', cancelLabel = 'Keep record', data = '', name = 'alert' }) {
    openModal({ title, description, name, content: `<div class="form-actions">${button(cancelLabel, 'close-modal')}${button(confirmLabel, action, `data-id="${esc(id)}" ${data}`, 'button button--primary danger-fill')}</div>` });
  }
  function formError(form, error) {
    const el = $('.form-error', form);
    const message = error && error.message ? error.message : String(error);
    if (el) { el.textContent = message; el.hidden = false; el.focus(); } else toast(message, 'error');
  }

  /* -------------------------------------------------------------- tooltip */
  function initTooltip() {
    const tip = document.createElement('div');
    tip.className = 'chart-tooltip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; tip.id = 'chart-tooltip';
    document.body.append(tip);
    const show = el => {
      tip.textContent = el.dataset.tip; tip.hidden = false;
      const r = el.getBoundingClientRect(); const t = tip.getBoundingClientRect();
      const x = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8);
      const y = r.top - t.height - 8 < 8 ? r.bottom + 8 : r.top - t.height - 8;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    };
    const hide = () => { tip.hidden = true; };
    document.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el); });
    document.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('[data-tip]')) hide(); });
    document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el); else hide(); });
    document.addEventListener('focusout', hide);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    window.addEventListener('scroll', hide, { passive: true });
  }

  /* ------------------------------------------------------------------ csv */
  function csvCell(value) { let text = String(value ?? ''); if (/^[=+@\-\t\r]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; }
  function csvText(rows) { return '﻿' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'); }
  function downloadCSV(name, rows, label = 'CSV downloaded with the current filters.') {
    const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(label);
  }

  root.SmartBikeUI = {
    $, $$, esc, icon, money, date, shortDate, dateTime, timeOf, duration, plural, dayOffset, bucketLabel,
    button, option, select, search, metric, status, severity, ticketStatus, details, field, formSelect, formFooter, note,
    pagination, dataTable, skeleton, emptyState, errorState, toast, openModal, refreshModal, closeModal, isModalOpen, confirmation, formError,
    initTooltip, csvCell, csvText, downloadCSV
  };
})(window);
