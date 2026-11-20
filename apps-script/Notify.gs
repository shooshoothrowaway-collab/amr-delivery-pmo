/**
 * Notify.gs — every outgoing message goes through here, so that:
 *  1. demo mode can safely redirect all email to one inbox, and
 *  2. every notification is written to the Log tab (audit trail).
 */

function sendEmail_(opts) {
  const demo = isDemoMode_();
  const realTo = opts.to || '(no recipient)';
  const to = demo ? demoRecipient_() : opts.to;
  const subject = (demo ? '[DEMO] ' : '') + opts.subject;
  const banner = demo
    ? `<div style="background:#fff4ce;border:1px solid #f0c36d;padding:8px 12px;margin-bottom:16px;font:13px Arial">
         <b>Demo mode</b> — in production this email goes to <b>${escapeHtml_(realTo)}</b>
         ${opts.cc ? ' (cc ' + escapeHtml_(opts.cc) + ')' : ''}</div>`
    : '';

  const message = {
    to: to,
    subject: subject,
    htmlBody: banner + emailShell_(opts.html),
    name: getConfig_('COMPANY_NAME') || APP.name,
  };
  if (!demo && opts.cc) message.cc = opts.cc;

  try {
    if (!to) throw new Error('No recipient');
    MailApp.sendEmail(message);
    log_('Email', realTo, opts.subject, demo ? `Sent (demo → ${to})` : 'Sent');
  } catch (e) {
    log_('Email', realTo, opts.subject, 'FAILED: ' + e.message);
  }
}

/** Slack incoming webhook. Without a webhook configured the message is only logged. */
function postSlack_(channelLabel, text) {
  const url = getConfig_('SLACK_WEBHOOK_URL');
  if (!url) {
    log_('Slack', channelLabel, text, 'Logged only (no webhook configured)');
    return;
  }
  try {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ text: text }),
      muteHttpExceptions: true,
    });
    log_('Slack', channelLabel, text, `HTTP ${res.getResponseCode()}`);
  } catch (e) {
    log_('Slack', channelLabel, text, 'FAILED: ' + e.message);
  }
}

function demoRecipient_() {
  return getConfig_('DEMO_RECIPIENT') || Session.getEffectiveUser().getEmail();
}

function log_(channel, recipient, subject, result) {
  const sh = ss_().getSheetByName(SHEETS.LOG);
  if (!sh) return;
  let user = '';
  try { user = Session.getActiveUser().getEmail(); } catch (e) { /* trigger context */ }
  sh.insertRowAfter(1); // newest first
  sh.getRange(2, 1, 1, 6).setValues([[new Date(), channel, recipient, String(subject).slice(0, 500), result, user || 'automation']]);
  sh.getRange(2, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, 1, 1, 6).setFontWeight('normal').setBackground(null).setFontColor('#202124');
}

/* ---------- Email building blocks ---------- */

function emailShell_(inner) {
  return `<div style="font:14px/1.5 Arial,sans-serif;color:#202124;max-width:680px">${inner}
    <p style="color:#80868b;font-size:12px;margin-top:24px">Sent automatically by ${APP.name} v${APP.version}</p></div>`;
}

/** Renders rows of objects as a compact HTML table. */
function htmlTable_(headers, rows) {
  const th = headers.map(h => `<th style="text-align:left;background:${COLORS.header};color:#fff;padding:6px 8px;font-size:12px">${escapeHtml_(h)}</th>`).join('');
  const tr = rows.map(r => '<tr>' + r.map(c => `<td style="padding:6px 8px;border-bottom:1px solid #e0e0e0;font-size:12px">${c}</td>`).join('') + '</tr>').join('');
  return `<table style="border-collapse:collapse;width:100%">${'<tr>' + th + '</tr>'}${tr}</table>`;
}

function button_(text, url) {
  return `<a href="${url}" style="display:inline-block;background:#009eee;color:#fff;text-decoration:none;padding:8px 14px;border-radius:4px;margin:4px 6px 4px 0;font-size:13px">${escapeHtml_(text)}</a>`;
}

/** Menu action: proves the email + Slack pipeline works before a live demo. */
function sendTestNotification() {
  sendEmail_({
    to: 'pm.test@example.com',
    subject: 'Test notification',
    html: `<p>If you can read this, email automation works. Time: ${fmt_(new Date(), 'yyyy-MM-dd HH:mm')}</p>`,
  });
  postSlack_('#onsite-coordination', ':white_check_mark: Test message from ' + APP.name);
  ss_().toast('Test email + Slack message sent. Check the Log tab.', APP.name, 5);
}
