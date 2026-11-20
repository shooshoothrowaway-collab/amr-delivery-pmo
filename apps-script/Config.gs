/**
 * Config.gs — single source of truth for sheet names, column layouts,
 * the standard AMR delivery phase model and editable settings.
 *
 * Design choice: code addresses columns by HEADER NAME, never by letter,
 * so PMs can reorder or add columns without breaking automations.
 */

const APP = {
  name: 'AMR Delivery PMO',
  version: '0.1.0',
};

const SHEETS = {
  DASHBOARD: 'Dashboard',
  PROJECTS: 'Projects',
  MILESTONES: 'Milestones',
  TIMELINE: 'Timeline',
  RISKS: 'Risks',
  REQUESTS: 'Support Requests',
  ENGINEERS: 'People',
  LISTS: 'Lists',
  CONFIG: 'Config',
  LOG: 'Log',
};

const HEADERS = {
  Projects: [
    'Project ID', 'Project Name', 'Client', 'Site City', 'Solution', 'AMR Count',
    'Project Manager', 'Site Lead', 'Start Date', 'Planned Go-Live',
    // ↓ computed by refreshAll() — do not edit by hand
    'Current Phase', 'Progress', 'Days Late', 'Forecast Go-Live', 'Open Risks', 'Health',
    'Project Folder', 'Created',
  ],
  Milestones: [
    'Project ID', 'Seq', 'Phase', 'Planned Start', 'Planned End', 'Actual End',
    'Status', '% Complete', 'Owner', 'Notes',
  ],
  Risks: [
    'Risk ID', 'Project ID', 'Type', 'Title', 'Category', 'Probability', 'Impact',
    'Score', 'Level', 'Owner', 'Due Date', 'Status', 'Mitigation / Next Action',
    'Raised', 'Last Escalated',
  ],
  People: [
    'Name', 'Role', 'Email', 'Phone', 'Home Base', 'Languages', 'SEP Cert',
    'Car Plate', 'Active',
  ],
  'Support Requests': [
    'Request ID', 'Submitted', 'Project ID', 'Site', 'Client', 'Requested By', 'Support Type', 'Delegate',
    'Home Base', 'Start', 'End', 'Days', 'Urgency', 'Notes', 'Status',
    'Round Trip km', 'Per Diem PLN', 'Hotel PLN', 'Travel PLN', 'Budget PLN', 'CS Notified', 'Briefing Sent',
  ],
  Config: ['Key', 'Value', 'Description'],
  Log: ['Timestamp', 'Channel', 'Recipient', 'Subject / Message', 'Result', 'Triggered By'],
};

/**
 * Standard delivery model for an AMR goods-to-person rollout.
 * days = planned duration in WORKING days (Polish public holidays excluded).
 * owner = which project role owns the phase by default.
 */
const PHASES = [
  { name: 'Kick-off & Site Survey',          days: 10, owner: 'PM' },
  { name: 'Layout & Design Freeze',          days: 15, owner: 'PM' },
  { name: 'Floor Prep & Infrastructure',     days: 15, owner: 'Site Lead' },
  { name: 'Hardware Delivery & Installation', days: 20, owner: 'Site Lead' },
  { name: 'Robot Commissioning & Mapping',   days: 10, owner: 'Site Lead' },
  { name: 'WMS/WES Integration & Testing',   days: 15, owner: 'PM' },
  { name: 'SIT / Pilot Operation',           days: 10, owner: 'PM' },
  { name: 'SAT & Customer Acceptance',       days: 5,  owner: 'PM' },
  { name: 'Go-Live & Hypercare',             days: 20, owner: 'Site Lead' },
];

/** Phase whose planned START is the contractual go-live date. */
const GO_LIVE_PHASE = 'Go-Live & Hypercare';

/** Standard Drive folder structure created for every new project. */
const PROJECT_SUBFOLDERS = [
  '01 Contract & Scope',
  '02 Site Survey',
  '03 Design & Layout',
  '04 Installation Records',
  '05 Commissioning',
  '06 Testing & Acceptance',
  '07 Handover & Lessons Learned',
];

const LISTS = {
  'Milestone Status': ['Not started', 'In progress', 'Blocked', 'Done'],
  'Risk Type': ['Risk', 'Issue'],
  'Risk Category': ['Technical', 'Schedule', 'Supplier', 'Site / Facility', 'Safety', 'Customer', 'Resources'],
  'Risk Status': ['Open', 'In progress', 'Closed'],
  'Rating 1-5': [1, 2, 3, 4, 5],
  // Common goods-to-person AMR solution families
  'Solution': ['Shelf-to-Person', 'Tote-to-Person', 'Pallet-to-Person', 'Robotic Sorting', 'Forklift Robots (pallet moving)'],
  // 10 largest Polish cities — offered in the New project dialog
  'City': ['Warszawa', 'Kraków', 'Wrocław', 'Łódź', 'Poznań', 'Gdańsk', 'Szczecin', 'Bydgoszcz', 'Lublin', 'Białystok'],
  'Role': ['Project Manager', 'Site Lead', 'Field Engineer', 'Integration Engineer', 'On-site Coordinator', 'Customer Success'],
};

/** Health thresholds — tune here, not in code. */
const HEALTH_RULES = {
  redDaysLate: 5,      // > 5 working days late → RED
  redRiskScore: 15,    // any open risk scoring ≥ 15 → RED
  amberRiskScore: 10,  // any open risk scoring ≥ 10 → AMBER
};

const COLORS = {
  // Palette: graphite, cool greys, sky-blue accent, lime highlight
  header: '#252626', headerText: '#ffffff', accent: '#009eee', lime: '#88ba00',
  GREEN: '#b7e1cd', AMBER: '#fce8b2', RED: '#f4c7c3', PLANNED: '#e8eaed', DONE: '#d9d9d9',
  barDone: '#93c47d', barActive: '#009eee', barPlanned: '#b3e1fa', barLate: '#e06666', today: '#fbbc04',
};

/** Default settings written to the Config tab by setup. */
const DEFAULT_CONFIG = [
  ['DEMO_MODE', 'TRUE', 'TRUE = every email is redirected to DEMO_RECIPIENT with a banner showing the real recipient.'],
  ['DEMO_RECIPIENT', '', 'Leave blank to use the account running the script.'],
  ['COMPANY_NAME', 'AMR Delivery Team', 'Sender name on outgoing emails.'],
  ['CS_TEAM_EMAIL', 'customer-success@example.com', 'Customer Success mailbox: receives delegate details for client site registration.'],
  ['ONSITE_COORDINATOR_EMAIL', 'onsite-coordination@example.com', 'On-site coordinator mailbox (also gets the Slack message).'],
  ['SLACK_WEBHOOK_URL', '', 'Optional Slack incoming-webhook URL. Blank = messages are written to the Log tab only.'],
  ['PER_DIEM_PLN', 45, 'Domestic per diem per day (PLN). Simplified: full days only.'],
  ['HOTEL_NIGHT_PLN', 350, 'Hotel budget per night (PLN).'],
  ['MILEAGE_PLN_PER_KM', 1.15, 'Car mileage rate (PLN/km).'],
  ['ROOT_FOLDER_ID', '', 'Filled in by setup: Drive folder that holds all project workspaces.'],
  ['FORM_ID', '', 'Filled in by setup: on-site support request Google Form.'],
  ['FORM_URL', '', 'Filled in by setup: link PMs use to request support.'],
];

/* ---------- Config access ---------- */

let CONFIG_CACHE_ = null;

function getConfig_(key) {
  if (!CONFIG_CACHE_) {
    CONFIG_CACHE_ = {};
    const sh = ss_().getSheetByName(SHEETS.CONFIG);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues()
        .forEach(([k, v]) => { if (k) CONFIG_CACHE_[k] = v; });
    }
  }
  const v = CONFIG_CACHE_[key];
  return v === undefined || v === null ? '' : v;
}

function setConfig_(key, value) {
  const sh = sheet_(SHEETS.CONFIG);
  const keys = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(r => r[0]);
  const idx = keys.indexOf(key);
  if (idx >= 0) sh.getRange(idx + 2, 2).setValue(value);
  else sh.appendRow([key, value, '']);
  CONFIG_CACHE_ = null;
}

function isDemoMode_() {
  const v = getConfig_('DEMO_MODE');
  return v === true || String(v).toUpperCase() === 'TRUE';
}
