/**
 * Setup.gs — builds the whole PMO hub from an empty spreadsheet:
 * tabs, headers, formats, dropdowns, demo data and project workspaces.
 * Safe to re-run: it resets demo data but keeps your Config settings.
 */

function setupDemo() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.alert(
    'Set up / reset demo',
    'This rebuilds all tabs with fresh demo data and creates Drive folders + documents for 5 demo projects (~1–2 min).\n\n' +
    'A previous demo workspace folder (if any) is moved to Drive trash. Your Config values are kept.\n\nContinue?',
    ui.ButtonSet.OK_CANCEL);
  if (answer !== ui.Button.OK) return;

  const ss = ss_();
  ss.setSpreadsheetLocale('en_GB');       // fixes formula separators + date formats
  ss.setSpreadsheetTimeZone('Europe/Warsaw');
  ss.toast('Building tabs…', APP.name, 30);

  // Keep user-entered config across resets
  const kept = {};
  const oldCfg = ss.getSheetByName(SHEETS.CONFIG);
  if (oldCfg && oldCfg.getLastRow() > 1) {
    oldCfg.getRange(2, 1, oldCfg.getLastRow() - 1, 2).getValues().forEach(([k, v]) => { if (k && v !== '') kept[k] = v; });
  }
  if (kept.FORM_ID) { // keep the form alive: move it out of the folder we're about to trash
    try { DriveApp.getFileById(kept.FORM_ID).moveTo(DriveApp.getRootFolder()); } catch (e) { delete kept.FORM_ID; }
  }
  if (kept.ROOT_FOLDER_ID) {
    try { DriveApp.getFolderById(kept.ROOT_FOLDER_ID).setTrashed(true); } catch (e) { /* already gone */ }
    delete kept.ROOT_FOLDER_ID;
  }

  buildTabs_();

  const cfg = sheet_(SHEETS.CONFIG);
  cfg.getRange(2, 1, DEFAULT_CONFIG.length, 3).setValues(
    DEFAULT_CONFIG.map(([k, v, d]) => [k, kept[k] !== undefined ? kept[k] : v, d]));
  CONFIG_CACHE_ = null;

  appendObjects_(SHEETS.ENGINEERS, DEMO_PEOPLE.map(r => {
    const o = {}; HEADERS.People.forEach((h, i) => { o[h] = r[i]; }); return o;
  }));

  const demo = buildDemoPortfolio_();
  appendObjects_(SHEETS.PROJECTS, demo.projects);
  appendObjects_(SHEETS.MILESTONES, demo.milestones);
  appendObjects_(SHEETS.RISKS, demo.risks);
  seedDemoRequests_(demo.projects);

  ['Sheet1', 'Arkusz1'].forEach(n => { // default first tab (EN / PL accounts)
    const def = ss.getSheetByName(n);
    if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  });

  rememberSpreadsheetId_();
  ss.toast('Creating support request form + triggers…', APP.name, 30);
  ensureSupportForm_();
  ensureTriggers_();
  refreshAll(true);
  orderTabs_();
  sheet_(SHEETS.DASHBOARD).activate();
  log_('System', '-', 'Demo data + dashboard built', 'OK');
  SpreadsheetApp.flush();

  // Phase 2: Drive workspaces are slow (~1 min each) → separate, resumable step.
  createMissingWorkspaces();
}

/**
 * Creates Drive folder + charter + SAT checklist for every project without a folder link.
 * Stops safely before Apps Script's 6-minute limit and schedules itself to continue.
 */
function createMissingWorkspaces() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'createMissingWorkspaces')
    .forEach(t => ScriptApp.deleteTrigger(t));

  const started = Date.now();
  const BUDGET_MS = 4.5 * 60 * 1000;
  const projects = readTable_(SHEETS.PROJECTS);
  const links = readLinks_(SHEETS.PROJECTS, 'Project Folder');
  const milestones = readTable_(SHEETS.MILESTONES);
  const todo = projects.filter((p, i) => !links[i]);

  let done = 0;
  for (const p of todo) {
    if (Date.now() - started > BUDGET_MS) break;
    const ms = milestones.filter(m => m['Project ID'] === p['Project ID']);
    try { ss_().toast(`Creating Drive workspace for ${p['Project ID']}…`, APP.name, 60); } catch (e) { /* no UI in trigger */ }
    const ws = createProjectWorkspace_(p, ms);
    setLink_(SHEETS.PROJECTS, p._row, 'Project Folder', 'Open folder', ws.folderUrl);
    SpreadsheetApp.flush();
    done++;
  }

  const left = todo.length - done;
  if (left > 0) {
    ScriptApp.newTrigger('createMissingWorkspaces').timeBased().after(60 * 1000).create();
    log_('System', '-', `Workspaces: ${done} created, ${left} remaining`, 'Continuing automatically in 1 min');
  } else {
    log_('System', '-', `Workspaces: ${done} created`, 'All project folders ready');
  }
  try { ss_().toast(left ? `${left} workspace(s) left – continuing automatically in 1 minute.` : 'All project folders ready. Try PMO → New project…', APP.name, 8); } catch (e) { /* trigger */ }
}

function buildTabs_() {
  const d = 'yyyy-mm-dd';

  // Projects
  let sh = setupTable_(SHEETS.PROJECTS, HEADERS.Projects);
  fmtCol_(sh, ['Start Date', 'Planned Go-Live', 'Forecast Go-Live', 'Created'], d);
  fmtCol_(sh, ['Progress'], '0%');
  listCol_(sh, 'Solution', LISTS['Solution']);
  ['Current Phase', 'Progress', 'Days Late', 'Forecast Go-Live', 'Open Risks', 'Health']
    .forEach(h => colRange_(sh, h).setBackground('#f8f9fa')); // computed columns shaded
  ragRules_(sh, 'Health');
  sh.setColumnWidth(2, 260);
  sh.setFrozenColumns(2);

  // Milestones
  sh = setupTable_(SHEETS.MILESTONES, HEADERS.Milestones);
  fmtCol_(sh, ['Planned Start', 'Planned End', 'Actual End'], d);
  fmtCol_(sh, ['% Complete'], '0%');
  listCol_(sh, 'Status', LISTS['Milestone Status']);
  sh.setColumnWidth(3, 240); sh.setColumnWidth(10, 320);

  // Risks
  sh = setupTable_(SHEETS.RISKS, HEADERS.Risks);
  fmtCol_(sh, ['Due Date', 'Raised', 'Last Escalated'], d);
  listCol_(sh, 'Type', LISTS['Risk Type']);
  listCol_(sh, 'Category', LISTS['Risk Category']);
  listCol_(sh, 'Status', LISTS['Risk Status']);
  listCol_(sh, 'Probability', LISTS['Rating 1-5']);
  listCol_(sh, 'Impact', LISTS['Rating 1-5']);
  const lvl = colRange_(sh, 'Level');
  sh.setConditionalFormatRules([
    rule_(lvl, 'Critical', COLORS.RED), rule_(lvl, 'High', COLORS.AMBER),
    rule_(lvl, 'Medium', '#fff8e1'), rule_(lvl, 'Low', COLORS.GREEN),
  ]);
  sh.setColumnWidth(4, 360); sh.setColumnWidth(13, 380);

  // Support requests
  sh = setupTable_(SHEETS.REQUESTS, HEADERS['Support Requests']);
  fmtCol_(sh, ['Start', 'End'], d);
  fmtCol_(sh, ['Submitted', 'CS Notified', 'Briefing Sent'], 'yyyy-mm-dd hh:mm');
  fmtCol_(sh, ['Per Diem PLN', 'Hotel PLN', 'Travel PLN', 'Budget PLN'], '#,##0');
  listCol_(sh, 'Status', REQUEST_STATUS);
  listCol_(sh, 'Support Type', SUPPORT_TYPES);
  const st = colRange_(sh, 'Status');
  sh.setConditionalFormatRules([
    rule_(st, 'Registration requested', COLORS.AMBER), rule_(st, 'Registered', '#c9daf8'),
    rule_(st, 'Briefing sent', COLORS.GREEN), rule_(st, 'Completed', COLORS.DONE), rule_(st, 'Cancelled', COLORS.PLANNED),
  ]);
  sh.setColumnWidth(14, 300); sh.setColumnWidth(15, 170);

  // People
  sh = setupTable_(SHEETS.ENGINEERS, HEADERS.People);
  listCol_(sh, 'Role', LISTS['Role']);
  sh.setColumnWidth(1, 170); sh.setColumnWidth(3, 240);

  // Lists (reference values used by dropdowns)
  sh = setupTable_(SHEETS.LISTS, Object.keys(LISTS));
  Object.keys(LISTS).forEach((k, i) => {
    sh.getRange(2, i + 1, LISTS[k].length, 1).setValues(LISTS[k].map(v => [v]));
  });

  // Config + Log
  sh = setupTable_(SHEETS.CONFIG, HEADERS.Config);
  sh.setColumnWidth(1, 230); sh.setColumnWidth(2, 300); sh.setColumnWidth(3, 520);
  sh = setupTable_(SHEETS.LOG, HEADERS.Log);
  fmtCol_(sh, ['Timestamp'], 'yyyy-mm-dd hh:mm');
  sh.setColumnWidth(3, 240); sh.setColumnWidth(4, 420); sh.setColumnWidth(5, 240);

  getOrCreateSheet_(SHEETS.DASHBOARD);
  getOrCreateSheet_(SHEETS.TIMELINE);
}

function orderTabs_() {
  const order = [SHEETS.DASHBOARD, SHEETS.TIMELINE, SHEETS.PROJECTS, SHEETS.MILESTONES, SHEETS.RISKS, SHEETS.REQUESTS,
    SHEETS.ENGINEERS, SHEETS.LOG, SHEETS.CONFIG, SHEETS.LISTS];
  const ss = ss_();
  order.forEach((name, i) => {
    const sh = ss.getSheetByName(name);
    if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); }
  });
  sheet_(SHEETS.DASHBOARD).setTabColor(COLORS.header);
  ss.setActiveSheet(sheet_(SHEETS.DASHBOARD));
  sheet_(SHEETS.LISTS).hideSheet();
}

/* ---------- helpers ---------- */

function setupTable_(name, headers) {
  const sh = getOrCreateSheet_(name);
  if (sh.isSheetHidden()) sh.showSheet();
  resetSheet_(sh);
  sh.clearConditionalFormatRules();
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
  if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
  styleHeader_(sh.getRange(1, 1, 1, headers.length).setValues([headers]));
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, headers.length, 120);
  return sh;
}

/** Whole data column (row 2 → bottom) for a header. */
function colRange_(sh, header) {
  const col = headersOf_(sh).indexOf(header) + 1;
  if (col < 1) throw new Error(`Column "${header}" not found on ${sh.getName()}`);
  return sh.getRange(2, col, sh.getMaxRows() - 1, 1);
}

function fmtCol_(sh, headers, format) {
  headers.forEach(h => colRange_(sh, h).setNumberFormat(format));
}

function listCol_(sh, header, values) {
  colRange_(sh, header).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(values.map(String), true).setAllowInvalid(true).build()); // warn, don't block scripted writes
}

function rule_(range, text, color) {
  return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(color).setRanges([range]).build();
}

function ragRules_(sh, header) {
  const r = colRange_(sh, header);
  sh.setConditionalFormatRules([
    rule_(r, 'RED', COLORS.RED), rule_(r, 'AMBER', COLORS.AMBER), rule_(r, 'GREEN', COLORS.GREEN),
    rule_(r, 'PLANNED', COLORS.PLANNED), rule_(r, 'DONE', COLORS.DONE),
  ]);
}
