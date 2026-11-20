/**
 * Support.gs — on-site support requests (Stage 2).
 *
 * Flow:
 *   PM fills the Google Form ──► onSupportFormSubmit (installable trigger)
 *     1. request logged in "Support Requests" with an ID and a trip budget
 *        (per diem + hotel + mileage; driving distance via Google Maps)
 *     2. Customer Success gets an email with the delegate's details,
 *        ready to forward to the client for site registration
 *     3. the on-site coordinator gets a Slack message (+ email)
 *   CS sets Status = "Registered" ──► onHubEditInstalled
 *     4. delegate gets a briefing email (cc PM) + calendar entry
 *     5. Slack confirmation, status → "Briefing sent"
 */

const FORM_Q = {
  project: 'Project',
  requester: 'Requested by (PM)',
  type: 'Support type',
  delegate: 'Preferred delegate',
  start: 'First day on site',
  end: 'Last day on site',
  urgency: 'Urgency',
  notes: 'Tasks / site access notes',
};

const SUPPORT_TYPES = ['Installation support', 'Commissioning', 'SAT support', 'Hypercare / go-live', 'Maintenance / repair', 'Site survey', 'Training'];
const REQUEST_STATUS = ['Registration requested', 'Registered', 'Briefing sent', 'Completed', 'Cancelled'];

/* ---------- Form ---------- */

/** Creates the request form once (ID kept in Config) and links it to this sheet. */
function ensureSupportForm_() {
  let form = null;
  const id = getConfig_('FORM_ID');
  if (id) { try { form = FormApp.openById(id); } catch (e) { form = null; } }

  if (!form) {
    form = FormApp.create('On-site Support Request – AMR Delivery')
      .setDescription('Request a field engineer on site. Customer Success registers the delegate with the client, ' +
        'the on-site coordinator is notified and the trip budget is calculated automatically. (Demo – fictional data.)')
      .setConfirmationMessage('Thanks! Customer Success and the on-site coordinator have been notified.');
    form.addListItem().setTitle(FORM_Q.project).setRequired(true);
    form.addListItem().setTitle(FORM_Q.requester).setRequired(true);
    form.addMultipleChoiceItem().setTitle(FORM_Q.type).setChoiceValues(SUPPORT_TYPES).setRequired(true);
    form.addListItem().setTitle(FORM_Q.delegate).setRequired(true);
    form.addDateItem().setTitle(FORM_Q.start).setRequired(true);
    form.addDateItem().setTitle(FORM_Q.end).setRequired(true);
    form.addMultipleChoiceItem().setTitle(FORM_Q.urgency)
      .setChoiceValues(['Normal (5+ working days notice)', 'Urgent (< 48 h)']).setRequired(true);
    form.addParagraphTextItem().setTitle(FORM_Q.notes);

    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss_().getId());
    SpreadsheetApp.flush();
    const raw = ss_().getSheets().find(s => s.getFormUrl && s.getFormUrl() &&
      s.getFormUrl().indexOf(form.getId()) >= 0);
    if (raw) { raw.setName('Form Responses (raw)'); raw.hideSheet(); }

    try { DriveApp.getFileById(form.getId()).moveTo(rootFolder_()); } catch (e) { /* keep in My Drive */ }
    setConfig_('FORM_ID', form.getId());
  }
  setConfig_('FORM_URL', form.getPublishedUrl());
  syncFormChoices_(form);
  return form;
}

/** Keeps the form dropdowns in line with the Projects and People tabs. */
function syncFormChoices_(form) {
  form = form || FormApp.openById(getConfig_('FORM_ID'));
  const people = readTable_(SHEETS.ENGINEERS).filter(p => p.Active !== false);
  const projects = readTable_(SHEETS.PROJECTS);
  const set = (title, values) => {
    const item = form.getItems().find(i => i.getTitle() === title);
    if (item && values.length) item.asListItem().setChoiceValues(values);
  };
  set(FORM_Q.project, projects.map(p => `${p['Project ID']} · ${p.Client} ${p['Site City']}`));
  set(FORM_Q.requester, people.filter(p => p.Role === 'Project Manager').map(p => p.Name));
  set(FORM_Q.delegate, people.filter(p => ['Field Engineer', 'Site Lead', 'Integration Engineer'].indexOf(p.Role) >= 0).map(p => p.Name));
}

/** Installs the form-submit and installable-edit triggers (idempotent). */
function ensureTriggers_() {
  const want = { onSupportFormSubmit: 'ON_FORM_SUBMIT', onHubEditInstalled: 'ON_EDIT' };
  const have = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  if (have.indexOf('onSupportFormSubmit') < 0) ScriptApp.newTrigger('onSupportFormSubmit').forSpreadsheet(ss_()).onFormSubmit().create();
  if (have.indexOf('onHubEditInstalled') < 0) ScriptApp.newTrigger('onHubEditInstalled').forSpreadsheet(ss_()).onEdit().create();
  return want;
}

/* ---------- Handlers ---------- */

/** Installable trigger: a PM submitted the form. Reads the response row by question title. */
function onSupportFormSubmit(e) {
  const sh = e.range.getSheet();
  const headers = headersOf_(sh);
  const vals = e.range.getValues()[0];
  const get = t => vals[headers.indexOf(t)];
  processSupportRequest_({
    projectId: String(get(FORM_Q.project) || '').split(' ')[0],
    requester: get(FORM_Q.requester),
    type: get(FORM_Q.type),
    delegate: get(FORM_Q.delegate),
    start: get(FORM_Q.start),
    end: get(FORM_Q.end),
    urgency: get(FORM_Q.urgency),
    notes: get(FORM_Q.notes),
  });
}

/** Installable onEdit (can send email, unlike the simple onEdit). */
function onHubEditInstalled(e) {
  if (!e || !e.range || e.range.getNumRows() > 1) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== SHEETS.REQUESTS || e.range.getRow() < 2) return;
  const header = headersOf_(sh)[e.range.getColumn() - 1];
  if (header === 'Status' && e.value === 'Registered') sendDelegateBriefing_(e.range.getRow());
}

/** Menu: simulates a form submission – handy when demoing without opening the form. */
function submitDemoSupportRequest() {
  const projects = readTable_(SHEETS.PROJECTS);
  const target = projects.find(p => p.Health === 'RED') || projects[0];
  const start = nextWorkingDay_(addDays_(today_(), 2));
  const req = processSupportRequest_({
    projectId: target['Project ID'],
    requester: target['Project Manager'],
    type: 'Installation support',
    delegate: 'Ola Mazur',
    start: start,
    end: endAfterWorkingDays_(start, 4),
    urgency: 'Urgent (< 48 h)',
    notes: 'Extra hands for shelving install in zone C after late delivery. Bring torque wrench + label printer.',
  });
  ss_().toast(`${req['Request ID']} created – CS emailed, coordinator notified. Check your inbox and the Log tab.`, APP.name, 8);
}

function showSupportFormLink() {
  const url = getConfig_('FORM_URL');
  const body = url
    ? `<p style="font:14px Arial">Share this with PMs:</p><p><a href="${url}" target="_blank" style="font:14px Arial">${url}</a></p>`
    : '<p style="font:14px Arial">No form yet – run PMO → Set up / reset demo.</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(body).setWidth(560).setHeight(150), 'On-site support request form');
}

/* ---------- Core ---------- */

function processSupportRequest_(req, opts) {
  opts = opts || {};
  const project = readTable_(SHEETS.PROJECTS).find(p => p['Project ID'] === req.projectId);
  if (!project) throw new Error('Unknown project: ' + req.projectId);
  const person = findPerson_(req.delegate) || {};
  const start = req.start instanceof Date ? req.start : parseIsoDate_(req.start);
  const end = req.end instanceof Date ? req.end : parseIsoDate_(req.end);
  const cost = estimateTripCost_(person['Home Base'], project['Site City'], start, end);

  const row = {
    'Request ID': opts.id || nextRequestId_(),
    'Submitted': opts.submitted || new Date(),
    'Project ID': project['Project ID'],
    'Site': project['Site City'],
    'Client': project.Client,
    'Requested By': req.requester,
    'Support Type': req.type,
    'Delegate': req.delegate,
    'Home Base': person['Home Base'] || '',
    'Start': start,
    'End': end,
    'Days': cost.days,
    'Urgency': String(req.urgency || '').indexOf('Urgent') === 0 ? 'Urgent' : 'Normal',
    'Notes': req.notes || '',
    'Status': opts.status || 'Registration requested',
    'Round Trip km': cost.km,
    'Per Diem PLN': cost.perDiem,
    'Hotel PLN': cost.hotel,
    'Travel PLN': cost.travel,
    'Budget PLN': cost.total,
    'CS Notified': opts.silent ? (opts.submitted || '') : new Date(),
    'Briefing Sent': opts.briefingSent || '',
  };
  appendObjects_(SHEETS.REQUESTS, [row]);

  if (!opts.silent) {
    notifyCsRegistration_(row, person, project);
    notifyCoordinator_(row);
  }
  return row;
}

function nextRequestId_() {
  const nums = readTable_(SHEETS.REQUESTS).map(r => Number(String(r['Request ID']).replace('SR-', '')) || 0);
  return 'SR-' + String((nums.length ? Math.max.apply(null, nums) : 0) + 1).padStart(4, '0');
}

/**
 * Simplified Polish business-trip costing (rates editable in Config):
 *  per diem  = calendar days × PER_DIEM_PLN (domestic dieta, full days)
 *  hotel     = nights × HOTEL_NIGHT_PLN (0 if the delegate lives in the site city)
 *  travel    = round-trip driving km × MILEAGE_PLN_PER_KM
 */
function estimateTripCost_(homeBase, siteCity, start, end) {
  const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const local = String(homeBase || '').toLowerCase() === String(siteCity || '').toLowerCase();
  const km = local ? 0 : Math.round(2 * drivingKm_(homeBase, siteCity));
  const perDiem = days * (Number(getConfig_('PER_DIEM_PLN')) || 45);
  const hotel = local ? 0 : (days - 1) * (Number(getConfig_('HOTEL_NIGHT_PLN')) || 350);
  const travel = Math.round(km * (Number(getConfig_('MILEAGE_PLN_PER_KM')) || 1.15));
  return { days: days, km: km, perDiem: perDiem, hotel: hotel, travel: travel, total: perDiem + hotel + travel };
}

/** One-way driving distance via Google Maps, cached; falls back to straight line × 1.25. */
function drivingKm_(from, to) {
  if (!from || !to) return 0;
  const key = 'km:' + from + '>' + to;
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) return Number(hit);
  let km = 0;
  try {
    const dir = Maps.newDirectionFinder().setOrigin(from + ', Europe').setDestination(to + ', Poland')
      .setMode(Maps.DirectionFinder.Mode.DRIVING).getDirections();
    km = dir.routes && dir.routes.length ? dir.routes[0].legs[0].distance.value / 1000 : 0;
  } catch (e) { km = 0; }
  if (!km) km = straightLineKm_(from, to) * 1.25;
  cache.put(key, String(Math.round(km)), 21600);
  return Math.round(km);
}

const CITY_COORDS = {
  'Warszawa': [52.23, 21.01], 'Kraków': [50.06, 19.94], 'Poznań': [52.41, 16.93], 'Łódź': [51.76, 19.46],
  'Wrocław': [51.11, 17.03], 'Gliwice': [50.29, 18.67], 'Stryków': [51.9, 19.6], 'Gdańsk': [54.35, 18.65],
  'Katowice': [50.26, 19.02], 'Szczecin': [53.43, 14.55], 'Bydgoszcz': [53.12, 18.0], 'Lublin': [51.25, 22.57],
  'Białystok': [53.13, 23.16], 'Utrecht': [52.09, 5.12], 'Berlin': [52.52, 13.4],
};

function straightLineKm_(a, b) {
  const p = CITY_COORDS[a], q = CITY_COORDS[b];
  if (!p || !q) return 300; // unknown city: assume a typical domestic trip
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(q[0] - p[0]), dLon = rad(q[1] - p[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(p[0])) * Math.cos(rad(q[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ---------- Notifications ---------- */

function dateRange_(a, b) {
  return fmt_(a, 'd MMM') + (fmt_(a) === fmt_(b) ? '' : ' – ' + fmt_(b, 'd MMM yyyy'));
}

function notifyCsRegistration_(row, person, project) {
  const details = [
    ['Full name', escapeHtml_(row.Delegate)],
    ['Company', escapeHtml_(getConfig_('COMPANY_NAME'))],
    ['Role', escapeHtml_(person.Role || '')],
    ['Phone', escapeHtml_(person.Phone || '')],
    ['Email', escapeHtml_(person.Email || '')],
    ['Vehicle plate', escapeHtml_(person['Car Plate'] || '– (no car)')],
    ['Electrical qualification', escapeHtml_(person['SEP Cert'] && person['SEP Cert'] !== 'No' ? 'SEP ' + person['SEP Cert'] : 'none')],
    ['Languages', escapeHtml_(person.Languages || '')],
    ['On site', dateRange_(row.Start, row.End) + ` (${row.Days} days)`],
  ];
  const html = `
    <h2 style="margin:0 0 4px">${row['Request ID']} · Site registration needed${row.Urgency === 'Urgent' ? ' <span style="color:#c5221f">(URGENT)</span>' : ''}</h2>
    <p style="margin:0 0 16px;color:#5f6368">${escapeHtml_(row.Client)} – ${escapeHtml_(row.Site)} · ${escapeHtml_(row['Support Type'])} · requested by ${escapeHtml_(row['Requested By'])}</p>
    <p>Please register the delegate below with the client's reception / security and confirm back.
       When done, set <b>Status = Registered</b> in the hub – the engineer is then briefed automatically.</p>
    ${htmlTable_(['Field', 'Value'], details)}
    ${row.Notes ? `<p><b>Tasks / notes:</b> ${escapeHtml_(row.Notes)}</p>` : ''}
    <p>${button_('Open PMO hub', ss_().getUrl())}</p>`;
  sendEmail_({
    to: getConfig_('CS_TEAM_EMAIL'),
    cc: emailOf_(row['Requested By']),
    subject: `[${row['Request ID']}] Register ${row.Delegate} at ${row.Client} ${row.Site}, ${dateRange_(row.Start, row.End)}`,
    html: html,
  });
}

function notifyCoordinator_(row) {
  const text = `${row.Urgency === 'Urgent' ? ':rotating_light:' : ':wrench:'} *${row['Request ID']}* new on-site request – ` +
    `${row.Delegate} → ${row.Client} ${row.Site}, ${dateRange_(row.Start, row.End)} (${row['Support Type']}). ` +
    `Budget ≈ ${row['Budget PLN']} PLN. CS asked to register the delegate.`;
  postSlack_('#onsite-coordination', text);
  sendEmail_({
    to: getConfig_('ONSITE_COORDINATOR_EMAIL'),
    subject: `[${row['Request ID']}] ${row.Urgency === 'Urgent' ? 'URGENT ' : ''}on-site request: ${row.Delegate} → ${row.Site}`,
    html: `<p>${escapeHtml_(text).replace(/\*/g, '')}</p><p>${button_('Open PMO hub', ss_().getUrl())}</p>`,
  });
}

function sendDelegateBriefing_(rowNum) {
  const r = readTable_(SHEETS.REQUESTS).find(x => x._row === rowNum);
  if (!r || r['Briefing Sent']) return;
  const project = readTable_(SHEETS.PROJECTS).find(p => p['Project ID'] === r['Project ID']) || {};
  const folder = readLinks_(SHEETS.PROJECTS, 'Project Folder')[(project._row || 2) - 2] || '';
  const lead = findPerson_(project['Site Lead']) || {};
  const first = String(r.Delegate).split(' ')[0];

  const rows = [
    ['Site', `${escapeHtml_(r.Client)}, ${escapeHtml_(r.Site)}`],
    ['Dates', dateRange_(r.Start, r.End) + ` (${r.Days} days)`],
    ['Task', escapeHtml_(r['Support Type'])],
    ['Site lead', `${escapeHtml_(project['Site Lead'] || '')} · ${escapeHtml_(lead.Phone || '')}`],
    ['PM', escapeHtml_(r['Requested By'])],
    ['Registration', 'Done by Customer Success – bring ID + PPE (S3 boots, hi-vis)'],
    ['Budget', `Per diem ${r['Per Diem PLN']} PLN · hotel ${r['Hotel PLN']} PLN · travel ${r['Travel PLN']} PLN (${r['Round Trip km']} km)`],
  ];
  sendEmail_({
    to: emailOf_(r.Delegate),
    cc: emailOf_(r['Requested By']),
    subject: `[${r['Request ID']}] You're confirmed: ${r.Client} ${r.Site}, ${dateRange_(r.Start, r.End)}`,
    html: `<h2 style="margin:0 0 12px">Site visit briefing – ${escapeHtml_(r['Request ID'])}</h2>
      <p>Hi ${escapeHtml_(first)}, you're registered on site. Everything you need:</p>
      ${htmlTable_(['', ''], rows)}
      ${r.Notes ? `<p><b>Tasks / notes:</b> ${escapeHtml_(r.Notes)}</p>` : ''}
      <p>${folder ? button_('Project folder', folder) : ''}${button_('PMO hub', ss_().getUrl())}</p>
      <p>Please submit the daily site report each evening. Safe travels!</p>`,
  });

  // Calendar entry (demo: own calendar only, no invites to fictional addresses)
  try {
    const demo = isDemoMode_();
    CalendarApp.getDefaultCalendar().createAllDayEvent(
      `${demo ? '[DEMO] ' : ''}${r['Request ID']} ${r.Delegate} on site – ${r.Client} ${r.Site}`,
      r.Start, addDays_(r.End, 1),
      { description: `${r['Support Type']}\n${r.Notes || ''}`, guests: demo ? '' : emailOf_(r.Delegate), sendInvites: !demo });
    log_('Calendar', r.Delegate, `${r['Request ID']} all-day event`, demo ? 'Created (own calendar, demo)' : 'Created + invite sent');
  } catch (e) {
    log_('Calendar', r.Delegate, `${r['Request ID']} all-day event`, 'FAILED: ' + e.message);
  }

  postSlack_('#onsite-coordination', `:white_check_mark: *${r['Request ID']}* ${r.Delegate} registered & briefed for ${r.Client} ${r.Site}, ${dateRange_(r.Start, r.End)}.`);
  setCell_(SHEETS.REQUESTS, rowNum, 'Status', 'Briefing sent');
  setCell_(SHEETS.REQUESTS, rowNum, 'Briefing Sent', new Date());
}
