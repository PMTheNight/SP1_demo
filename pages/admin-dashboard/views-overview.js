/* Screen 05 — Admin Dashboard */
(function () {
  'use strict';
  const App = window.SmartBikeApp, UI = window.SmartBikeUI, Charts = window.SmartBikeCharts;
  const { api } = App;
  const { esc, icon, metric, button, select, shortDate, dateTime, plural, bucketLabel } = UI;

  const DIST_LABELS = ['Ready', 'Reserved', 'Maintenance', 'Offline', 'Away'];
  /** Stacked bar rows for the "bicycle distribution" charts (shared with the Stations screen). */
  function distributionRows(stations) {
    return stations.map(s => ({
      label: s.name, sub: `${s.docked} / ${s.capacity} docked`,
      segments: [['Ready', s.distribution.ready], ['Reserved', s.distribution.reserved], ['Maintenance', s.distribution.maintenance], ['Offline', s.distribution.offline], ['Away', s.distribution.away]].map(([label, value]) => ({ label, value }))
    }));
  }
  App.distribution = { rows: distributionRows, labels: DIST_LABELS };

  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });

  function render(d, { alerts }) {
    const c = d.cards;
    const m = d.maintenance;
    const peak = Math.max(0, ...d.rentalSeries.map(b => b.rentals));
    const series = d.rentalSeries.map(b => ({
      label: weekday.format(new Date(b.start + 'T12:00:00Z')),
      value: b.rentals,
      highlight: peak > 0 && b.rentals === peak,
      tip: `${bucketLabel(b)}: ${plural(b.rentals, 'rental')}`
    }));
    const stationAlerts = d.stations.flatMap(s => {
      if (s.health === 'Near capacity') return [{ title: s.name + ' station nearly full', note: `${s.docked} / ${s.capacity} docks occupied`, route: 'stations' }];
      if (s.health === 'Low availability') return [{ title: s.name + ' needs bikes', note: plural(s.ready, 'bike') + ' available', route: 'stations' }];
      return [];
    });
    const alertRows = [...stationAlerts, ...alerts.filter(a => a.route !== 'stations')].slice(0, 2).map(a => `
      <button type="button" class="overview-alert" data-action="alert-route" data-route="${esc(a.route)}" data-filter="${esc(a.filter || '')}" data-field="${esc(a.field || 'status')}">
        <strong>${esc(a.title)}</strong><small>${esc(a.note)}</small>
      </button>`).join('') || '<p>Everything is running smoothly.</p>';
    const availability = d.availability.map(a => ({ label: a.status, value: a.count }));
    const ready = d.availability.find(a => a.status === 'Available').count;
    const suggestion = d.suggestion
      ? `<section class="insight-strip" aria-label="Recommended action"><span class="insight-strip__icon" aria-hidden="true">${icon('transfer')}</span><div><strong>Recommended rebalancing transfer</strong><p>Move ${plural(d.suggestion.count, 'bicycle')} from ${esc(d.suggestion.from)} to ${esc(d.suggestion.to)} to even out availability and return docks.</p></div>${button('Plan transfer', 'create-transfer', `data-from="${esc(d.suggestion.from)}" data-to="${esc(d.suggestion.to)}" data-count="${d.suggestion.count}"`, 'text-button')}</section>` : '';
    return `<div class="overview-frame">
      <section class="summary-grid overview-metrics" aria-label="Operational summary">
        ${metric('Available bikes', c.ready, `Across ${plural(d.stations.length, 'station')}`, 'bike')}
        ${metric('Active rides', c.active, `${plural(c.overdue, 'overdue return')}`, 'clock')}
        ${metric('Needs attention', c.attention, `${c.attention - m.offline} in maintenance · ${m.offline} offline`, 'alert', 'metric-card--attention')}
      </section>
      <div class="overview-middle">
        <section class="panel overview-rentals" aria-labelledby="overview-rentals-title">
          <div class="panel__heading">
            <h2 id="overview-rentals-title">Rental activity</h2>
            ${select('overview-range', 'Activity period', [['week', 'Last 7 days'], ['fortnight', 'Last 14 days']], d.range, 'overview')}
          </div>
          ${Charts.bars({ items: series, showValues: false, ariaLabel: 'Rental starts by day. Use Tab to inspect each day.' })}
        </section>
        <aside class="action-center overview-actions" aria-labelledby="overview-actions-title">
          <h2 id="overview-actions-title">Action center</h2>
          <div class="overview-alerts">${alertRows}</div>
          <a class="button" href="#transfers">Manage transfers</a>
        </aside>
      </div>
      <section class="panel overview-stations" aria-labelledby="overview-stations-title">
        <div class="panel__heading">
          <h2 id="overview-stations-title">Station overview</h2>
          <a class="text-button" href="#stations" aria-label="View all stations">View all</a>
        </div>
        <table class="overview-table data-table">
          <thead><tr><th scope="col">Station</th><th scope="col">Bikes</th><th scope="col">Free docks</th><th scope="col">Status</th></tr></thead>
          <tbody>${d.stations.map(s => `
            <tr>
              <th scope="row">${button(esc(s.name), 'station-detail', `data-id="${esc(s.name)}"`, 'overview-station-link')}</th>
              <td>${s.docked}</td><td>${s.free}</td><td>${esc(s.health)}</td>
            </tr>`).join('')}</tbody>
        </table>
      </section>
    </div>
    <details class="overview-more">
      <summary>More dashboard tools</summary>
      <div class="overview-tools">
        ${button('View all alerts', 'alerts')}
        <a class="secondary-button" href="#staff-transfers">My transfers</a>
        <p class="result-summary">${plural(c.openTransfers, 'open transfer')} · ${d.transfers.inTransit} in transit · ${d.transfers.unassigned} unassigned</p>
      </div>
    <div class="dashboard-grid dashboard-grid--secondary"><section class="panel activity-panel"><div class="panel__heading"><div><p class="panel__eyebrow">Fleet status</p><h2>Bicycle availability</h2></div><span class="result-summary">${c.fleet} bicycles · ${ready} available</span></div><div class="chart-split">${Charts.donut({ segments: availability, centerValue: c.fleet, centerLabel: 'bicycles', ariaLabel: 'Bicycles by status' })}${Charts.legend(availability, c.fleet)}</div></section>
    <section class="panel activity-panel"><div class="panel__heading"><div><p class="panel__eyebrow">Service</p><h2>Maintenance</h2></div>${button('Open queue', 'alert-route', 'data-route="bike-fleet" data-filter="attention" data-field="status"', 'text-button')}</div><dl class="stat-grid"><div><dt>Open tickets</dt><dd>${m.open}</dd></div><div><dt>In progress</dt><dd>${m.inProgress}</dd></div><div><dt>Offline</dt><dd>${m.offline}</dd></div><div><dt>High severity</dt><dd>${m.highSeverity}</dd></div><div><dt>Avg. days open</dt><dd>${m.averageOpenDays}</dd></div><div><dt>Resolved (30 days)</dt><dd>${m.resolvedLast30}</dd></div></dl></section></div>
    ${suggestion}
    <section class="panel activity-log"><div class="panel__heading"><h2>Recent activity</h2><span class="panel__eyebrow">This browser</span></div><ul>${d.activity.slice(0, 6).map(a => `<li><span>${esc(a.text)}</span><time datetime="${esc(a.at || a.date)}">${a.at ? dateTime(a.at) : shortDate(a.date)}</time></li>`).join('')}</ul></section>
    </details>`;
  }

  App.defineView('overview', {
    area: 'admin', title: 'Campus at a glance', crumb: 'Overview', description: 'Monitor rides, balance stations and keep campus moving.',
    load: ctx => api.dashboard({ range: ctx.filters.overview.range }),
    render,
    onFilter(group, key, el) {
      if (group !== 'overview') return false;
      App.filters.overview[key] = el.value;
      App.refresh().then(() => { const next = document.getElementById('overview-range'); if (next) next.focus(); });
      return true;
    }
  });
})();
