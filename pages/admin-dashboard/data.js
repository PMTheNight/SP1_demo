/*
 * AU SmartBike — centralized demonstration data model (the "mock server").
 *
 * This file owns every business rule and every derived number the screens show.
 * Screens never import it directly: they call dist/api.js, whose MockTransport
 * delegates here. When a real backend exists, api.js switches to HttpTransport and
 * this file is no longer loaded in production (see API_INTEGRATION_GUIDE.md).
 *
 * Simulated: all data, persistence in localStorage, staff identity, fares.
 * No network, authentication, payment or physical lock calls are made.
 */
(function (root) {
  'use strict';

  const STATIONS = ['AU CL Building', 'AU Mall'];
  const STAFF = ['Staff A', 'Staff B', 'Staff C'];
  const KEY = 'au-smartbike-admin-v3';
  const SCHEMA = 3;
  const BIKE_STATUS = ['Available', 'On rent', 'In transfer', 'Maintenance', 'Offline'];
  const SERVICE_STATUS = ['Available', 'Maintenance', 'Offline'];
  const OPEN_TRANSFER = ['Needs assignment', 'Awaiting pickup', 'In transit'];
  const CLOSED_TRANSFER = ['Completed', 'Cancelled'];
  const OPEN_RENTAL = ['Active', 'Overdue'];
  const TICKET_STATUS = ['Open', 'In progress', 'Resolved'];
  /** Demonstration assumption for the Reports "Est. CO2 saved" card: 12 km/h riding replaces 0.12 kg CO2/km by car → 0.024 kg per ride-minute. */
  const CO2_KG_PER_MINUTE = 0.024;
  const OPEN_TICKET = ['Open', 'In progress'];
  const SEVERITY = ['Low', 'Medium', 'High'];
  const IN_USE = ['On rent', 'In transfer'];
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function dayOffset(day, n) {
    const d = new Date(day + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(from, to) { return Math.round((new Date(to + 'T12:00:00Z') - new Date(from + 'T12:00:00Z')) / 86400000); }
  function today() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function now() { return new Date().toISOString(); }
  function assert(condition, message) { if (!condition) throw new Error(message); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function sameSet(a, b) { return a.length === b.length && new Set(a).size === a.length && a.every(x => b.includes(x)); }

  /* ---------------------------------------------------------------- seed */
  function seed(day = today()) {
    const at = (offset, hhmm) => dayOffset(day, offset) + 'T' + hhmm + ':00+07:00';
    const bikes = Array.from({ length: 40 }, (_, i) => ({
      id: 'AU-' + String(i + 1).padStart(3, '0'),
      // Bikes AU-037…040 are in transfer from AU CL Building, so that is their last station.
      station: i < 18 || i >= 36 ? STATIONS[0] : STATIONS[1],
      status: i >= 36 ? 'In transfer' : i >= 28 ? 'On rent' : i === 16 || i === 25 ? 'Maintenance' : i === 17 ? 'Offline' : 'Available',
      lastService: dayOffset(day, -3 - i % 12),
      notes: i === 16 ? 'Inspect rear brake before returning to service.' : i === 25 ? 'Replace punctured front tube.' : i === 17 ? 'Check dock connection.' : ''
    }));
    const rentals = [];
    let serial = 2000;
    for (let ago = 29; ago >= 0; ago--) {
      const count = 2 + ago % 5;
      for (let j = 0; j < count; j++) {
        const from = STATIONS[(ago + j) % 2];
        rentals.push({ id: 'R-' + serial++, bike: bikes[(ago * 3 + j) % 28].id, user: 'STU-' + (1001 + (ago + j) % 25), from, to: STATIONS.find(x => x !== from), date: dayOffset(day, -ago), time: String(8 + j * 2).padStart(2, '0') + ':15', minutes: 12 + (ago * 7 + j * 3) % 26, status: 'Completed', fare: 10 });
      }
    }
    bikes.slice(28, 36).forEach((bike, i) => rentals.push({ id: 'R-' + serial++, bike: bike.id, user: 'STU-' + (1100 + i), from: bike.station, to: STATIONS[0], date: day, time: i < 2 ? '11:00' : '12:15', minutes: i < 2 ? 105 + i * 8 : 10 + i * 4, status: i < 2 ? 'Overdue' : 'Active', fare: 0 }));
    const maintenance = [
      { id: 'MT-005', bikeId: 'AU-017', issue: 'Inspect rear brake before returning to service.', severity: 'High', status: 'Open', opened: dayOffset(day, -2), resolved: null, notes: '' },
      { id: 'MT-004', bikeId: 'AU-018', issue: 'Check dock connection.', severity: 'Medium', status: 'Open', opened: dayOffset(day, -1), resolved: null, notes: '' },
      { id: 'MT-003', bikeId: 'AU-026', issue: 'Replace punctured front tube.', severity: 'Low', status: 'In progress', opened: dayOffset(day, -1), resolved: null, notes: 'Replacement tube ordered.' },
      { id: 'MT-002', bikeId: 'AU-012', issue: 'Seat post tightened.', severity: 'Low', status: 'Resolved', opened: dayOffset(day, -6), resolved: dayOffset(day, -5), notes: 'Checked and secured.' },
      { id: 'MT-001', bikeId: 'AU-009', issue: 'Chain lubrication.', severity: 'Low', status: 'Resolved', opened: dayOffset(day, -12), resolved: dayOffset(day, -11), notes: '' }
    ];
    const t = (id, from, to, bikeIds, staff, status, offset, note, events, extra = {}) => Object.assign({ id, from, to, bikeIds, staff, status, date: dayOffset(day, offset), note, events, issue: null, startedAt: null, completedAt: null }, extra);
    const transfers = [
      t('TR-106', STATIONS[0], STATIONS[1], ['AU-001', 'AU-002', 'AU-003'], 'Unassigned', 'Needs assignment', 0, 'Afternoon station balance.', [{ at: at(0, '09:05'), text: 'Created by admin.' }]),
      t('TR-105', STATIONS[1], STATIONS[0], ['AU-019', 'AU-020'], 'Staff B', 'Awaiting pickup', 0, '', [{ at: at(0, '08:40'), text: 'Created by admin.' }, { at: at(0, '08:42'), text: 'Assigned to Staff B.' }]),
      t('TR-104', STATIONS[0], STATIONS[1], ['AU-037', 'AU-038', 'AU-039', 'AU-040'], 'Staff A', 'In transit', 0, 'Bicycles collected from AU CL Building.', [{ at: at(0, '08:10'), text: 'Created by admin.' }, { at: at(0, '08:12'), text: 'Assigned to Staff A.' }, { at: at(0, '09:30'), text: 'Collected by Staff A (4 bicycles).' }], { startedAt: at(0, '09:30') }),
      t('TR-103', STATIONS[1], STATIONS[0], ['AU-004', 'AU-005'], 'Staff C', 'Completed', -1, '', [{ at: at(-1, '10:00'), text: 'Created by admin.' }, { at: at(-1, '10:02'), text: 'Assigned to Staff C.' }, { at: at(-1, '10:40'), text: 'Collected by Staff C (2 bicycles).' }, { at: at(-1, '11:05'), text: 'Delivered to AU CL Building by Staff C.' }], { startedAt: at(-1, '10:40'), completedAt: at(-1, '11:05') }),
      t('TR-102', STATIONS[1], STATIONS[0], ['AU-021', 'AU-022', 'AU-023'], 'Staff A', 'Completed', -2, 'Evening rebalance.', [{ at: at(-2, '16:00'), text: 'Created by admin.' }, { at: at(-2, '16:03'), text: 'Assigned to Staff A.' }, { at: at(-2, '16:30'), text: 'Collected by Staff A (3 bicycles).' }, { at: at(-2, '17:00'), text: 'Delivered to AU CL Building by Staff A.' }], { startedAt: at(-2, '16:30'), completedAt: at(-2, '17:00') }),
      t('TR-101', STATIONS[0], STATIONS[1], ['AU-006', 'AU-007'], 'Staff B', 'Completed', -4, '', [{ at: at(-4, '09:00'), text: 'Created by admin.' }, { at: at(-4, '09:02'), text: 'Assigned to Staff B.' }, { at: at(-4, '09:25'), text: 'Collected by Staff B (2 bicycles).' }, { at: at(-4, '09:50'), text: 'Delivered to AU Mall by Staff B.' }], { startedAt: at(-4, '09:25'), completedAt: at(-4, '09:50') }),
      t('TR-100', STATIONS[0], STATIONS[1], ['AU-008'], 'Staff B', 'Cancelled', -5, 'Not needed after demand dropped.', [{ at: at(-5, '13:00'), text: 'Created by admin.' }, { at: at(-5, '13:20'), text: 'Cancelled by admin.' }])
    ];
    return {
      schema: SCHEMA, asOf: day, bikes, rentals, maintenance, transfers,
      stations: STATIONS.map(name => ({ name, capacity: 20, status: 'Open', notes: '' })),
      activity: [{ date: day, at: at(0, '08:00'), text: 'Sample campus records loaded.' }]
    };
  }

  /* --------------------------------------------------------------- store */
  class Store {
    constructor(storage) {
      this.storage = storage;
      this.notice = '';
      this.persistent = Boolean(storage);
      this.state = seed();
      this.load();
    }
    load() {
      try {
        const raw = this.storage && this.storage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.validate(parsed);
          this.state = parsed;
        }
      } catch (error) {
        this.notice = 'Saved demo data could not be loaded. A fresh sample is displayed.';
        this.state = seed();
      }
    }
    /** Re-read storage (another tab may have changed it). Returns true when state changed. */
    refresh() {
      const before = JSON.stringify(this.state);
      this.load();
      return before !== JSON.stringify(this.state);
    }
    validate(state) {
      assert(state && state.schema === SCHEMA && DAY_RE.test(state.asOf), 'Invalid demo version.');
      for (const key of ['bikes', 'rentals', 'stations', 'transfers', 'activity', 'maintenance']) assert(Array.isArray(state[key]), 'Invalid saved data.');
      assert(state.stations.length === 2 && STATIONS.every(n => state.stations.some(s => s.name === n && Number.isInteger(s.capacity) && s.capacity >= 1 && ['Open', 'Closed'].includes(s.status) && typeof s.notes === 'string')), 'Invalid stations.');
      assert(new Set(state.bikes.map(b => b.id)).size === state.bikes.length, 'Duplicate bicycles.');
      state.bikes.forEach(b => assert(/^AU-\d{3,6}$/.test(b.id) && STATIONS.includes(b.station) && BIKE_STATUS.includes(b.status) && typeof b.notes === 'string' && typeof b.lastService === 'string', 'Invalid bicycle.'));
      state.rentals.forEach(r => assert(typeof r.id === 'string' && typeof r.bike === 'string' && typeof r.user === 'string' && STATIONS.includes(r.from) && STATIONS.includes(r.to) && ['Active', 'Overdue', 'Completed'].includes(r.status) && typeof r.date === 'string' && typeof r.time === 'string' && Number.isFinite(r.minutes) && Number.isFinite(r.fare), 'Invalid rental.'));
      state.transfers.forEach(t => assert(typeof t.id === 'string' && STATIONS.includes(t.from) && STATIONS.includes(t.to) && t.from !== t.to && Array.isArray(t.bikeIds) && t.bikeIds.length > 0 && t.bikeIds.every(id => typeof id === 'string') && [...STAFF, 'Unassigned'].includes(t.staff) && [...OPEN_TRANSFER, ...CLOSED_TRANSFER].includes(t.status) && typeof t.date === 'string' && Array.isArray(t.events) && t.events.every(e => typeof e.text === 'string' && typeof e.at === 'string') && (t.issue === null || (t.issue && typeof t.issue.text === 'string')), 'Invalid transfer.'));
      state.maintenance.forEach(m => assert(/^MT-\d+$/.test(m.id) && typeof m.bikeId === 'string' && typeof m.issue === 'string' && SEVERITY.includes(m.severity) && TICKET_STATUS.includes(m.status) && typeof m.opened === 'string' && typeof m.notes === 'string', 'Invalid maintenance ticket.'));
      state.activity.forEach(a => assert(typeof a.text === 'string' && typeof a.date === 'string', 'Invalid activity.'));
    }
    save(message) {
      if (message) this.state.activity.unshift({ date: this.state.asOf, at: now(), text: message });
      this.state.activity = this.state.activity.slice(0, 60);
      try { if (!this.storage) throw new Error(); this.storage.setItem(KEY, JSON.stringify(this.state)); this.persistent = true; }
      catch (error) { this.persistent = false; this.notice = 'Browser storage is unavailable. Changes will last only for this session.'; }
    }
    reset() { this.state = seed(); this.save(); }

    /* ---- basic accessors ---- */
    get bikeList() { return this.state.bikes; }
    get rentals() { return this.state.rentals; }
    get transfers() { return this.state.transfers; }
    get tickets() { return this.state.maintenance; }
    bike(id) { const b = this.bikeList.find(b => b.id === id); assert(b, 'Bicycle not found.'); return b; }
    station(name) { const s = this.state.stations.find(s => s.name === name); assert(s, 'Choose a valid campus station.'); return s; }
    transfer(id) { const t = this.transfers.find(t => t.id === id); assert(t, 'Transfer not found.'); return t; }
    rental(id) { const r = this.rentals.find(r => r.id === id); assert(r, 'Rental not found.'); return r; }
    ticket(id) { const m = this.tickets.find(m => m.id === id); assert(m, 'Maintenance ticket not found.'); return m; }
    openTicketsFor(bikeId) { return this.tickets.filter(m => m.bikeId === bikeId && OPEN_TICKET.includes(m.status)); }

    /* ---- capacity rules (single source of truth for every screen) ---- */
    reserved(id, excluding) { return this.transfers.some(t => t.id !== excluding && OPEN_TRANSFER.includes(t.status) && t.bikeIds.includes(id)); }
    docked(name) { return this.bikeList.filter(b => b.station === name && !IN_USE.includes(b.status)); }
    incoming(name, excluding) { return this.transfers.filter(t => t.id !== excluding && t.to === name && OPEN_TRANSFER.includes(t.status)).reduce((n, t) => n + t.bikeIds.length, 0); }
    freeDocks(name) { return this.station(name).capacity - this.docked(name).length; }
    receivingCapacity(name, excluding) { return this.freeDocks(name) - this.incoming(name, excluding); }
    readyBikes(name) { return this.bikeList.filter(b => b.station === name && b.status === 'Available' && !this.reserved(b.id)); }
    health(name) {
      if (this.station(name).status === 'Closed') return 'Closed';
      if (this.freeDocks(name) <= 2) return 'Near capacity';
      if (this.readyBikes(name).length <= 2) return 'Low availability';
      return 'Balanced';
    }

    /* --------------------------------------------------- maintenance */
    nextTicketId() { return 'MT-' + String(Math.max(0, ...this.tickets.map(m => Number(m.id.slice(3)))) + 1).padStart(3, '0'); }
    createTicket(bikeId, issue, severity = 'Medium') {
      const ticket = { id: this.nextTicketId(), bikeId, issue: String(issue || 'Service required.').trim().slice(0, 300) || 'Service required.', severity, status: 'Open', opened: this.state.asOf, resolved: null, notes: '' };
      this.tickets.unshift(ticket);
      return ticket;
    }
    /** Change a bike's service status and keep its maintenance tickets consistent. */
    applyStatus(bike, status, note) {
      if (status === bike.status) return;
      if (status === 'Available') {
        this.openTicketsFor(bike.id).forEach(m => Object.assign(m, { status: 'Resolved', resolved: this.state.asOf, notes: m.notes || 'Marked available by admin.' }));
        if (['Maintenance', 'Offline'].includes(bike.status)) bike.lastService = this.state.asOf;
      } else if (!this.openTicketsFor(bike.id).length) {
        this.createTicket(bike.id, note || (status === 'Offline' ? 'Taken offline.' : 'Service required.'), status === 'Offline' ? 'High' : 'Medium');
      }
      bike.status = status;
    }
    setBikeStatus(id, status, note = '') {
      const b = this.bike(id);
      assert(!IN_USE.includes(b.status) && !this.reserved(id), 'Complete the current rental or transfer before changing this bicycle’s status.');
      assert(SERVICE_STATUS.includes(status), 'Choose a valid service status.');
      assert(status !== b.status, id + ' is already ' + status.toLowerCase() + '.');
      assert(String(note).length <= 300, 'Keep the note within 300 characters.');
      this.applyStatus(b, status, String(note).trim());
      this.save(id + ' marked ' + status.toLowerCase() + '.');
      return b;
    }
    reportIssue(bikeId, { issue, severity = 'Medium', offline = false } = {}) {
      const b = this.bike(bikeId);
      assert(!IN_USE.includes(b.status) && !this.reserved(bikeId), 'Complete the current rental or transfer before reporting maintenance.');
      assert(typeof issue === 'string' && issue.trim().length >= 3 && issue.length <= 300, 'Describe the issue in 3–300 characters.');
      assert(SEVERITY.includes(severity), 'Choose a severity.');
      const ticket = this.createTicket(bikeId, issue, severity);
      b.status = offline ? 'Offline' : 'Maintenance';
      this.save(ticket.id + ' opened for ' + bikeId + '.');
      return ticket;
    }
    updateTicket(id, { status, notes } = {}) {
      const m = this.ticket(id);
      assert(m.status !== 'Resolved', 'This ticket is already resolved.');
      assert(TICKET_STATUS.includes(status), 'Choose a ticket status.');
      assert(status !== m.status, 'The ticket is already ' + m.status.toLowerCase() + '.');
      assert(status !== 'Open', 'A ticket cannot be reopened. Report a new issue instead.');
      assert(String(notes || '').length <= 300, 'Keep notes within 300 characters.');
      if (notes !== undefined && String(notes).trim()) m.notes = String(notes).trim();
      m.status = status;
      if (status === 'Resolved') {
        m.resolved = this.state.asOf;
        const b = this.bikeList.find(x => x.id === m.bikeId);
        if (b && ['Maintenance', 'Offline'].includes(b.status) && !this.openTicketsFor(b.id).length) { b.status = 'Available'; b.lastService = this.state.asOf; }
      }
      this.save(id + ': ' + status.toLowerCase() + '.');
      return m;
    }

    /* ------------------------------------------------------- fleet */
    saveBike(input, existingId) {
      const id = String(input.id).trim().toUpperCase();
      assert(/^AU-\d{3,6}$/.test(id), 'Use a bicycle ID such as AU-041 (3–6 digits).');
      const old = existingId ? this.bike(existingId) : null;
      assert(!old || old.id === id, 'The bicycle ID cannot be changed.');
      assert(!this.bikeList.some(b => b.id === id && b !== old), 'This bicycle ID already exists.');
      assert(!old || !IN_USE.includes(old.status), 'Complete the current rental or transfer before editing this bicycle.');
      assert(!old || !this.reserved(id), 'Cancel or complete the assigned transfer before editing this bicycle.');
      assert(SERVICE_STATUS.includes(input.status), 'Choose a valid service status.');
      this.station(input.station);
      if (!old || old.station !== input.station) {
        assert(this.station(input.station).status === 'Open', 'The selected station is closed.');
        assert(this.receivingCapacity(input.station) > 0, 'This station has no unreserved return docks.');
      }
      assert(DAY_RE.test(input.lastService) && input.lastService <= this.state.asOf, 'Enter a service date on or before the sample date.');
      assert(String(input.notes || '').length <= 500, 'Keep service notes within 500 characters.');
      const notes = String(input.notes || '').trim();
      if (old) {
        const previous = old.station;
        Object.assign(old, { station: input.station, lastService: input.lastService, notes });
        this.applyStatus(old, input.status, notes);
        this.save(id + ' updated' + (previous !== input.station ? ' and moved to ' + input.station : '') + '.');
        return old;
      }
      const value = { id, station: input.station, status: 'Available', lastService: input.lastService, notes };
      this.bikeList.unshift(value);
      if (input.status !== 'Available') this.applyStatus(value, input.status, notes);
      this.save(id + ' added to the fleet.');
      return value;
    }
    removeBike(id) {
      const b = this.bike(id);
      assert(!IN_USE.includes(b.status) && !this.reserved(id), 'A bicycle assigned to a rental or transfer cannot be removed.');
      this.state.bikes = this.bikeList.filter(x => x.id !== id);
      this.save(id + ' removed from the demo fleet. Historical records retained.');
    }

    /* --------------------------------------------------- stations */
    updateStation(name, capacity, status, notes) {
      const s = this.station(name);
      assert(Number.isInteger(capacity) && capacity >= 1 && capacity <= 100, 'Capacity must be a whole number from 1 to 100.');
      assert(capacity >= this.docked(name).length + this.incoming(name), 'Capacity must cover docked bicycles and reserved incoming transfers.');
      assert(['Open', 'Closed'].includes(status), 'Choose an operating status.');
      assert(status !== 'Closed' || !this.transfers.some(t => OPEN_TRANSFER.includes(t.status) && (t.from === name || t.to === name)), 'Complete or cancel open transfers before closing this station.');
      assert(notes === undefined || String(notes).length <= 200, 'Keep station notes within 200 characters.');
      Object.assign(s, { capacity, status });
      if (notes !== undefined) s.notes = String(notes).trim();
      this.save(name + ' settings updated.');
      return s;
    }

    /* -------------------------------------------------- transfers */
    addEvent(t, text) { t.events.push({ at: now(), text }); }
    createTransfer({ from, to, count, bikeIds, staff = 'Unassigned', note }) {
      assert(STATIONS.includes(from) && STATIONS.includes(to) && from !== to, 'Choose two different campus stations.');
      assert(this.station(from).status === 'Open' && this.station(to).status === 'Open', 'Both stations must be open.');
      assert([...STAFF, 'Unassigned'].includes(staff), 'Choose a valid staff member.');
      const ready = this.readyBikes(from);
      let chosen;
      if (Array.isArray(bikeIds)) {
        assert(bikeIds.length >= 1, 'Select at least one bicycle.');
        assert(new Set(bikeIds).size === bikeIds.length, 'A bicycle can be selected only once.');
        const bad = bikeIds.filter(id => !ready.some(b => b.id === id));
        assert(!bad.length, bad.join(', ') + (bad.length === 1 ? ' is' : ' are') + ' not available at ' + from + ' or already reserved.');
        chosen = bikeIds;
      } else {
        assert(Number.isInteger(count) && count >= 1, 'Enter a whole number of bicycles, at least 1.');
        assert(count <= ready.length, 'Only ' + ready.length + ' unassigned bicycles are available at the origin.');
        chosen = ready.slice(0, count).map(b => b.id);
      }
      assert(chosen.length <= this.receivingCapacity(to), 'Only ' + Math.max(0, this.receivingCapacity(to)) + ' unreserved docks are available at the destination.');
      assert(String(note || '').length <= 500, 'Keep transfer notes within 500 characters.');
      const n = Math.max(100, ...this.transfers.map(t => Number(t.id.slice(3)))) + 1;
      const transfer = { id: 'TR-' + n, from, to, bikeIds: chosen, staff, status: staff === 'Unassigned' ? 'Needs assignment' : 'Awaiting pickup', date: this.state.asOf, note: String(note || '').trim(), events: [], issue: null, startedAt: null, completedAt: null };
      this.addEvent(transfer, 'Created by admin.');
      if (staff !== 'Unassigned') this.addEvent(transfer, 'Assigned to ' + staff + '.');
      this.transfers.unshift(transfer);
      this.save(transfer.id + ' created with ' + chosen.length + (chosen.length === 1 ? ' bicycle.' : ' bicycles.'));
      return transfer;
    }
    transferActions(t) {
      const actions = [];
      if (['Needs assignment', 'Awaiting pickup'].includes(t.status)) actions.push('assign');
      if (t.status === 'Awaiting pickup') actions.push('start');
      if (t.status === 'In transit') actions.push('complete');
      if (['Needs assignment', 'Awaiting pickup'].includes(t.status)) actions.push('cancel');
      if (t.issue && OPEN_TRANSFER.includes(t.status)) actions.push('resolve-issue');
      return actions;
    }
    /** Admin-side transition. Staff use collectTransfer / deliverTransfer, which call this. */
    updateTransfer(id, action, staff, meta = {}) {
      const t = this.transfers.find(x => x.id === id);
      assert(t && OPEN_TRANSFER.includes(t.status), 'This transfer is already closed.');
      const by = meta.by || t.staff;
      if (action === 'assign') {
        assert(t.status !== 'In transit' && STAFF.includes(staff), 'Choose a staff member before pickup.');
        t.staff = staff; t.status = 'Awaiting pickup';
        this.addEvent(t, 'Assigned to ' + staff + '.');
      } else if (action === 'start') {
        assert(t.status === 'Awaiting pickup', 'Assign a staff member before pickup.');
        assert(this.station(t.from).status === 'Open' && this.station(t.to).status === 'Open', 'Both stations must be open.');
        const bikes = t.bikeIds.map(x => this.bike(x));
        assert(bikes.every(b => b.status === 'Available' && b.station === t.from), 'Some assigned bicycles are no longer available.');
        assert(this.receivingCapacity(t.to, t.id) >= bikes.length, 'The destination has insufficient return capacity.');
        bikes.forEach(b => { b.status = 'In transfer'; });
        t.status = 'In transit'; t.startedAt = now(); t.issue = null;
        this.addEvent(t, 'Collected by ' + by + ' (' + bikes.length + (bikes.length === 1 ? ' bicycle' : ' bicycles') + ')' + (meta.note ? '. Note: ' + meta.note : '.'));
      } else if (action === 'complete') {
        assert(t.status === 'In transit', 'Collect the bicycles before completing this transfer.');
        assert(this.station(t.to).status === 'Open' && this.receivingCapacity(t.to, t.id) >= t.bikeIds.length, 'The destination cannot receive this transfer.');
        t.bikeIds.map(x => this.bike(x)).forEach(b => { b.station = t.to; b.status = 'Available'; });
        t.status = 'Completed'; t.completedAt = now(); t.issue = null;
        this.addEvent(t, 'Delivered to ' + t.to + ' by ' + by + (meta.note ? '. Note: ' + meta.note : '.'));
      } else if (action === 'cancel') {
        assert(t.status !== 'In transit', 'An in-transit transfer must be delivered before it can be closed.');
        t.status = 'Cancelled'; t.issue = null;
        this.addEvent(t, 'Cancelled by admin.');
      } else throw new Error('Unknown transfer action.');
      this.save(t.id + ': ' + t.status + '.');
      return t;
    }
    resolveIssue(id) {
      const t = this.transfer(id);
      assert(t.issue, 'This transfer has no reported issue.');
      t.issue = null;
      this.addEvent(t, 'Issue marked resolved by admin.');
      this.save(id + ': issue resolved.');
      return t;
    }

    /* ---- staff workspace ---- */
    staffTasks(staff) {
      assert(STAFF.includes(staff), 'Choose a valid staff member.');
      const mine = this.transfers.filter(t => t.staff === staff);
      const order = { 'In transit': 0, 'Awaiting pickup': 1 };
      return {
        active: mine.filter(t => ['Awaiting pickup', 'In transit'].includes(t.status)).sort((a, b) => order[a.status] - order[b.status] || a.id.localeCompare(b.id)),
        history: mine.filter(t => CLOSED_TRANSFER.includes(t.status)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      };
    }
    assignedTo(t, staff) {
      assert(STAFF.includes(staff), 'Choose a valid staff member.');
      assert(t.staff === staff, 'This task is assigned to ' + t.staff + '.');
    }
    collectTransfer(id, staff, { bikeIds = [], note = '' } = {}) {
      const t = this.transfer(id);
      this.assignedTo(t, staff);
      assert(t.status === 'Awaiting pickup', t.status === 'In transit' ? 'These bicycles were already collected.' : 'This task is not ready for collection.');
      assert(sameSet(bikeIds, t.bikeIds), 'Confirm every bicycle before completing the collection.');
      assert(String(note).length <= 300, 'Keep the note within 300 characters.');
      return this.updateTransfer(id, 'start', undefined, { by: staff, note: String(note).trim() });
    }
    deliverTransfer(id, staff, { bikeIds = [], note = '' } = {}) {
      const t = this.transfer(id);
      this.assignedTo(t, staff);
      assert(t.status === 'In transit', t.status === 'Completed' ? 'This delivery was already confirmed.' : 'Collect the bicycles before confirming delivery.');
      assert(sameSet(bikeIds, t.bikeIds), 'Confirm every bicycle before completing the delivery.');
      assert(String(note).length <= 300, 'Keep the note within 300 characters.');
      return this.updateTransfer(id, 'complete', undefined, { by: staff, note: String(note).trim() });
    }
    reportTransferIssue(id, staff, text) {
      const t = this.transfer(id);
      this.assignedTo(t, staff);
      assert(OPEN_TRANSFER.includes(t.status), 'This task is already closed.');
      assert(typeof text === 'string' && text.trim().length >= 5 && text.length <= 300, 'Describe the problem in 5–300 characters.');
      t.issue = { text: text.trim(), at: now(), by: staff };
      this.addEvent(t, 'Problem reported by ' + staff + ': ' + text.trim());
      this.save(id + ': problem reported by ' + staff + '.');
      return t;
    }

    /* ---------------------------------------------------- rentals */
    returnRental(id, station, minutes) {
      const r = this.rentals.find(x => x.id === id);
      assert(r && OPEN_RENTAL.includes(r.status), 'This rental has already been completed.');
      assert(this.station(station).status === 'Open' && this.receivingCapacity(station) > 0, 'The return station has no unreserved docks or is closed.');
      assert(Number.isInteger(minutes) && minutes >= r.minutes && minutes <= 1440, 'Duration must be at least ' + r.minutes + ' minutes and no more than 1,440.');
      const b = this.bike(r.bike);
      Object.assign(b, { station, status: 'Available' });
      Object.assign(r, { to: station, minutes, status: 'Completed', fare: 10 });
      this.save(r.id + ' returned to ' + station + '.');
      return r;
    }

    /* ------------------------------------------------------ queries */
    page(items, page, size = 10) {
      const pages = Math.max(1, Math.ceil(items.length / size));
      const p = Math.min(Math.max(1, Math.floor(Number(page)) || 1), pages);
      return { items: items.slice((p - 1) * size, p * size), total: items.length, page: p, pages, pageSize: size };
    }
    matches(q, values) { return !q || values.join(' ').toLowerCase().includes(String(q).toLowerCase().trim()); }
    decorateBike(b) {
      const open = this.openTicketsFor(b.id)[0];
      return { ...b, reserved: this.reserved(b.id), inUse: IN_USE.includes(b.status), openTicket: open ? open.id : null };
    }
    bikeSummary() {
      const list = this.bikeList;
      return { total: list.length, available: list.filter(b => b.status === 'Available').length, inUse: list.filter(b => IN_USE.includes(b.status)).length, needsService: list.filter(b => ['Maintenance', 'Offline'].includes(b.status)).length };
    }
    listBikes({ search = '', station = 'all', status = 'all', page = 1, pageSize = 10 } = {}) {
      const rows = this.bikeList.filter(b => this.matches(search, [b.id, b.station, b.notes]) && (station === 'all' || b.station === station) && (status === 'all' || b.status === status || (status === 'attention' && ['Maintenance', 'Offline'].includes(b.status))));
      return { ...this.page(rows.map(b => this.decorateBike(b)), page, pageSize), summary: this.bikeSummary() };
    }
    getBike(id) {
      const b = this.bike(id);
      return {
        bike: this.decorateBike(b),
        tickets: this.tickets.filter(m => m.bikeId === id).slice(0, 6),
        rentals: this.rentals.filter(r => r.bike === id).sort((a, c) => c.date.localeCompare(a.date) || c.time.localeCompare(a.time)).slice(0, 5),
        reservedBy: (this.transfers.find(t => OPEN_TRANSFER.includes(t.status) && t.bikeIds.includes(id)) || {}).id || null
      };
    }
    listMaintenance({ status = 'open', page = 1, pageSize = 8 } = {}) {
      const rows = this.tickets.filter(m => status === 'all' || (status === 'open' ? OPEN_TICKET.includes(m.status) : m.status === status))
        .sort((a, b) => (a.status === 'Resolved') - (b.status === 'Resolved') || b.opened.localeCompare(a.opened) || b.id.localeCompare(a.id));
      const open = this.tickets.filter(m => OPEN_TICKET.includes(m.status));
      return {
        ...this.page(rows, page, pageSize),
        summary: { open: open.length, inProgress: open.filter(m => m.status === 'In progress').length, offline: this.bikeList.filter(b => b.status === 'Offline').length, resolved: this.tickets.filter(m => m.status === 'Resolved').length }
      };
    }
    rentalRange(range) {
      const asOf = this.state.asOf;
      if (range === 'today') return [asOf, asOf];
      if (range === 'week') return [dayOffset(asOf, -6), asOf];
      if (range === 'month') return [dayOffset(asOf, -29), asOf];
      return ['0000-01-01', asOf];
    }
    rentalSummary() {
      const asOf = this.state.asOf;
      const todays = this.rentals.filter(r => r.date === asOf);
      const done = this.rentals.filter(r => r.status === 'Completed');
      return {
        active: this.rentals.filter(r => r.status === 'Active').length,
        overdue: this.rentals.filter(r => r.status === 'Overdue').length,
        completedToday: todays.filter(r => r.status === 'Completed').length,
        revenueToday: todays.reduce((n, r) => n + r.fare, 0),
        completedTotal: done.length,
        averageMinutes: done.length ? Math.round(done.reduce((n, r) => n + r.minutes, 0) / done.length) : 0
      };
    }
    listRentals({ search = '', status = 'all', range = 'today', page = 1, pageSize = 10 } = {}) {
      const [from, to] = this.rentalRange(range);
      const rows = this.rentals.filter(r => this.matches(search, [r.id, r.bike, r.user, r.from, r.to]) && (status === 'all' || r.status === status) && r.date >= from && r.date <= to)
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || b.id.localeCompare(a.id));
      return { ...this.page(rows, page, pageSize), summary: this.rentalSummary() };
    }
    getRental(id) {
      const rental = this.rental(id);
      return {
        rental,
        bikeHistory: this.rentals.filter(r => r.bike === rental.bike && r.id !== id).sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)).slice(0, 5),
        riderRentals: this.rentals.filter(r => r.user === rental.user).length,
        returnOptions: STATIONS.map(name => ({ name, open: this.station(name).status === 'Open', receiving: Math.max(0, this.receivingCapacity(name)) }))
      };
    }
    transferSummary() {
      const open = this.transfers.filter(t => OPEN_TRANSFER.includes(t.status));
      const transit = this.transfers.filter(t => t.status === 'In transit');
      return {
        open: open.length, inTransit: transit.length, inTransitBikes: transit.reduce((n, t) => n + t.bikeIds.length, 0),
        completed: this.transfers.filter(t => t.status === 'Completed').length, cancelled: this.transfers.filter(t => t.status === 'Cancelled').length,
        unassigned: this.transfers.filter(t => t.status === 'Needs assignment').length, withIssues: this.transfers.filter(t => t.issue).length
      };
    }
    listTransfers({ search = '', staff = 'all', status = 'all', page = 1, pageSize = 10 } = {}) {
      const statusOk = t => status === 'all' || t.status === status || (status === 'open' && OPEN_TRANSFER.includes(t.status)) || (status === 'history' && CLOSED_TRANSFER.includes(t.status));
      const rows = this.transfers.filter(t => this.matches(search, [t.id, t.from, t.to, t.staff]) && (staff === 'all' || t.staff === staff) && statusOk(t))
        .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id.slice(3)) - Number(a.id.slice(3)));
      return { ...this.page(rows.map(t => ({ ...clone(t), bikeCount: t.bikeIds.length })), page, pageSize), summary: this.transferSummary() };
    }
    getTransfer(id) {
      const t = this.transfer(id);
      return {
        transfer: clone(t),
        actions: this.transferActions(t),
        bikes: t.bikeIds.map(x => { const b = this.bikeList.find(y => y.id === x); return b ? { id: b.id, status: b.status, station: b.station } : { id: x, status: 'Removed', station: t.from }; }),
        staffOptions: this.staffLoad()
      };
    }
    staffLoad() {
      return STAFF.map(name => ({ name, active: this.transfers.filter(t => t.staff === name && ['Awaiting pickup', 'In transit'].includes(t.status)).length }));
    }
    transferOptions({ from, to } = {}) {
      assert(STATIONS.includes(from) && STATIONS.includes(to), 'Choose two campus stations.');
      return {
        from, to,
        ready: this.readyBikes(from).map(b => ({ id: b.id, lastService: b.lastService })),
        receiving: Math.max(0, this.receivingCapacity(to)),
        fromOpen: this.station(from).status === 'Open', toOpen: this.station(to).status === 'Open',
        staff: this.staffLoad()
      };
    }
    stationDto(name) {
      const s = this.station(name);
      const here = this.bikeList.filter(b => b.station === name);
      const docked = this.docked(name).length;
      const ready = s.status === 'Open' ? this.readyBikes(name).length : 0;
      const reservedAvailable = here.filter(b => b.status === 'Available' && this.reserved(b.id)).length;
      return {
        name, capacity: s.capacity, status: s.status, notes: s.notes, health: this.health(name),
        docked, ready, free: this.freeDocks(name), incoming: this.incoming(name), receiving: Math.max(0, this.receivingCapacity(name)),
        occupancy: Math.round(docked / s.capacity * 100),
        distribution: {
          ready: here.filter(b => b.status === 'Available').length - reservedAvailable,
          reserved: reservedAvailable,
          maintenance: here.filter(b => b.status === 'Maintenance').length,
          offline: here.filter(b => b.status === 'Offline').length,
          away: here.filter(b => IN_USE.includes(b.status)).length
        }
      };
    }
    listStations() {
      const stations = STATIONS.map(n => this.stationDto(n));
      const sorted = [...stations].sort((a, b) => b.docked - a.docked);
      const [fuller, emptier] = sorted;
      let suggestion = null;
      if (fuller.docked - emptier.docked >= 4 && this.station(fuller.name).status === 'Open' && this.station(emptier.name).status === 'Open') {
        const count = Math.min(Math.floor((fuller.docked - emptier.docked) / 2), fuller.ready, emptier.receiving);
        if (count >= 1) suggestion = { from: fuller.name, to: emptier.name, count };
      }
      return {
        stations, suggestion,
        summary: {
          open: stations.filter(s => s.status === 'Open').length, docked: stations.reduce((n, s) => n + s.docked, 0),
          capacity: stations.reduce((n, s) => n + s.capacity, 0), free: stations.reduce((n, s) => n + s.free, 0), incoming: stations.reduce((n, s) => n + s.incoming, 0)
        }
      };
    }
    getStation(name) {
      const station = this.stationDto(name);
      return {
        station,
        bikes: this.bikeList.filter(b => b.station === name).map(b => this.decorateBike(b)),
        incomingTransfers: this.transfers.filter(t => t.to === name && OPEN_TRANSFER.includes(t.status)).map(t => ({ id: t.id, count: t.bikeIds.length, status: t.status })),
        outgoingTransfers: this.transfers.filter(t => t.from === name && OPEN_TRANSFER.includes(t.status)).map(t => ({ id: t.id, count: t.bikeIds.length, status: t.status }))
      };
    }
    alerts() {
      const rows = [];
      const overdue = this.rentals.filter(r => r.status === 'Overdue').length;
      const maintenance = this.bikeList.filter(b => ['Maintenance', 'Offline'].includes(b.status)).length;
      const unassigned = this.transfers.filter(t => t.status === 'Needs assignment').length;
      const issues = this.transfers.filter(t => t.issue && OPEN_TRANSFER.includes(t.status));
      issues.forEach(t => rows.push({ title: t.id + ' has a reported problem', note: t.issue.by + ': ' + t.issue.text, route: 'transfers', filter: t.id, field: 'search', icon: 'alert' }));
      if (overdue) rows.push({ title: overdue + ' overdue ' + (overdue === 1 ? 'rental' : 'rentals'), note: 'Review trips and record returns.', route: 'rentals', filter: 'Overdue', field: 'status', icon: 'clock' });
      if (maintenance) rows.push({ title: maintenance + ' bicycles need attention', note: 'Review maintenance and offline records.', route: 'bike-fleet', filter: 'attention', field: 'status', icon: 'bike' });
      if (unassigned) rows.push({ title: unassigned + ' transfer awaiting assignment', note: 'Assign a staff member before pickup.', route: 'transfers', filter: 'Needs assignment', field: 'status', icon: 'transfer' });
      STATIONS.forEach(name => { if (this.freeDocks(name) <= 2) rows.push({ title: name + ' is near capacity', note: this.freeDocks(name) + ' return docks free.', route: 'stations', icon: 'station' }); });
      return rows;
    }
    /** Group records by start date into at most `max` buckets (used by every time-series chart). */
    series(records, from, to, max = 14) {
      const length = daysBetween(from, to) + 1;
      if (!Number.isFinite(length) || length < 1) return [];
      const n = Math.min(length, max);
      return Array.from({ length: n }, (_, i) => {
        const start = dayOffset(from, Math.floor(i * length / n));
        const end = dayOffset(from, Math.floor((i + 1) * length / n) - 1);
        const rows = records.filter(r => r.date >= start && r.date <= end);
        const done = rows.filter(r => r.status === 'Completed');
        return { start, end, rentals: rows.length, revenue: done.reduce((v, r) => v + r.fare, 0), minutes: done.reduce((v, r) => v + r.minutes, 0) };
      });
    }
    dashboard({ range = 'week' } = {}) {
      const asOf = this.state.asOf;
      const days = range === 'fortnight' ? 14 : 7;
      const from = dayOffset(asOf, -(days - 1));
      const inRange = this.rentals.filter(r => r.date >= from && r.date <= asOf);
      const list = this.bikeList;
      const count = s => list.filter(b => b.status === s).length;
      const stations = STATIONS.map(n => this.stationDto(n));
      const open = this.tickets.filter(m => OPEN_TICKET.includes(m.status));
      const month = dayOffset(asOf, -29);
      const resolved = this.tickets.filter(m => m.status === 'Resolved' && m.resolved >= month);
      return {
        asOf, range, from,
        cards: {
          ready: stations.filter(s => s.status === 'Open').reduce((n, s) => n + s.ready, 0),
          active: this.rentals.filter(r => OPEN_RENTAL.includes(r.status)).length,
          overdue: this.rentals.filter(r => r.status === 'Overdue').length,
          attention: count('Maintenance') + count('Offline'),
          fleet: list.length, openTransfers: this.transfers.filter(t => OPEN_TRANSFER.includes(t.status)).length,
          revenueToday: this.rentals.filter(r => r.date === asOf).reduce((n, r) => n + r.fare, 0)
        },
        availability: [
          { status: 'Available', count: count('Available') }, { status: 'On rent', count: count('On rent') }, { status: 'In transfer', count: count('In transfer') },
          { status: 'Maintenance', count: count('Maintenance') }, { status: 'Offline', count: count('Offline') }
        ],
        rentalTotal: inRange.length,
        rentalSeries: this.series(inRange, from, asOf, days),
        stations,
        maintenance: {
          open: open.length, inProgress: open.filter(m => m.status === 'In progress').length, offline: count('Offline'),
          highSeverity: open.filter(m => m.severity === 'High').length, resolvedLast30: resolved.length,
          averageOpenDays: open.length ? Math.round(open.reduce((n, m) => n + daysBetween(m.opened, asOf), 0) / open.length * 10) / 10 : 0
        },
        transfers: { ...this.transferSummary(), completedToday: this.transfers.filter(t => t.status === 'Completed' && t.completedAt && t.completedAt.slice(0, 10) === asOf).length },
        suggestion: this.listStations().suggestion,
        activity: this.state.activity.slice(0, 8)
      };
    }

    /* ------------------------------------------------------ reports */
    assertRange(from, to) {
      assert(DAY_RE.test(String(from)) && DAY_RE.test(String(to)), 'Choose a start and end date.');
      assert(from <= to, 'Choose a start date before the end date.');
      assert(to <= this.state.asOf, 'The end date cannot be later than the sample date.');
      assert(daysBetween(from, to) < 366, 'Reports support up to 366 days.');
    }
    report({ from, to, station = 'all' }) {
      const records = this.rentals.filter(r => r.date >= from && r.date <= to && (station === 'all' || r.from === station));
      const completed = records.filter(r => r.status === 'Completed');
      return { records, completed: completed.length, total: records.length, revenue: completed.reduce((n, r) => n + r.fare, 0), average: completed.length ? Math.round(completed.reduce((n, r) => n + r.minutes, 0) / completed.length) : 0 };
    }
    /** Everything the Reports screen needs for one date range. */
    analytics({ from, to, station = 'all' }) {
      this.assertRange(from, to);
      assert(station === 'all' || STATIONS.includes(station), 'Choose a valid station.');
      const base = this.report({ from, to, station });
      const everyone = this.rentals.filter(r => r.date >= from && r.date <= to);
      const days = daysBetween(from, to) + 1;

      const buckets = Array.from({ length: 8 }, (_, i) => ({ start: 6 + i * 2, end: 8 + i * 2, rentals: 0 }));
      base.records.forEach(r => { const h = Number(r.time.slice(0, 2)); const b = buckets.find(x => h >= x.start && h < x.end); if (b) b.rentals++; });

      const fleet = station === 'all' ? this.bikeList : this.bikeList.filter(b => b.station === station);
      const perBike = new Map();
      base.records.forEach(r => { const e = perBike.get(r.bike) || { bike: r.bike, rides: 0, minutes: 0 }; e.rides++; e.minutes += r.minutes; perBike.set(r.bike, e); });
      const top = [...perBike.values()].sort((a, b) => b.rides - a.rides || b.minutes - a.minutes || a.bike.localeCompare(b.bike)).slice(0, 8)
        .map(e => { const b = this.bikeList.find(x => x.id === e.bike); return { ...e, station: b ? b.station : '—', status: b ? b.status : 'Removed' }; });
      const used = fleet.filter(b => perBike.has(b.id)).length;
      const utilization = {
        fleetSize: fleet.length, bikesUsed: used, idle: fleet.length - used, usedPercent: fleet.length ? Math.round(used / fleet.length * 100) : 0,
        ridesPerBike: fleet.length ? Math.round(base.records.length / fleet.length * 10) / 10 : 0, ridesPerDay: Math.round(base.records.length / days * 10) / 10,
        top, statusMix: BIKE_STATUS.map(s => ({ status: s, count: fleet.filter(b => b.status === s).length }))
      };

      const usage = STATIONS.filter(n => station === 'all' || n === station).map(n => {
        const out = everyone.filter(r => r.from === n);
        const done = out.filter(r => r.status === 'Completed');
        const arrivals = everyone.filter(r => r.to === n && r.status === 'Completed').length;
        const hours = Array(24).fill(0); out.forEach(r => { hours[Number(r.time.slice(0, 2))]++; });
        const peak = Math.max(...hours);
        const xfer = this.transfers.filter(t => t.status === 'Completed' && t.date >= from && t.date <= to);
        return {
          name: n, departures: out.length, arrivals, net: arrivals - out.length, completed: done.length,
          averageMinutes: done.length ? Math.round(done.reduce((v, r) => v + r.minutes, 0) / done.length) : 0, revenue: done.reduce((v, r) => v + r.fare, 0),
          peakHour: peak ? String(hours.indexOf(peak)).padStart(2, '0') + ':00' : '—',
          transferOut: xfer.filter(t => t.from === n).reduce((v, t) => v + t.bikeIds.length, 0), transferIn: xfer.filter(t => t.to === n).reduce((v, t) => v + t.bikeIds.length, 0)
        };
      });

      const xfers = this.transfers.filter(t => t.date >= from && t.date <= to && (station === 'all' || t.from === station)).sort((a, b) => b.date.localeCompare(a.date) || Number(b.id.slice(3)) - Number(a.id.slice(3)));
      const completedX = xfers.filter(t => t.status === 'Completed');
      const closed = xfers.filter(t => CLOSED_TRANSFER.includes(t.status));
      const transfers = {
        total: xfers.length, completed: completedX.length, cancelled: xfers.filter(t => t.status === 'Cancelled').length, open: xfers.filter(t => OPEN_TRANSFER.includes(t.status)).length,
        bikesMoved: completedX.reduce((n, t) => n + t.bikeIds.length, 0), completionRate: closed.length ? Math.round(completedX.length / closed.length * 100) : 0,
        statusMix: [...OPEN_TRANSFER, ...CLOSED_TRANSFER].map(s => ({ status: s, count: xfers.filter(t => t.status === s).length })),
        byStaff: [...STAFF, 'Unassigned'].map(name => { const mine = xfers.filter(t => t.staff === name); return { staff: name, total: mine.length, completed: mine.filter(t => t.status === 'Completed').length, open: mine.filter(t => OPEN_TRANSFER.includes(t.status)).length, bikes: mine.filter(t => t.status === 'Completed').reduce((n, t) => n + t.bikeIds.length, 0) }; }).filter(r => r.total),
        list: xfers.map(t => ({ id: t.id, from: t.from, to: t.to, bikes: t.bikeIds.length, staff: t.staff, status: t.status, date: t.date }))
      };

      /* Headline block of the Reports screen (design screen 15): KPI cards with change vs the previous period of the same
         length, popular routes, and the operational summary. CO2 is an estimate (demo assumption, see CO2_KG_PER_MINUTE). */
      const done = base.records.filter(r => r.status === 'Completed');
      const kpiOf = (rep) => { const d = rep.records.filter(r => r.status === 'Completed'); const minutes = d.reduce((n, r) => n + r.minutes, 0); return { rides: d.length, revenue: d.reduce((n, r) => n + r.fare, 0), averageMinutes: d.length ? Math.round(minutes / d.length) : 0, co2Kg: Math.round(minutes * CO2_KG_PER_MINUTE * 10) / 10 }; };
      const current = kpiOf(base);
      let previous = null;
      try { const pTo = dayOffset(from, -1); const pFrom = dayOffset(pTo, -(days - 1)); previous = kpiOf(this.report({ from: pFrom, to: pTo, station })); } catch (error) { previous = null; }
      const change = (now, before) => (previous && before > 0 ? Math.round((now - before) / before * 100) : null);
      const routeCount = new Map();
      base.records.forEach(r => { const k = r.from + ' → ' + r.to; routeCount.set(k, (routeCount.get(k) || 0) + 1); });
      const routes = [...routeCount.entries()].map(([name, count]) => ({ name, count })).sort((x, y) => y.count - x.count || x.name.localeCompare(y.name)).slice(0, 5);
      const inService = fleet.filter(b => !['Maintenance', 'Offline'].includes(b.status)).length;
      const busiest = usage.slice().sort((x, y) => y.departures - x.departures || x.name.localeCompare(y.name))[0];
      const headline = {
        ...current, previous, change: previous ? { rides: change(current.rides, previous.rides), revenue: change(current.revenue, previous.revenue), averageMinutes: change(current.averageMinutes, previous.averageMinutes), co2Kg: change(current.co2Kg, previous.co2Kg) } : null,
        routes, maxRoute: routes.length ? routes[0].count : 0,
        summary: {
          availabilityPercent: fleet.length ? Math.round(inService / fleet.length * 1000) / 10 : 0, inService, fleetSize: fleet.length,
          transfersCompleted: transfers.completed,
          openMaintenance: this.tickets.filter(m => OPEN_TICKET.includes(m.status) && fleet.some(b => b.id === m.bikeId)).length,
          busiestStation: busiest && busiest.departures ? busiest.name : '—'
        }
      };

      return {
        from, to, station, days,
        rentals: { total: base.total, completed: base.completed, revenue: base.revenue, average: base.average, active: base.records.filter(r => r.status === 'Active').length, overdue: base.records.filter(r => r.status === 'Overdue').length, records: base.records },
        series: this.series(base.records, from, to), byHour: buckets, utilization, usage, transfers, headline
      };
    }
  }

  const api = { Store, seed, STATIONS, STAFF, KEY, SCHEMA, BIKE_STATUS, SERVICE_STATUS, OPEN_TRANSFER, CLOSED_TRANSFER, OPEN_RENTAL, TICKET_STATUS, SEVERITY, IN_USE, dayOffset, daysBetween, clone };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmartBike = api;
})(typeof window === 'undefined' ? globalThis : window);
