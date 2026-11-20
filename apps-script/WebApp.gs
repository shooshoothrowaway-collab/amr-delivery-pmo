/**
 * WebApp.gs — a live, read-only web dashboard served straight from the sheet.
 *
 * Deploy → New deployment → Web app (Execute as: me). The page calls
 * getPortfolioData() via google.script.run and re-polls every 60 s, so a
 * change in the sheet shows up on the website within a minute — no export,
 * no copy-paste, one source of truth.
 */

function doGet() {
  const html = typeof WEBAPP_HTML !== 'undefined'
    ? HtmlService.createHtmlOutput(WEBAPP_HTML)        // bundled build
    : HtmlService.createHtmlOutputFromFile('WebAppPage');  // modular build
  return html
    .setTitle('AMR Delivery Portfolio')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Everything the page needs, as plain JSON (dates → 'yyyy-MM-dd'; Dates can't cross google.script.run). */
function getPortfolioData() {
  const t = today_();
  const port = computePortfolio_();
  const links = readLinks_(SHEETS.PROJECTS, 'Project Folder');
  const allRisks = readTable_(SHEETS.RISKS);
  const d = v => (v instanceof Date ? fmt_(v) : '');

  const projects = port.map((x, i) => ({
    id: x.p['Project ID'],
    name: x.p['Project Name'],
    client: x.p.Client,
    city: x.p['Site City'],
    solution: x.p.Solution,
    amrs: Number(x.p['AMR Count']) || 0,
    pm: x.p['Project Manager'],
    lead: x.p['Site Lead'],
    start: d(x.p['Start Date']),
    goLive: d(x.p['Planned Go-Live']),
    forecast: d(x.forecast),
    progress: x.progress,
    daysLate: x.daysLate,
    health: x.health,
    phase: x.phase,
    openRisks: x.openRisks.length,
    folderUrl: links[x.p._row - 2] || '',
    phases: x.milestones.map(m => ({
      seq: m.Seq, name: m.Phase, start: d(m['Planned Start']), end: d(m['Planned End']),
      status: m.Status, pct: Number(m['% Complete']) || 0, owner: m.Owner, notes: m.Notes,
      late: m.Status !== 'Done' && m['Planned End'] instanceof Date && m['Planned End'] < t,
    })),
  }));

  const risks = allRisks.map(r => {
    const score = riskScore_(r);
    return {
      id: r['Risk ID'], projectId: r['Project ID'], type: r.Type, title: r.Title, category: r.Category,
      p: Number(r.Probability) || 0, i: Number(r.Impact) || 0, score: score, level: riskLevel_(score),
      owner: r.Owner, due: d(r['Due Date']), status: r.Status, mitigation: r['Mitigation / Next Action'],
      overdue: r.Status !== 'Closed' && r['Due Date'] instanceof Date && r['Due Date'] < t,
    };
  });

  const logSheet = ss_().getSheetByName(SHEETS.LOG);
  const log = logSheet && logSheet.getLastRow() > 1
    ? logSheet.getRange(2, 1, Math.min(12, logSheet.getLastRow() - 1), 5).getValues()
      .map(r => ({ ts: r[0] instanceof Date ? fmt_(r[0], 'yyyy-MM-dd HH:mm') : String(r[0]), channel: r[1], to: r[2], subject: r[3], result: r[4] }))
    : [];

  const requests = (ss_().getSheetByName(SHEETS.REQUESTS) ? readTable_(SHEETS.REQUESTS) : []).map(r => ({
    id: r['Request ID'], projectId: r['Project ID'], site: r.Site, client: r.Client, type: r['Support Type'],
    delegate: r.Delegate, requester: r['Requested By'], start: d(r.Start), end: d(r.End), days: r.Days,
    urgency: r.Urgency, status: r.Status, budget: Number(r['Budget PLN']) || 0, km: Number(r['Round Trip km']) || 0,
  }));

  return {
    requests: requests,
    formUrl: getConfig_('FORM_URL'),
    generated: fmt_(new Date(), 'yyyy-MM-dd HH:mm'),
    today: fmt_(t),
    demo: isDemoMode_(),
    sheetUrl: ss_().getUrl(),
    projects: projects,
    risks: risks,
    log: log,
  };
}

/** Menu helper: shows the deployed web-app URL (or how to deploy). */
function showWebAppLink() {
  const url = ScriptApp.getService().getUrl();
  const body = url
    ? `<p style="font:14px Arial">Live dashboard:</p><p><a href="${url}" target="_blank" style="font:14px Arial">${url}</a></p>`
    : `<p style="font:14px Arial">Not deployed yet. In Apps Script: <b>Deploy → New deployment → Web app</b>,
       Execute as <b>Me</b>, Who has access <b>Anyone</b>, then come back here.</p>`;
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(body).setWidth(520).setHeight(160), 'Live web dashboard');
}
