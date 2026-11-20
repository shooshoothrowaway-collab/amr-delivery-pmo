/**
 * Utils.gs — sheet I/O by header name, and working-day date maths
 * with Polish public holidays (so schedules match how sites actually work).
 */

/* ---------- Spreadsheet helpers ---------- */

/**
 * The hub spreadsheet. In menus/triggers it's the active one; in the web app
 * (doGet) there is no active sheet, so we fall back to the ID saved by setup/onOpen.
 */
function ss_() {
  const active = SpreadsheetApp.getActive();
  if (active) return active;
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  if (!id) throw new Error('Spreadsheet ID unknown – open the sheet once so onOpen can store it.');
  return SpreadsheetApp.openById(id);
}

function rememberSpreadsheetId_() {
  const active = SpreadsheetApp.getActive();
  if (active) PropertiesService.getScriptProperties().setProperty('SS_ID', active.getId());
}

/** Link URLs of a column (rich-text links), indexed like readTable_ rows (row 2 = index 0). */
function readLinks_(name, header) {
  const sh = sheet_(name);
  const col = headersOf_(sh).indexOf(header) + 1;
  if (col < 1 || sh.getLastRow() < 2) return [];
  return sh.getRange(2, col, sh.getLastRow() - 1, 1).getRichTextValues()
    .map(r => (r[0] && r[0].getLinkUrl()) || '');
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error(`Sheet "${name}" not found. Run PMO → Setup / reset demo first.`);
  return sh;
}

function getOrCreateSheet_(name) {
  return ss_().getSheetByName(name) || ss_().insertSheet(name);
}

function headersOf_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
}

/** Reads a tab into objects keyed by header. Each object keeps its sheet row in _row. */
function readTable_(name) {
  const sh = sheet_(name);
  if (sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values.shift();
  return values
    .map((r, i) => {
      const o = { _row: i + 2 };
      headers.forEach((h, j) => { o[h] = r[j]; });
      return o;
    })
    .filter(o => headers.some(h => o[h] !== '' && o[h] !== null));
}

/** Appends objects as rows, mapping keys onto the tab's current headers. Returns first row written. */
function appendObjects_(name, objs) {
  if (!objs.length) return null;
  const sh = sheet_(name);
  const headers = headersOf_(sh);
  const rows = objs.map(o => headers.map(h => (o[h] === undefined || o[h] === null ? '' : o[h])));
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, headers.length).setValues(rows);
  return start;
}

/** Writes a whole column (rows 2..n+1) by header name in one call. */
function writeColumn_(sh, header, values) {
  const col = headersOf_(sh).indexOf(header) + 1;
  if (col < 1) throw new Error(`Column "${header}" not found on ${sh.getName()}`);
  if (!values.length) return;
  sh.getRange(2, col, values.length, 1).setValues(values.map(v => [v]));
}

function setCell_(name, row, header, value) {
  const sh = sheet_(name);
  const col = headersOf_(sh).indexOf(header) + 1;
  if (col < 1) throw new Error(`Column "${header}" not found on ${name}`);
  sh.getRange(row, col).setValue(value);
}

function setLink_(name, row, header, text, url) {
  const sh = sheet_(name);
  const col = headersOf_(sh).indexOf(header) + 1;
  const rt = SpreadsheetApp.newRichTextValue().setText(text).setLinkUrl(url).build();
  sh.getRange(row, col).setRichTextValue(rt);
}

/* ---------- Dates ---------- */

const TZ = 'Europe/Warsaw';

function today_() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays_(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function fmt_(d, pattern) {
  if (!(d instanceof Date)) return '';
  return Utilities.formatDate(d, TZ, pattern || 'yyyy-MM-dd'); // fixed TZ: no manifest needed
}

/** 'yyyy-MM-dd' → local Date at midnight (avoids the UTC shift of new Date(string)). */
function parseIsoDate_(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Easter Sunday (Gregorian), anonymous algorithm — needed for movable Polish holidays. */
function easterSunday_(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

const HOLIDAY_CACHE_ = {};

/** Polish statutory non-working days for a year, as a Set of 'yyyy-MM-dd'. */
function polishHolidays_(y) {
  if (HOLIDAY_CACHE_[y]) return HOLIDAY_CACHE_[y];
  const easter = easterSunday_(y);
  const days = [
    new Date(y, 0, 1),  new Date(y, 0, 6),            // New Year, Epiphany
    easter, addDays_(easter, 1),                       // Easter Sunday + Monday
    new Date(y, 4, 1),  new Date(y, 4, 3),            // Labour Day, Constitution Day
    addDays_(easter, 49), addDays_(easter, 60),       // Pentecost, Corpus Christi
    new Date(y, 7, 15), new Date(y, 10, 1), new Date(y, 10, 11), // Assumption, All Saints, Independence
    new Date(y, 11, 24), new Date(y, 11, 25), new Date(y, 11, 26), // Christmas Eve (since 2025), Christmas
  ];
  HOLIDAY_CACHE_[y] = new Set(days.map(d => fmt_(d)));
  return HOLIDAY_CACHE_[y];
}

function isWorkingDay_(d) {
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !polishHolidays_(d.getFullYear()).has(fmt_(d));
}

function nextWorkingDay_(d) {
  let r = new Date(d);
  while (!isWorkingDay_(r)) r = addDays_(r, 1);
  return r;
}

/** Last day of a task that starts on `start` and lasts `n` working days. */
function endAfterWorkingDays_(start, n) {
  let r = nextWorkingDay_(start);
  let count = 1;
  while (count < n) {
    r = addDays_(r, 1);
    if (isWorkingDay_(r)) count++;
  }
  return r;
}

/** Moves a date forward by n working days (n = 0 returns the date unchanged). */
function addWorkingDays_(d, n) {
  let r = new Date(d);
  let count = 0;
  while (count < n) {
    r = addDays_(r, 1);
    if (isWorkingDay_(r)) count++;
  }
  return r;
}

/** Working days from a to b, both inclusive (0 if b < a). */
function countWorkingDays_(a, b) {
  let n = 0;
  for (let d = new Date(a); d <= b; d = addDays_(d, 1)) if (isWorkingDay_(d)) n++;
  return n;
}

function mondayOf_(d) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  const dow = r.getDay();
  return addDays_(r, dow === 0 ? -6 : 1 - dow);
}

/* ---------- Misc ---------- */

function escapeHtml_(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function findPerson_(name) {
  return readTable_(SHEETS.ENGINEERS).find(p => p.Name === name) || null;
}

function emailOf_(name) {
  const p = findPerson_(name);
  return p ? p.Email : '';
}
