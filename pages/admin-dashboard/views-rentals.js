/* Screens 13 — Admin Rentals and 14 — Admin Transfers */
(function () {
  'use strict';
  const App = window.SmartBikeApp, UI = window.SmartBikeUI;
  const { api } = App;
  const { esc, icon, metric, status, button, select, search, details, field, formSelect, formFooter, dataTable, money, date, shortDate, dateTime, duration, plural, toast } = UI;
  const stationNames = () => App.meta.stations;

  /* ============================================================ 13 — Rentals */
  const rentalRow = r => `<tr><th scope="row">${esc(r.id)}<span class="row-subtext">${esc(r.bike)}</span></th><td>${esc(r.from)}<span class="row-subtext">${r.status === 'Completed' ? 'Returned to' : 'Planned return:'} ${esc(r.to)}</span></td><td>${esc(r.user)}</td><td>${shortDate(r.date)}<span class="row-subtext">${esc(r.time)}</span></td><td>${duration(r.minutes)}</td><td>${status(r.status)}<span class="row-subtext">${r.status === 'Completed' ? money(r.fare) : 'In progress'}</span></td><td>${button('View details', 'view-rental', `data-id="${esc(r.id)}" aria-label="View details for rental ${esc(r.id)}"`, 'row-action')}</td></tr>`;
  const rentalTable = r => dataTable({ group: 'rentals', eyebrow: 'Trip records', heading: 'Rental records', columns: ['Rental / bicycle', 'Route', 'Rider', 'Started', 'Duration', 'Status / fare', 'Actions'], rows: r.items.map(rentalRow), result: r, tableClass: 'data-table--rentals' });
  function rentalCSV(records) {
    return [['Rental ID', 'Bicycle ID', 'Rider ID', 'From station', 'To station', 'Start date', 'Start time', 'Minutes', 'Status', 'Demo fare THB'], ...records.map(r => [r.id, r.bike, r.user, r.from, r.to, r.date, r.time, r.minutes, r.status, r.fare])];
  }
  App.csv = { rentals: rentalCSV };

  function rentalsRender(r, { filters }) {
    const f = filters.rentals, s = r.summary;
    return `<section class="summary-grid summary-grid--four">${metric('Active', s.active, 'Trips within the return window', 'clock')}${metric('Overdue', s.overdue, 'Review and record returns', 'alert', 'metric-card--attention')}${metric('Completed today', s.completedToday, `Average ride ${s.averageMinutes} min`, 'check')}${metric('Sample revenue', money(s.revenueToday), 'Completed trips started today', 'chart')}</section>
    <section class="toolbar-panel" aria-label="Rental controls"><div class="filter-set">${search('rentals', 'Search rental, bicycle or rider ID', f.search)}${select('rentals-status', 'Filter rentals by status', [['all', 'All statuses'], 'Active', 'Overdue', 'Completed'], f.status, 'rentals')}${select('rentals-range', 'Rental date range', [['today', 'Sample date'], ['week', 'Last 7 days'], ['month', 'Last 30 days'], ['all', 'All history']], f.range, 'rentals')}</div>${button(icon('download') + 'Export rentals', 'export-rentals', '', 'button button--primary button--inline')}</section>
    <div id="rentals-results">${rentalTable(r)}</div><p class="page-note">Demo fares use ฿10 per completed trip. No payment is processed. Date filters use rental start dates.</p>`;
  }
  App.defineView('rentals', { area: 'admin', title: 'Rentals', description: 'Follow campus trips, resolve overdue rides, and review rental history.', load: ctx => api.listRentals(ctx.filters.rentals), render: rentalsRender });
  App.defineTable('rentals', { target: '#rentals-results', load: f => api.listRentals(f.rentals), render: rentalTable });

  async function rentalDetails(id) {
    const d = await api.getRental(id);
    const r = d.rental;
    const open = r.status === 'Active' || r.status === 'Overdue';
    const choices = d.returnOptions.filter(o => o.open && o.receiving > 0);
    const history = d.bikeHistory.length ? `<h3 class="modal-subhead">Previous rentals of ${esc(r.bike)}</h3><ul class="mini-list">${d.bikeHistory.map(h => `<li><span><strong>${esc(h.id)}</strong> · ${shortDate(h.date)} ${esc(h.time)}</span><span>${duration(h.minutes)} · ${esc(h.status)}</span></li>`).join('')}</ul>` : '';
    UI.openModal({
      title: r.id, name: 'clock', description: `${r.bike} · Rider ${r.user}`, wide: open,
      content: details([['Started', date(r.date) + ' at ' + r.time], ['From', r.from], [r.status === 'Completed' ? 'Returned to' : 'Planned return', r.to], ['Duration', duration(r.minutes)], ['Status', r.status], ['Demo fare', r.status === 'Completed' ? money(r.fare) : 'Not yet completed'], ['Rider’s rentals', d.riderRentals]]) + history +
        (open ? `<form data-form="return" data-id="${esc(r.id)}" class="form-grid">${field('Return station', formSelect('station', d.returnOptions.map(o => [o.name, o.open ? `${o.name} (${o.receiving} free)` : `${o.name} (closed)`]), (choices[0] || { name: r.to }).name))}${field('Total duration (minutes)', `<input name="minutes" type="number" min="${r.minutes}" max="1440" value="${r.minutes}" required>`)}${formFooter('Record demo return')}</form>` : '<p class="page-note">This rental is complete. The sample fare does not represent a processed payment.</p>')
    });
  }
  App.defineActions({
    'view-rental': el => rentalDetails(el.dataset.id),
    'export-rentals': async () => {
      const r = await api.listRentals({ ...App.filters.rentals, page: 1, pageSize: 1000 });
      UI.downloadCSV('au-smartbike-rentals-' + App.meta.asOf + '.csv', rentalCSV(r.items));
    }
  });
  App.defineForms({
    return: async (form, data) => {
      await api.returnRental(form.dataset.id, { station: data.get('station'), minutes: Number(data.get('minutes')) });
      await App.changed('Demo return recorded. Fleet and station capacity updated.');
    }
  });

  /* ============================================================ 14 — Transfers */
  const transferRow = t => `<tr><th scope="row">${esc(t.id)}<span class="row-subtext">${shortDate(t.date)}</span></th><td>${esc(t.from)}<span class="row-subtext">To ${esc(t.to)}</span></td><td>${t.bikeCount}</td><td>${esc(t.staff)}</td><td>${status(t.status)}${t.issue ? `<span class="row-subtext issue-flag">${icon('flag')}Problem reported</span>` : ''}</td><td>${button('Manage', 'view-transfer', `data-id="${esc(t.id)}"`, 'row-action')}</td></tr>`;
  const transferTable = r => dataTable({ group: 'transfers', eyebrow: 'Staff coordination', heading: 'Transfer assignments', columns: ['Transfer', 'From / to', 'Bicycles', 'Staff', 'Status', 'Actions'], rows: r.items.map(transferRow), result: r, tableClass: 'data-table--transfers' });

  function transfersRender(r, { filters }) {
    const f = filters.transfers, s = r.summary;
    return `<section class="summary-grid summary-grid--four">${metric('Open transfers', s.open, 'Waiting for pickup or delivery', 'transfer')}${metric('In transit', s.inTransit, `${s.inTransitBikes} bicycles on the move`, 'bike')}${metric('Completed', s.completed, `${s.cancelled} cancelled · all demonstration assignments`, 'check')}${metric('Unassigned', s.unassigned, s.withIssues ? `${s.withIssues} with a staff-reported problem` : 'Choose a team member', 'user', 'metric-card--attention')}</section>
    <section class="toolbar-panel" aria-label="Transfer controls"><div class="filter-set">${search('transfers', 'Search transfer ID or station', f.search)}${select('transfers-staff', 'Filter transfers by staff', [['all', 'All staff'], ...App.meta.staff, 'Unassigned'], f.staff, 'transfers')}${select('transfers-status', 'Filter transfers by status', [['all', 'All statuses'], ['open', 'Open transfers'], ['history', 'History (closed)'], 'Needs assignment', 'Awaiting pickup', 'In transit', 'Completed', 'Cancelled'], f.status, 'transfers')}</div>${button(icon('plus') + 'Create transfer', 'create-transfer', '', 'button button--primary button--inline')}</section>
    <div id="transfers-results">${transferTable(r)}</div><p class="page-note">Transfers reserve individual bicycles and destination docks. Staff confirm pickup and delivery on their own screens; both update the fleet, stations, dashboard and reports.</p>`;
  }
  App.defineView('transfers', { area: 'admin', title: 'Transfers', description: 'Move bicycles where they are needed and coordinate your team.', load: ctx => api.listTransfers(ctx.filters.transfers), render: transfersRender });
  App.defineTable('transfers', { target: '#transfers-results', load: f => api.listTransfers(f.transfers), render: transferTable });

  /* ---- create transfer (explicit bicycle selection) ---- */
  const availabilityText = (o, selected) => `${plural(o.ready.length, 'unassigned bicycle')} at origin · ${plural(o.receiving, 'unreserved dock')} at destination` + (selected > o.receiving ? ` — you selected ${selected}, but only ${o.receiving} can be received.` : '');
  function pickerHtml(o, selected) {
    return `<legend>Select bicycles <span id="transfer-count" aria-live="polite">${selected.size} selected</span></legend><div class="bike-picker__tools">${button('Select up to capacity', 'picker-fill')}${button('Clear selection', 'picker-none')}</div>${o.ready.length ? `<div class="bike-picker__grid">${o.ready.map(b => `<label class="bike-chip"><input type="checkbox" name="bikeIds" value="${esc(b.id)}" ${selected.has(b.id) ? 'checked' : ''}><span>${esc(b.id)}</span><small>Serviced ${shortDate(b.lastService)}</small></label>`).join('')}</div>` : '<p class="form-hint">No unassigned bicycles are available at this station.</p>'}`;
  }
  async function transferForm({ from, to, count } = {}) {
    const names = stationNames();
    from = names.includes(from) ? from : names[0];
    to = names.includes(to) && to !== from ? to : names.find(n => n !== from);
    const o = await api.transferOptions(from, to);
    const n = Math.min(Number(count) || 0, o.ready.length, o.receiving);
    const selected = new Set(o.ready.slice(0, n).map(b => b.id));
    UI.openModal({
      title: 'Create a transfer', name: 'transfer', wide: true, description: 'Choose the bicycles to move. Selected bicycles and destination docks are reserved.',
      content: `<form data-form="transfer" data-receiving="${o.receiving}" class="form-grid">${field('From station', formSelect('from', names, from))}${field('To station', formSelect('to', names, to))}<p id="transfer-availability" class="form-hint full-width" aria-live="polite">${esc(availabilityText(o, selected.size))}</p><fieldset class="bike-picker full-width" id="transfer-picker">${pickerHtml(o, selected)}</fieldset>${field('Assign staff', formSelect('staff', [['Unassigned', 'Unassigned (assign later)'], ...o.staff.map(s => [s.name, `${s.name} · ${s.active} active`])], 'Unassigned'))}<label class="form-field full-width"><span>Transfer notes (optional)</span><textarea name="note" rows="2" maxlength="500" placeholder="Instructions for the transfer staff"></textarea></label>${formFooter('Create transfer')}</form>`
    });
  }
  function pickerSync(form) {
    const boxes = [...form.querySelectorAll('input[name="bikeIds"]')];
    const count = boxes.filter(b => b.checked).length;
    form.querySelector('#transfer-count').textContent = count + ' selected';
    const hint = form.querySelector('#transfer-availability');
    const total = boxes.length, receiving = Number(form.dataset.receiving);
    hint.textContent = availabilityText({ ready: { length: total }, receiving }, count);
  }

  /* ---- manage a transfer ---- */
  function progressSteps(t) {
    const done = i => t.status === 'Completed' || (t.status === 'In transit' && i < 2) || (t.status === 'Awaiting pickup' && i === 0);
    return `<ol class="transfer-progress" aria-label="Transfer progress">${['Assigned', 'In transit', 'Completed'].map((s, i) => `<li class="${done(i) ? 'done' : ''}">${s}</li>`).join('')}</ol>`;
  }
  const timeline = events => `<h3 class="modal-subhead">Timeline</h3><ol class="timeline">${events.slice().reverse().map(e => `<li><time>${dateTime(e.at)}</time><span>${esc(e.text)}</span></li>`).join('')}</ol>`;
  async function transferDetails(id, { refresh = false } = {}) {
    const d = await api.getTransfer(id);
    const t = d.transfer, a = d.actions;
    let controls = '';
    if (a.includes('assign')) controls += `<form data-form="assign" data-id="${esc(t.id)}" class="assign-form">${field('Assigned staff', formSelect('staff', d.staffOptions.map(s => [s.name, `${s.name} · ${s.active} active`]), App.meta.staff.includes(t.staff) ? t.staff : App.meta.staff[0]))}<button class="secondary-button" type="submit">Save assignment</button><p class="form-error" role="alert" tabindex="-1" hidden></p></form>`;
    if (a.includes('start')) controls += button('Confirm pickup', 'transfer-start', `data-id="${esc(t.id)}"`, 'button button--primary');
    if (a.includes('complete')) controls += button('Confirm delivery', 'transfer-complete', `data-id="${esc(t.id)}"`, 'button button--primary');
    if (a.includes('resolve-issue')) controls += button('Mark problem resolved', 'transfer-resolve-issue', `data-id="${esc(t.id)}"`);
    if (a.includes('cancel')) controls += button('Cancel transfer', 'transfer-cancel', `data-id="${esc(t.id)}"`, 'secondary-button danger-button');
    const options = {
      title: t.id, name: 'transfer', wide: true, description: 'Assignment details and transfer progress.',
      content: progressSteps(t) + (t.issue ? `<p class="issue-banner" role="status"><strong>Problem reported by ${esc(t.issue.by)}</strong>${esc(t.issue.text)}</p>` : '') +
        details([['From', t.from], ['To', t.to], ['Staff', t.staff], ['Status', t.status], ['Created', date(t.date)], ['Notes', t.note || 'No additional notes']]) +
        `<h3 class="modal-subhead">Bicycles (${d.bikes.length})</h3><ul class="mini-list">${d.bikes.map(b => `<li><span><strong>${esc(b.id)}</strong> · ${esc(b.station)}</span>${status(b.status)}</li>`).join('')}</ul>` +
        timeline(t.events) + `<div class="transfer-actions">${controls}</div><p class="form-error" id="transfer-action-error" role="alert" tabindex="-1" hidden></p>`
    };
    if (refresh) UI.refreshModal(options); else UI.openModal(options);
  }
  const afterTransferAction = async (id, message) => { toast(message); await Promise.all([transferDetails(id, { refresh: true }), App.refresh()]); };

  App.defineActions({
    'create-transfer': el => transferForm({ from: el.dataset.from, to: el.dataset.to, count: el.dataset.count }),
    'picker-fill': el => { const form = el.closest('form'); const cap = Number(form.dataset.receiving); form.querySelectorAll('input[name="bikeIds"]').forEach((b, i) => { b.checked = i < cap; }); pickerSync(form); },
    'picker-none': el => { const form = el.closest('form'); form.querySelectorAll('input[name="bikeIds"]').forEach(b => { b.checked = false; }); pickerSync(form); },
    'view-transfer': el => transferDetails(el.dataset.id),
    'transfer-start': async el => { await api.startTransfer(el.dataset.id); await afterTransferAction(el.dataset.id, el.dataset.id + ' updated.'); },
    'transfer-complete': async el => { await api.completeTransfer(el.dataset.id); await afterTransferAction(el.dataset.id, el.dataset.id + ' updated.'); },
    'transfer-resolve-issue': async el => { await api.resolveTransferIssue(el.dataset.id); await afterTransferAction(el.dataset.id, 'Problem marked resolved.'); },
    'transfer-cancel': el => UI.confirmation({ title: 'Cancel ' + el.dataset.id + '?', description: 'Release the assigned bicycles and reserved destination docks.', action: 'confirm-cancel-transfer', id: el.dataset.id }),
    'confirm-cancel-transfer': async el => { await api.cancelTransfer(el.dataset.id); await App.changed('Transfer cancelled and reservations released.'); }
  });
  App.defineForms({
    transfer: async (form, data) => {
      const from = data.get('from'), to = data.get('to'), bikeIds = data.getAll('bikeIds');
      if (from === to) throw new Error('Choose two different campus stations.');
      if (!bikeIds.length) throw new Error('Select at least one bicycle.');
      const res = await api.createTransfer({ from, to, bikeIds, staff: data.get('staff'), note: data.get('note') });
      App.clearFilters('transfers'); App.filters.transfers.search = res.transfer.id;
      UI.closeModal(); App.navigate('transfers');
      toast(res.transfer.id + ' created. Bicycles and destination docks reserved.');
    },
    'transfer:change': async (form, event) => {
      const t = event.target;
      try {
        if (t.name === 'bikeIds') { pickerSync(form); return; }
        if (t.name !== 'from' && t.name !== 'to') return;
        const o = await api.transferOptions(form.elements.from.value, form.elements.to.value);
        const keep = new Set([...form.querySelectorAll('input[name="bikeIds"]:checked')].map(b => b.value).filter(v => o.ready.some(b => b.id === v)));
        form.dataset.receiving = o.receiving;
        form.querySelector('#transfer-picker').innerHTML = pickerHtml(o, keep);
        form.querySelector('#transfer-availability').textContent = availabilityText(o, keep.size);
      } catch (error) { UI.formError(form, error); }
    },
    assign: async (form, data) => { await api.assignTransfer(form.dataset.id, data.get('staff')); await afterTransferAction(form.dataset.id, 'Staff assignment saved.'); }
  });
})();
