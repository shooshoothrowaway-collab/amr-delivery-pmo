/**
 * Menu.gs — custom menu + simple triggers.
 */

function onOpen() {
  rememberSpreadsheetId_(); // lets the web app find this sheet
  SpreadsheetApp.getUi().createMenu('PMO')
    .addItem('➕ New project…', 'showNewProjectDialog')
    .addItem('🔄 Refresh dashboard & timeline', 'refreshAll')
    .addItem('🌐 Open live web dashboard', 'showWebAppLink')
    .addSeparator()
    .addItem('🧰 Support request form link', 'showSupportFormLink')
    .addItem('🧪 Submit demo support request', 'submitDemoSupportRequest')
    .addSeparator()
    .addItem('📁 Create missing project folders', 'createMissingWorkspaces')
    .addItem('✉️ Send test notification', 'sendTestNotification')
    .addItem('⚙️ Set up / reset demo', 'setupDemo')
    .addToUi();
}

/**
 * Simple onEdit trigger — keeps data consistent while people type:
 *  - Milestone set to Done → Actual End = today, % Complete = 100%
 *  - Risk probability/impact changed → Score and Level recalculated
 */
function onEdit(e) {
  if (!e || !e.range || e.range.getRow() < 2) return;
  const sh = e.range.getSheet();
  const name = sh.getName();
  if (name !== SHEETS.MILESTONES && name !== SHEETS.RISKS) return;

  const headers = headersOf_(sh);
  const header = headers[e.range.getColumn() - 1];
  const row = e.range.getRow();
  const col = h => headers.indexOf(h) + 1;

  if (name === SHEETS.MILESTONES && header === 'Status') {
    if (e.value === 'Done') {
      const actual = sh.getRange(row, col('Actual End'));
      if (!actual.getValue()) actual.setValue(today_());
      sh.getRange(row, col('% Complete')).setValue(1);
    }
  }

  if (name === SHEETS.RISKS && (header === 'Probability' || header === 'Impact')) {
    const p = Number(sh.getRange(row, col('Probability')).getValue()) || 0;
    const i = Number(sh.getRange(row, col('Impact')).getValue()) || 0;
    const score = p * i;
    sh.getRange(row, col('Score')).setValue(score || '');
    sh.getRange(row, col('Level')).setValue(score ? riskLevel_(score) : '');
  }
}
