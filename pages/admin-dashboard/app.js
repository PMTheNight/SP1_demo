/*
 * AU SmartBike — application shell.
 *
 * Owns: routing (+ role gating), the render pipeline (loading → ready | error), delegated
 * events, filters/pagination state, demo settings and demo identity.
 * Screens live in views-admin.js and views-staff.js and register themselves through
 * App.defineView / defineActions / defineForms / defineTable.
 */
(function () {
  'use strict';
  const UI = window.SmartBikeUI;
  const { $, $$, esc, icon, toast } = UI;
  const config = window.SMARTBIKE_CONFIG || {};
  let storage;
  try { storage = window.localStorage; } catch (error) { storage = null; }
  const rawApi = window.SmartBikeApi.fromConfig(config, storage);
  const isMock = config.mode !== 'http';

  /* Every API call is counted so `html[data-busy]` is present while anything is loading.
     (Used by the loading UI and by the automated browser tests.) */
  let pending = 0;
  function busy(delta) { pending += delta; document.documentElement.toggleAttribute('data-busy', pending > 0); }
  const api = {};
  Object.keys(rawApi).forEach(key => {
    api[key] = typeof rawApi[key] === 'function' ? (...args) => { busy(1); return Promise.resolve(rawApi[key](...args)).finally(() => busy(-1)); } : rawApi[key];
  });

  /** Run any async work while the app reports itself as busy. */
  const track = async fn => { busy(1); try { return await fn(); } finally { busy(-1); } };
  const root = $('#screen-root');
  const sidebar = $('.sidebar');
  const menuButton = $('.menu-toggle');
  const views = {}, actions = {}, forms = {}, tables = {};
  const tableTokens = {};
  let renderToken = 0;
  let meta = null, session = null;
  const App = { api, track, config, isMock, views, filters: {}, alerts: [], get meta() { return meta; }, get session() { return session; } };

  const defaultFilters = () => ({
    bikes: { search: '', station: 'all', status: 'all', page: 1 },
    maintenance: { status: 'open', page: 1 },
    rentals: { search: '', status: 'all', range: 'today', page: 1 },
    transfers: { search: '', staff: 'all', status: 'all', page: 1 },
    reports: { range: 'week', from: UI.dayOffset(meta.asOf, -6), to: meta.asOf, station: 'all', metric: 'rentals', chart: 'bar' },
    overview: { range: 'week' },
    staff: { tab: 'active', page: 1, preview: 'Staff A' }
  });

  App.defineView = (name, def) => { views[name] = def; };
  App.defineActions = map => Object.assign(actions, map);
  App.defineForms = map => Object.assign(forms, map);
  App.defineTable = (group, def) => { tables[group] = def; };

  /* ------------------------------------------------------------- routing */
  const defaultRoute = () => (session.role === 'staff' ? 'staff-transfers' : 'overview');
  const canOpen = name => { const roles = (config.routeRoles || {})[name]; return !roles || roles.includes(session.role); };
  function parseRoute() {
    const [name, ...rest] = location.hash.slice(1).split('/');
    let param = '';
    try { param = rest.length ? decodeURIComponent(rest.join('/')) : ''; } catch (error) { param = ''; }
    return { name, param };
  }
  /** Returns a valid {name, param}; rewrites the URL (and tells the user) when the hash is unknown or not permitted. */
  function resolveRoute() {
    let { name, param } = parseRoute();
    let notice = '';
    if (!Object.hasOwn(views, name)) { name = defaultRoute(); param = ''; }
    else if (!canOpen(name)) { notice = session.role === 'staff' ? 'Staff accounts can open transfer tasks only.' : 'You do not have access to that screen.'; name = defaultRoute(); param = ''; }
    else if (views[name].needsParam && !param) { name = views[name].fallback || defaultRoute(); }
    const hash = '#' + name + (param ? '/' + encodeURIComponent(param) : '');
    if (location.hash !== hash) history.replaceState(null, '', hash);
    if (notice) toast(notice, 'error');
    return { name, param };
  }
  function navigate(name, param = '') {
    UI.closeModal();
    const hash = '#' + name + (param ? '/' + encodeURIComponent(param) : '');
    if (location.hash === hash) render({ focus: true }); else location.hash = hash;
  }
  App.navigate = navigate;

  function applyRole() {
    $$('[data-route]', $('.menu')).forEach(a => { a.hidden = !canOpen(a.dataset.route); });
    $$('[data-label-for]', $('.menu')).forEach(l => { l.hidden = !canOpen(l.dataset.labelFor); });
    $$('.brand').forEach(b => { b.setAttribute('href', '#' + defaultRoute()); });
  }
  function updateNav(name) {
    const active = name === 'staff-transfer' ? 'staff-transfers' : name;
    $$('[data-route]', $('.menu')).forEach(a => { const on = a.dataset.route === active; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  /* ------------------------------------------------------------- rendering */
  const initials = name => (name === 'Campus admin' ? 'AU' : name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase());
  function header(def, param, alertCount) {
    const title = typeof def.title === 'function' ? def.title(param) : def.title;
    const description = typeof def.description === 'function' ? def.description(param) : def.description;
    const area = def.area === 'staff' ? 'Staff workspace' : 'Operations';
    const bell = alertCount === null || alertCount === undefined ? '' : `<button class="icon-button notification-button" type="button" data-action="alerts" aria-label="View ${alertCount} alerts">${icon('bell')}<span class="notification-badge">${alertCount}</span></button>`;
    const back = def.back ? `<a class="back-link" href="#${def.back.route}">${icon('back')}${esc(def.back.label)}</a>` : '';
    return `<header class="page-header"><div>${back}<p class="eyebrow">${area} <span aria-hidden="true">/</span> ${esc(def.crumb || title)}</p><h1 tabindex="-1">${esc(title)}</h1><p class="page-header__description">${esc(description)}</p></div><div class="header-actions">${bell}<button class="account-button" type="button" data-action="account" aria-label="View account and demo identity"><span class="avatar" aria-hidden="true">${esc(initials(session.name))}</span><span class="account-button__copy"><strong>${esc(session.name)}</strong><small>${session.role === 'staff' ? 'Staff workspace' : 'Admin workspace'}</small></span></button></div></header>`;
  }
  async function render({ focus = false, quiet = false } = {}) {
    const token = ++renderToken;
    const { name, param } = resolveRoute();
    const def = views[name];
    document.body.dataset.route = name;
    updateNav(name);
    document.title = 'AU SmartBike — ' + (typeof def.title === 'function' ? def.title(param) : def.title);
    busy(1);
    try {
      if (!quiet || !$('.screen', root)) root.innerHTML = `<section class="screen" data-view="${name}" aria-busy="true">${header(def, param, def.area === 'admin' ? null : undefined)}${UI.skeleton()}</section>`;
      const ctx = { param, filters: App.filters, session, meta };
      const [data, alerts] = await Promise.all([def.load(ctx), def.area === 'admin' ? api.alerts().catch(() => App.alerts) : Promise.resolve([])]);
      if (token !== renderToken) return;
      App.alerts = alerts; App.data = data; App.route = { name, param };
      root.innerHTML = `<section class="screen${quiet ? ' screen--quiet' : ''}" data-view="${name}" data-ready="true">${header(def, param, def.area === 'admin' ? alerts.length : null)}${def.render(data, { ...ctx, alerts })}</section>`;
      if (def.after) def.after(data, ctx);
      demoStatus();
    } catch (error) {
      if (token !== renderToken) return;
      root.innerHTML = `<section class="screen" data-view="${name}" data-ready="error">${header(def, param, null)}${UI.errorState(error)}</section>`;
    } finally { busy(-1); }
    if (focus && token === renderToken) { const h1 = $('h1', root); if (h1) h1.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }
  }
  App.render = render;
  /** Re-render the current screen with fresh data without flashing the loading state. */
  App.refresh = () => render({ quiet: true });
  App.changed = async (message, { close = true } = {}) => {
    if (close) UI.closeModal();
    await render({ quiet: true });
    if (close) { const h1 = $('h1', root); if (h1) h1.focus({ preventScroll: true }); }
    toast(message);
    notePersistence();
  };
  function notePersistence() { if (isMock && rawApi.demo && !rawApi.demo.store.persistent) toast(rawApi.demo.store.notice || 'Browser storage is unavailable. Changes will last only for this session.', 'error'); }

  /** Reload just one table region (search, filter, paging) without redrawing the whole screen. */
  async function refreshTable(group) {
    const def = tables[group];
    const target = def && $(def.target);
    if (!target) return;
    const token = (tableTokens[group] = (tableTokens[group] || 0) + 1);
    busy(1);
    try {
      const result = await def.load(App.filters);
      if (token !== tableTokens[group]) return;
      target.innerHTML = def.render(result);
      if (def.after) def.after(result);
    } catch (error) {
      if (token !== tableTokens[group]) return;
      target.innerHTML = UI.errorState(error).replace('data-action="retry"', `data-action="retry-table" data-group="${group}"`);
    } finally { busy(-1); }
  }
  App.refreshTable = refreshTable;

  function demoStatus() {
    const banner = $('.demo-banner');
    if (!isMock) { banner.hidden = true; return; }
    const store = rawApi.demo.store;
    $('#demo-status').textContent = `Sample date: ${UI.date(store.state.asOf)} · ${store.persistent ? 'Changes saved in this browser' : 'Session only · Browser storage unavailable'}`;
  }

  /* ------------------------------------------------------------- menu */
  function toggleMenu(open) {
    const value = typeof open === 'boolean' ? open : !sidebar.classList.contains('is-open');
    sidebar.classList.toggle('is-open', value); menuButton.setAttribute('aria-expanded', String(value)); menuButton.setAttribute('aria-label', value ? 'Close navigation' : 'Open navigation');
    const mobile = matchMedia('(max-width: 860px)').matches;
    sidebar.inert = mobile && !value;
    $('.main-content').inert = mobile && value;
    if (mobile && value) { const current = $('[aria-current="page"]', sidebar); if (current) current.focus(); }
  }

  /* ------------------------------------------------------------- errors */
  function reportError(error, source) {
    const scope = source && (source.closest('form') || source.closest('.modal'));
    const box = scope && $('.form-error', scope);
    const message = error && error.message ? error.message : 'Something went wrong.';
    if (box) { box.textContent = message; box.hidden = false; box.focus(); } else toast(message, 'error');
  }
  App.reportError = reportError;

  /* ------------------------------------------------------------- built-in actions */
  function clearFilters(group) {
    const fresh = defaultFilters()[group];
    App.filters[group] = fresh;
  }
  App.clearFilters = clearFilters;

  function alertsModal() {
    UI.openModal({ title: 'Operations alerts', description: 'Select an alert to review the related records.', name: 'bell', content: `<div class="modal-alerts">${App.alerts.map(a => `<button type="button" class="modal-alert" data-action="alert-route" data-route="${esc(a.route)}" data-filter="${esc(a.filter || '')}" data-field="${esc(a.field || 'status')}"><strong>${esc(a.title)}</strong><span>${esc(a.note)}</span></button>`).join('') || '<p>No outstanding alerts.</p>'}</div>` });
  }

  function accountModal() {
    const identities = [['admin', 'Campus admin'], ...meta.staff.map(s => [s, s])];
    const current = session.role === 'admin' ? 'admin' : session.staff;
    const shortcuts = ['stations', 'reports'].includes(App.route.name)
      ? `<div class="form-actions">${UI.button('View alerts', 'alerts')}${canOpen('staff-transfers') ? '<a class="secondary-button" href="#staff-transfers">My transfers</a>' : ''}</div>`
      : '';
    UI.openModal({
      title: session.name, name: 'user', description: session.role === 'staff' ? 'Staff workspace' : 'Post-login administration workspace.',
      content: UI.details([['Role', session.role === 'staff' ? 'Staff' : 'Admin'], ['Access', isMock ? 'Frontend demonstration' : 'Signed in'], ['Stations', meta.stations.join(' and ')]]) + shortcuts +
        (isMock ? `<form data-form="identity" class="form-grid">${UI.field('Demo identity', UI.formSelect('identity', identities, current), 'full-width')}<p class="form-hint full-width">Simulated sign-in for the demo only. The login screen and real roles come from the authentication module (see API_INTEGRATION_GUIDE.md).</p>${UI.formFooter('Switch identity', 'Close')}</form>`
          : '<p class="page-note">Your role is provided by the authentication system.</p>')
    });
  }

  function demoModal() {
    const store = rawApi.demo.store, settings = rawApi.demo.settings.get();
    UI.openModal({
      title: 'Demo settings', name: 'chart', description: 'Changes are local to this browser and device. Nothing is sent to a server.',
      content: UI.details([['Sample date', UI.date(store.state.asOf)], ['Storage', store.persistent ? 'Browser local storage' : 'This session only'], ['Records', `${store.bikeList.length} bicycles · ${store.rentals.length} rentals · ${store.transfers.length} transfers`]]) +
        `<label class="form-field">Simulated network delay<select data-setting="latency">${[[0, 'None (instant)'], [180, 'Normal (180 ms)'], [900, 'Slow (900 ms)']].map(([v, l]) => UI.option(v, l, settings.latencyMs)).join('')}</select></label>` +
        `<p class="page-note">Use these to preview loading and error states. Reset restores the sample records and removes your demo changes.</p><div class="form-actions">${UI.button('Close', 'close-modal')}${UI.button('Simulate server error', 'demo-fail')}${UI.button('Reset demo data', 'reset-demo', '', 'secondary-button danger-button')}</div>`
    });
  }

  App.defineActions({
    'close-modal': () => UI.closeModal(),
    retry: () => render({ quiet: false }),
    'retry-table': el => refreshTable(el.dataset.group),
    alerts: () => alertsModal(),
    account: () => accountModal(),
    'demo-settings': () => { if (isMock) demoModal(); },
    'demo-fail': () => { rawApi.demo.settings.update({ failNext: true }); UI.closeModal(); toast('The next request will fail once so you can see the error state.'); },
    'reset-demo': () => UI.confirmation({ title: 'Reset demo data?', description: 'All bicycle, station, rental, maintenance and transfer changes saved by this frontend in this browser will be replaced with the original sample records.', action: 'confirm-reset', confirmLabel: 'Confirm', cancelLabel: 'Cancel' }),
    'confirm-reset': async () => {
      await api.resetDemo();
      meta = await api.meta();
      App.filters = defaultFilters();
      await App.changed('Demo data reset.');
    },
    'alert-route': el => {
      const group = { 'bike-fleet': 'bikes', rentals: 'rentals', transfers: 'transfers' }[el.dataset.route];
      if (group) { clearFilters(group); App.filters[group][el.dataset.field || 'status'] = el.dataset.filter || 'all'; }
      navigate(el.dataset.route);
    },
    page: el => {
      const group = el.dataset.group;
      App.filters[group].page = Number(el.dataset.page);
      return refreshTable(group).then(() => { const t = $(tables[group].target + ' .table-scroll'); if (t) t.focus(); });
    },
    'clear-filters': async el => { clearFilters(el.dataset.group); await render({ quiet: true }); const h1 = $('h1', root); if (h1) h1.focus({ preventScroll: true }); }
  });

  App.defineForms({
    identity: async form => {
      const id = new FormData(form).get('identity');
      await api.setDemoIdentity(id);
      session = await api.session();
      applyRole();
      UI.closeModal();
      const stay = canOpen(parseRoute().name) && !(session.role === 'staff' && !parseRoute().name.startsWith('staff'));
      if (!stay) location.hash = defaultRoute(); else await render({ quiet: true });
      toast('Now viewing as ' + session.name + '.');
    }
  });

  /* ------------------------------------------------------------- events */
  document.addEventListener('click', async event => {
    const el = event.target.closest('[data-action]');
    if (el && !el.disabled) {
      const fn = actions[el.dataset.action];
      if (fn) {
        el.setAttribute('aria-busy', 'true');
        busy(1);
        try { await fn(el, event); } catch (error) { reportError(error, el); } finally { busy(-1); el.removeAttribute('aria-busy'); }
      }
    }
    if (event.target.closest('.skip-link')) { event.preventDefault(); $('#main-content').focus(); }
    if (sidebar.classList.contains('is-open') && event.target.closest('.menu a')) toggleMenu(false);
  });

  const timers = {};
  function filterChange(el, immediate) {
    const group = el.dataset.filter;
    if (!group || !el.id) return;
    const key = el.id.slice(group.length + 1);
    const def = views[parseRoute().name];
    if (def && def.onFilter && def.onFilter(group, key, el)) return;
    if (!tables[group]) return;
    const apply = () => { App.filters[group][key] = el.value; App.filters[group].page = 1; return refreshTable(group); };
    if (immediate) { apply(); return; }
    // Debounce typing; counted as "busy" so tests and loading indicators see it.
    if (timers[group]) { clearTimeout(timers[group]); busy(-1); }
    busy(1);
    timers[group] = setTimeout(() => { timers[group] = null; busy(-1); apply(); }, 200);
  }
  document.addEventListener('input', event => {
    if (event.target.matches('input[type="search"][data-filter]')) { App.filters[event.target.dataset.filter][event.target.id.slice(event.target.dataset.filter.length + 1)] = event.target.value; filterChange(event.target); }
    const form = event.target.closest('[data-form]');
    if (form && form.dataset.form && forms[form.dataset.form + ':input']) forms[form.dataset.form + ':input'](form, event);
  });
  document.addEventListener('change', event => {
    const t = event.target;
    // Search boxes are handled by `input` only. Handling `change` (fired on blur) would re-render the
    // table under the pointer and swallow the very click that caused the blur.
    if (t.matches('select[data-filter], input[type="date"][data-filter]')) filterChange(t, true);
    if (t.matches('[data-setting="latency"]')) { rawApi.demo.settings.update({ latencyMs: Number(t.value) }); toast('Network delay updated.'); }
    const form = t.closest('[data-form]');
    if (form && forms[form.dataset.form + ':change']) track(async () => forms[form.dataset.form + ':change'](form, event));
  });
  document.addEventListener('submit', async event => {
    const form = event.target.closest('[data-form]');
    if (!form) return;
    event.preventDefault();
    const handler = forms[form.dataset.form];
    if (!handler) return;
    const submit = $('[type="submit"]', form);
    if (submit) { if (submit.disabled) return; submit.disabled = true; }
    const box = $('.form-error', form); if (box) box.hidden = true;
    busy(1);
    try { await handler(form, new FormData(form)); } catch (error) { UI.formError(form, error); } finally { busy(-1); if (submit && submit.isConnected) submit.disabled = false; }
  });
  menuButton.addEventListener('click', () => toggleMenu());
  $('#modal-backdrop').addEventListener('click', event => { if (event.target === $('#modal-backdrop')) UI.closeModal(); });
  document.addEventListener('keydown', event => {
    const open = UI.isModalOpen();
    if (event.key === 'Escape') { if (open) UI.closeModal(); else { toggleMenu(false); if (matchMedia('(max-width: 860px)').matches) menuButton.focus(); } }
    if (event.key === 'Tab' && (open || sidebar.classList.contains('is-open'))) {
      const nodes = open ? $$('button:not([disabled]), input:not([disabled]), select, textarea, a[href], [tabindex="0"]', $('#modal-backdrop')) : [menuButton, ...$$('a[href]', sidebar)];
      const visible = nodes.filter(n => !n.hidden && n.getClientRects().length);
      const first = visible[0], last = visible[visible.length - 1];
      if (!first) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    // Arrow-key navigation inside tab lists (staff screen).
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && event.target.matches('[role="tab"]')) {
      const tabs = $$('[role="tab"]', event.target.closest('[role="tablist"]'));
      const next = tabs[(tabs.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus(); next.click();
    }
  });
  window.addEventListener('hashchange', () => { UI.closeModal(); toggleMenu(false); render({ focus: true }); });
  window.addEventListener('resize', () => toggleMenu(false));
  window.addEventListener('storage', event => {
    if (!isMock || event.key !== window.SmartBike.KEY) return;
    if (UI.isModalOpen()) toast('Demo data changed in another tab. Close this dialog to see the latest records.');
    else { render({ quiet: true }); toast('Demo data updated from another tab.'); }
  });

  /* ------------------------------------------------------------- start */
  async function start() {
    UI.initTooltip();
    try {
      [meta, session] = await Promise.all([api.meta(), api.session()]);
    } catch (error) {
      root.innerHTML = `<section class="screen" data-view="error" data-ready="error"><header class="page-header"><div><h1 tabindex="-1">AU SmartBike</h1><p class="page-header__description">The application could not start.</p></div></header>${UI.errorState(error).replace('data-action="retry"', 'onclick="location.reload()"')}</section>`;
      return;
    }
    App.filters = defaultFilters();
    applyRole();
    toggleMenu(false);
    demoStatus();
    await render();
    if (isMock && rawApi.demo.store.notice) toast(rawApi.demo.store.notice, 'error');
  }
  window.SmartBikeApp = App;
  document.addEventListener('DOMContentLoaded', start);
})();
