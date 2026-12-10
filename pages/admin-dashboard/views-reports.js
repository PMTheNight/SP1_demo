/* Screen 15 — Admin Reports */
(function () {
  'use strict';
  const App = window.SmartBikeApp, UI = window.SmartBikeUI, Charts = window.SmartBikeCharts;
  const { api } = App;
  const { $, esc, icon, metric, status, button, select, money, date, shortDate, duration, plural, bucketLabel } = UI;

  const METRICS = {
    rentals: { label: 'Rentals', fmt: v => plural(v, 'rental') },
    revenue: { label: 'Demo revenue', fmt: money },
    minutes: { label: 'Ride minutes', fmt: duration }
  };
  const signed = n => (n > 0 ? '+' + n : String(n));
  let lastData = null;
  let reloadToken = 0;

  function validRange(f) {
    return Boolean(f.from && f.to && f.from <= f.to && f.to <= App.meta.asOf && (new Date(f.to) - new Date(f.from)) / 86400000 < 366);
  }
  const RANGE_ERROR = 'Choose a start date before the end date, within 366 days, and no later than the sample date.';
  const exportButton = kind => button(icon('download') + 'Export CSV', 'export-report-section', `data-kind="${kind}"`, 'secondary-button button--small');

  /* ------------------------------------------------------------- csv builders */
  function stationRows(d) { return [['Station', 'Departures', 'Arrivals', 'Net flow', 'Completed', 'Average minutes', 'Peak hour', 'Bicycles transferred in', 'Bicycles transferred out', 'Demo revenue THB'], ...d.usage.map(u => [u.name, u.departures, u.arrivals, u.net, u.completed, u.averageMinutes, u.peakHour, u.transferIn, u.transferOut, u.revenue])]; }
  function bikeRows(d) { return [['Bicycle', 'Rides', 'Ride minutes', 'Average minutes', 'Current station', 'Current status'], ...d.utilization.top.map(b => [b.bike, b.rides, b.minutes, Math.round(b.minutes / b.rides), b.station, b.status])]; }
  function transferRows(d) { return [['Transfer', 'Date', 'From', 'To', 'Bicycles', 'Staff', 'Status'], ...d.transfers.list.map(t => [t.id, t.date, t.from, t.to, t.bikes, t.staff, t.status])]; }
  const csv = {
    routes(d) { return [['Route (departure to return station)', 'Rentals'], ...d.headline.routes.map(x => [x.name, x.count])]; },
    full(d) {
      const r = d.rentals, u = d.utilization, t = d.transfers;
      return [['AU SmartBike — sample report'], ['From', d.from, 'To', d.to], ['Origin station', d.station === 'all' ? 'Both stations' : d.station], ['Rental starts', r.total], ['Completed rentals', r.completed], ['Demo revenue THB', r.revenue], ['Average completed minutes', r.average],
        ['Completed rides', d.headline.rides], ['Estimated CO2 saved kg', d.headline.co2Kg], ['Fleet availability percent', d.headline.summary.availabilityPercent], ['Open maintenance cases', d.headline.summary.openMaintenance], ['Busiest station', d.headline.summary.busiestStation],
        ['Bicycles used', u.bikesUsed, 'of', u.fleetSize], ['Transfers', t.total, 'Bicycles moved', t.bikesMoved], [], ['Station usage'], ...stationRows(d), [], ['Most-used bicycles'], ...bikeRows(d), [], ['Transfers'], ...transferRows(d), [], ['Rentals'], ...App.csv.rentals(r.records)];
    },
    rentals: d => App.csv.rentals(d.rentals.records), stations: stationRows, utilization: bikeRows, transfers: transferRows
  };

  /* ---------------------------------------------------------------- sections */
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
  const baht = new Intl.NumberFormat('en-TH', {
    style: 'currency', currency: 'THB', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
  });
  const reportDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });

  function activitySection(d, f) {
    const m = METRICS[f.metric];
    const peak = Math.max(0, ...d.series.map(b => b[f.metric]));
    const items = d.series.map(b => ({
      label: d.days <= 7 ? weekday.format(new Date(b.start + 'T12:00:00Z')) : shortDate(b.start),
      value: b[f.metric],
      highlight: peak > 0 && b[f.metric] === peak,
      tip: `${bucketLabel(b)}: ${m.fmt(b[f.metric])}`
    }));
    const period = d.series.some(b => b.start !== b.end) ? 'period' : 'day';
    const label = f.metric === 'rentals' ? 'Rides' : m.label;
    return `<section class="panel report-activity">
      <div class="panel__heading"><h2>${label} by ${period}</h2></div>
      ${Charts.bars({ items, type: f.chart, showValues: false, ariaLabel: `${m.label} by ${period}. Use Tab to inspect each period.` })}
      ${!d.rentals.total ? '<p class="page-note">No rentals in this period. Change the dates or station.</p>' : ''}
    </section>`;
  }
  function statusSection(d) {
    const r = d.rentals;
    return `<section class="panel activity-panel"><p class="panel__eyebrow">Selected rentals</p><h2>Trip status</h2><div class="status-breakdown">${[['Completed', r.completed], ['Active', r.active], ['Overdue', r.overdue]].map(([s, n]) => `<div><span>${status(s)}<strong>${n}</strong></span><div class="capacity-track"><span style="width:${r.total ? n / r.total * 100 : 0}%"></span></div></div>`).join('')}</div></section>`;
  }
  function hourSection(d) {
    const items = d.byHour.map(h => { const a = String(h.start).padStart(2, '0'), b = String(h.end).padStart(2, '0'); return { label: a + ':00', value: h.rentals, tip: `${a}:00–${b}:00: ${plural(h.rentals, 'rental start')}` }; });
    return `<section class="panel activity-panel"><div class="panel__heading"><div><p class="panel__eyebrow">Demand</p><h2>Rentals by time of day</h2></div></div>${Charts.bars({ items, ariaLabel: 'Rental starts by two-hour window', compact: true })}</section>`;
  }
  function usageSection(d) {
    const rows = [];
    d.usage.forEach(u => { rows.push({ label: u.name + ' · departures', value: u.departures, color: '#4670a0' }, { label: u.name + ' · arrivals', value: u.arrivals, color: '#087e55' }); });
    return `<section class="panel data-panel report-stations"><div class="panel__heading"><div><p class="panel__eyebrow">Demand and usage</p><h2>Station usage</h2></div>${exportButton('stations')}</div>${Charts.meter({ rows, ariaLabel: 'Departures and arrivals by station' })}<div class="table-scroll"><table class="data-table data-table--wide"><caption class="visually-hidden">Station usage</caption><thead><tr><th scope="col">Origin station</th><th scope="col">Departures</th><th scope="col">Arrivals</th><th scope="col">Net flow</th><th scope="col">Completed</th><th scope="col">Avg. duration</th><th scope="col">Peak hour</th><th scope="col">Transferred in / out</th><th scope="col">Sample revenue</th></tr></thead><tbody>${d.usage.map(u => `<tr><th scope="row">${esc(u.name)}</th><td>${u.departures}</td><td>${u.arrivals}</td><td>${signed(u.net)}</td><td>${u.completed}</td><td>${u.averageMinutes} min</td><td>${esc(u.peakHour)}</td><td>${u.transferIn} / ${u.transferOut}</td><td>${money(u.revenue)}</td></tr>`).join('')}</tbody></table></div><p class="page-note">Departures use the selected origin filter; arrivals count completed trips ending at the station.</p></section>`;
  }
  function utilizationSection(d) {
    const u = d.utilization;
    const segs = [{ label: 'Used', value: u.bikesUsed }, { label: 'Idle', value: u.idle }];
    return `<section class="panel data-panel report-stations"><div class="panel__heading"><div><p class="panel__eyebrow">Fleet</p><h2>Bicycle utilization</h2></div>${exportButton('utilization')}</div><div class="util-grid"><div class="chart-split">${Charts.donut({ segments: segs, centerValue: u.usedPercent + '%', centerLabel: 'of fleet used', ariaLabel: 'Bicycles used at least once versus idle' })}${Charts.legend(segs)}</div><div><p class="panel__eyebrow">Most-used bicycles</p>${u.top.length ? Charts.meter({ rows: u.top.map(b => ({ label: b.bike, value: b.rides, display: plural(b.rides, 'ride'), tip: `${b.bike}: ${plural(b.rides, 'ride')}, ${duration(b.minutes)} in total` })), ariaLabel: 'Most-used bicycles by number of rides' }) : '<p class="page-note">No rentals in this period.</p>'}</div></div><dl class="stat-grid"><div><dt>Fleet size</dt><dd>${u.fleetSize}</dd></div><div><dt>Bicycles used</dt><dd>${u.bikesUsed}</dd></div><div><dt>Idle bicycles</dt><dd>${u.idle}</dd></div><div><dt>Rides per bicycle</dt><dd>${u.ridesPerBike}</dd></div></dl>${u.top.length ? `<div class="table-scroll"><table class="data-table"><caption class="visually-hidden">Most-used bicycles</caption><thead><tr><th scope="col">Bicycle</th><th scope="col">Rides</th><th scope="col">Ride time</th><th scope="col">Current station</th><th scope="col">Status</th></tr></thead><tbody>${u.top.map(b => `<tr><th scope="row">${esc(b.bike)}</th><td>${b.rides}</td><td>${duration(b.minutes)}</td><td>${esc(b.station)}</td><td>${status(b.status)}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
  }
  function transferSection(d) {
    const t = d.transfers;
    const segs = t.statusMix.map(s => ({ label: s.status, value: s.count }));
    return `<section class="panel data-panel report-stations"><div class="panel__heading"><div><p class="panel__eyebrow">Staff coordination</p><h2>Transfer statistics</h2></div>${exportButton('transfers')}</div>${t.total ? `<div class="util-grid"><div class="chart-split">${Charts.donut({ segments: segs, centerValue: t.total, centerLabel: 'transfers', ariaLabel: 'Transfers by status' })}${Charts.legend(segs, t.total)}</div><div class="table-scroll table-scroll--flush"><table class="data-table"><caption class="visually-hidden">Transfers by staff member</caption><thead><tr><th scope="col">Staff</th><th scope="col">Transfers</th><th scope="col">Completed</th><th scope="col">Open</th><th scope="col">Bicycles moved</th></tr></thead><tbody>${t.byStaff.map(s => `<tr><th scope="row">${esc(s.staff)}</th><td>${s.total}</td><td>${s.completed}</td><td>${s.open}</td><td>${s.bikes}</td></tr>`).join('')}</tbody></table></div></div>
      <dl class="stat-grid"><div><dt>Completed</dt><dd>${t.completed}</dd></div><div><dt>Cancelled</dt><dd>${t.cancelled}</dd></div><div><dt>Still open</dt><dd>${t.open}</dd></div><div><dt>Completion rate</dt><dd>${t.completionRate}%</dd></div></dl>
      <div class="table-scroll"><table class="data-table data-table--transfers"><caption class="visually-hidden">Transfers in the period</caption><thead><tr><th scope="col">Transfer</th><th scope="col">From / to</th><th scope="col">Bicycles</th><th scope="col">Staff</th><th scope="col">Status</th></tr></thead><tbody>${t.list.map(x => `<tr><th scope="row">${esc(x.id)}<span class="row-subtext">${shortDate(x.date)}</span></th><td>${esc(x.from)}<span class="row-subtext">To ${esc(x.to)}</span></td><td>${x.bikes}</td><td>${esc(x.staff)}</td><td>${status(x.status)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="page-note">No transfers were created in this period.</p>'}</section>`;
  }

  function headline(d) {
    if (!d) return '';
    const h = d.headline;
    const unit = d.days === 7 ? 'previous week' : d.days === 1 ? 'previous day' : `previous ${d.days} days`;
    const vs = pct => pct === null ? 'No earlier period to compare' : `${signed(pct)}% vs ${unit}`;
    return `<section class="summary-grid summary-grid--four admin-metrics" aria-label="Headline figures">
      ${metric('Completed rides', h.rides.toLocaleString('en'), vs(h.change && h.change.rides), 'check')}
      ${metric('Rental revenue', baht.format(h.revenue), vs(h.change && h.change.revenue), 'chart')}
      ${metric('Average ride', h.averageMinutes + ' min', 'Across completed rentals', 'clock')}
      ${metric('Est. CO<sub>2</sub> saved', h.co2Kg + ' kg', 'Estimated environmental impact', 'bike')}
    </section>`;
  }

  function results(d) {
    const f = App.filters.reports;
    if (!d) return '<section class="panel empty-state"><h2>Choose a valid date range</h2><p>Reports support up to 366 days, ending on or before the sample date.</p></section>';
    const r = d.rentals, u = d.utilization, t = d.transfers, h = d.headline, sm = h.summary;
    const routes = `<section class="panel routes-panel">
      <div class="panel__heading"><h2>Popular campus routes</h2></div>
      ${h.routes.length ? Charts.meter({ ariaLabel: 'Most popular routes by rentals', max: h.maxRoute, rows: h.routes.map(x => ({ label: x.name, value: x.count, tip: `${x.name}: ${plural(x.count, 'rental')}` })) }) : '<p class="chart-empty">No rentals in this period.</p>'}
    </section>`;
    const summary = `<section class="panel operational-summary" aria-labelledby="ops-title">
      <div class="panel__heading"><h2 id="ops-title">Operational summary</h2></div>
      <dl class="ops-grid">
        <div><dt>Fleet availability</dt><dd class="ops-good">${sm.availabilityPercent}%</dd></div>
        <div><dt>Transfers completed</dt><dd>${sm.transfersCompleted}</dd></div>
        <div><dt>Maintenance cases</dt><dd>${sm.openMaintenance} open</dd></div>
        <div><dt>Busiest station</dt><dd>${esc(sm.busiestStation)}</dd></div>
      </dl>
      <p class="page-note">Demonstration data · CO<sub>2</sub> savings are estimates.</p>
    </section>`;
    return `<div class="report-main-grid">${activitySection(d, f)}${routes}</div>
    ${summary}
    <p class="admin-stations-footer">${esc(App.meta.stations.join(' · '))}</p>
    <div class="report-details">
    ${exportButton('rentals')}
    <section class="summary-grid summary-grid--four stack-gap">${metric('Rental starts', r.total, `${r.total ? Math.round(r.completed / r.total * 100) : 0}% completed`, 'bike')}${metric('Fleet utilization', u.usedPercent + '%', `${u.bikesUsed} of ${u.fleetSize} bicycles rented at least once`, 'bike')}${metric('Rides per bicycle', u.ridesPerBike, `${u.ridesPerDay} rides per day`, 'chart')}${metric('Transfers', t.total, `${t.completionRate}% of closed transfers completed (${t.bikesMoved} bicycles moved)`, 'transfer')}</section>
    <div class="reports-grid reports-grid--three">${hourSection(d)}${statusSection(d)}<section class="panel activity-panel"><div class="panel__heading"><div><p class="panel__eyebrow">Fleet mix today</p><h2>Bicycle status</h2></div></div><div class="chart-split">${Charts.donut({ segments: u.statusMix.map(s => ({ label: s.status, value: s.count })), centerValue: u.fleetSize, centerLabel: 'bicycles', ariaLabel: 'Current bicycle status mix' })}${Charts.legend(u.statusMix.map(s => ({ label: s.status, value: s.count })), u.fleetSize)}</div></section></div>
    ${usageSection(d)}${utilizationSection(d)}${transferSection(d)}<p class="page-note">Reports use rental start dates and departure stations. Fares are illustrative; revenue does not represent collected payments.</p></div>`;
  }

  const periods = [['today', 'Sample date'], ['week', 'Weekly'], ['month', 'Last 30 days'], ['custom', 'Custom dates']];

  function selectionText(f) {
    const period = periods.find(([key]) => key === f.range)[1];
    const station = f.station === 'all' ? 'All stations' : f.station;
    const range = !f.from || !f.to ? 'Choose dates' :
      f.from <= f.to ? reportDate.formatRange(new Date(f.from), new Date(f.to)) :
        `${date(f.from)} – ${date(f.to)}`;
    return `${range} / ${station} / ${period}`;
  }

  function toolbar(f) {
    return `<section class="report-toolbar" aria-label="Report filters">
      <details class="report-filters">
        <summary><span class="visually-hidden">Edit report filters. </span><span id="report-selection">${esc(selectionText(f))}</span></summary>
        <div class="toolbar-panel report-filter-fields">
          <div class="filter-set">
            ${select('reports-range', 'Report period', periods, f.range, 'reports')}
            ${select('reports-station', 'Report origin station', [['all', 'All stations'], ...App.meta.stations], f.station, 'reports')}
            <label class="date-field">From<input type="date" id="reports-from" data-filter="reports" value="${esc(f.from)}" max="${esc(App.meta.asOf)}"></label>
            <label class="date-field">To<input type="date" id="reports-to" data-filter="reports" value="${esc(f.to)}" max="${esc(App.meta.asOf)}"></label>
          </div>
          <div class="filter-set">
            ${select('reports-metric', 'Chart metric', Object.entries(METRICS).map(([k, v]) => [k, v.label]), f.metric, 'reports')}
            ${select('reports-chart', 'Chart type', [['bar', 'Bars'], ['line', 'Line']], f.chart, 'reports')}
            ${button('Export routes CSV', 'export-report-section', 'data-kind="routes"')}
            ${button(icon('print') + 'Print report', 'print-report')}
          </div>
        </div>
      </details>
      ${button('Export report', 'export-report', '', 'button button--primary report-export')}
    </section><p class="form-error" id="report-error" role="alert" ${validRange(f) ? 'hidden' : ''}>${RANGE_ERROR}</p>`;
  }

  // Fixed demonstration figures from the supplied Reports mockup.
  const referencePeriod = '10–16 Nov 2026';
  const referenceMetrics = [
    ['Completed rides', '1,284', '+12% vs previous week'],
    ['Rental revenue', '฿14,620', '+8% vs previous week'],
    ['Average ride', '18 min', 'Across completed rentals'],
    ['Est. CO₂ saved', '42.6 kg', 'Estimated environmental impact']
  ];
  const referenceSummary = [
    ['Fleet availability', '94.2%'],
    ['Transfers completed', '48'],
    ['Maintenance cases', '7 open'],
    ['Busiest station', 'CL Building']
  ];
  const referenceDays = [
    ['Mon', 42], ['Tue', 66], ['Wed', 51], ['Thu', 85], ['Fri', 100], ['Sat', 74], ['Sun', 63]
  ];
  const referenceRoutes = [
    ['AU CL Building → AU Mall', 88],
    ['Dormitory → AU CL Building', 77],
    ['Sports Center → Dormitory', 59],
    ['AU Mall → Sports Center', 49]
  ];

  function renderReference() {
    return `<div class="report-reference">
      <section class="summary-grid summary-grid--four admin-metrics" aria-label="Headline figures">
        ${referenceMetrics.map(([label, value, note]) => metric(label, value, note)).join('')}
      </section>
      <div class="report-toolbar">
        <a class="reference-period" href="#reports/project" aria-label="Open the project report and filters">${referencePeriod} / All stations / Weekly</a>
        ${button('Export report', 'export-reference-report', '', 'button button--primary report-export')}
      </div>
      <div class="report-main-grid">
        <section class="panel report-activity" aria-labelledby="reference-rides">
          <div class="panel__heading"><h2 id="reference-rides">Rides by day</h2></div>
          ${Charts.bars({ items: referenceDays.map(([label, value]) => ({
            label, value, highlight: label === 'Fri', tip: `${label}: ${value}% of the chart scale`
          })), max: 100, showValues: false, ariaLabel: 'Illustrative relative ride activity by day' })}
        </section>
        <section class="panel routes-panel" aria-labelledby="reference-routes">
          <div class="panel__heading"><h2 id="reference-routes">Popular campus routes</h2></div>
          ${Charts.meter({ rows: referenceRoutes.map(([label, value]) => ({
            label, value, tip: `${label}: ${value}% of the chart scale`
          })), max: 100, ariaLabel: 'Illustrative route ranking' })}
        </section>
      </div>
      <section class="panel operational-summary" aria-labelledby="reference-summary">
        <div class="panel__heading"><h2 id="reference-summary">Operational summary</h2></div>
        <dl class="ops-grid">${referenceSummary.map(([label, value], i) =>
          `<div><dt>${label}</dt><dd${i === 0 ? ' class="ops-good"' : ''}>${value}</dd></div>`
        ).join('')}</dl>
        <p class="page-note">Demonstration data · CO₂ savings are estimates.</p>
      </section>
      <p class="admin-stations-footer">AU CL Building · Dormitory · Sports Center · AU Mall</p>
    </div>`;
  }

  App.defineView('reports', {
    area: 'admin', title: 'Reports', description: 'Understand campus usage, revenue and operational performance.',
    load: ({ param, filters }) => {
      const f = filters.reports;
      return param === 'project' && validRange(f) ? api.reports({ from: f.from, to: f.to, station: f.station }) : null;
    },
    render(d, { param, filters }) {
      lastData = d;
      if (param !== 'project') return renderReference();
      return `<a class="back-link" href="#reports">${icon('back')}Reports demo</a><div id="report-headline">${headline(d)}</div>${toolbar(filters.reports)}<div id="report-results">${results(d)}</div>`;
    },
    onFilter(group, key, el) {
      if (group !== 'reports') return false;
      const f = App.filters.reports;
      f[key] = el.value;
      if (key === 'metric' || key === 'chart') {
        if (lastData) $('#report-results').innerHTML = results(lastData);
        return true;
      }
      if (key === 'range' && el.value !== 'custom') {
        const asOf = App.meta.asOf;
        f.from = el.value === 'today' ? asOf : UI.dayOffset(asOf, el.value === 'week' ? -6 : -29); f.to = asOf;
        $('#reports-from').value = f.from; $('#reports-to').value = f.to;
      } else if (key === 'from' || key === 'to') { f.range = 'custom'; $('#reports-range').value = 'custom'; }
      reload();
      return true;
    }
  });

  function reload() {
    const f = App.filters.reports;
    const token = ++reloadToken;
    const ok = validRange(f);
    $('#report-error').hidden = ok;
    $('#report-error').textContent = RANGE_ERROR;
    const target = $('#report-results');
    const figures = $('#report-headline');
    $('#report-selection').textContent = selectionText(f);
    if (!ok) { lastData = null; figures.innerHTML = ''; target.innerHTML = results(null); return Promise.resolve(); }
    return App.track(async () => {
      try {
        const d = await api.reports({ from: f.from, to: f.to, station: f.station });
        if (token !== reloadToken || !target.isConnected) return;
        lastData = d; figures.innerHTML = headline(d); target.innerHTML = results(d);
      } catch (error) {
        if (token !== reloadToken || !target.isConnected) return;
        lastData = null; figures.innerHTML = '';
        target.innerHTML = UI.errorState(error).replace('data-action="retry"', 'data-action="retry-report"');
      }
    });
  }

  App.defineActions({
    'export-reference-report': () => UI.downloadCSV('au-smartbike-report-demo-2026-11-10-to-2026-11-16.csv', [
      ['AU SmartBike — demonstration report', referencePeriod],
      ['Metric', 'Value', 'Notes'], ...referenceMetrics, [],
      ['Operational summary', 'Value'], ...referenceSummary, [],
      ['Day', 'Relative chart scale (%)'], ...referenceDays, [],
      ['Campus route', 'Relative chart scale (%)'], ...referenceRoutes
    ]),
    'retry-report': () => reload(),
    'export-report': () => {
      if (!lastData) return UI.toast('Choose a valid report date range first.', 'error');
      UI.downloadCSV(`au-smartbike-report-${lastData.from}-to-${lastData.to}.csv`, csv.full(lastData));
    },
    'export-report-section': el => {
      if (!lastData) return UI.toast('Choose a valid report date range first.', 'error');
      const kind = el.dataset.kind;
      UI.downloadCSV(`au-smartbike-${kind}-${lastData.from}-to-${lastData.to}.csv`, csv[kind](lastData), `${kind[0].toUpperCase() + kind.slice(1)} CSV downloaded for the selected period.`);
    },
    'print-report': () => { if (validRange(App.filters.reports)) window.print(); else UI.toast('Choose a valid report date range first.', 'error'); }
  });
})();
