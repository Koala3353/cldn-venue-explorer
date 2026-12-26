/**
 * HE Venue Explorer - email kit.
 *
 * Every email the project sends is built here, so they share one look:
 * near-black ink, Ateneo Blue as the one accent, a white card on a light grey page.
 *
 * Email apps are not browsers. Gmail strips <svg>, <style> in some places,
 * flexbox, grid and data: images, so everything is built from tables with
 * inline styles. The logo is a tiny calendar made of table cells, which
 * renders the same in Gmail, Apple Mail and Outlook. Each email also has a
 * plain-text version for clients that don't show HTML.
 */

const EMAIL = Object.freeze({
  senderName: 'HE Venue Explorer',
  navy: '#17191c',
  ink2: '#5a5f66',
  muted: '#8a8e94',
  lime: '#001196',
  limeSoft: '#e8ecff',
  limeText: '#001196',
  page: '#f1f1ef',
  card: '#ffffff',
  line: '#e4e4e1',
  sunk: '#f6f6f4',
  bad: '#b42318',
  badSoft: '#ffe4e0',
  font: "'Geist','Helvetica Neue',Helvetica,Arial,sans-serif",
  mono: "'Geist Mono','SF Mono',Menlo,Consolas,monospace",
});


/** Sends one email built with emailLayout_. options: { to, replyTo, subject, html, text, cc } */
function sendDesignedEmail_(options) {
  MailApp.sendEmail({
    to: options.to,
    cc: options.cc || undefined,
    replyTo: options.replyTo || undefined,
    subject: options.subject,
    body: options.text,
    htmlBody: options.html,
    name: EMAIL.senderName,
  });
}


/** Escapes text for HTML and keeps line breaks. */
function emailText_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    .replace(/\r?\n/g, '<br>');
}


/**
 * The page around every email.
 * parts: { preheader, badge, title, intro, body (html), cta: { label, url }, note, footer }
 */
function emailLayout_(parts) {
  const E = EMAIL;
  const badge = parts.badge
    ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px"><tr>' +
      '<td style="background:' + (parts.badgeTone === 'bad' ? E.badSoft : E.limeSoft) + ';color:' + (parts.badgeTone === 'bad' ? E.bad : E.limeText) +
      ';font:700 11px/1 ' + E.font + ';letter-spacing:.08em;text-transform:uppercase;padding:7px 11px;border-radius:99px">' + emailText_(parts.badge) + '</td></tr></table>'
    : '';
  const cta = parts.cta ? emailButton_(parts.cta.label, parts.cta.url) : '';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">' +
    '<title>' + emailText_(parts.title) + '</title></head>' +
    '<body style="margin:0;padding:0;background:' + E.page + ';-webkit-text-size-adjust:100%">' +
    // Preview text in the inbox list; hidden in the email itself.
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + E.page + '">' + emailText_(parts.preheader || '') +
      '&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + E.page + '">' +
    '<tr><td align="center" style="padding:32px 14px">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">' +
        // Header: logo and wordmark
        '<tr><td style="padding:0 6px 18px">' + emailLogo_() + '</td></tr>' +
        // Card
        '<tr><td style="background:' + E.card + ';border:1px solid ' + E.line + ';border-radius:22px;overflow:hidden">' +
          // Lime strip across the top of the card
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
            '<td style="height:6px;line-height:6px;font-size:0;background:' + E.lime + '">&nbsp;</td>' +
            '<td width="22%" style="height:6px;line-height:6px;font-size:0;background:' + E.navy + '">&nbsp;</td></tr></table>' +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:34px 34px 30px">' +
            badge +
            '<h1 style="margin:0 0 12px;font:800 28px/1.15 ' + E.font + ';letter-spacing:-.02em;color:' + E.navy + '">' + emailText_(parts.title) + '</h1>' +
            (parts.intro ? '<p style="margin:0 0 22px;font:400 16px/1.6 ' + E.font + ';color:' + E.ink2 + '">' + parts.intro + '</p>' : '') +
            (parts.body || '') +
            cta +
            (parts.note ? '<p style="margin:24px 0 0;font:400 13px/1.6 ' + E.font + ';color:' + E.muted + '">' + parts.note + '</p>' : '') +
          '</td></tr></table>' +
        '</td></tr>' +
        // Footer
        '<tr><td style="padding:22px 10px 0;font:400 12px/1.6 ' + E.font + ';color:' + E.muted + ';text-align:center">' +
          (parts.footer || 'Sent by HE Venue Explorer, a student-made tool for finding free rooms at the Ateneo HE venues.') +
          '<br>Made by Keene Brigado. Special thanks to David Yu.' +
        '</td></tr>' +
      '</table>' +
    '</td></tr></table></body></html>';
}


/** A tiny calendar made of table cells, with the wordmark beside it. */
function emailLogo_() {
  const E = EMAIL;
  const cell = function (color) {
    return '<td width="7" height="6" style="width:7px;height:6px;line-height:6px;font-size:0;background:' + color + ';border-radius:2px">&nbsp;</td>';
  };
  const gap = '<td width="3" style="width:3px;font-size:0">&nbsp;</td>';
  const icon =
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="background:' + E.navy + ';border-radius:9px">' +
      '<tr><td style="padding:9px 7px 7px">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0">' +
          '<tr>' + cell('#3a3d42') + gap + cell(E.lime) + gap + cell('#3a3d42') + '</tr>' +
          '<tr><td colspan="5" style="height:3px;font-size:0;line-height:3px">&nbsp;</td></tr>' +
          '<tr>' + cell(E.lime) + gap + cell('#3a3d42') + gap + cell(E.lime) + '</tr>' +
        '</table>' +
      '</td></tr></table>';
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td valign="middle">' + icon + '</td>' +
    '<td valign="middle" style="padding-left:10px;font:800 17px/1 ' + E.font + ';letter-spacing:-.02em;color:' + E.navy + '">Venue Explorer</td>' +
  '</tr></table>';
}


/** A button that works in every email app, Outlook included. */
function emailButton_(label, url) {
  const E = EMAIL;
  if (!url) return '';
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0"><tr>' +
    '<td align="center" bgcolor="' + E.navy + '" style="border-radius:99px;background:' + E.navy + '">' +
      '<a href="' + emailText_(url) + '" target="_blank" style="display:inline-block;padding:14px 26px;font:700 15px/1 ' + E.font +
        ';color:#ffffff;text-decoration:none;border-radius:99px">' + emailText_(label) + ' &rarr;</a>' +
    '</td></tr></table>';
}


/** Label and value rows inside a soft panel. rows: [[label, value(text)], ...] */
function emailDetails_(rows, title) {
  const E = EMAIL;
  const body = rows.filter(function (r) { return r && r[1] !== undefined && r[1] !== null && String(r[1]) !== ''; }).map(function (r, i) {
    return '<tr>' +
      '<td valign="top" style="padding:11px 0;' + (i ? 'border-top:1px solid ' + E.line + ';' : '') + 'width:38%;font:600 13px/1.5 ' + E.font + ';color:' + E.muted + '">' + emailText_(r[0]) + '</td>' +
      '<td valign="top" style="padding:11px 0;' + (i ? 'border-top:1px solid ' + E.line + ';' : '') + 'font:600 14px/1.5 ' + E.font + ';color:' + E.navy + ';word-break:break-word">' + emailText_(r[1]) + '</td>' +
    '</tr>';
  }).join('');
  return (title ? '<p style="margin:0 0 8px;font:700 12px/1 ' + E.font + ';letter-spacing:.06em;text-transform:uppercase;color:' + E.muted + '">' + emailText_(title) + '</p>' : '') +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + E.sunk + ';border-radius:16px;margin:0 0 18px">' +
      '<tr><td style="padding:6px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + body + '</table></td></tr>' +
    '</table>';
}


/** Someone's own words, set off with a lime rule. */
function emailQuote_(text, title) {
  const E = EMAIL;
  return (title ? '<p style="margin:0 0 8px;font:700 12px/1 ' + E.font + ';letter-spacing:.06em;text-transform:uppercase;color:' + E.muted + '">' + emailText_(title) + '</p>' : '') +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px"><tr>' +
      '<td width="4" style="width:4px;background:' + E.lime + ';border-radius:4px;font-size:0">&nbsp;</td>' +
      '<td style="padding:4px 0 4px 16px;font:400 15px/1.65 ' + E.font + ';color:' + E.navy + '">' + emailText_(text) + '</td>' +
    '</tr></table>';
}


/** The access key, big and easy to copy. */
function emailKeyBlock_(key) {
  const E = EMAIL;
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px"><tr>' +
    '<td align="center" style="background:' + E.navy + ';border-radius:18px;padding:26px 16px">' +
      '<p style="margin:0 0 10px;font:700 11px/1 ' + E.font + ';letter-spacing:.14em;text-transform:uppercase;color:#9aa4c4">Your access key</p>' +
      '<p style="margin:0;font:700 26px/1.2 ' + E.mono + ';letter-spacing:.08em;color:#9fb0ff;word-break:break-all">' + emailText_(key) + '</p>' +
    '</td></tr></table>';
}


/** Numbered steps. steps: [html, ...] */
function emailSteps_(steps) {
  const E = EMAIL;
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px">' +
    steps.map(function (step, i) {
      return '<tr>' +
        '<td width="34" valign="top" style="padding:0 0 14px">' +
          '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
            '<td width="26" height="26" align="center" style="width:26px;height:26px;border-radius:99px;background:' + E.lime + ';font:800 13px/26px ' + E.font + ';color:#ffffff">' + (i + 1) + '</td>' +
          '</tr></table>' +
        '</td>' +
        '<td valign="top" style="padding:3px 0 14px 8px;font:400 15px/1.55 ' + E.font + ';color:' + E.ink2 + '">' + step + '</td>' +
      '</tr>';
    }).join('') + '</table>';
}


// --- THE EMAILS ---

/** To the owner: someone asked for a Pro key. */
function emailAccessRequestToOwner_(account, request, backendUrl) {
  const html = emailLayout_({
    preheader: request.name + ' from ' + request.organization + ' wants a Pro key.',
    badge: 'New Pro request',
    title: request.name + ' wants a Pro key',
    intro: emailText_(request.organization) + (request.role ? ', ' + emailText_(request.role) : '') + '. Reply to this email to reach them directly.',
    body: emailDetails_([
      ['Name', request.name], ['Account', account.email], ['Organization', request.organization],
      ['Role', request.role || 'Not given'], ['Contact number', request.contact || 'Not given'],
    ]) + emailQuote_(request.purpose, 'What they need it for') +
      emailSteps_([
        'Open the <strong style="color:' + EMAIL.navy + '">Requests</strong> tab and set Status to <strong style="color:' + EMAIL.navy + '">Approve</strong>.',
        'The key is emailed to them within a few seconds and the row changes to <strong style="color:' + EMAIL.navy + '">Sent</strong>.',
      ]),
    cta: backendUrl ? { label: 'Open the Requests tab', url: backendUrl } : null,
  });
  const text = [
    'New Pro access request', '',
    'Name: ' + request.name, 'Account: ' + account.email, 'Organization: ' + request.organization,
    'Role: ' + (request.role || '-'), 'Contact number: ' + (request.contact || '-'), '',
    'What they need it for:', request.purpose, '',
    'To approve: open the Requests tab and set Status to Approve. The key is emailed to them right away.', backendUrl || '',
  ].join('\n');
  return { subject: 'Pro request: ' + request.name + ' (' + request.organization + ')', html: html, text: text };
}


/** To the student: we got your request. */
function emailAccessRequestReceipt_(account, request, portalUrl) {
  const html = emailLayout_({
    preheader: 'Your Pro request is in. If it is approved, your key arrives in this inbox.',
    badge: 'Request received',
    title: 'Thanks, ' + firstName_(request.name) + '. Your request is in.',
    intro: 'We got your request for HE Venue Explorer Pro. Requests are checked by hand, usually within a few days.',
    body: emailDetails_([['Organization', request.organization], ['Account', account.email]], 'What you sent') +
      emailSteps_([
        'If it is approved, a key like <span style="font-family:' + EMAIL.mono + ';color:' + EMAIL.navy + '">HEVX-XXXX-XXXX-XXXX</span> is emailed here.',
        'Open the portal, go to <strong style="color:' + EMAIL.navy + '">Plan</strong>, and paste it.',
        'The key only works with ' + emailText_(account.email) + '.',
      ]),
    cta: portalUrl ? { label: 'Open the portal', url: portalUrl } : null,
    note: 'You can keep using the free plan while you wait.',
  });
  const text = [
    'Hi ' + firstName_(request.name) + ',', '',
    'We got your request for HE Venue Explorer Pro. Requests are checked by hand, usually within a few days.',
    'If it is approved, your key is emailed to ' + account.email + '. Paste it on the Plan page.', '',
    portalUrl || '',
  ].join('\n');
  return { subject: 'We got your Pro request', html: html, text: text };
}


/** To the student: here is your key. */
function emailAccessKey_(name, email, key, portalUrl) {
  const planUrl = portalUrl ? portalUrl + '?view=access' : '';
  const html = emailLayout_({
    preheader: 'Your HE Venue Explorer Pro key is inside. It only works with ' + email + '.',
    badge: 'Pro unlocked',
    title: 'Your Pro key is here, ' + firstName_(name) + '.',
    intro: 'Pro gives you 14-day searches, saved org profiles and a CFMO request form that fills itself in.',
    body: emailKeyBlock_(key) +
      emailSteps_([
        'Open the portal and go to <strong style="color:' + EMAIL.navy + '">Plan</strong>.',
        'Paste the key under <strong style="color:' + EMAIL.navy + '">Have a key?</strong> and press Unlock Pro.',
        'The key is now tied to ' + emailText_(email) + ' and won\'t work for anyone else.',
      ]),
    cta: planUrl ? { label: 'Unlock Pro', url: planUrl } : null,
    note: 'Keep the key to yourself. If it stops working, reply to this email.',
  });
  const text = [
    'Hi ' + firstName_(name) + ',', '',
    'Your Pro access key for HE Venue Explorer:', '', '    ' + key, '',
    'It only works with ' + email + '.',
    'Open the portal, go to Plan, and paste the key.', planUrl, '',
    'Keep the key to yourself. If it stops working, reply to this email.',
  ].join('\n');
  return { subject: 'Your HE Venue Explorer Pro key', html: html, text: text };
}


/** To the owner: someone reported an issue. */
function emailIssueToOwner_(account, issue) {
  const html = emailLayout_({
    preheader: issue.category + ': ' + issue.message.slice(0, 90),
    badge: issue.category,
    badgeTone: issue.kind === 'bug' || issue.kind === 'form' ? 'bad' : 'ok',
    title: 'New issue ' + issue.id,
    intro: 'From ' + emailText_(account.email) + ' on the ' + emailText_(issue.pageLabel) + ' page. Reply to this email to answer them.',
    body: emailQuote_(issue.message, 'What happened') +
      emailDetails_([
        ['Reported by', account.email], ['Plan', account.plan === 'pro' ? 'Pro' : 'Free'], ['Page', issue.pageLabel],
        ['When', issue.when], ['Last error', issue.lastError], ['Browser', issue.browser], ['Screen', issue.screen],
      ], 'Details'),
    note: 'Issue ID ' + emailText_(issue.id) + '. It is also logged in the Issues tab of the access sheet.',
  });
  const text = [
    'New issue ' + issue.id + ' (' + issue.category + ')', '',
    'From: ' + account.email + ' (' + account.plan + ')', 'Page: ' + issue.pageLabel, 'When: ' + issue.when, '',
    issue.message, '',
    issue.lastError ? 'Last error: ' + issue.lastError : '', issue.browser ? 'Browser: ' + issue.browser : '',
    issue.screen ? 'Screen: ' + issue.screen : '',
  ].filter(function (line, i, all) { return line !== '' || all[i - 1] !== ''; }).join('\n');
  return { subject: '[' + issue.category + '] ' + issue.message.replace(/\s+/g, ' ').slice(0, 60) + ' (' + issue.id + ')', html: html, text: text };
}


/** To the reporter, if they asked for a copy. */
function emailIssueReceipt_(account, issue, portalUrl) {
  const html = emailLayout_({
    preheader: 'We got your report ' + issue.id + '. Thanks for flagging it.',
    badge: 'Report received',
    title: 'Thanks for the heads-up.',
    intro: 'Your report is with the person who runs HE Venue Explorer. If they need more details, they will reply to this email.',
    body: emailQuote_(issue.message, 'What you sent') +
      emailDetails_([['Report ID', issue.id], ['Type', issue.category], ['Page', issue.pageLabel], ['Sent', issue.when]]),
    cta: portalUrl ? { label: 'Back to the portal', url: portalUrl } : null,
  });
  const text = [
    'Thanks for the heads-up.', '',
    'Your report ' + issue.id + ' (' + issue.category + ') was sent:', '', issue.message, '',
    'If more details are needed, you will get a reply to this email.', portalUrl || '',
  ].join('\n');
  return { subject: 'We got your report (' + issue.id + ')', html: html, text: text };
}


/** "Fri, Jan 8, 4:30 PM to 6:00 PM" from a reminder or watch row. */
function emailWhen_(row) {
  const day = parseDialogDateTime_(row.Date, '00:00');
  const time = function (text) { const t = parseTimeText_(text); return t ? clockText_(t.hour, t.minute) : ''; };
  return (day ? Utilities.formatDate(day, Session.getScriptTimeZone(), 'EEE, MMM d') : row.Date) + ', ' + time(row.Start) + ' to ' + time(row.End);
}


/** To the student: the CFMO form opens soon and their request is ready. free: true, false or null (unknown). */
function emailFormReminder_(row, free, backupFree, portalUrl) {
  const when = emailWhen_(row);
  const backup = row['Backup room'] && row['Backup link'] ? row['Backup room'] : '';
  const useBackup = free === false && backup && backupFree !== false;
  const status = free === true ? row.Venue + ' was still free when I sent this.'
    : free === false ? row.Venue + ' was booked by someone else.' + (useBackup ? ' Your backup, ' + backup + ', ' + (backupFree ? 'is still free.' : 'may still be free.') : ' Pick another room before you send this.')
    : 'I could not check the calendar just now, so check the room before you send.';
  const link = useBackup ? row['Backup link'] : row['Form link'];
  const findUrl = portalUrl ? portalUrl + '?view=rooms&state=' + encodeURIComponent(JSON.stringify({ day: row.Date, a: minuteOf_(row.Start), b: minuteOf_(row.End) })) : '';
  const cta = free === false && !useBackup ? { label: 'Find another room', url: findUrl || row['Form link'] }
    : { label: useBackup ? 'Open the form for ' + backup : 'Open your filled form', url: link };
  const html = emailLayout_({
    preheader: status,
    badge: free === false ? 'Room taken' : 'Form opens soon',
    badgeTone: free === false ? 'bad' : '',
    title: free === false ? row.Venue + ' got booked' : 'Your request is ready to send',
    intro: emailText_(status) + ' The CFMO form opens in a few minutes and takes the first ' + REQUEST_FORM.intake.dailyCap + ' requests a day.',
    body: emailDetails_([['Event', row.Event], ['Room', row.Venue], ['When', when], ['Backup', backup]], 'Your request'),
    cta: cta,
    note: 'Answer the Conforme question yourself, then press Submit. If the form says it is closed, wait for the opening time and reload it.',
    footer: 'You asked for this reminder on HE Venue Explorer.',
  });
  const text = [status, '', row.Event, row.Venue + ', ' + when, '', cta.label + ':', cta.url, '',
    'The form takes the first ' + REQUEST_FORM.intake.dailyCap + ' requests a day. Answer the Conforme question yourself, then submit.'].join('\n');
  return { subject: free === false ? row.Venue + ' got booked: ' + row.Event : 'Ready to send: ' + row.Event + ', ' + row.Venue, html: html, text: text };
}


/** To the student: a room they were watching opened up. */
function emailRoomFree_(row, portalUrl) {
  const when = emailWhen_(row);
  const url = portalUrl ? portalUrl + '?view=rooms&state=' + encodeURIComponent(JSON.stringify({ day: row.Date, a: minuteOf_(row.Start), b: minuteOf_(row.End), q: row.Venue })) : '';
  const html = emailLayout_({
    preheader: row.Venue + ' is free on ' + when + '.',
    badge: 'Room is free',
    title: row.Venue + ' just opened up',
    intro: 'The booking you were waiting on is gone from the CFMO calendar. Others can see it too, so send your request soon.',
    body: emailDetails_([['Room', row.Venue], ['When', when]]),
    cta: url ? { label: 'Book it', url: url } : null,
    note: 'I stopped watching this room. Watch it again from the portal if you need to.',
    footer: 'You asked HE Venue Explorer to watch this room.',
  });
  return { subject: row.Venue + ' is free: ' + when, html: html, text: [row.Venue + ' is free on ' + when + '.', '', url].join('\n') };
}


function firstName_(name) {
  const text = normalizedText_(name);
  // "Chua, Jay Miguel" -> "Jay"; "Jay Miguel Chua" -> "Jay"
  const part = text.indexOf(',') !== -1 ? text.split(',')[1] : text;
  return normalizedText_(part).split(' ')[0] || 'there';
}


/** To the student, once: a few days have passed since they sent a request. */
function emailFollowUp_(row, portalUrl) {
  const when = emailWhen_(row);
  const url = portalUrl ? portalUrl + '?view=requests' : '';
  const html = emailLayout_({
    preheader: row.Event + ', ' + row.Venue + ', ' + when,
    badge: 'Checking in',
    title: 'Did CFMO reply yet?',
    intro: 'You opened the CFMO form for this on ' + emailText_(emailDay_(row.Created.slice(0, 10))) + '. If they answered, mark it Approved or Declined.',
    body: emailDetails_([['Event', row.Event], ['Room', row.Venue], ['When', when]]),
    cta: url ? { label: 'Mark the answer', url: url } : null,
    note: 'Your answer also shows which rooms usually get approved. If CFMO is still quiet, follow up with them before the event.',
    footer: 'HE Venue Explorer sends this once for each request.',
  });
  return { subject: 'Did CFMO reply? ' + row.Event + ', ' + row.Venue, html: html,
    text: ['Did CFMO reply yet?', '', row.Event, row.Venue + ', ' + when, '', 'Mark the answer:', url].join('\n') };
}


function emailDay_(dateText) {
  const day = parseDialogDateTime_(dateText, '00:00');
  return day ? Utilities.formatDate(day, Session.getScriptTimeZone(), 'EEE, MMM d') : dateText;
}


/** Owner tool: emails one sample of each design to the notify address. */
function sendEmailPreviews() {
  assertOwner_();
  const to = PropertiesService.getScriptProperties().getProperty(ACCESS.properties.notify) || ACCESS.defaultNotifyEmail;
  const portalUrl = ScriptApp.getService().getUrl();
  const account = { email: 'juan.delacruz@student.ateneo.edu', plan: 'free' };
  const request = { name: 'Juan Dela Cruz', organization: 'Ateneo MEA', role: 'Logistics head', contact: '09171234567',
    purpose: 'Weekly GA bookings and room requests for our core team activities.' };
  const issue = { id: 'HE-SAMPLE', kind: 'bug', category: 'Something is broken', pageLabel: 'Find a slot',
    message: 'Sample report: the search kept loading for CTC rooms on Friday.', when: new Date().toString(),
    lastError: '', browser: 'Chrome on macOS', screen: '1440x900' };
  const sample = { Event: 'Core team GA', Venue: 'CTC 102', Date: datePlus_(todayText_(), 7), Start: '16:30', End: '18:00',
    'Form link': REQUEST_FORM.defaultUrl, 'Backup room': 'SOM 303', 'Backup link': REQUEST_FORM.defaultUrl };
  [
    emailAccessRequestToOwner_(account, request, 'https://docs.google.com/spreadsheets/'),
    emailAccessRequestReceipt_(account, request, portalUrl),
    emailAccessKey_(request.name, account.email, 'HEVX-SAMP-LEKE-Y000', portalUrl),
    emailIssueToOwner_(account, issue),
    emailIssueReceipt_(account, issue, portalUrl),
    emailFormReminder_(sample, true, null, portalUrl),
    emailRoomFree_(sample, portalUrl),
    emailFollowUp_(Object.assign({ Created: datePlus_(todayText_(), -3) + ' 09:05' }, sample), portalUrl),
  ].forEach(function (mail) {
    sendDesignedEmail_({ to: to, subject: '[Preview] ' + mail.subject, html: mail.html, text: mail.text });
  });
  SpreadsheetApp.getActiveSpreadsheet().toast('Sent 8 sample emails to ' + to + '.', 'Email previews', 6);
}


/**
 * Owner's daily report. rows follow ACTIVITY.header; all is the whole log,
 * used to compare with other days. What needs a look comes first.
 */
function emailActivityReport_(rows, to, all, links) {
  const E = EMAIL, F = E.font;
  const tz = Session.getScriptTimeZone();
  const fmt = function (d, p) { return Utilities.formatDate(d, tz, p); };
  const many = function (n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); };
  const done = rows.filter(function (r) { return r[4] === 'ok'; });
  const kind = function (k) { return done.filter(function (r) { return r[3] === k; }); };
  const forms = kind('link'), searches = kind('search');
  const outside = forms.filter(function (r) { return r[8] === 'Yes'; });
  const home = forms.filter(function (r) { return r[8] !== 'Yes'; });
  const refused = rows.filter(function (r) { return r[4] === 'refused'; }).length;
  const countPeople = function (list) { const o = {}; list.forEach(function (r) { if (r[1]) o[r[1]] = true; }); return Object.keys(o).length; };
  const people = countPeople(rows);
  const name = function (email) { return String(email).split('@')[0]; };

  // The same error from several people is one problem.
  const problems = {};
  rows.filter(function (r) { return r[4] === 'error'; }).forEach(function (r) {
    const text = String(r[9]).replace(/^.*?Error: /, '').slice(0, 220) || 'Unknown error';
    const p = problems[text] = problems[text] || { text: text, rows: [] };
    p.rows.push(r);
  });
  const errors = Object.keys(problems).map(function (k) { return problems[k]; }).sort(function (a, b) { return b.rows.length - a.rows.length; });

  // Room, day and time of a form, from "2027-01-20 16:30-18:00".
  const slot = function (r) {
    const m = /^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2})-(\d{2}:\d{2}))?/.exec(String(r[6]));
    const day = m && parseDialogDateTime_(m[1], '00:00');
    return { month: day ? fmt(day, 'MMM') : '', date: day ? fmt(day, 'd') : '?', time: m && m[2] ? clockRange_(m[2], m[3]) : '' };
  };
  const parts = String.prototype.split;
  const event = function (r) { return parts.call(String(r[9]), ' · ')[0] || 'Untitled event'; };
  const size = function (r) { const m = /(\d+) people/.exec(String(r[9])); return m ? many(Number(m[1]), 'person').replace(/persons$/, 'people') : ''; };

  // The average of up to four earlier days on the same weekday.
  const today = dateText_(to);
  const past = [7, 14, 21, 28].map(function (n) { return datePlus_(today, -n); });
  const byDay = {};
  (all || []).forEach(function (r) {
    if (!(r[0] instanceof Date)) return;
    const d = dateText_(r[0]);
    if (past.indexOf(d) !== -1) (byDay[d] = byDay[d] || []).push(r);
  });
  const sample = Object.keys(byDay).map(function (d) { return byDay[d]; });
  const usual = function (count) { return sample.reduce(function (sum, list) { return sum + count(list); }, 0) / sample.length; };
  const versus = function (now, count) {
    if (sample.length < 2) return '';
    const gap = Math.round(now - usual(count));
    return gap === 0 ? 'same as usual' : Math.abs(gap) + (gap > 0 ? ' more' : ' fewer');
  };
  const okKind = function (k) { return function (list) { return list.filter(function (r) { return r[3] === k && r[4] === 'ok'; }).length; }; };

  const p = function (html, style) { return '<p style="margin:0;font:400 14px/1.5 ' + F + ';color:' + E.ink2 + ';' + (style || '') + '">' + html + '</p>'; };
  const table = function (inner, style) { return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="' + (style || '') + '">' + inner + '</table>'; };
  const heading = function (text, side) {
    return table('<tr><td style="font:700 18px/1.3 ' + F + ';color:' + E.navy + ';padding:30px 0 10px">' + emailText_(text) + '</td>' +
      '<td align="right" style="font:400 13px/1.3 ' + F + ';color:' + E.ink2 + ';padding:30px 0 10px">' + emailText_(side || '') + '</td></tr>');
  };
  const rowsOf = function (list) {
    return table(list.map(function (row, i) {
      const line = i ? 'border-top:1px solid ' + E.line + ';' : '';
      return '<tr><td style="padding:10px 12px 10px 0;' + line + 'font:600 14px/1.4 ' + F + ';color:' + E.navy + ';word-break:break-word">' + emailText_(row[0]) + '</td>' +
        '<td align="right" style="padding:10px 0;' + line + 'font:400 14px/1.4 ' + F + ';color:' + E.ink2 + '">' + emailText_(row[1]) + '</td></tr>';
    }).join(''));
  };
  const more = function (n, what) { return n > 0 ? p('and ' + n + ' more ' + what + ' in the full log', 'padding-top:8px;font-size:13px') : ''; };

  const title = [outside.length && many(outside.length, 'form') + ' to check', errors.length && many(errors.length, 'error')].filter(Boolean).join(', ') || 'Nothing needs you today';
  const lead = [
    outside.length ? (outside.length === 1 ? 'One CFMO form doesn\'t' : outside.length + ' CFMO forms don\'t') + ' mention Celadon.' : '',
    people + (people === 1 ? ' person' : ' people') + ' used the site and ran ' + many(searches.length, 'search').replace(/searchs$/, 'searches') + '.',
  ].filter(Boolean).join(' ');

  let body = '';
  if (outside.length) {
    body += heading('Not for Celadon');
    body += outside.slice(0, 10).map(function (r) {
      const s = slot(r);
      return table('<tr><td width="66" align="center" valign="middle" style="width:66px;background:' + E.bad + ';border-radius:14px 0 0 14px;color:#ffffff;font:600 12px/1.2 ' + F + ';padding:16px 0">' +
        emailText_(s.month) + '<br><span style="font:800 26px/1.15 ' + F + '">' + emailText_(s.date) + '</span></td>' +
        '<td style="background:#ffffff;border:1px solid ' + E.line + ';border-left:0;border-radius:0 14px 14px 0;padding:14px 16px">' +
        '<p style="margin:0;font:700 16px/1.35 ' + F + ';color:' + E.navy + ';word-break:break-word">' + emailText_(r[7] || 'No organization given') + '</p>' +
        p(emailText_([event(r), size(r)].filter(Boolean).join(', ')), 'color:' + E.navy + ';word-break:break-word') + p(emailText_([r[5], s.time].filter(Boolean).join(', '))) +
        p(emailText_(name(r[1]) + ', filled in at ' + fmt(r[0], 'h:mm a')), 'font-size:13px;margin-top:4px') + '</td></tr>', 'margin-bottom:10px');
    }).join('') + more(outside.length - 10, 'forms');
  }
  if (errors.length) {
    body += heading(errors.length === 1 ? 'Error' : 'Errors');
    body += errors.slice(0, 5).map(function (e) {
      const n = countPeople(e.rows), first = fmt(e.rows[0][0], 'h:mm a'), last = fmt(e.rows[e.rows.length - 1][0], 'h:mm a');
      return table('<tr><td style="background:' + E.badSoft + ';border-radius:14px;padding:14px 16px"><p style="margin:0;font:700 15px/1.4 ' + F + ';color:' + E.bad + ';word-break:break-word">' + emailText_(e.text) + '</p>' +
        p(many(e.rows.length, 'time') + ', ' + (n === 1 ? name(e.rows[0][1]) : n + ' people') + (first === last ? ', at ' + first : ', ' + first + ' to ' + last), 'color:' + E.navy) + '</td></tr>', 'margin-bottom:8px');
    }).join('') + more(errors.length - 5, 'kinds of error');
  }

  const stat = function (n, label, side) {
    return '<td width="33%" valign="top" style="padding:0 8px 0 0"><p style="margin:0;font:800 30px/1.1 ' + F + ';color:' + E.navy + '">' + n + '</p>' + p(label, 'color:' + E.navy) + p(side, 'font-size:13px') + '</td>';
  };
  body += heading('The day in numbers', sample.length >= 2 ? 'next to a usual ' + fmt(to, 'EEEE') : '');
  body += table('<tr>' + stat(people, people === 1 ? 'person' : 'people', versus(people, countPeople)) +
    stat(searches.length, searches.length === 1 ? 'search' : 'searches', versus(searches.length, okKind('search'))) +
    stat(forms.length, forms.length === 1 ? 'form filled in' : 'forms filled in', versus(forms.length, okKind('link'))) + '</tr>');

  const rooms = {};
  done.filter(function (r) { return ['search', 'schedule', 'view', 'start'].indexOf(r[3]) !== -1 && r[5]; })
    .forEach(function (r) { String(r[5]).split(', ').forEach(function (n) { rooms[n] = (rooms[n] || 0) + 1; }); });
  const top = Object.keys(rooms).sort(function (a, b) { return rooms[b] - rooms[a]; }).slice(0, 5);
  if (top.length) {
    body += heading('Where people looked', 'times opened or searched');
    body += table(top.map(function (n) {
      const w = Math.max(4, Math.round(rooms[n] / rooms[top[0]] * 100));
      return '<tr><td width="120" style="font:600 14px/1.3 ' + F + ';color:' + E.navy + ';padding:6px 10px 6px 0">' + emailText_(n) + '</td><td style="padding:6px 0">' +
        table('<tr><td width="' + w + '%" style="background:' + E.lime + ';height:12px;line-height:12px;font-size:0;border-radius:4px">&nbsp;</td><td style="font-size:0">&nbsp;</td></tr>') +
        '</td><td width="34" align="right" style="font:600 14px/1.3 ' + F + ';color:' + E.navy + ';padding:6px 0">' + rooms[n] + '</td></tr>';
    }).join(''));
  }
  const none = searches.map(searchWants_).filter(function (w) { return w.free === 0; });
  if (none.length) {
    const sizes = {};
    none.forEach(function (w) { sizes[w.size] = (sizes[w.size] || 0) + 1; });
    const common = Object.keys(sizes).sort(function (a, b) { return sizes[b] - sizes[a]; })[0];
    body += p('<strong style="color:' + E.navy + '">' + (none.length === 1 ? '1 search' : none.length + ' searches') + ' found nothing,</strong> ' +
      (none.length === 1 ? 'for ' : 'mostly for ') + emailText_(common) + '.', 'margin-top:12px');
  }
  if (home.length) {
    body += heading('Celadon forms', home.length + ' filled in');
    body += rowsOf(home.slice(0, 8).map(function (r) { const s = slot(r); return [event(r), [(s.month + ' ' + s.date).trim(), r[5]].join(', ')]; })) + more(home.length - 8, 'forms');
  }
  const active = {};
  done.forEach(function (r) { if (r[1]) { const a = active[r[1]] = active[r[1]] || { s: 0, f: 0 }; if (r[3] === 'search') a.s++; if (r[3] === 'link') a.f++; } });
  const busiest = Object.keys(active).filter(function (e) { return active[e].s + active[e].f; }).sort(function (a, b) { return active[b].f * 3 + active[b].s - active[a].f * 3 - active[a].s; });
  if (busiest.length) {
    body += heading('Most active people', 'searches, forms');
    body += rowsOf(busiest.slice(0, 5).map(function (e) { return [name(e), active[e].s + ', ' + active[e].f]; })) + more(busiest.length - 5, 'people');
  }
  if (refused) body += p((refused === 1 ? '1 request was' : refused + ' requests were') + ' turned away by a daily limit or a Pro-only feature.', 'margin-top:14px;font-size:13px');

  const L = links || {};
  const button = function (label, url, main) {
    return url ? '<a href="' + emailText_(url) + '" target="_blank" style="display:inline-block;padding:13px 20px;border-radius:99px;font:700 14px/1 ' + F + ';text-decoration:none;margin:0 6px 8px 0;' +
      (main ? 'background:' + E.lime + ';border:1px solid ' + E.lime + ';color:#ffffff' : 'border:1px solid #c9c9c5;color:' + E.navy) + '">' + emailText_(label) + '</a>' : '';
  };
  body += '<div style="padding-top:28px">' + button('Open the stats page', L.stats, true) + button('Full log', L.log) + button('Change who counts as Celadon', L.lists) + '</div>';

  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + emailText_(title) + '</title></head>' +
    '<body style="margin:0;padding:0;background:' + E.page + ';-webkit-text-size-adjust:100%">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + E.page + '">' + emailText_(lead) + '&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>' +
    table('<tr><td align="center" style="padding:24px 14px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px"><tr><td>' +
      table('<tr><td>' + emailLogo_() + '</td><td align="right" style="font:400 13px/1 ' + F + ';color:' + E.ink2 + '">' + fmt(to, 'EEE, MMM d') + '</td></tr>', 'margin-bottom:14px') +
      table('<tr><td style="background:' + E.navy + ';border-radius:20px;padding:26px 26px 24px"><h1 style="margin:0;font:800 30px/1.15 ' + F + ';letter-spacing:-.02em;color:#ffffff">' + emailText_(title) + '</h1>' +
        '<p style="margin:8px 0 0;font:400 15px/1.5 ' + F + ';color:#c6c8cc">' + emailText_(lead) + '</p></td></tr>') +
      body + p('Sent around ' + (ACTIVITY.reportHour % 12) + ' PM on days with activity. Only you get this.', 'font-size:13px;padding-top:10px') +
    '</td></tr></table></td></tr>', 'background:' + E.page) + '</body></html>';

  const lines = [title, lead, ''];
  if (outside.length) lines.push('NOT FOR CELADON'), outside.forEach(function (r) { lines.push('- ' + (r[7] || 'No organization') + ': ' + event(r) + ', ' + r[5] + ', ' + r[6] + ' (' + r[1] + ')'); }), lines.push('');
  if (errors.length) lines.push('ERRORS'), errors.forEach(function (e) { lines.push('- ' + e.text + ' (' + many(e.rows.length, 'time') + ')'); }), lines.push('');
  lines.push('THE DAY', people + ' people, ' + searches.length + ' searches, ' + forms.length + ' forms filled in');
  if (home.length) lines.push('', 'CELADON FORMS'), home.forEach(function (r) { lines.push('- ' + event(r) + ', ' + r[5] + ', ' + r[6]); });
  lines.push('', 'Stats: ' + (L.stats || ''), 'Full log: ' + (L.log || ''));
  return { subject: 'Venue Explorer, ' + fmt(to, 'MMM d') + ': ' + (title.charAt(0).toLowerCase() + title.slice(1)), html: html, text: lines.join('\n') };
}
