/* Screens 11 — Admin Bike Fleet and 12 — Admin Stations */
(function () {
  'use strict';
  const App = window.SmartBikeApp, UI = window.SmartBikeUI, Charts = window.SmartBikeCharts;
  const { api } = App;
  const { esc, icon, metric, status, button, select, search, details, field, formSelect, formFooter, dataTable, date, shortDate, duration, plural, note } = UI;
  const stationNames = () => App.meta.stations;

  /* ============================================================ 11 — Bike fleet */
  function bikeRow(b) {
    return `<tr><th scope="row">${esc(b.id)}${b.reserved && b.status !== 'In transfer' ? '<span class="row-subtext">Reserved for transfer</span>' : ''}${b.openTicket ? `<span class="row-subtext">Ticket ${esc(b.openTicket)}</span>` : ''}</th><td>${b.inUse ? 'In use' : esc(b.station)}${b.inUse ? `<span class="row-subtext">Last station: ${esc(b.station)}</span>` : ''}</td><td>${status(b.status)}</td><td>${date(b.lastService)}</td><td>${button('View details', 'view-bike', `data-id="${esc(b.id)}" aria-label="View details for ${esc(b.id)}"`, 'row-action')}</td></tr>`;
  }
  const bikeTable = r => dataTable({ group: 'bikes', eyebrow: 'Fleet records', heading: 'Bicycle inventory', columns: ['Bicycle', 'Station / location', 'Status', 'Last service', 'Actions'], rows: r.items.map(bikeRow), result: r });

  function ticketRow(m) {
    const actions = m.status === 'Open' ? button('Start work', 'ticket-progress', `data-id="${esc(m.id)}" aria-label="Start work on ${esc(m.id)}"`, 'row-action') + button('Resolve', 'ticket-resolve', `data-id="${esc(m.id)}" aria-label="Resolve ${esc(m.id)}"`, 'row-action')
      : m.status === 'In progress' ? button('Resolve', 'ticket-resolve', `data-id="${esc(m.id)}" aria-label="Resolve ${esc(m.id)}"`, 'row-action') : `<span class="row-subtext">Closed ${date(m.resolved)}</span>`;
    return `<tr><th scope="row">${esc(m.id)}<span class="row-subtext">Opened ${shortDate(m.opened)}</span></th><td>${esc(m.bikeId)}</td><td class="cell-wrap">${esc(m.issue)}${m.notes ? `<span class="row-subtext">${esc(m.notes)}</span>` : ''}</td><td>${UI.severity(m.severity)}</td><td>${UI.ticketStatus(m.status)}</td><td class="row-actions">${actions}</td></tr>`;
  }
  const ticketTable = r => dataTable({
    group: 'maintenance', eyebrow: 'Service queue', heading: 'Maintenance tickets', columns: ['Ticket', 'Bicycle', 'Issue', 'Severity', 'Status', 'Actions'], rows: r.items.map(ticketRow), result: r, tableClass: 'data-table--tickets', filtered: false,
    summary: `${r.summary.open} open · ${r.summary.inProgress} in progress · ${r.summary.offline} offline`,
    controls: select('maintenance-status', 'Filter maintenance tickets by status', [['open', 'Open and in progress'], ['Open', 'Open only'], ['In progress', 'In progress only'], ['Resolved', 'Resolved'], ['all', 'All tickets']], App.filters.maintenance.status, 'maintenance'),
    empty: { title: 'No tickets in this view', text: 'Report an issue from a bicycle’s details to open a maintenance ticket.' }
  });

  function fleetRender([bikes, tickets], { filters }) {
    const f = filters.bikes, s = bikes.summary;
    return `<section class="summary-grid summary-grid--four">${metric('Total fleet', s.total, 'All registered bicycles', 'bike')}${metric('Available', s.available, 'Includes bikes reserved for transfers', 'check')}${metric('In use', s.inUse, 'On rental or in transfer', 'transfer')}${metric('Needs service', s.needsService, 'Maintenance and offline bicycles', 'alert', 'metric-card--attention')}</section>
    <section class="toolbar-panel" aria-label="Fleet controls"><div class="filter-set">${search('bikes', 'Search bicycle ID or notes', f.search)}${select('bikes-station', 'Filter bicycles by station', [['all', 'All stations'], ...stationNames()], f.station, 'bikes')}${select('bikes-status', 'Filter bicycles by status', [['all', 'All statuses'], 'Available', 'On rent', 'In transfer', 'Maintenance', 'Offline', ['attention', 'Needs attention']], f.status, 'bikes')}</div>${button(icon('plus') + 'Add bicycle', 'add-bike', '', 'button button--primary button--inline')}</section>
    <div id="bikes-results">${bikeTable(bikes)}</div><div id="maintenance-results" class="stack-gap">${ticketTable(tickets)}</div>`;
  }
  App.defineView('bike-fleet', { area: 'admin', title: 'Bike fleet', description: 'Keep every bicycle ready for its next ride.', load: ctx => Promise.all([api.listBikes(ctx.filters.bikes), api.listMaintenance(ctx.filters.maintenance)]), render: fleetRender });
  App.defineTable('bikes', { target: '#bikes-results', load: f => api.listBikes(f.bikes), render: bikeTable });
  App.defineTable('maintenance', { target: '#maintenance-results', load: f => api.listMaintenance(f.maintenance), render: ticketTable });

  async function bikeDetails(id) {
    const d = await api.getBike(id);
    const b = d.bike;
    const locked = b.inUse || b.reserved;
    const history = d.tickets.length ? `<h3 class="modal-subhead">Service history</h3><ul class="mini-list">${d.tickets.map(m => `<li><span><strong>${esc(m.id)}</strong> · ${esc(m.issue)}</span>${UI.ticketStatus(m.status)}</li>`).join('')}</ul>` : '';
    const rides = d.rentals.length ? `<h3 class="modal-subhead">Recent rentals</h3><ul class="mini-list">${d.rentals.map(r => `<li><span><strong>${esc(r.id)}</strong> · ${shortDate(r.date)} ${esc(r.time)}</span><span>${duration(r.minutes)} · ${esc(r.status)}</span></li>`).join('')}</ul>` : '';
    const primary = b.status === 'Available' ? button('Report issue', 'report-issue', `data-id="${esc(id)}"`) : button('Mark available', 'mark-available', `data-id="${esc(id)}"`);
    UI.openModal({
      title: b.id, description: 'Bicycle record and service history.',
      content: details([['Status', b.status], ['Last station', b.station], ['Last service', date(b.lastService)], ['Service notes', b.notes || 'No service notes'], ['Assignment', b.reserved ? 'Reserved for transfer ' + d.reservedBy : 'No transfer reservation'], ['Open ticket', b.openTicket || 'None']]) + history + rides +
        (locked ? '<p class="page-note">Complete the assigned rental or transfer before editing this bicycle.</p>' : `<div class="form-actions">${button('Remove bicycle', 'remove-bike', `data-id="${esc(id)}"`, 'secondary-button danger-button')}${primary}${button('Edit bicycle', 'edit-bike', `data-id="${esc(id)}"`, 'button button--primary')}</div>`)
    });
  }

  async function bikeForm(id) {
    const [st, existing] = await Promise.all([api.listStations(), id ? api.getBike(id) : null]);
    const b = existing ? existing.bike : { id: '', station: (st.stations.find(s => s.receiving > 0) || st.stations[0]).name, status: 'Available', lastService: App.meta.asOf, notes: '' };
    const receiving = Object.fromEntries(st.stations.map(s => [s.name, s.receiving]));
    UI.openModal({
      title: id ? `Edit ${id}` : 'Add a bicycle', description: 'Save a bicycle in this browser’s demonstration fleet.', wide: true,
      content: `<form data-form="bike" data-id="${esc(id || '')}" data-original-station="${esc(b.station)}" data-receiving="${esc(JSON.stringify(receiving))}" class="form-grid">${field('Bicycle ID', `<input name="id" value="${esc(b.id)}" placeholder="AU-041" pattern="[Aa][Uu]-[0-9]{3,6}" required maxlength="9" ${id ? 'readonly' : ''}>`)}${field('Station', formSelect('station', stationNames(), b.station))}<p id="bike-station-hint" class="form-hint full-width" aria-live="polite" hidden></p>${field('Service status', formSelect('status', ['Available', 'Maintenance', 'Offline'], b.status))}${field('Last service date', `<input type="date" name="lastService" value="${esc(b.lastService)}" max="${esc(App.meta.asOf)}" required>`)}<label class="form-field full-width"><span>Service notes</span><textarea name="notes" rows="3" maxlength="500" placeholder="Condition, repairs, or service details">${esc(b.notes)}</textarea></label>${formFooter(id ? 'Save changes' : 'Add bicycle')}</form>`
    });
  }

  function issueForm(id) {
    UI.openModal({
      title: `Report an issue for ${id}`, name: 'wrench', description: 'This opens a maintenance ticket and removes the bicycle from rental and transfer availability.',
      content: `<form data-form="issue" data-id="${esc(id)}" class="form-grid"><label class="form-field full-width"><span>What needs attention?</span><textarea name="issue" rows="3" required minlength="3" maxlength="300" placeholder="For example: rear brake feels loose"></textarea></label>${field('Severity', formSelect('severity', App.meta.severities, 'Medium'))}<label class="check-field"><input type="checkbox" name="offline" value="1"><span>Take offline (unsafe to ride)</span></label>${formFooter('Open ticket')}</form>`
    });
  }

  function ticketForm(id) {
    UI.openModal({
      title: `Resolve ${id}?`, name: 'check', description: 'If this is the bicycle’s last open ticket, it returns to service as Available and its service date is updated.',
      content: `<form data-form="ticket" data-id="${esc(id)}" class="form-grid"><label class="form-field full-width"><span>Resolution notes (optional)</span><textarea name="notes" rows="3" maxlength="300" placeholder="What was done?"></textarea></label>${formFooter('Resolve ticket')}</form>`
    });
  }

  App.defineActions({
    'add-bike': () => bikeForm(),
    'edit-bike': el => bikeForm(el.dataset.id),
    'view-bike': el => bikeDetails(el.dataset.id),
    'remove-bike': el => UI.confirmation({ title: 'Remove ' + el.dataset.id + '?', description: 'Remove this bicycle from the demo fleet. Existing rental and transfer history will be kept.', action: 'confirm-remove-bike', id: el.dataset.id }),
    'confirm-remove-bike': async el => { await api.removeBike(el.dataset.id); await App.changed(el.dataset.id + ' removed from the demo fleet.'); },
    'report-issue': el => issueForm(el.dataset.id),
    'mark-available': el => UI.confirmation({ title: 'Mark ' + el.dataset.id + ' available?', description: 'This closes its open maintenance tickets and returns the bicycle to service.', action: 'confirm-mark-available', id: el.dataset.id, confirmLabel: 'Mark available', cancelLabel: 'Cancel' }),
    'confirm-mark-available': async el => { await api.setBikeStatus(el.dataset.id, 'Available'); await App.changed(el.dataset.id + ' is available again.'); },
    'ticket-progress': async el => { await api.updateMaintenance(el.dataset.id, { status: 'In progress' }); await App.changed(el.dataset.id + ' is now in progress.', { close: false }); },
    'ticket-resolve': el => ticketForm(el.dataset.id)
  });

  App.defineForms({
    bike: async (form, data) => {
      const res = await api.saveBike(Object.fromEntries(data), form.dataset.id || undefined);
      App.filters.bikes = { search: res.bike.id, station: 'all', status: 'all', page: 1 };
      await App.changed(res.bike.id + ' saved in this browser.');
    },
    'bike:change': (form, event) => {
      if (event.target.name !== 'station') return;
      const hint = document.getElementById('bike-station-hint');
      const receiving = JSON.parse(form.dataset.receiving);
      const name = event.target.value;
      hint.hidden = name === form.dataset.originalStation;
      hint.textContent = `${name} has ${plural(receiving[name], 'unreserved dock')} available.` + (receiving[name] < 1 ? ' Choose another station.' : '');
    },
    issue: async (form, data) => {
      const ticket = await api.reportMaintenance(form.dataset.id, { issue: data.get('issue'), severity: data.get('severity'), offline: data.get('offline') === '1' });
      await App.changed(ticket.id + ' opened for ' + form.dataset.id + '.');
    },
    ticket: async (form, data) => {
      await api.updateMaintenance(form.dataset.id, { status: 'Resolved', notes: data.get('notes') });
      await App.changed(form.dataset.id + ' resolved.');
    }
  });

  /* ============================================================ 12 — Stations */
  function distributionBlock(s) {
    return `<div class="station-distribution"><p class="panel__eyebrow">Bicycle distribution</p>${Charts.stacked({ rows: App.distribution.rows([s]), ariaLabel: s.name + ' bicycle distribution', max: s.capacity })}${Charts.key(App.distribution.labels)}</div>`;
  }
  function stationsRender(d) {
    const s = d.summary;
    const alerts = d.stations.filter(st => ['Near capacity', 'Low availability'].includes(st.health));
    const cards = d.stations.map(st => `
      <article class="panel station-overview-card">
        <h2>${esc(st.name)}</h2>
        <div class="station-overview-row">
          <strong>${plural(st.ready, 'bike')} available</strong><span>${plural(st.free, 'free dock')}</span>
        </div>
        <div class="capacity-track" aria-hidden="true"><span style="width:${Math.min(100, st.occupancy)}%"></span></div>
        <div class="station-overview-row station-overview-status">
          <span>${st.occupancy}% occupied · ${st.capacity} docks</span>${status(st.health)}
        </div>
        <div class="station-overview-row">
          ${button('View station →', 'station-detail', `data-id="${esc(st.name)}" aria-label="View station: ${esc(st.name)}"`, 'text-button')}
          ${button('Rebalance bikes →', 'create-transfer', `data-from="${esc(st.name)}" aria-label="Rebalance bikes from ${esc(st.name)}"`, 'text-button')}
        </div>
      </article>`).join('');
    const move = d.suggestion;
    const suggestion = move ? `<section class="station-suggestion" aria-label="Suggested station transfer">
      <div><strong>Suggested transfer: ${esc(move.from)} → ${esc(move.to)}</strong><p>Move ${plural(move.count, 'bike')} to balance availability and free docks.</p></div>
      ${button('Plan transfer →', 'create-transfer', `data-from="${esc(move.from)}" data-to="${esc(move.to)}" data-count="${move.count}"`, 'text-button')}
    </section>` : '';
    return `<section class="summary-grid summary-grid--four admin-metrics" aria-label="Station summary">
      ${metric('Stations online', `${s.open} / ${d.stations.length}`, s.open === d.stations.length ? 'All stations open' : plural(d.stations.length - s.open, 'station') + ' closed', 'station')}
      ${metric('Dock capacity', s.capacity, `${plural(s.free, 'free dock')}`, 'transfer')}
      ${metric('Bikes docked', s.docked, `Across ${plural(d.stations.length, 'station')}`, 'bike')}
      ${metric('Capacity alerts', alerts.length, alerts.length ? esc(alerts.map(st => st.name).join(' · ')) : 'No capacity alerts', 'alert')}
    </section>
    <div class="station-card-grid">${cards}</div>
    ${suggestion}
    <p class="admin-stations-footer">${esc(d.stations.map(st => st.name).join(' · '))}</p>`;
  }
  App.defineView('stations', { area: 'admin', title: 'Stations', description: 'Manage capacity and bike availability at both campus locations.', load: () => api.listStations(), render: stationsRender });

  async function stationDetails(name) {
    const d = await api.getStation(name);
    const s = d.station;
    const bikeList = d.bikes.length ? `<ul class="mini-list bike-scroll" tabindex="0" aria-label="Bicycles assigned to ${esc(name)}">${d.bikes.map(b => `<li><span><strong>${esc(b.id)}</strong>${b.reserved ? ' · reserved' : ''}</span>${status(b.status)}</li>`).join('')}</ul>` : '<p class="page-note">No bicycles are assigned to this station.</p>';
    const flows = [...d.incomingTransfers.map(t => `Incoming ${t.id} · ${plural(t.count, 'bicycle')} · ${t.status}`), ...d.outgoingTransfers.map(t => `Outgoing ${t.id} · ${plural(t.count, 'bicycle')} · ${t.status}`)];
    UI.openModal({
      title: name, name: 'station', wide: true, description: 'Capacity includes docked bicycles and incoming reservations.',
      content: details([['Bicycles docked', s.docked], ['Available and unassigned', s.ready], ['Incoming reservations', s.incoming], ['Unreserved docks', s.receiving], ['Free docks', s.free]]) + distributionBlock(s) +
        (flows.length ? `<h3 class="modal-subhead">Open transfers</h3><ul class="mini-list">${flows.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ul>` : '') +
        `<h3 class="modal-subhead">Assigned bicycles (${d.bikes.length})</h3>${bikeList}` +
        `<form data-form="station" data-id="${esc(name)}" class="form-grid">${field('Dock capacity', `<input name="capacity" type="number" min="1" max="100" value="${s.capacity}" required>`)}${field('Operating status', formSelect('status', ['Open', 'Closed'], s.status))}<label class="form-field full-width"><span>Station notes</span><textarea name="notes" rows="2" maxlength="200" placeholder="Location hints for staff">${esc(s.notes)}</textarea></label>${formFooter('Save station')}</form><p class="page-note">Closing a station blocks new transfers and returns. Existing transfers must be resolved first.</p>`
    });
  }
  App.defineActions({ 'station-detail': el => stationDetails(el.dataset.id) });
  App.defineForms({
    station: async (form, data) => {
      await api.updateStation(form.dataset.id, { capacity: Number(data.get('capacity')), status: data.get('status'), notes: data.get('notes') });
      await App.changed('Station settings saved.');
    }
  });
})();
