/*
 * AU SmartBike — centralized API service layer.
 *
 * Every screen talks to the backend ONLY through the object returned by createApi().
 * The client speaks a small REST contract (see API_INTEGRATION_GUIDE.md) through a
 * transport object with one method:
 *
 *     transport.request(method, path, { query, body }) → Promise<JSON>
 *
 *  - MockTransport : implements the contract on top of the browser-local Store (data.js).
 *                    It is the executable reference for what the real backend must return.
 *  - HttpTransport : implements the same contract with fetch(). Switch with
 *                    SMARTBIKE_CONFIG.mode = 'http' — no screen code changes.
 *
 * Simulated in 'mock' mode: latency, failures (Demo settings), session/identity, data.
 */
(function (root) {
  'use strict';

  class ApiError extends Error {
    constructor(message, { status = 400, code = 'bad_request', fieldErrors } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
      this.fieldErrors = fieldErrors;
    }
  }

  const SETTINGS_KEY = 'au-smartbike-demo-settings';
  const SESSION_KEY = 'au-smartbike-session';
  const ADMIN_SESSION = { role: 'admin', name: 'Campus admin', staff: null };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const clone = value => (value === undefined ? null : JSON.parse(JSON.stringify(value)));

  /** Demo-only knobs (latency, simulated failure). Stored outside the data model so Reset keeps them. */
  class DemoSettings {
    constructor(storage, defaults = {}) { this.storage = storage; this.defaults = { latencyMs: 180, failNext: false, ...defaults }; }
    get() {
      try { const raw = this.storage && this.storage.getItem(SETTINGS_KEY); return { ...this.defaults, ...(raw ? JSON.parse(raw) : {}) }; }
      catch (error) { return { ...this.defaults }; }
    }
    update(patch) {
      const next = { ...this.get(), ...patch };
      try { if (this.storage) this.storage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (error) { /* session-only */ }
      return next;
    }
  }

  /* ------------------------------------------------------------ mock transport */
  class MockTransport {
    constructor({ store, storage, settings }) {
      this.store = store;
      this.storage = storage;
      this.settings = settings || new DemoSettings(storage);
      this.routes = [];
      this.define();
    }
    on(method, pattern, handler) {
      const keys = [];
      const regex = new RegExp('^' + pattern.replace(/:[a-z]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
      this.routes.push({ method, regex, keys, handler });
    }
    readSession() {
      try { const raw = this.storage && this.storage.getItem(SESSION_KEY); const s = raw ? JSON.parse(raw) : null; if (s && ['admin', 'staff'].includes(s.role)) return s; }
      catch (error) { /* fall through */ }
      return { ...ADMIN_SESSION };
    }
    async request(method, path, { query = {}, body } = {}) {
      const settings = this.settings.get();
      if (settings.latencyMs > 0) await sleep(settings.latencyMs);
      if (settings.failNext) {
        this.settings.update({ failNext: false });
        throw new ApiError('The server could not be reached. This is a simulated failure — try again.', { status: 503, code: 'service_unavailable' });
      }
      const route = this.routes.find(r => r.method === method && r.regex.test(path));
      if (!route) throw new ApiError('Unknown endpoint: ' + method + ' ' + path, { status: 404, code: 'not_found' });
      const match = route.regex.exec(path);
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]));
      this.store.refresh(); // always serve the latest saved data (another tab may have changed it)
      try {
        return clone(await route.handler({ params, query: query || {}, body: body || {}, store: this.store, transport: this }));
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const notFound = /not found/i.test(error.message);
        throw new ApiError(error.message, { status: notFound ? 404 : 422, code: notFound ? 'not_found' : 'validation_failed' });
      }
    }

    define() {
      const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
      const lq = q => ({ search: q.search || '', page: num(q.page, 1), pageSize: Math.min(1000, Math.max(1, num(q.pageSize, 10))) });

      this.on('GET', '/api/meta', ({ store }) => ({
        stations: root.SmartBike.STATIONS, staff: root.SmartBike.STAFF, bikeStatuses: root.SmartBike.BIKE_STATUS, serviceStatuses: root.SmartBike.SERVICE_STATUS,
        severities: root.SmartBike.SEVERITY, ticketStatuses: root.SmartBike.TICKET_STATUS, asOf: store.state.asOf, fareThb: 10
      }));
      this.on('GET', '/api/session', ({ transport }) => transport.readSession());
      this.on('POST', '/api/demo/session', ({ body, transport }) => {
        const id = String(body.identity || 'admin');
        const session = id === 'admin' ? { ...ADMIN_SESSION } : { role: 'staff', name: id, staff: id };
        if (id !== 'admin' && !root.SmartBike.STAFF.includes(id)) throw new Error('Choose a valid demo identity.');
        try { transport.storage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (error) { /* session-only */ }
        return session;
      });
      this.on('POST', '/api/demo/reset', ({ store }) => { store.reset(); return { ok: true, asOf: store.state.asOf }; });
      this.on('GET', '/api/demo/info', ({ store }) => ({ asOf: store.state.asOf, persistent: store.persistent, notice: store.notice, bikes: store.bikeList.length, rentals: store.rentals.length, transfers: store.transfers.length, tickets: store.tickets.length }));

      /* admin: overview */
      this.on('GET', '/api/admin/alerts', ({ store }) => store.alerts());
      this.on('GET', '/api/admin/dashboard', ({ query, store }) => store.dashboard({ range: query.range === 'fortnight' ? 'fortnight' : 'week' }));

      /* admin: fleet + maintenance */
      this.on('GET', '/api/admin/bikes', ({ query, store }) => store.listBikes({ ...lq(query), station: query.station || 'all', status: query.status || 'all' }));
      this.on('POST', '/api/admin/bikes', ({ body, store }) => store.getBike(store.saveBike(body).id));
      this.on('GET', '/api/admin/bikes/:id', ({ params, store }) => store.getBike(params.id));
      this.on('PUT', '/api/admin/bikes/:id', ({ params, body, store }) => store.getBike(store.saveBike(body, params.id).id));
      this.on('DELETE', '/api/admin/bikes/:id', ({ params, store }) => { store.removeBike(params.id); return { ok: true }; });
      this.on('POST', '/api/admin/bikes/:id/status', ({ params, body, store }) => { store.setBikeStatus(params.id, body.status, body.note); return store.getBike(params.id); });
      this.on('POST', '/api/admin/bikes/:id/maintenance', ({ params, body, store }) => store.reportIssue(params.id, body));
      this.on('GET', '/api/admin/maintenance', ({ query, store }) => store.listMaintenance({ status: query.status || 'open', page: num(query.page, 1) }));
      this.on('PATCH', '/api/admin/maintenance/:id', ({ params, body, store }) => store.updateTicket(params.id, body));

      /* admin: stations */
      this.on('GET', '/api/admin/stations', ({ store }) => store.listStations());
      this.on('GET', '/api/admin/stations/:name', ({ params, store }) => store.getStation(params.name));
      this.on('PATCH', '/api/admin/stations/:name', ({ params, body, store }) => { store.updateStation(params.name, Number(body.capacity), body.status, body.notes); return store.getStation(params.name); });

      /* admin: rentals */
      this.on('GET', '/api/admin/rentals', ({ query, store }) => store.listRentals({ ...lq(query), status: query.status || 'all', range: query.range || 'today' }));
      this.on('GET', '/api/admin/rentals/:id', ({ params, store }) => store.getRental(params.id));
      this.on('POST', '/api/admin/rentals/:id/return', ({ params, body, store }) => { store.returnRental(params.id, body.station, Number(body.minutes)); return store.getRental(params.id); });

      /* admin: transfers */
      this.on('GET', '/api/admin/transfers', ({ query, store }) => store.listTransfers({ ...lq(query), staff: query.staff || 'all', status: query.status || 'all' }));
      this.on('GET', '/api/admin/transfers/options', ({ query, store }) => store.transferOptions({ from: query.from, to: query.to }));
      this.on('GET', '/api/admin/transfers/:id', ({ params, store }) => store.getTransfer(params.id));
      this.on('POST', '/api/admin/transfers', ({ body, store }) => store.getTransfer(store.createTransfer({ from: body.from, to: body.to, bikeIds: body.bikeIds, count: body.count, staff: body.staff || 'Unassigned', note: body.note }).id));
      this.on('POST', '/api/admin/transfers/:id/assign', ({ params, body, store }) => { store.updateTransfer(params.id, 'assign', body.staff); return store.getTransfer(params.id); });
      this.on('POST', '/api/admin/transfers/:id/start', ({ params, store }) => { store.updateTransfer(params.id, 'start', undefined, { by: 'admin' }); return store.getTransfer(params.id); });
      this.on('POST', '/api/admin/transfers/:id/complete', ({ params, store }) => { store.updateTransfer(params.id, 'complete', undefined, { by: 'admin' }); return store.getTransfer(params.id); });
      this.on('POST', '/api/admin/transfers/:id/cancel', ({ params, store }) => { store.updateTransfer(params.id, 'cancel'); return store.getTransfer(params.id); });
      this.on('POST', '/api/admin/transfers/:id/resolve-issue', ({ params, store }) => { store.resolveIssue(params.id); return store.getTransfer(params.id); });

      /* admin: reports */
      this.on('GET', '/api/admin/reports', ({ query, store }) => store.analytics({ from: query.from, to: query.to, station: query.station || 'all' }));

      /* staff workspace. NOTE: a real backend derives the staff member from the auth token and ignores `staff`. */
      const taskDto = (store, t, staff) => ({
        id: t.id, from: t.from, to: t.to, bikeIds: t.bikeIds, bikeCount: t.bikeIds.length, status: t.status, date: t.date, note: t.note,
        issue: t.issue, startedAt: t.startedAt, completedAt: t.completedAt, staff: t.staff,
        nextStep: t.staff !== staff ? null : t.status === 'Awaiting pickup' ? 'collect' : t.status === 'In transit' ? 'deliver' : null
      });
      this.on('GET', '/api/staff/transfers', ({ query, store }) => {
        const { active, history } = store.staffTasks(query.staff);
        return {
          staff: query.staff,
          active: active.map(t => taskDto(store, t, query.staff)), history: history.map(t => taskDto(store, t, query.staff)),
          summary: { assigned: active.length, awaitingPickup: active.filter(t => t.status === 'Awaiting pickup').length, inTransit: active.filter(t => t.status === 'In transit').length, completed: history.filter(t => t.status === 'Completed').length, cancelled: history.filter(t => t.status === 'Cancelled').length }
        };
      });
      this.on('GET', '/api/staff/transfers/:id', ({ params, query, store }) => {
        const t = store.transfer(params.id);
        const staff = query.staff;
        const mine = t.staff === staff;
        const place = name => { const s = store.stationDto(name); return { name, status: s.status, free: s.free, receiving: s.receiving, docked: s.docked }; };
        return {
          transfer: taskDto(store, t, staff), events: clone(t.events), mine, assignedTo: t.staff,
          step: !mine ? 'locked' : t.status === 'Awaiting pickup' ? 'collect' : t.status === 'In transit' ? 'deliver' : 'done',
          bikes: t.bikeIds.map(id => { const b = store.bikeList.find(x => x.id === id); return { id, status: b ? b.status : 'Removed', station: b ? b.station : t.from }; }),
          origin: place(t.from), destination: place(t.to)
        };
      });
      this.on('POST', '/api/staff/transfers/:id/collect', ({ params, body, store }) => { store.collectTransfer(params.id, body.staff, { bikeIds: body.bikeIds, note: body.note }); return { ok: true }; });
      this.on('POST', '/api/staff/transfers/:id/deliver', ({ params, body, store }) => { store.deliverTransfer(params.id, body.staff, { bikeIds: body.bikeIds, note: body.note }); return { ok: true }; });
      this.on('POST', '/api/staff/transfers/:id/issue', ({ params, body, store }) => { store.reportTransferIssue(params.id, body.staff, body.text); return { ok: true }; });
    }
  }

  /* ------------------------------------------------------------ http transport */
  class HttpTransport {
    constructor({ baseUrl = '', getToken = () => null, onUnauthorized = () => {}, fetchImpl } = {}) {
      this.baseUrl = baseUrl.replace(/\/$/, '');
      this.getToken = getToken;
      this.onUnauthorized = onUnauthorized;
      this.fetchImpl = fetchImpl || (typeof fetch === 'function' ? fetch.bind(root) : null);
    }
    async request(method, path, { query = {}, body } = {}) {
      const params = new URLSearchParams();
      Object.entries(query || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') params.set(k, v); });
      const url = this.baseUrl + path.split('/').map((seg, i) => (i === 0 ? seg : encodeURIComponent(decodeURIComponent(seg)))).join('/') + (params.toString() ? '?' + params : '');
      const headers = { Accept: 'application/json' };
      const token = this.getToken();
      if (token) headers.Authorization = 'Bearer ' + token;
      if (body !== undefined && method !== 'GET') headers['Content-Type'] = 'application/json';
      let response;
      try { response = await this.fetchImpl(url, { method, headers, body: body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined, credentials: 'same-origin' }); }
      catch (error) { throw new ApiError('Could not reach the server. Check your connection and try again.', { status: 0, code: 'network_error' }); }
      if (response.status === 204) return null;
      let data = null;
      try { data = await response.json(); } catch (error) { /* non-JSON body */ }
      if (response.status === 401) this.onUnauthorized();
      if (!response.ok) throw new ApiError((data && data.message) || response.statusText || 'Request failed.', { status: response.status, code: (data && data.code) || 'http_error', fieldErrors: data && data.fieldErrors });
      return data;
    }
  }

  /* ---------------------------------------------------------------- client */
  function createApi(transport) {
    const enc = encodeURIComponent;
    const get = (path, query) => transport.request('GET', path, { query });
    const send = (method, path, body) => transport.request(method, path, { body });
    return {
      transport,
      meta: () => get('/api/meta'),
      session: () => get('/api/session'),
      setDemoIdentity: identity => send('POST', '/api/demo/session', { identity }),
      resetDemo: () => send('POST', '/api/demo/reset'),
      demoInfo: () => get('/api/demo/info'),

      alerts: () => get('/api/admin/alerts'),
      dashboard: q => get('/api/admin/dashboard', q),

      listBikes: q => get('/api/admin/bikes', q),
      getBike: id => get('/api/admin/bikes/' + enc(id)),
      saveBike: (input, existingId) => (existingId ? send('PUT', '/api/admin/bikes/' + enc(existingId), input) : send('POST', '/api/admin/bikes', input)),
      removeBike: id => send('DELETE', '/api/admin/bikes/' + enc(id)),
      setBikeStatus: (id, status, note) => send('POST', '/api/admin/bikes/' + enc(id) + '/status', { status, note }),
      reportMaintenance: (id, body) => send('POST', '/api/admin/bikes/' + enc(id) + '/maintenance', body),
      listMaintenance: q => get('/api/admin/maintenance', q),
      updateMaintenance: (id, body) => send('PATCH', '/api/admin/maintenance/' + enc(id), body),

      listStations: () => get('/api/admin/stations'),
      getStation: name => get('/api/admin/stations/' + enc(name)),
      updateStation: (name, body) => send('PATCH', '/api/admin/stations/' + enc(name), body),

      listRentals: q => get('/api/admin/rentals', q),
      getRental: id => get('/api/admin/rentals/' + enc(id)),
      returnRental: (id, body) => send('POST', '/api/admin/rentals/' + enc(id) + '/return', body),

      listTransfers: q => get('/api/admin/transfers', q),
      getTransfer: id => get('/api/admin/transfers/' + enc(id)),
      transferOptions: (from, to) => get('/api/admin/transfers/options', { from, to }),
      createTransfer: body => send('POST', '/api/admin/transfers', body),
      assignTransfer: (id, staff) => send('POST', '/api/admin/transfers/' + enc(id) + '/assign', { staff }),
      startTransfer: id => send('POST', '/api/admin/transfers/' + enc(id) + '/start'),
      completeTransfer: id => send('POST', '/api/admin/transfers/' + enc(id) + '/complete'),
      cancelTransfer: id => send('POST', '/api/admin/transfers/' + enc(id) + '/cancel'),
      resolveTransferIssue: id => send('POST', '/api/admin/transfers/' + enc(id) + '/resolve-issue'),

      reports: q => get('/api/admin/reports', q),

      staffTasks: staff => get('/api/staff/transfers', { staff }),
      staffTask: (id, staff) => get('/api/staff/transfers/' + enc(id), { staff }),
      staffCollect: (id, body) => send('POST', '/api/staff/transfers/' + enc(id) + '/collect', body),
      staffDeliver: (id, body) => send('POST', '/api/staff/transfers/' + enc(id) + '/deliver', body),
      staffReportIssue: (id, body) => send('POST', '/api/staff/transfers/' + enc(id) + '/issue', body)
    };
  }

  /** Build the API the app should use from SMARTBIKE_CONFIG (browser only). */
  function fromConfig(config, storage) {
    if (config.mode === 'http') {
      return createApi(new HttpTransport({ baseUrl: config.apiBaseUrl, getToken: config.getAuthToken, onUnauthorized: config.onUnauthorized }));
    }
    const store = new root.SmartBike.Store(storage);
    const settings = new DemoSettings(storage, { latencyMs: config.mockLatencyMs });
    const transport = new MockTransport({ store, storage, settings });
    const api = createApi(transport);
    api.demo = { store, settings };
    return api;
  }

  const exported = { ApiError, MockTransport, HttpTransport, DemoSettings, createApi, fromConfig, SETTINGS_KEY, SESSION_KEY };
  if (typeof module !== 'undefined' && module.exports) { root.SmartBike = root.SmartBike || require('./data.js'); module.exports = exported; }
  else root.SmartBikeApi = exported;
})(typeof window === 'undefined' ? globalThis : window);
