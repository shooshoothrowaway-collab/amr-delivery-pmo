/**
 * Projects.gs — the PMO "one-click new project" flow.
 *
 * One form submit does what used to take a PM ~1 hour of admin:
 *   1. allocates the next project ID
 *   2. builds the phase schedule in working days (PL holidays excluded)
 *   3. creates the standard Drive folder structure
 *   4. generates the Project Charter (Doc) and SAT checklist (Sheet)
 *   5. registers the project + milestones in the PMO hub
 *   6. notifies the PM (email) and the delivery channel (Slack)
 */

function showNewProjectDialog() {
  const people = readTable_(SHEETS.ENGINEERS).filter(p => p.Active !== false);
  // Bundled build (dist/Code.gs) embeds the HTML as a string; modular build reads NewProject.html.
  const t = typeof NEW_PROJECT_HTML !== 'undefined'
    ? HtmlService.createTemplate(NEW_PROJECT_HTML)
    : HtmlService.createTemplateFromFile('NewProject');
  t.pms = people.filter(p => p.Role === 'Project Manager').map(p => p.Name);
  t.leads = people.filter(p => p.Role === 'Site Lead').map(p => p.Name);
  t.solutions = LISTS['Solution'];
  t.cities = LISTS['City'];
  t.defaultStart = fmt_(nextWorkingDay_(addDays_(today_(), 14)));
  const html = t.evaluate().setWidth(460).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, 'New AMR project');
}

/** Called from NewProject.html via google.script.run. */
function createProjectFromForm(form) {
  const required = ['client', 'city', 'solution', 'amrCount', 'pm', 'siteLead', 'startDate'];
  const missing = required.filter(k => !form[k]);
  if (missing.length) throw new Error('Missing fields: ' + missing.join(', '));

  const lock = LockService.getDocumentLock();
  lock.waitLock(30000); // two PMs clicking at once must not get the same ID
  try {
    const id = nextProjectId_();
    const start = parseIsoDate_(form.startDate);
    const project = {
      'Project ID': id,
      'Project Name': `${form.client} ${form.city} – ${shortSolution_(form.solution)}`,
      'Client': form.client,
      'Site City': form.city,
      'Solution': form.solution,
      'AMR Count': Number(form.amrCount),
      'Project Manager': form.pm,
      'Site Lead': form.siteLead,
      'Start Date': nextWorkingDay_(start),
      'Created': new Date(),
    };
    const milestones = buildSchedule_(project);
    project['Planned Go-Live'] = goLiveOf_(milestones);

    const ws = createProjectWorkspace_(project, milestones);

    const row = appendObjects_(SHEETS.PROJECTS, [project]);
    setLink_(SHEETS.PROJECTS, row, 'Project Folder', 'Open folder', ws.folderUrl);
    appendObjects_(SHEETS.MILESTONES, milestones);

    notifyProjectCreated_(project, milestones, ws);
    try { syncFormChoices_(); } catch (e) { /* form not set up yet */ }
    refreshAll(true);

    return { id: id, name: project['Project Name'], folderUrl: ws.folderUrl, charterUrl: ws.charterUrl };
  } finally {
    lock.releaseLock();
  }
}

function nextProjectId_() {
  const yy = fmt_(new Date(), 'yy');
  const prefix = 'PRJ-' + yy;
  const nums = readTable_(SHEETS.PROJECTS)
    .map(p => String(p['Project ID']))
    .filter(id => id.indexOf(prefix) === 0)
    .map(id => Number(id.slice(prefix.length)) || 0);
  const next = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
  return prefix + String(next).padStart(2, '0');
}

function shortSolution_(s) {
  return { 'Shelf-to-Person': 'STP', 'Tote-to-Person': 'TTP', 'Pallet-to-Person': 'PTP',
    'Robotic Sorting': 'Sorting', 'Forklift Robots (pallet moving)': 'Forklift' }[s] || 'AMR';
}

/** Lays the standard phases end-to-end in working days. */
function buildSchedule_(project) {
  let cursor = project['Start Date'];
  return PHASES.map((p, i) => {
    const s = nextWorkingDay_(cursor);
    const e = endAfterWorkingDays_(s, p.days);
    cursor = addDays_(e, 1);
    return {
      'Project ID': project['Project ID'],
      'Seq': i + 1,
      'Phase': p.name,
      'Planned Start': s,
      'Planned End': e,
      'Actual End': '',
      'Status': 'Not started',
      '% Complete': 0,
      'Owner': p.owner === 'PM' ? project['Project Manager'] : project['Site Lead'],
      'Notes': '',
    };
  });
}

function goLiveOf_(milestones) {
  const m = milestones.find(x => x.Phase === GO_LIVE_PHASE);
  return m ? m['Planned Start'] : milestones[milestones.length - 1]['Planned End'];
}

/* ---------- Drive workspace ---------- */

function rootFolder_() {
  const id = getConfig_('ROOT_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* deleted → recreate */ }
  }
  const folder = DriveApp.createFolder(`${APP.name} – Project Workspaces (demo)`);
  setConfig_('ROOT_FOLDER_ID', folder.getId());
  return folder;
}

function createProjectWorkspace_(project, milestones) {
  const folder = rootFolder_().createFolder(`${project['Project ID']} – ${project['Client']} – ${project['Site City']}`);
  const sub = {};
  PROJECT_SUBFOLDERS.forEach(name => { sub[name] = folder.createFolder(name); });

  const charter = createCharterDoc_(project, milestones);
  DriveApp.getFileById(charter.id).moveTo(sub['01 Contract & Scope']);

  const sat = createSatChecklist_(project);
  DriveApp.getFileById(sat.getId()).moveTo(sub['06 Testing & Acceptance']);

  return {
    folderUrl: folder.getUrl(),
    charterUrl: charter.url,
    satUrl: sat.getUrl(),
  };
}

function createCharterDoc_(project, milestones) {
  const P = DocumentApp.ParagraphHeading;
  const doc = DocumentApp.create(`${project['Project ID']} – Project Charter – ${project['Client']} ${project['Site City']}`);
  const body = doc.getBody();
  body.clear();

  body.appendParagraph('Project Charter').setHeading(P.TITLE);
  body.appendParagraph(`${project['Project ID']} · ${project['Project Name']}`).setHeading(P.SUBTITLE);

  body.appendParagraph('1. Project summary').setHeading(P.HEADING1);
  body.appendTable([
    ['Client', String(project['Client'])],
    ['Site', `${project['Site City']}, Poland`],
    ['Solution', `${project['Solution']} – ${project['AMR Count']} AMRs`],
    ['Project Manager', String(project['Project Manager'])],
    ['Site Lead', String(project['Site Lead'])],
    ['Planned start', fmt_(project['Start Date'])],
    ['Planned go-live', fmt_(project['Planned Go-Live'])],
  ]);

  body.appendParagraph('2. Scope').setHeading(P.HEADING1);
  [
    `Supply, installation and commissioning of ${project['AMR Count']} AMRs incl. chargers, shelving/racking and workstations.`,
    'Site survey: floor flatness, Wi-Fi coverage, power for charging stations, fire-safety and evacuation routes.',
    'Integration with the client WMS via the WES interface; SIT, pilot operation and SAT.',
    'Operator and maintenance training; go-live support and 4 weeks hypercare.',
  ].forEach(t => body.appendListItem(t));

  body.appendParagraph('3. Baseline schedule (working days, PL holidays excluded)').setHeading(P.HEADING1);
  body.appendTable([['#', 'Phase', 'Start', 'End', 'Owner']].concat(
    milestones.map(m => [String(m.Seq), m.Phase, fmt_(m['Planned Start']), fmt_(m['Planned End']), String(m.Owner)])
  ));

  body.appendParagraph('4. Acceptance criteria').setHeading(P.HEADING1);
  [
    'All SAT checklist items passed or accepted with a documented punch-list.',
    'Throughput test at contracted order lines/hour for 4 consecutive hours.',
    'Safety: E-stops, zone access control and charger electrical inspection signed off.',
  ].forEach(t => body.appendListItem(t));

  body.appendParagraph('5. Initial risks').setHeading(P.HEADING1);
  body.appendParagraph('Logged and tracked in the PMO hub (Risks tab). Escalation is automatic for critical or overdue items.');

  // Style tables: bold header column/row
  body.getTables().forEach((t, i) => {
    if (i === 0) for (let r = 0; r < t.getNumRows(); r++) t.getCell(r, 0).editAsText().setBold(true);
    else { const h = t.getRow(0); for (let c = 0; c < h.getNumCells(); c++) h.getCell(c).editAsText().setBold(true); }
  });

  const out = { id: doc.getId(), url: doc.getUrl() }; // read before closing
  doc.saveAndClose();
  return out;
}

function createSatChecklist_(project) {
  const file = SpreadsheetApp.create(`${project['Project ID']} – SAT Checklist – ${project['Client']} ${project['Site City']}`);
  const sh = file.getSheets()[0].setName('SAT Checklist');
  const rows = [
    ['Section', 'Check', 'Method', 'Result', 'Checked by', 'Date', 'Comment'],
    ['Safety & Electrical', 'Emergency stops stop all AMRs in zone', 'Functional test, each E-stop', '', '', '', ''],
    ['Safety & Electrical', 'Charging stations: protective earth + RCD trip test', 'Meter + RCD tester, record values', '', '', '', ''],
    ['Safety & Electrical', 'Charger circuits sized for peak simultaneous charging', 'Load calc vs. breaker rating', '', '', '', ''],
    ['Safety & Electrical', 'Robot zone access control & signage', 'Visual + door interlock test', '', '', '', ''],
    ['Floor & Navigation', 'Floor flatness within spec in robot area', 'Survey report reference', '', '', '', ''],
    ['Floor & Navigation', 'Navigation codes intact and mapped', 'Map audit, 100% of grid', '', '', '', ''],
    ['Floor & Navigation', 'Wi-Fi roaming without drop-outs', 'Drive test along all routes', '', '', '', ''],
    ['Robots', `All ${project['AMR Count']} AMRs registered and on latest firmware`, 'Fleet manager export', '', '', '', ''],
    ['Robots', 'Obstacle detection & safe stop distance', 'Test object at speed', '', '', '', ''],
    ['Stations & Storage', 'Workstations: put-to-light / pick-to-light working', 'Each station, each light', '', '', '', ''],
    ['Stations & Storage', 'Shelves/racks labelled and load-rated', 'Visual + label scan', '', '', '', ''],
    ['Software / WMS', 'Order download, task creation, confirmation upload', 'End-to-end test orders', '', '', '', ''],
    ['Software / WMS', 'Exception flows: short pick, damaged item, cancel', 'Scripted test cases', '', '', '', ''],
    ['Performance', 'Contracted throughput for 4 h', 'Live/peak simulation, KPI export', '', '', '', ''],
    ['Performance', 'Fleet availability ≥ 98% during test', 'Fleet manager KPI', '', '', '', ''],
    ['Handover', 'Operator & maintenance training complete', 'Signed attendance list', '', '', '', ''],
    ['Handover', 'As-built layout, manuals and spare-parts list delivered', 'Document transmittal', '', '', '', ''],
  ];
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground(COLORS.header).setFontColor(COLORS.headerText);
  sh.setFrozenRows(1);
  sh.getRange(2, 4, rows.length - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Pass', 'Fail', 'N/A', 'Punch-list'], true).build());
  sh.getRange(2, 6, rows.length - 1, 1).setNumberFormat('yyyy-mm-dd');
  sh.setColumnWidths(1, 1, 150); sh.setColumnWidth(2, 360); sh.setColumnWidth(3, 230); sh.setColumnWidth(7, 260);
  return file;
}

/* ---------- Notifications ---------- */

function notifyProjectCreated_(project, milestones, ws) {
  const rows = milestones.map(m => [m.Seq, escapeHtml_(m.Phase), fmt_(m['Planned Start']), fmt_(m['Planned End']), escapeHtml_(m.Owner)]);
  const html = `
    <h2 style="margin:0 0 4px">New project set up: ${escapeHtml_(project['Project ID'])}</h2>
    <p style="margin:0 0 16px;color:#5f6368">${escapeHtml_(project['Project Name'])} · ${project['AMR Count']} AMRs · go-live ${fmt_(project['Planned Go-Live'])}</p>
    <p>Hi ${escapeHtml_(String(project['Project Manager']).split(' ')[0])}, your project workspace is ready:</p>
    <p>${button_('Project folder', ws.folderUrl)}${button_('Project charter', ws.charterUrl)}${button_('SAT checklist', ws.satUrl)}</p>
    <h3>Baseline schedule</h3>
    ${htmlTable_(['#', 'Phase', 'Start', 'End', 'Owner'], rows)}
    <p>Next step: confirm the site survey date with the client and log first risks in the PMO hub.</p>`;

  sendEmail_({
    to: emailOf_(project['Project Manager']),
    cc: emailOf_(project['Site Lead']),
    subject: `${project['Project ID']} created – ${project['Project Name']}`,
    html: html,
  });
  postSlack_('#delivery-projects',
    `:new: *${project['Project ID']}* ${project['Project Name']} created — ${project['AMR Count']} AMRs, ` +
    `PM ${project['Project Manager']}, go-live ${fmt_(project['Planned Go-Live'])}. Folder: ${ws.folderUrl}`);
}
