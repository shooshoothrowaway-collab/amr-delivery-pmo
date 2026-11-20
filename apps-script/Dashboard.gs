/**
 * Dashboard.gs — turns raw milestones + risks into project health.
 *
 * Health is RULE-BASED, not a PM's gut feeling:
 *   RED   = > HEALTH_RULES.redDaysLate working days late, or an open risk ≥ redRiskScore
 *   AMBER = any slippage, or an open risk ≥ amberRiskScore
 *   GREEN = otherwise
 * Run from the menu, from a nightly trigger, or automatically after changes.
 */

function refreshAll(silent) {
  const port = computePortfolio_();
  writeProjectStatus_(port);
  buildDashboard_(port);
  buildTimeline_(port);
  if (!silent) ss_().toast('Dashboard and timeline refreshed.', APP.name, 4);
}

function computePortfolio_() {
  const t = today_();
  const projects = readTable_(SHEETS.PROJECTS);
  const milestones = readTable_(SHEETS.MILESTONES);
  const risks = readTable_(SHEETS.RISKS);

  return projects.map(p => {
    const id = p['Project ID'];
    const ms = milestones.filter(m => m['Project ID'] === id).sort((a, b) => a.Seq - b.Seq);
    const weights = ms.map(m => Math.max(1, countWorkingDays_(m['Planned Start'], m['Planned End'])));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const progress = ms.reduce((s, m, i) => s + weights[i] * (Number(m['% Complete']) || 0), 0) / total;

    let daysLate = 0;
    ms.forEach(m => {
      if (m.Status !== 'Done' && m['Planned End'] instanceof Date && m['Planned End'] < t) {
        daysLate = Math.max(daysLate, countWorkingDays_(addDays_(m['Planned End'], 1), t));
      }
    });

    const openRisks = risks.filter(r => r['Project ID'] === id && r.Status !== 'Closed');
    const maxScore = openRisks.reduce((mx, r) => Math.max(mx, riskScore_(r)), 0);

    const started = p['Start Date'] instanceof Date && p['Start Date'] <= t;
    const allDone = ms.length && ms.every(m => m.Status === 'Done');
    const current = ms.find(m => m.Status !== 'Done');

    let health = 'GREEN';
    if (daysLate > HEALTH_RULES.redDaysLate || maxScore >= HEALTH_RULES.redRiskScore) health = 'RED';
    else if (daysLate > 0 || maxScore >= HEALTH_RULES.amberRiskScore) health = 'AMBER';

    const goLive = p['Planned Go-Live'];
    return {
      p: p,
      milestones: ms,
      progress: progress,
      daysLate: daysLate,
      forecast: goLive instanceof Date ? addWorkingDays_(goLive, daysLate) : '',
      openRisks: openRisks,
      maxScore: maxScore,
      phase: allDone ? 'Completed' : !started ? 'Planned – ' + (current ? current.Phase : '') : (current ? current.Phase : ''),
      health: allDone ? 'DONE' : !started ? 'PLANNED' : health,
    };
  });
}

function riskScore_(r) {
  return (Number(r.Probability) || 0) * (Number(r.Impact) || 0);
}

function riskLevel_(score) {
  if (score >= 15) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

/** Writes computed columns back to Projects (one call per column, keeps links intact). */
function writeProjectStatus_(port) {
  if (!port.length) return;
  const sh = sheet_(SHEETS.PROJECTS);
  writeColumn_(sh, 'Current Phase', port.map(x => x.phase));
  writeColumn_(sh, 'Progress', port.map(x => x.progress));
  writeColumn_(sh, 'Days Late', port.map(x => x.daysLate));
  writeColumn_(sh, 'Forecast Go-Live', port.map(x => x.forecast));
  writeColumn_(sh, 'Open Risks', port.map(x => x.openRisks.length));
  writeColumn_(sh, 'Health', port.map(x => x.health));
}

/* ---------- Dashboard tab ---------- */

function buildDashboard_(port) {
  const sh = getOrCreateSheet_(SHEETS.DASHBOARD);
  resetSheet_(sh);
  sh.setHiddenGridlines(true);
  sh.setColumnWidth(1, 16);
  [190, 150, 90, 60, 210, 120, 50, 70, 110, 70, 80].forEach((w, i) => sh.setColumnWidth(i + 2, w));

  const t = today_();
  sh.getRange('B1').setValue('AMR Delivery Portfolio').setFontSize(20).setFontWeight('bold').setFontColor(COLORS.header);
  sh.getRange('B2').setValue(`Refreshed ${fmt_(new Date(), 'yyyy-MM-dd HH:mm')} · ${isDemoMode_() ? 'DEMO MODE – emails redirected' : 'LIVE'} · fictional data`)
    .setFontColor('#5f6368');

  // KPI tiles
  const active = port.filter(x => x.health !== 'PLANNED' && x.health !== 'DONE');
  const kpis = [
    ['Active projects', active.length],
    ['AMRs in delivery', active.reduce((s, x) => s + (Number(x.p['AMR Count']) || 0), 0)],
    ['Projects RED', port.filter(x => x.health === 'RED').length],
    ['Critical risks open', port.reduce((s, x) => s + x.openRisks.filter(r => riskScore_(r) >= 15).length, 0)],
    ['Go-lives next 30 days', port.filter(x => x.forecast instanceof Date && x.forecast >= t && x.forecast <= addDays_(t, 30)).length],
  ];
  kpis.forEach(([label, value], i) => {
    const col = 2 + i * 2;
    sh.getRange(4, col, 1, 2).merge().setValue(label).setFontColor('#5f6368').setFontSize(10);
    sh.getRange(5, col, 1, 2).merge().setValue(value).setFontSize(26).setFontWeight('bold')
      .setFontColor(label === 'Projects RED' && value > 0 ? '#c5221f' : COLORS.header);
    sh.getRange(4, col, 2, 2).setBorder(true, true, true, true, false, false, '#dadce0', SpreadsheetApp.BorderStyle.SOLID)
      .setHorizontalAlignment('left');
  });

  // Project table
  let row = 8;
  sh.getRange(row - 1, 2).setValue('Projects').setFontWeight('bold').setFontSize(13);
  const head = ['Project', 'Client', 'Site', 'AMRs', 'Current phase', 'Progress', '%', 'Days late', 'Forecast go-live', 'Open risks', 'Health'];
  styleHeader_(sh.getRange(row, 2, 1, head.length).setValues([head]));
  const order = { RED: 0, AMBER: 1, GREEN: 2, PLANNED: 3, DONE: 4 };
  const sorted = port.slice().sort((a, b) => order[a.health] - order[b.health]);
  if (sorted.length) {
    const body = sorted.map(x => [
      x.p['Project ID'] + ' ' + x.p['Project Name'], x.p.Client, x.p['Site City'], x.p['AMR Count'],
      x.phase, '', x.progress, x.daysLate || '', x.forecast, x.openRisks.length, x.health,
    ]);
    const rng = sh.getRange(row + 1, 2, body.length, head.length).setValues(body);
    rng.setVerticalAlignment('middle');
    sh.getRange(row + 1, 8, body.length, 1).setNumberFormat('0%');
    sh.getRange(row + 1, 10, body.length, 1).setNumberFormat('yyyy-mm-dd');
    sh.getRange(row + 1, 7, body.length, 1).setFormulas(body.map((_, i) =>
      [`=SPARKLINE(H${row + 1 + i},{"charttype","bar";"max",1;"color1","${COLORS.barActive}"})`]));
    sh.getRange(row + 1, 12, body.length, 1).setBackgrounds(sorted.map(x => [COLORS[x.health] || COLORS.PLANNED]))
      .setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(row + 1, 9, body.length, 1).setFontColor('#c5221f');
    row += body.length + 3;
  } else {
    row += 3;
  }

  // Top risks
  sh.getRange(row - 1, 2).setValue('Top open risks & issues').setFontWeight('bold').setFontSize(13);
  const riskHead = ['Risk', 'Project', 'Category', 'Score', 'Level', 'Owner', 'Due', 'Status'];
  styleHeader_(sh.getRange(row, 2, 1, riskHead.length).setValues([riskHead]));
  const topRisks = port.reduce((all, x) => all.concat(x.openRisks), [])
    .sort((a, b) => riskScore_(b) - riskScore_(a)).slice(0, 6);
  if (topRisks.length) {
    const body = topRisks.map(r => {
      const s = riskScore_(r);
      return [`${r['Risk ID']} ${r.Title}`, r['Project ID'], r.Category, s, riskLevel_(s), r.Owner, r['Due Date'], r.Status];
    });
    sh.getRange(row + 1, 2, body.length, riskHead.length).setValues(body);
    sh.getRange(row + 1, 8, body.length, 1).setNumberFormat('yyyy-mm-dd');
    sh.getRange(row + 1, 6, body.length, 1).setBackgrounds(topRisks.map(r => {
      const s = riskScore_(r);
      return [s >= 15 ? COLORS.RED : s >= 10 ? COLORS.AMBER : COLORS.GREEN];
    }));
    // overdue due dates in red
    sh.getRange(row + 1, 8, body.length, 1).setFontColors(topRisks.map(r =>
      [r['Due Date'] instanceof Date && r['Due Date'] < today_() ? '#c5221f' : '#202124']));
    row += body.length + 3;
  } else {
    row += 3;
  }

  // Upcoming milestones
  sh.getRange(row - 1, 2).setValue('Milestones due in the next 14 days').setFontWeight('bold').setFontSize(13);
  const msHead = ['Phase', 'Project', 'Planned end', 'Status', 'Owner'];
  styleHeader_(sh.getRange(row, 2, 1, msHead.length).setValues([msHead]));
  const horizon = addDays_(t, 14);
  const upcoming = port.reduce((all, x) => all.concat(x.milestones), [])
    .filter(m => m.Status !== 'Done' && m['Planned End'] instanceof Date && m['Planned End'] <= horizon)
    .sort((a, b) => a['Planned End'] - b['Planned End']);
  if (upcoming.length) {
    sh.getRange(row + 1, 2, upcoming.length, msHead.length)
      .setValues(upcoming.map(m => [m.Phase, m['Project ID'], m['Planned End'], m['Planned End'] < t ? 'LATE – ' + m.Status : m.Status, m.Owner]));
    sh.getRange(row + 1, 4, upcoming.length, 1).setNumberFormat('yyyy-mm-dd');
  }

  sh.setFrozenRows(2);
}

/* ---------- Timeline (Gantt) tab ---------- */

function buildTimeline_(port) {
  const sh = getOrCreateSheet_(SHEETS.TIMELINE);
  resetSheet_(sh);
  const t = today_();
  const all = port.reduce((a, x) => a.concat(x.milestones), []);
  if (!all.length) return;

  const minStart = mondayOf_(all.reduce((m, x) => (x['Planned Start'] < m ? x['Planned Start'] : m), all[0]['Planned Start']));
  const maxEnd = port.reduce((m, x) => (x.forecast instanceof Date && x.forecast > m ? x.forecast : m),
    all.reduce((m, x) => (x['Planned End'] > m ? x['Planned End'] : m), all[0]['Planned End']));
  const weeks = [];
  for (let d = new Date(minStart); d <= addDays_(maxEnd, 7); d = addDays_(d, 7)) weeks.push(new Date(d));

  const fixed = 3; // Project | Phase | Status
  const width = fixed + weeks.length;
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());

  // Header rows: month label (row 1), week-start day (row 2)
  const monthRow = weeks.map((w, i) => (i === 0 || w.getMonth() !== weeks[i - 1].getMonth()) ? fmt_(w, 'MMM yy') : '');
  const dayRow = weeks.map(w => fmt_(w, 'dd'));
  sh.getRange(1, 1, 1, width).setValues([['Timeline', '', ''].concat(monthRow)]).setFontWeight('bold');
  styleHeader_(sh.getRange(2, 1, 1, width).setValues([['Project', 'Phase', 'Status'].concat(dayRow)]));
  const todayIdx = weeks.findIndex(w => t >= w && t < addDays_(w, 7));
  if (todayIdx >= 0) sh.getRange(1, fixed + 1 + todayIdx, 2, 1).setBackground(COLORS.today).setFontColor('#000000');

  const values = [];
  const bgs = [];
  port.forEach(x => {
    values.push([`${x.p['Project ID']} ${x.p['Project Name']}`, '', x.health].concat(weeks.map(() => '')));
    bgs.push(['#f1f3f4', '#f1f3f4', COLORS[x.health] || COLORS.PLANNED].concat(weeks.map(() => '#f1f3f4')));
    x.milestones.forEach(m => {
      const ps = m['Planned Start'], pe = m['Planned End'];
      const late = m.Status !== 'Done' && pe < t;
      values.push(['', m.Phase, late ? 'LATE' : m.Status].concat(weeks.map(() => '')));
      bgs.push(['#ffffff', '#ffffff', late ? COLORS.RED : '#ffffff'].concat(weeks.map(w => {
        const we = addDays_(w, 6);
        const inPlan = ps <= we && pe >= w;
        if (inPlan) {
          if (m.Status === 'Done') return COLORS.barDone;
          if (m.Status === 'In progress' || m.Status === 'Blocked') return late ? COLORS.barLate : COLORS.barActive;
          return late ? COLORS.barLate : COLORS.barPlanned;
        }
        if (late && w > pe && w <= t) return COLORS.barLate; // slip extends to today
        return '#ffffff';
      })));
    });
  });

  const rng = sh.getRange(3, 1, values.length, width);
  rng.setValues(values).setBackgrounds(bgs).setFontSize(9);
  sh.setColumnWidth(1, 230); sh.setColumnWidth(2, 210); sh.setColumnWidth(3, 80);
  sh.setColumnWidths(fixed + 1, weeks.length, 24);
  sh.getRange(1, fixed + 1, 2, weeks.length).setHorizontalAlignment('center').setFontSize(8);
  sh.setFrozenRows(2);
  sh.setFrozenColumns(fixed);
}

/* ---------- Formatting helpers ---------- */

function resetSheet_(sh) {
  sh.setFrozenRows(0);
  sh.setFrozenColumns(0);
  const all = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  all.breakApart();
  sh.clear();
}

function styleHeader_(range) {
  return range.setFontWeight('bold').setBackground(COLORS.header).setFontColor(COLORS.headerText).setFontSize(10);
}
