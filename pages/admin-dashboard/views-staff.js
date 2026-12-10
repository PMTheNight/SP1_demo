/* Screens 06 — Staff Transfer (assigned tasks, history) and 07 — Staff Transfer (task details, confirmation) */
(function () {
  'use strict';
  const App = window.SmartBikeApp, UI = window.SmartBikeUI;
  const { api } = App;
  const { $, esc, icon, metric, status, button, details, formFooter, field, date, dateTime, plural, shortDate } = UI;

  /** The staff member whose tasks are shown. A real session supplies this (the backend ignores the parameter). */
  const who = () => (App.session.role === 'staff' ? App.session.staff : App.filters.staff.preview);
  const nextStepLabel = t => (t.nextStep === 'collect' ? 'Next: collect the bicycles' : t.nextStep === 'deliver' ? 'Next: deliver the bicycles' : '');

  function previewBar() {
    if (App.session.role !== 'admin') return '';
    return `<div class="preview-bar"><span>Admin preview of the staff workspace.</span><label class="select-field"><span class="visually-hidden">Preview as staff member</span><select id="staff-preview" data-filter="staff">${App.meta.staff.map(s => UI.option(s, 'View as ' + s, who())).join('')}</select></label></div>`;
  }

  /* ============================================================ 06 — Assigned tasks */
  function taskCard(t) {
    return `<article class="task-card task-card--${esc(t.status.toLowerCase().replaceAll(' ', '-'))}"><div class="task-card__head"><div><p class="panel__eyebrow">${esc(t.id)} · ${plural(t.bikeCount, 'bicycle')}</p><h2>${esc(t.from)} <span aria-label="to">→</span> ${esc(t.to)}</h2></div>${status(t.status)}</div>${t.note ? `<p class="task-card__note">${esc(t.note)}</p>` : ''}${t.issue ? `<p class="row-subtext issue-flag">${icon('flag')}Problem reported — admin notified</p>` : ''}<div class="task-card__footer"><span>${esc(nextStepLabel(t))}</span><a class="button button--primary button--inline" href="#staff-transfer/${encodeURIComponent(t.id)}" aria-label="Open task ${esc(t.id)}">Open task</a></div></article>`;
  }
  function historyTable(list) {
    if (!list.length) return UI.emptyState({ title: 'No completed tasks yet', text: 'Finished and cancelled transfers appear here.' });
    return `<section class="panel data-panel"><div class="panel__heading"><div><p class="panel__eyebrow">Completed task history</p><h2>Past transfers</h2></div><span class="result-summary" role="status">${plural(list.length, 'task')}</span></div><div class="table-scroll" role="region" aria-label="Past transfers" tabindex="0"><table class="data-table"><caption class="visually-hidden">Past transfers</caption><thead><tr><th scope="col">Task</th><th scope="col">Route</th><th scope="col">Bicycles</th><th scope="col">Status</th><th scope="col">Closed</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead><tbody>${list.map(t => `<tr><th scope="row">${esc(t.id)}</th><td>${esc(t.from)}<span class="row-subtext">To ${esc(t.to)}</span></td><td>${t.bikeCount}</td><td>${status(t.status)}</td><td>${t.completedAt ? dateTime(t.completedAt) : shortDate(t.date)}</td><td><a class="row-action" href="#staff-transfer/${encodeURIComponent(t.id)}">View task</a></td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function tasksRender(d, { filters }) {
    const s = d.summary, tab = filters.staff.tab;
    const tabs = [['active', `Active tasks (${d.active.length})`], ['history', `History (${d.history.length})`]];
    const body = tab === 'history' ? historyTable(d.history)
      : d.active.length ? `<div class="task-grid">${d.active.map(taskCard).join('')}</div>` : UI.emptyState({ title: 'No tasks assigned', text: 'When an admin assigns you a transfer it will appear here.' });
    return `${previewBar()}<section class="summary-grid summary-grid--four">${metric('Assigned to ' + esc(d.staff), s.assigned, 'Open transfer tasks', 'transfer')}${metric('Awaiting collection', s.awaitingPickup, 'Ready to collect', 'clock', s.awaitingPickup ? 'metric-card--attention' : '')}${metric('In transit', s.inTransit, 'Collected, not yet delivered', 'bike')}${metric('Completed', s.completed, `${s.cancelled} cancelled`, 'check')}</section>
    <div class="tabs" role="tablist" aria-label="Task lists">${tabs.map(([k, label]) => `<button type="button" role="tab" id="tab-${k}" class="tab" aria-selected="${tab === k}" aria-controls="task-panel" tabindex="${tab === k ? 0 : -1}" data-action="staff-tab" data-tab="${k}">${label}</button>`).join('')}</div><div id="task-panel" role="tabpanel" aria-labelledby="tab-${tab}">${body}</div>`;
  }
  App.defineView('staff-transfers', { area: 'staff', title: 'My transfer tasks', crumb: 'Transfer tasks', description: 'Collect bicycles at one station and deliver them to another.', load: () => api.staffTasks(who()), render: tasksRender,
    onFilter(group, key, el) { if (group !== 'staff') return false; App.filters.staff[key] = el.value; App.refresh().then(() => { const s = document.getElementById('staff-preview'); if (s) s.focus(); }); return true; } });

  /* ============================================================ 07 — Task detail */
  function stepper(t) {
    const idx = t.status === 'Completed' ? 3 : t.status === 'In transit' ? 2 : t.status === 'Awaiting pickup' ? 1 : 0;
    return `<ol class="transfer-progress" aria-label="Task progress">${['Assigned', 'Collected', 'Delivered'].map((s, i) => `<li class="${i < idx ? 'done' : ''}"${i === idx ? ' aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`;
  }
  function stationCard(label, s) {
    return `<div class="route-card"><p class="panel__eyebrow">${label}</p><h2>${esc(s.name)}</h2><p>${plural(s.docked, 'bicycle')} docked · ${plural(s.free, 'free dock')}${label === 'Deliver to' ? ` · ${s.receiving} unreserved` : ''}</p>${s.status === 'Closed' ? status('Closed') : ''}</div>`;
  }
  function checklist(d, step) {
    const t = d.transfer;
    const collect = step === 'collect';
    const verb = collect ? `collected from ${esc(t.from)}` : `docked at ${esc(t.to)}`;
    return `<form data-form="staff-${step}" data-id="${esc(t.id)}" class="panel task-form"><p class="panel__eyebrow">Step ${collect ? 1 : 2} of 2</p><h2>${collect ? 'Collect bicycles at ' + esc(t.from) : 'Deliver bicycles to ' + esc(t.to)}</h2><p class="form-hint">Tick each bicycle once it has been ${verb}. <span id="check-count" aria-live="polite">0 of ${d.bikes.length} confirmed</span></p><fieldset class="bike-picker"><legend class="visually-hidden">Bicycles to confirm</legend><div class="bike-picker__grid">${d.bikes.map(b => `<label class="bike-chip"><input type="checkbox" name="bikeIds" value="${esc(b.id)}"><span>${esc(b.id)}</span><small>${esc(b.status)}</small></label>`).join('')}</div></fieldset><label class="form-field"><span>Note for the admin team (optional)</span><textarea name="note" rows="2" maxlength="300" placeholder="Anything the admin should know"></textarea></label><p class="form-error" role="alert" tabindex="-1" hidden></p><div class="form-actions">${button(icon('flag') + 'Report a problem', 'staff-report', `data-id="${esc(t.id)}"`)}<button type="submit" class="button button--primary" disabled>${collect ? 'Confirm collection' : 'Confirm delivery'}</button></div></form>`;
  }
  function detailRender(d) {
    if (d.notFound) return UI.emptyState({ title: 'Task not found', text: 'This transfer does not exist or was removed.', action: '<a class="button button--primary button--inline" href="#staff-transfers">Back to my tasks</a>' });
    const t = d.transfer, step = d.step;
    const locked = step === 'locked';
    const banner = locked ? `<p class="issue-banner issue-banner--info" role="status"><strong>Read-only</strong>This task is assigned to ${esc(d.assignedTo)}. Only the assigned staff member can confirm collection or delivery.</p>` : '';
    const cancelled = t.status === 'Cancelled' ? '<p class="issue-banner issue-banner--info" role="status"><strong>This task was cancelled</strong>No action is needed.</p>' : '';
    const issue = t.issue && !['Completed', 'Cancelled'].includes(t.status) ? `<p class="issue-banner" role="status"><strong>Problem reported by ${esc(t.issue.by)}</strong>${esc(t.issue.text)} The admin team has been notified.</p>` : '';
    const done = step === 'done' ? `<section class="panel task-form"><p class="panel__eyebrow">Task complete</p><h2>${t.status === 'Completed' ? 'Delivered to ' + esc(t.to) : 'No further action'}</h2><p>${t.status === 'Completed' ? `${plural(t.bikeCount, 'bicycle')} delivered on ${dateTime(t.completedAt)}.` : ''}</p></section>` : '';
    const readonlyBikes = locked || step === 'done' ? `<section class="panel task-form"><p class="panel__eyebrow">Bicycles</p><ul class="mini-list">${d.bikes.map(b => `<li><span><strong>${esc(b.id)}</strong> · ${esc(b.station)}</span>${status(b.status)}</li>`).join('')}</ul></section>` : '';
    return `${banner}${cancelled}${issue}${stepper(t)}<div class="route-grid">${stationCard('Collect from', d.origin)}<span class="route-arrow" aria-hidden="true">${icon('transfer')}</span>${stationCard('Deliver to', d.destination)}</div>
    ${details([['Task', t.id], ['Status', t.status], ['Bicycles', plural(t.bikeCount, 'bicycle')], ['Created', date(t.date)], ['Instructions', t.note || 'No additional instructions']])}
    ${step === 'collect' || step === 'deliver' ? checklist(d, step) : readonlyBikes}${done}
    <section class="panel task-form"><p class="panel__eyebrow">Progress</p><h2>Timeline</h2><ol class="timeline">${d.events.slice().reverse().map(e => `<li><time>${dateTime(e.at)}</time><span>${esc(e.text)}</span></li>`).join('')}</ol></section>`;
  }
  App.defineView('staff-transfer', {
    area: 'staff', needsParam: true, fallback: 'staff-transfers', title: p => 'Task ' + p, crumb: 'Task details', description: 'Confirm each bicycle when you collect it and again when you deliver it.',
    back: { route: 'staff-transfers', label: 'All my tasks' },
    load: async ctx => { try { return await api.staffTask(ctx.param, who()); } catch (error) { if (error.status === 404) return { notFound: true }; throw error; } },
    render: detailRender
  });

  App.defineActions({
    'staff-tab': async el => { App.filters.staff.tab = el.dataset.tab; await App.refresh(); const tab = document.getElementById('tab-' + el.dataset.tab); if (tab) tab.focus(); },
    'staff-report': el => UI.openModal({ title: 'Report a problem', name: 'flag', eyebrow: 'AU SmartBike staff', description: 'Describe what is wrong. The admin team sees this on their dashboard and transfer list.', content: `<form data-form="staff-issue" data-id="${esc(el.dataset.id)}" class="form-grid"><label class="form-field full-width"><span>What happened?</span><textarea name="text" rows="3" required minlength="5" maxlength="300" placeholder="For example: AU-020 is not in its dock"></textarea></label>${formFooter('Send report')}</form>` })
  });
  const submitStep = (kind, message) => async (form, data) => {
    const body = { staff: who(), bikeIds: data.getAll('bikeIds'), note: data.get('note') };
    if (kind === 'collect') await api.staffCollect(form.dataset.id, body); else await api.staffDeliver(form.dataset.id, body);
    await App.changed(message);
  };
  const gate = (form) => {
    const boxes = [...form.querySelectorAll('input[name="bikeIds"]')];
    const n = boxes.filter(b => b.checked).length;
    form.querySelector('#check-count').textContent = `${n} of ${boxes.length} confirmed`;
    form.querySelector('[type="submit"]').disabled = n !== boxes.length;
  };
  App.defineForms({
    'staff-collect': submitStep('collect', 'Collection confirmed. The bicycles are now in transit.'),
    'staff-deliver': submitStep('deliver', 'Delivery confirmed. Station availability has been updated.'),
    'staff-collect:change': form => gate(form),
    'staff-deliver:change': form => gate(form),
    'staff-issue': async (form, data) => { await api.staffReportIssue(form.dataset.id, { staff: who(), text: data.get('text') }); await App.changed('Problem reported. The admin team has been notified.'); }
  });
})();
