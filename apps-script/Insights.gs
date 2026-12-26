/**
 * HE Venue Explorer - holidays, unusually empty days, request follow-ups and
 * the owner's stats page.
 *
 * Owner lists live in the Lists tab of the access sheet: holidays (left out of
 * CFMO's 3 working days) and the names that count as Celadon in the reports.
 * Edits there show up within ten minutes.
 */

const INSIGHTS = Object.freeze({
  listsSheet: 'Lists',
  listsHeader: ['Holiday date', 'Holiday', '', 'Counts as Celadon'],
  listsSeconds: 600,
  // National holidays on weekdays, from Proclamation 1427 and the 2026 list. Eid dates are declared later: add them in the Lists tab.
  holidays: Object.freeze({
    '2026-12-30': 'Rizal Day', '2026-12-31': 'the last day of the year', '2027-01-01': 'New Year\'s Day',
    '2027-03-25': 'Maundy Thursday', '2027-03-26': 'Good Friday', '2027-04-09': 'Araw ng Kagitingan',
    '2027-08-30': 'National Heroes Day', '2027-11-01': 'All Saints\' Day', '2027-11-02': 'All Souls\' Day', '2027-11-30': 'Bonifacio Day',
    '2027-12-08': 'the Immaculate Conception', '2027-12-24': 'Christmas Eve', '2027-12-30': 'Rizal Day', '2027-12-31': 'the last day of the year',
  }),
  typicalProperty: 'BOARD_TYPICAL',
  typicalWeeks: 8,
  typicalEveryDays: 7,
  classHours: [480, 1020],
  followUpDays: 3,
  followUpHours: [9, 20],
  stepsPerDay: 150,
  steps: Object.freeze(['view', 'start', 'copy']),
  statDays: [7, 30, 90],
});


// --- OWNER LISTS ---

function listsSheet_() {
  const log = accessSheet_(ACCESS.sheets.log, true);
  if (!log) return null;
  const ss = log.getParent();
  let sheet = ss.getSheetByName(INSIGHTS.listsSheet);
  if (!sheet) {
    sheet = ss.insertSheet(INSIGHTS.listsSheet);
    const days = Object.keys(INSIGHTS.holidays);
    // Plain text, so dates stay exactly as typed.
    sheet.getRange(1, 1, sheet.getMaxRows(), 4).setNumberFormat('@');
    const rows = [INSIGHTS.listsHeader].concat(days.map(function (d, i) { return [d, INSIGHTS.holidays[d], '', ACTIVITY.homeOrgs[i] || '']; }));
    sheet.getRange(1, 1, rows.length, 4).setValues(rows);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}


/** { holidays: { 'yyyy-MM-dd': name }, orgs: [lowercase words] }. Falls back to the built-in lists. */
function ownerLists_() {
  const fallback = { holidays: Object.assign({}, INSIGHTS.holidays), orgs: ACTIVITY.homeOrgs.slice() };
  try {
    return cached_('owner-lists-v1', INSIGHTS.listsSeconds, function () {
      const sheet = listsSheet_();
      if (!sheet || sheet.getLastRow() < 2) return fallback;
      const holidays = {}, orgs = [];
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getDisplayValues().forEach(function (row) {
        const day = String(row[0]).trim(), org = String(row[3]).trim().toLowerCase();
        if (/^\d{4}-\d{2}-\d{2}$/.test(day)) holidays[day] = String(row[1]).trim().slice(0, 60) || 'a holiday';
        if (org) orgs.push(org);
      });
      return { holidays: holidays, orgs: orgs.length ? orgs : fallback.orgs };
    });
  } catch (error) {
    console.warn('Owner lists could not load: ' + error.message);
    return fallback;
  }
}


/** A link straight to one tab of the access sheet. */
function accessTabUrl_(sheet) {
  return sheet ? sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId() : '';
}


// --- HOW BUSY A NORMAL DAY IS ---

/**
 * Share of class hours (8 AM to 5 PM) booked on a normal weekday, by day of
 * the week. The page compares a day with this to spot one that looks too empty,
 * such as a term whose classes CFMO has not put on the calendars yet.
 */
function updateTypical_() {
  const venues = getVenueRows_(SpreadsheetApp.getActiveSpreadsheet());
  const total = INSIGHTS.typicalWeeks * 7;
  const range = boardRange_(datePlus_(dateText_(new Date()), -total), total);
  const busy = liveBusy_(venues.map(function (v) { return v.calendarId; }), range);
  const from = INSIGHTS.classHours[0], to = INSIGHTS.classHours[1];
  const booked = new Array(total).fill(0);
  let readable = 0;
  Object.keys(busy).forEach(function (id) {
    if (!busy[id]) return;
    readable++;
    busy[id].forEach(function (p) {
      const a = (p.start - range.start) / 60000, b = (p.end - range.start) / 60000;
      for (let d = Math.max(0, Math.floor(a / 1440)); d < total && d * 1440 < b; d++) {
        booked[d] += Math.max(0, Math.min(b, d * 1440 + to) - Math.max(a, d * 1440 + from));
      }
    });
  });
  if (!readable) return null;
  const byDay = [0, 1, 2, 3, 4, 5, 6].map(function (weekday) {
    const shares = [];
    for (let d = 0; d < total; d++) {
      if (addDays_(range.start, d).getDay() === weekday) shares.push(booked[d] / (readable * (to - from)));
    }
    shares.sort(function (x, y) { return x - y; });
    // The upper quarter, so weeks of break inside the window don't drag it down.
    return shares[Math.floor(shares.length * 0.75)] || 0;
  });
  // A long break should not teach it that empty is normal, so it only drifts down slowly.
  const before = readTypical_();
  const typical = byDay.map(function (share, i) { return Math.round(Math.max(share, before ? before.byDay[i] * 0.95 : 0) * 1000) / 1000; });
  PropertiesService.getScriptProperties().setProperty(INSIGHTS.typicalProperty, JSON.stringify({ at: Date.now(), byDay: typical }));
  return typical;
}


function readTypical_() {
  try {
    const saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(INSIGHTS.typicalProperty) || 'null');
    return saved && Array.isArray(saved.byDay) && saved.byDay.length === 7 ? saved : null;
  } catch (error) {
    return null;
  }
}


function refreshTypicalIfOld_(now) {
  const saved = readTypical_();
  if (!saved || now.getTime() - saved.at > INSIGHTS.typicalEveryDays * 86400000) updateTypical_();
}


// --- WHAT PEOPLE DO ---

function mayLogStep_(account) {
  const cache = CacheService.getScriptCache();
  const key = 'stepLog:' + userHash_(account.email) + ':' + todayKey_();
  const count = Number(cache.get(key) || 0);
  if (count >= INSIGHTS.stepsPerDay) return false;
  cache.put(key, String(count + 1), 21600);
  return true;
}


/** Steps the page takes on its own: opened a room, started a booking, copied the answers. */
function apiLogStep(kind, slot) {
  const account = getAccount_();
  if (account.plan === 'none' || INSIGHTS.steps.indexOf(kind) === -1) return false;
  if (!mayLogStep_(account)) return false;
  const s = slot || {};
  writeActivity_(account, kind, 'ok', { venue: String(s.venue || '').slice(0, 80), dates: String(s.dates || '').slice(0, 30) });
  return true;
}


/**
 * Someone opened the CFMO form for a request, or said what CFMO answered.
 * status: 'sent' | 'approved' | 'declined' | 'waiting' (undo an answer) | 'undo' (never sent)
 */
function apiMarkRequest(item, status) {
  const account = requireAccount_();
  const labels = { sent: 'Waiting', waiting: 'Asked', approved: 'Approved', declined: 'Declined', undo: 'Cancelled' };
  const label = Object.prototype.hasOwnProperty.call(labels, status) ? labels[status] : '';
  const i = item || {};
  const id = String(i.id || '').slice(0, 160);
  if (!label || !id) throw new Error('This request could not be found.');
  if (!mayLogStep_(account)) return false;
  const venue = venueByName_(i.venue);
  const known = Boolean(venue) && /^\d{4}-\d{2}-\d{2}$/.test(String(i.date)) && minuteOf_(i.start) !== null && minuteOf_(i.end) !== null;
  const found = withScriptLock_(function () {
    const sheet = boardSheet_('outcomes');
    const row = boardRows_(sheet, 'outcomes').find(function (r) { return r.ID === id && r.Email === account.email; });
    if (row) {
      setBoardStatus_(sheet, 'outcomes', row.row, label);
      return row;
    }
    if (!known || status === 'undo') return null;
    addBoardRow_(sheet, 'outcomes', { ID: id, Created: stamp_(new Date()), Email: account.email, Event: String(i.event || '').slice(0, 200),
      Venue: venue.venueName, Date: i.date, Start: i.start, End: i.end, Status: label });
    return { Venue: venue.venueName, Date: i.date, Start: i.start, End: i.end };
  });
  if (found && (status === 'sent' || status === 'approved' || status === 'declined')) {
    writeActivity_(account, status === 'sent' ? 'sent' : 'reply', 'ok', { venue: found.Venue, dates: found.Date + ' ' + found.Start + '-' + found.End,
      details: status === 'sent' ? '' : label });
  }
  return Boolean(found);
}


/** Once per request, a few days after sending: did CFMO reply? */
function sendFollowUps_(now) {
  if (now.getHours() < INSIGHTS.followUpHours[0] || now.getHours() >= INSIGHTS.followUpHours[1]) return;
  const room = mailLeft_();
  if (room <= 0) return;
  const today = dateText_(now);
  const old = stamp_(new Date(now.getTime() - INSIGHTS.followUpDays * 86400000));
  const dayOld = stamp_(new Date(now.getTime() - 86400000));
  let taken = 0;
  const portalUrl = ScriptApp.getService().getUrl();
  claimRows_('outcomes', function (r) {
    if (r.Date < today) return true;
    const soon = r.Date <= datePlus_(today, 1);
    return (r.Created <= old || (soon && r.Created <= dayOld)) && taken++ < room;
  }).forEach(function (r) {
    if (r.Date < today) { finishRow_('outcomes', r.ID, 'Asked'); return; }
    try {
      const mail = emailFollowUp_(r, portalUrl);
      sendDesignedEmail_({ to: r.Email, subject: mail.subject, html: mail.html, text: mail.text });
      finishRow_('outcomes', r.ID, 'Asked');
    } catch (error) {
      console.error('Follow-up ' + r.ID + ' failed: ' + error.message);
      finishRow_('outcomes', r.ID, 'Asked');
    }
  });
}


/** Old reminders, watches and answers go after 90 days, like the activity log. */
function pruneBoardRows_() {
  const cutoff = datePlus_(dateText_(new Date()), -ACTIVITY.keepDays);
  withScriptLock_(function () {
    ['reminders', 'watches', 'outcomes'].forEach(function (kind) {
      const sheet = boardSheet_(kind);
      boardRows_(sheet, kind).filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.Date) && r.Date < cutoff; })
        .reverse().forEach(function (r) { sheet.deleteRow(r.row); });
    });
  });
}


// --- THE OWNER'S STATS PAGE ---

function isOwnerAccount_(account) {
  const owner = PropertiesService.getScriptProperties().getProperty(ACCESS.properties.owner);
  return Boolean(owner && account.email && account.email === normalizedText_(owner).toLowerCase());
}


function apiStats(days) {
  const account = requireAccount_();
  if (!isOwnerAccount_(account)) throw new Error('Only the site owner can open this page.');
  const span = INSIGHTS.statDays.indexOf(Number(days)) === -1 ? 7 : Number(days);
  const sheet = activitySheet_();
  const last = sheet ? sheet.getLastRow() : 1;
  const rows = last > 1 ? sheet.getRange(2, 1, last - 1, ACTIVITY.header.length).getValues() : [];
  const answers = boardRows_(boardSheet_('outcomes'), 'outcomes');
  const names = getVenueRows_(SpreadsheetApp.getActiveSpreadsheet()).map(function (v) { return v.venueName; });
  const stats = buildStats_(rows, answers, names, span, dateText_(new Date()));
  stats.logUrl = accessTabUrl_(sheet);
  stats.listsUrl = accessTabUrl_(listsSheet_());
  return stats;
}


/** Counts only: who did what stays in the sheet. */
function buildStats_(allRows, answers, venueNames, span, today) {
  const first = datePlus_(today, 1 - span);
  const known = {};
  venueNames.forEach(function (n) { known[n] = true; });
  const rows = allRows.filter(function (r) { return r[0] instanceof Date; })
    .map(function (r) { return { r: r, day: dateText_(r[0]) }; }).filter(function (x) { return x.day >= first && x.day <= today; });

  const daily = [];
  const seen = {};
  for (let i = 0; i < span; i++) daily.push({ date: datePlus_(first, i), people: 0, searches: 0 });
  const at = {};
  daily.forEach(function (d) { at[d.date] = d; });

  const steps = { search: {}, start: {}, ready: {}, sent: {} };
  const rooms = {}, hours = new Array(24).fill(0), people = {}, empty = {};
  let searches = 0, forms = 0, outside = 0, errors = 0, emptyCount = 0;
  rows.forEach(function (x) {
    const r = x.r, kind = r[3], ok = r[4] === 'ok', who = r[1];
    if (who) people[who] = true;
    if (who && !seen[x.day + who]) { seen[x.day + who] = true; at[x.day].people++; }
    if (r[4] === 'error') { errors++; return; }
    if (!ok) return;
    if (kind === 'search') {
      searches++;
      at[x.day].searches++;
      steps.search[who] = true;
      const time = / (\d{2}):(\d{2})-(\d{2}):(\d{2})/.exec(String(r[6]));
      if (time) for (let h = Number(time[1]); h * 60 < Number(time[3]) * 60 + Number(time[4]) && h < 24; h++) hours[h]++;
      const want = searchWants_(r);
      if (want.free === 0) {
        emptyCount++;
        const key = JSON.stringify([want.size, want.time, want.needs, want.where]);
        (empty[key] = empty[key] || { size: want.size, time: want.time, needs: want.needs, where: want.where, count: 0 }).count++;
      }
    }
    if (kind === 'start') steps.start[who] = true;
    if (kind === 'link' || kind === 'copy') steps.ready[who] = true;
    if (kind === 'sent' || kind === 'copy') steps.sent[who] = true;
    if (kind === 'link') { forms++; if (r[8] === 'Yes') outside++; }
    if (['search', 'schedule', 'view', 'start'].indexOf(kind) !== -1) {
      String(r[5]).split(', ').forEach(function (n) { if (known[n]) rooms[n] = (rooms[n] || 0) + 1; });
    }
  });

  const byRoom = {};
  answers.filter(function (a) { return a.Created.slice(0, 10) >= first; }).forEach(function (a) {
    const b = byRoom[a.Venue] = byRoom[a.Venue] || { room: a.Venue, approved: 0, declined: 0, waiting: 0 };
    if (a.Status === 'Approved') b.approved++;
    else if (a.Status === 'Declined') b.declined++;
    else if (a.Status !== 'Cancelled') b.waiting++;
  });
  const size = function (o) { return Object.keys(o).length; };
  const values = function (o) { return Object.keys(o).map(function (k) { return o[k]; }); };
  return {
    days: span, from: first, to: today,
    people: size(people), searches: searches, forms: forms, outside: outside, errors: errors, emptyCount: emptyCount,
    daily: daily, hours: hours,
    rooms: Object.keys(rooms).map(function (n) { return [n, rooms[n]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8),
    funnel: [size(steps.search), size(steps.start), size(steps.ready), size(steps.sent)],
    empty: values(empty).sort(function (a, b) { return b.count - a.count; }).slice(0, 6),
    replies: values(byRoom).filter(function (b) { return b.approved + b.declined + b.waiting; })
      .sort(function (a, b) { return b.approved + b.declined - a.approved - a.declined || b.waiting - a.waiting; }).slice(0, 12),
  };
}


/** Reads one logged search back: { free, size, time, needs, where }. */
function searchWants_(row) {
  const details = String(row[9]);
  const free = /(\d+) rooms free/.exec(details), n = /(\d+) people/.exec(details);
  const time = / (\d{2}:\d{2})-(\d{2}:\d{2})/.exec(String(row[6]));
  const people = n ? Number(n[1]) : 0;
  const bucket = [[200, '200 or more people'], [80, '80 to 199 people'], [40, '40 to 79 people'], [1, 'under 40 people']]
    .filter(function (b) { return people >= b[0]; })[0];
  return {
    free: free ? Number(free[1]) : null,
    size: bucket ? bucket[1] : 'any size',
    time: time ? clockRange_(time[1], time[2]) : '',
    needs: ['aircon', 'projector', 'mic'].filter(function (w) { return details.indexOf(w) !== -1; }).join(', '),
    where: String(row[5] || ''),
  };
}


/** "4:30 PM to 6:00 PM" from 24-hour times. */
function clockRange_(from, to) {
  const say = function (text) { const t = parseTimeText_(text); return t ? clockText_(t.hour, t.minute) : text; };
  return say(from) + ' to ' + say(to);
}
