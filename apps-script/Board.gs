/**
 * HE Venue Explorer - the room board and everything that runs on a timer
 *
 * Reading 152 calendars takes a few seconds, so a trigger does it every ten
 * minutes and keeps the next 14 days in the script cache. The portal filters
 * that copy in the browser, which is why changing a filter is instant. Days
 * further out are read when someone opens them.
 *
 * The same timer sends form reminders and tells people when a room they are
 * watching frees up.
 *
 * Owner setup: HE Venue Explorer > Access keys (owner) > Turn fast rooms and emails on or off.
 */

const BOARD = Object.freeze({
  days: 14,
  farthestDays: 60,
  refreshMinutes: 10,
  keepSeconds: 1500,        // a missed refresh or two still leaves a copy
  cachePrefix: 'board-v1:',
  recheckLimit: 12,
  repeatWeeks: 5,
  popularWeeks: 8,
  popularSeconds: 21600,
  reminderLeadMinutes: 20,
  maxReminders: 10,
  watches: Object.freeze({ free: 2, pro: 10 }),
  maxTemplates: 8,
  searchLogsPerDay: 80,
  keepMailFree: 15,         // email quota left for keys and reports
  sheets: Object.freeze({
    reminders: Object.freeze({ name: 'Reminders', header: ['ID', 'Created', 'Send at', 'Email', 'Event', 'Venue', 'Date', 'Start', 'End',
      'Form link', 'Backup room', 'Backup link', 'Status', 'Updated'] }),
    watches: Object.freeze({ name: 'Watches', header: ['ID', 'Created', 'Email', 'Venue', 'Date', 'Start', 'End', 'Status', 'Updated'] }),
    // Requests someone sent to CFMO, and what CFMO said.
    outcomes: Object.freeze({ name: 'Sent requests', header: ['ID', 'Created', 'Email', 'Event', 'Venue', 'Date', 'Start', 'End', 'Status', 'Updated'] }),
  }),
});


// --- READING THE CALENDARS ---

/** Date range covering `days` whole days from a yyyy-MM-dd date. */
function boardRange_(dateText, days) {
  const start = parseDialogDateTime_(dateText, '00:00');
  if (!start) throw new Error('Pick a valid date.');
  const endExclusive = addDays_(start, days);
  const timeZone = Session.getScriptTimeZone();
  return { start: start, endExclusive: endExclusive, timeZone: timeZone,
    timeMin: toRfc3339_(start, timeZone), timeMax: toRfc3339_(endExclusive, timeZone) };
}


/** Busy periods straight from Google Calendar, never from the cache. A calendar that can't be read maps to null. */
function liveBusy_(calendarIds, range) {
  const out = {};
  for (let i = 0; i < calendarIds.length; i += HE_CONFIG.freeBusyBatchSize) {
    const ids = calendarIds.slice(i, i + HE_CONFIG.freeBusyBatchSize);
    const calendars = Calendar.Freebusy.query({
      timeMin: range.timeMin, timeMax: range.timeMax, timeZone: range.timeZone,
      calendarExpansionMax: HE_CONFIG.freeBusyBatchSize,
      items: ids.map(function (id) { return { id: id }; }),
    }).calendars || {};
    ids.forEach(function (id) {
      const entry = calendars[id];
      out[id] = !entry || (entry.errors && entry.errors.length) ? null
        : (entry.busy || []).map(function (p) { return { start: new Date(p.start), end: new Date(p.end) }; });
    });
  }
  return out;
}


/** One day's busy periods as merged [startMinute, endMinute] pairs. */
function minutesOnDay_(periods, dayStart) {
  const next = addDays_(dayStart, 1);
  return mergeIntervals_(periods, dayStart, next).map(function (p) {
    return [Math.round((p.start - dayStart) / 60000), Math.round((p.end - dayStart) / 60000)];
  });
}


function boardKey_(dateText) { return BOARD.cachePrefix + dateText; }

function dateText_(date) { return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

function datePlus_(dateText, days) { return dateText_(addDays_(parseDialogDateTime_(dateText, '00:00'), days)); }


/** Reads `days` days for every venue and stores one cache entry per day. */
function refreshBoard_(firstDate, days) {
  const venues = getVenueRows_(SpreadsheetApp.getActiveSpreadsheet());
  const range = boardRange_(firstDate, days);
  const busy = liveBusy_(venues.map(function (v) { return v.calendarId; }), range);
  const at = Date.now();
  const result = {}, entries = {};
  for (let i = 0; i < days; i++) {
    const day = addDays_(range.start, i);
    const rooms = {};
    venues.forEach(function (v) { rooms[v.venueName] = busy[v.calendarId] ? minutesOnDay_(busy[v.calendarId], day) : null; });
    const key = dateText_(day);
    result[key] = { at: at, rooms: rooms };
    const text = JSON.stringify(result[key]);
    if (text.length < 95000) entries[boardKey_(key)] = text;
  }
  CacheService.getScriptCache().putAll(entries, BOARD.keepSeconds);
  return result;
}


/** { date: { at, rooms: { venueName: [[start, end], ...] | null } } }, reading only what the cache is missing. */
function boardDays_(dates) {
  const stored = CacheService.getScriptCache().getAll(dates.map(boardKey_));
  const out = {}, missing = [];
  dates.forEach(function (d) {
    const hit = stored[boardKey_(d)];
    if (hit) out[d] = JSON.parse(hit); else missing.push(d);
  });
  if (missing.length) {
    missing.sort();
    const first = missing[0], last = missing[missing.length - 1];
    const span = Math.round((parseDialogDateTime_(last, '00:00') - parseDialogDateTime_(first, '00:00')) / 86400000) + 1;
    const fresh = refreshBoard_(first, Math.min(span, 31));
    missing.forEach(function (d) { if (fresh[d]) out[d] = fresh[d]; });
  }
  return out;
}


/** The day the home board shows: today while rooms are open, otherwise tomorrow. */
function homeDay_(settings) {
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  const today = dateText_(now);
  return minute < settings.closingHour * 60 + settings.closingMinute - 30 ? today : datePlus_(today, 1);
}


/** What the page starts with. Pro gets every saved day; everyone gets the home day. */
function boardBoot_(account, settings) {
  const home = homeDay_(settings);
  const boot = { home: home, days: {}, farthestDays: BOARD.farthestDays, watchLimit: BOARD.watches[account.plan] || 0,
    typical: (readTypical_() || {}).byDay || null };
  try {
    const dates = [home];
    if (account.plan === 'pro') {
      const today = dateText_(new Date());
      for (let i = 0; i < BOARD.days; i++) {
        const d = datePlus_(today, i);
        if (dates.indexOf(d) === -1) dates.push(d);
      }
    }
    boot.days = boardDays_(dates);
  } catch (error) {
    console.warn('Board could not load: ' + error.message);
    boot.error = 'The CFMO calendars could not be read just now.';
  }
  return boot;
}


// --- PORTAL CALLS ---

/**
 * Every room's bookings on the given days. Opening a day costs a Free account
 * one search; opening it again the same day, or changing filters, is free.
 */
function apiBoard(dates) {
  const account = requireAccount_();
  try {
    const list = checkBoardDates_(account, dates);
    const usage = consumeDays_(account, list);
    return { days: boardDays_(list), usage: usage };
  } catch (error) {
    // Successful searches are logged by apiLogSearch, with the filters used.
    logFailure_(account, 'search', error, { dates: Array.isArray(dates) ? dateSpan_(dates[0], dates[dates.length - 1]) : '' });
    throw error;
  }
}


function checkBoardDates_(account, dates) {
  const list = (Array.isArray(dates) ? dates : [dates]).map(String).filter(function (d, i, all) { return all.indexOf(d) === i; }).sort();
  const today = dateText_(new Date());
  const last = datePlus_(today, BOARD.farthestDays);
  if (!list.length || list.some(function (d) { return !/^\d{4}-\d{2}-\d{2}$/.test(d) || !parseDialogDateTime_(d, '00:00'); })) throw new Error('Pick a valid date.');
  if (list[0] < today || list[list.length - 1] > last) throw new Error('Pick a day in the next ' + BOARD.farthestDays + ' days.');
  if (list.length > PLANS[account.plan].maxDays) throw new Error(account.plan === 'pro' ? 'Open ' + PLANS.pro.maxDays + ' days or fewer at a time.' : 'PRO:range');
  return list;
}


function consumeDays_(account, dates) {
  const limit = PLANS[account.plan].limits.search;
  const home = homeDay_(readSettings_(SpreadsheetApp.getActiveSpreadsheet()));
  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    pruneUsage_();
    const properties = PropertiesService.getScriptProperties();
    const key = usageKey_(account.email);
    const usage = JSON.parse(properties.getProperty(key) || '{}');
    const opened = usage.days || [];
    const fresh = dates.filter(function (d) { return d !== home && opened.indexOf(d) === -1; });
    const cost = account.plan === 'pro' ? Math.min(1, fresh.length) : fresh.length;
    const used = usage.search || 0;
    if (cost && used + cost > limit) throw new Error('LIMIT:search');
    if (cost) {
      usage.search = used + cost;
      usage.days = opened.concat(fresh);
      properties.setProperty(key, JSON.stringify(usage));
    }
    return { kind: 'search', used: used + cost, limit: limit };
  } finally {
    lock.releaseLock();
  }
}


/** The page filters on its own, so it reports what people looked for. Feeds the owner's daily report. */
function apiLogSearch(query) {
  const account = getAccount_();
  if (account.plan === 'none') return false;
  const cache = CacheService.getScriptCache();
  const key = 'searchLog:' + userHash_(account.email) + ':' + todayKey_();
  const count = Number(cache.get(key) || 0);
  if (count >= BOARD.searchLogsPerDay) return false;
  cache.put(key, String(count + 1), 21600);
  const q = query || {};
  const clip = function (value, max) { return String(value == null ? '' : value).slice(0, max); };
  writeActivity_(account, 'search', 'ok', { venue: clip(q.venue, 80), dates: clip(q.date, 10) + (q.time ? ' ' + clip(q.time, 20) : ''), details: clip(q.details, 300) });
  return true;
}


function logFailure_(account, kind, error, info) {
  try {
    const message = String(error && error.message || error);
    const expected = /^(LIMIT|PRO|ACCESS):/.test(message);
    info.details = expected ? refusalText_(message) : 'Error: ' + message;
    writeActivity_(account, kind, expected ? 'refused' : 'error', info);
  } catch (logError) {
    console.warn('Activity log failed: ' + logError.message);
  }
}


function venueByName_(name) {
  const key = normalizedKey_(name);
  return getVenueRows_(SpreadsheetApp.getActiveSpreadsheet()).find(function (row) { return normalizedKey_(row.venueName) === key; }) || null;
}


function minuteOf_(timeText) {
  const time = parseTimeText_(timeText);
  return time ? time.hour * 60 + time.minute : null;
}


/**
 * Asks Google Calendar again, right now, whether each slot is still open.
 * slots: [{ venue, date, start: 'HH:mm', end: 'HH:mm' }]
 * Returns [{ free: true | false | null, busy: [[start, end], ...] }]; null means it could not be read.
 */
function recheckSlots_(slots) {
  const list = (slots || []).slice(0, BOARD.recheckLimit).map(function (s) {
    s = s || {};
    const venue = venueByName_(s.venue);
    const day = parseDialogDateTime_(s.date, '00:00');
    const start = minuteOf_(s.start), end = minuteOf_(s.end);
    return venue && day && start !== null && end !== null && end > start
      ? { id: venue.calendarId, date: String(s.date), day: day, start: start, end: end } : null;
  });
  const byDate = {};
  list.forEach(function (s) { if (s) (byDate[s.date] = byDate[s.date] || []).push(s.id); });
  const busy = {};
  Object.keys(byDate).forEach(function (date) {
    try {
      busy[date] = liveBusy_(byDate[date].filter(function (id, i, all) { return all.indexOf(id) === i; }), boardRange_(date, 1));
    } catch (error) {
      console.warn('Recheck failed for ' + date + ': ' + error.message);
    }
  });
  return list.map(function (s) {
    const periods = s && busy[s.date] && busy[s.date][s.id];
    if (!periods) return { free: null, busy: [] };
    const minutes = minutesOnDay_(periods, s.day);
    return { free: !minutes.some(function (p) { return p[0] < s.end && p[1] > s.start; }), busy: minutes };
  });
}


function apiRecheck(slots) {
  const account = requireAccount_();
  const list = Array.isArray(slots) ? slots : [];
  const first = list[0] || {};
  const info = { venue: list.map(function (s) { return s && s.venue; }).filter(Boolean).join(', ').slice(0, 200), dates: String(first.date || '') };
  try {
    const usage = consume_(account, 'check');
    const result = recheckSlots_(list);
    const taken = result.filter(function (r) { return r.free === false; }).length;
    writeActivity_(account, 'check', 'ok', Object.assign(info, { details: taken ? taken + ' of ' + list.length + ' already taken' : 'Still free' }));
    return { slots: result, at: Date.now(), usage: usage };
  } catch (error) {
    logFailure_(account, 'check', error, info);
    throw error;
  }
}


/** Whether the same room and time is open on the next few weeks. */
function apiRepeatWeeks(venueName, dateText, startText, endText) {
  const account = requireAccount_();
  if (account.plan !== 'pro') throw new Error('PRO:link');
  const venue = venueByName_(venueName);
  const start = minuteOf_(startText), end = minuteOf_(endText);
  if (!venue || start === null || end === null) throw new Error('Pick a room and time first.');
  consume_(account, 'check');
  const range = boardRange_(dateText, BOARD.repeatWeeks * 7 + 1);
  const periods = liveBusy_([venue.calendarId], range)[venue.calendarId];
  const out = [];
  for (let week = 1; week <= BOARD.repeatWeeks; week++) {
    const day = addDays_(range.start, week * 7);
    out.push({ date: dateText_(day), free: periods
      ? !minutesOnDay_(periods, day).some(function (p) { return p[0] < end && p[1] > start; }) : null });
  }
  return out;
}


/**
 * How often a room was booked over the last eight weeks, by weekday and hour.
 * grid[weekday 0-6][hour index from opening] = weeks booked. Weeks with no
 * bookings at all, such as term breaks, are left out of the count.
 */
function apiPopularTimes(venueName) {
  requireAccount_();
  const venue = venueByName_(venueName);
  if (!venue) throw new Error('I couldn\'t find that room on the list. Pick it again.');
  return cached_(['popular-v1', venue.calendarId, todayText_()].join('|'), BOARD.popularSeconds, function () {
    const settings = readSettings_(SpreadsheetApp.getActiveSpreadsheet());
    const opening = settings.openingHour * 60 + settings.openingMinute;
    const closing = settings.closingHour * 60 + settings.closingMinute;
    const hours = Math.ceil((closing - opening) / 60);
    const first = datePlus_(dateText_(new Date()), -BOARD.popularWeeks * 7);
    const range = boardRange_(first, BOARD.popularWeeks * 7);
    const periods = liveBusy_([venue.calendarId], range)[venue.calendarId];
    const grid = [0, 1, 2, 3, 4, 5, 6].map(function () { return new Array(hours).fill(0); });
    if (!periods) return { weeks: 0, opening: opening, grid: grid };
    let weeks = 0;
    for (let week = 0; week < BOARD.popularWeeks; week++) {
      let any = false;
      const marks = [];
      for (let i = 0; i < 7; i++) {
        const day = addDays_(range.start, week * 7 + i);
        const minutes = minutesOnDay_(periods, day);
        for (let h = 0; h < hours; h++) {
          const from = opening + h * 60;
          if (minutes.some(function (p) { return p[0] < from + 60 && p[1] > from; })) { any = true; marks.push([day.getDay(), h]); }
        }
      }
      if (any) { weeks++; marks.forEach(function (m) { grid[m[0]][m[1]]++; }); }
    }
    return { weeks: weeks, opening: opening, grid: grid };
  });
}


// --- SAVING REQUESTS ---

/**
 * Builds the filled form link for a request, for each repeat date and for the
 * backup room, and optionally sets the reminder email.
 * options: { dates: [yyyy-MM-dd], backup: venueName, remind: boolean }
 */
function apiPrepareRequests(request, options) {
  const account = requireAccount_();
  if (account.plan !== 'pro') throw new Error('PRO:link');
  const base = request || {};
  const opts = options || {};
  const dates = [String(base.date || '')].concat(Array.isArray(opts.dates) ? opts.dates.map(String) : [])
    .filter(function (d, i, all) { return d && all.indexOf(d) === i; }).slice(0, BOARD.repeatWeeks + 1);
  const backup = opts.backup ? venueByName_(opts.backup) : null;
  let usage = null;
  const items = dates.map(function (date) {
    const values = Object.assign({}, base, { date: date });
    const built = apiBuildRequestLink(values);
    usage = built.usage;
    return { id: Utilities.getUuid(), date: date, url: built.url, altUrl: backup ? linkFor_(Object.assign({}, values, { venue: backup.venueName })) : '' };
  });
  const checks = recheckSlots_(dates.map(function (date) { return { venue: base.venue, date: date, start: base.startTime, end: base.endTime }; }));
  items.forEach(function (item, i) { item.free = checks[i].free; });

  let reminder = null;
  if (opts.remind) {
    try {
      reminder = setReminders_(account, base, items, backup ? backup.venueName : '');
    } catch (error) {
      // The request itself is saved either way.
      reminder = { error: String(error.message || error) };
    }
  }
  return { items: items, reminder: reminder, usage: usage };
}


/** A filled link that is not counted or logged, for the backup room. */
function linkFor_(request) {
  return buildRequestUrl_(checkRequestValues_(readRequestValues_(request)).values);
}


// --- REMINDERS AND WATCHES ---

function boardSheet_(kind) {
  const config = BOARD.sheets[kind];
  const log = accessSheet_(ACCESS.sheets.log, true);
  if (!log) throw new Error('Emails are not set up yet.');
  const ss = log.getParent();
  let sheet = ss.getSheetByName(config.name);
  if (!sheet) {
    sheet = ss.insertSheet(config.name);
    // Plain text, so dates and times come back exactly as they were written.
    sheet.getRange(1, 1, sheet.getMaxRows(), config.header.length).setNumberFormat('@');
    sheet.getRange(1, 1, 1, config.header.length).setValues([config.header]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}


/** Rows as objects keyed by header, with their row number. */
function boardRows_(sheet, kind) {
  const header = BOARD.sheets[kind].header;
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, header.length).getDisplayValues().map(function (row, i) {
    const out = { row: i + 2 };
    header.forEach(function (name, c) { out[name] = row[c]; });
    return out;
  });
}


function addBoardRow_(sheet, kind, values) {
  const header = BOARD.sheets[kind].header;
  const row = sheet.getLastRow() + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
  sheet.getRange(row, 1, 1, header.length).setNumberFormat('@')
    .setValues([header.map(function (name) { return values[name] == null ? '' : safeSheetText_(String(values[name])); })]);
}


function setBoardStatus_(sheet, kind, rowNumber, status) {
  const column = BOARD.sheets[kind].header.indexOf('Status') + 1;
  sheet.getRange(rowNumber, column, 1, 2).setValues([[status, stamp_(new Date())]]);
}


function stamp_(date) { return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }


function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return callback(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}


/** One email per request, shortly before the CFMO form next opens. */
function setReminders_(account, request, items, backupName) {
  const opens = nextIntakeStart_(new Date());
  const sendAt = new Date(opens - BOARD.reminderLeadMinutes * 60000);
  withScriptLock_(function () {
    const sheet = boardSheet_('reminders');
    const waiting = boardRows_(sheet, 'reminders').filter(function (r) { return r.Email === account.email && r.Status === 'Waiting'; }).length;
    if (waiting + items.length > BOARD.maxReminders) throw new Error('You already have ' + waiting + ' reminders waiting. The limit is ' + BOARD.maxReminders + '.');
    items.forEach(function (item) {
      addBoardRow_(sheet, 'reminders', { ID: item.id, Created: stamp_(new Date()), 'Send at': stamp_(sendAt), Email: account.email,
        Event: request.eventTitle, Venue: request.venue, Date: item.date, Start: request.startTime, End: request.endTime,
        'Form link': item.url, 'Backup room': backupName, 'Backup link': item.altUrl, Status: 'Waiting' });
    });
  });
  return { opensAt: opens, sendAt: sendAt.getTime() };
}


/** Turns a reminder on for a request that is already saved in the browser. */
function apiSetReminder(item) {
  const account = requireAccount_();
  if (account.plan !== 'pro') throw new Error('PRO:link');
  const request = readRequestValues_((item && item.values) || {});
  const checked = checkRequestValues_(request);
  if (!request.venue || !request.date || Object.keys(checked.errors).length) throw new Error('This request has missing details. Use it again to fix them.');
  const backup = item.backup ? venueByName_(item.backup) : null;
  const id = String(item.id || '').slice(0, 60);
  if (!id) throw new Error('This request could not be found.');
  apiCancelReminder(id);
  // The link is rebuilt here, so an email can only ever point at the CFMO form.
  return setReminders_(account, checked.values, [{ id: id, date: request.date, url: linkFor_(request),
    altUrl: backup ? linkFor_(Object.assign({}, request, { venue: backup.venueName })) : '' }], backup ? backup.venueName : '');
}


function apiCancelReminder(id) {
  const account = requireAccount_();
  return cancelBoardRow_('reminders', account.email, id);
}


function cancelBoardRow_(kind, email, id) {
  return withScriptLock_(function () {
    const sheet = boardSheet_(kind);
    const match = boardRows_(sheet, kind).filter(function (r) { return r.ID === String(id) && r.Email === email && r.Status === 'Waiting'; });
    match.forEach(function (r) { setBoardStatus_(sheet, kind, r.row, 'Cancelled'); });
    return match.length > 0;
  });
}


/** Emails the visitor when a booked slot opens up. slot: { venue, date, start, end } */
function apiWatchRoom(slot) {
  const account = requireAccount_();
  const s = slot || {};
  const venue = venueByName_(s.venue);
  const start = minuteOf_(s.start), end = minuteOf_(s.end);
  if (!venue || start === null || end === null || end <= start) throw new Error('Pick a room and time first.');
  checkBoardDates_(account, [String(s.date)]);
  const watch = { id: Utilities.getUuid(), venue: venue.venueName, date: String(s.date), start: s.start, end: s.end };
  withScriptLock_(function () {
    const sheet = boardSheet_('watches');
    const mine = boardRows_(sheet, 'watches').filter(function (r) { return r.Email === account.email && r.Status === 'Waiting'; });
    const same = mine.find(function (r) { return r.Venue === watch.venue && r.Date === watch.date && r.Start === watch.start && r.End === watch.end; });
    if (same) { watch.id = same.ID; return; }
    if (mine.length >= BOARD.watches[account.plan]) {
      throw new Error('You can watch ' + BOARD.watches[account.plan] + ' rooms at a time' + (account.plan === 'free' ? ' on Free' : '') + '. Stop watching one on the Requests page first.');
    }
    addBoardRow_(sheet, 'watches', { ID: watch.id, Created: stamp_(new Date()), Email: account.email, Venue: watch.venue,
      Date: watch.date, Start: watch.start, End: watch.end, Status: 'Waiting' });
  });
  return watch;
}


function apiStopWatching(id) {
  return cancelBoardRow_('watches', requireAccount_().email, id);
}


/** The visitor's waiting watches and reminders. */
function apiMine() {
  const account = requireAccount_();
  const mine = function (kind) {
    return boardRows_(boardSheet_(kind), kind).filter(function (r) { return r.Email === account.email && r.Status === 'Waiting'; });
  };
  const today = dateText_(new Date());
  return {
    watches: mine('watches').filter(function (r) { return r.Date >= today; })
      .map(function (r) { return { id: r.ID, venue: r.Venue, date: r.Date, start: r.Start, end: r.End }; }),
    reminders: mine('reminders').map(function (r) { return { id: r.ID, sendAt: r['Send at'] }; }),
    // Sent from any device, asked about by email, not answered yet.
    asks: boardRows_(boardSheet_('outcomes'), 'outcomes').filter(function (r) { return r.Email === account.email && r.Status === 'Asked' && r.Date >= datePlus_(today, -14); })
      .map(function (r) { return { id: r.ID, event: r.Event, venue: r.Venue, date: r.Date, start: r.Start, end: r.End, sent: r.Created.slice(0, 10) }; }),
  };
}


// --- EVENT TEMPLATES ---

function templateKey_(email) { return 'templates:' + userHash_(email); }


function loadTemplates_(account) {
  try {
    return cleanTemplates_(JSON.parse(PropertiesService.getScriptProperties().getProperty(templateKey_(account.email)) || '[]'));
  } catch (error) {
    return [];
  }
}


function apiSaveTemplates(list) {
  const account = requireAccount_();
  if (account.plan !== 'pro') throw new Error('PRO:profiles');
  const clean = cleanTemplates_(list);
  const text = JSON.stringify(clean);
  if (text.length > 8500) throw new Error('These templates are too long. Shorten the activity descriptions.');
  PropertiesService.getScriptProperties().setProperty(templateKey_(account.email), text);
  return clean;
}


/** Keeps only known fields. The proof link is left out because it changes every time. */
function cleanTemplates_(list) {
  const text = function (value, max) { return normalizedText_(value).slice(0, max); };
  const texts = function (value) { return (Array.isArray(value) ? value : []).map(function (x) { return text(x, 160); }).filter(Boolean).slice(0, 6); };
  const minute = function (value) { const n = Math.round(Number(value)); return n >= 0 && n <= 1440 ? n : 0; };
  return (Array.isArray(list) ? list : []).slice(0, BOARD.maxTemplates).map(function (t) {
    t = t || {};
    const event = t.event || {};
    return {
      id: text(t.id, 40), name: text(t.name, 60) || 'Untitled', weekday: Math.min(6, Math.max(0, Math.round(Number(t.weekday)) || 0)),
      start: minute(t.start), end: minute(t.end), people: Math.min(5000, Math.max(1, Math.round(Number(t.people)) || 1)),
      venue: text(t.venue, 80), profileId: text(t.profileId, 40), aircon: Boolean(t.aircon), projector: Boolean(t.projector), mic: Boolean(t.mic),
      event: { eventTitle: text(event.eventTitle, 200), nature: text(event.nature, 80), conditions: texts(event.conditions),
        activityDetails: text(event.activityDetails, 500), equipment: texts(event.equipment) },
    };
  }).filter(function (t) { return t.id && t.end > t.start; });
}


// --- THE TIMER ---

/** Runs every ten minutes: refreshes the board, then sends anything that is due. */
function portalTick(e) {
  if (!isOwnTrigger_(e)) assertOwner_();
  const now = new Date();
  // Nobody books at 3 AM; this also saves trigger time.
  if (now.getHours() < 5 || now.getHours() >= 23) return;
  try {
    refreshBoard_(dateText_(now), BOARD.days);
  } catch (error) {
    console.error('Board refresh failed: ' + error.message);
  }
  try { sendDueReminders_(now); } catch (error) { console.error('Reminders failed: ' + error.message); }
  try { checkWatches_(now); } catch (error) { console.error('Watches failed: ' + error.message); }
  try { sendFollowUps_(now); } catch (error) { console.error('Follow-ups failed: ' + error.message); }
  try { refreshTypicalIfOld_(now); } catch (error) { console.error('Normal-day count failed: ' + error.message); }
}


/** The portal exposes public functions to visitors, so a tick must come from one of our own triggers. */
function isOwnTrigger_(e) {
  return Boolean(e && e.triggerUid) && ScriptApp.getProjectTriggers().some(function (t) {
    return t.getUniqueId() === String(e.triggerUid) && t.getHandlerFunction() === 'portalTick';
  });
}


/**
 * Claims rows before sending: each is marked first, so two overlapping ticks
 * can't email someone twice.
 */
function claimRows_(kind, pick) {
  return withScriptLock_(function () {
    const sheet = boardSheet_(kind);
    const picked = boardRows_(sheet, kind).filter(function (r) { return r.Status === 'Waiting' && pick(r); });
    picked.forEach(function (r) { setBoardStatus_(sheet, kind, r.row, 'Sending'); });
    return picked;
  });
}


function finishRow_(kind, id, status) {
  withScriptLock_(function () {
    const sheet = boardSheet_(kind);
    boardRows_(sheet, kind).filter(function (r) { return r.ID === id && r.Status === 'Sending'; })
      .forEach(function (r) { setBoardStatus_(sheet, kind, r.row, status); });
  });
}


function mailLeft_() { return MailApp.getRemainingDailyQuota() - BOARD.keepMailFree; }


function sendDueReminders_(now) {
  const nowText = stamp_(now), today = dateText_(now);
  const room = mailLeft_();
  if (room <= 0) return;
  let taken = 0;
  const due = claimRows_('reminders', function (r) { return r['Send at'] <= nowText && taken++ < room; });
  if (!due.length) return;
  const portalUrl = ScriptApp.getService().getUrl();
  due.forEach(function (r) {
    if (r.Date < today) { finishRow_('reminders', r.ID, 'Expired'); return; }
    try {
      const slots = [{ venue: r.Venue, date: r.Date, start: r.Start, end: r.End }];
      if (r['Backup room']) slots.push({ venue: r['Backup room'], date: r.Date, start: r.Start, end: r.End });
      const checks = recheckSlots_(slots);
      const mail = emailFormReminder_(r, checks[0].free, checks[1] ? checks[1].free : null, portalUrl);
      sendDesignedEmail_({ to: r.Email, subject: mail.subject, html: mail.html, text: mail.text });
      finishRow_('reminders', r.ID, 'Sent');
    } catch (error) {
      console.error('Reminder ' + r.ID + ' failed: ' + error.message);
      finishRow_('reminders', r.ID, 'Failed');
    }
  });
}


function checkWatches_(now) {
  const today = dateText_(now);
  const sheet = boardSheet_('watches');
  const waiting = boardRows_(sheet, 'watches').filter(function (r) { return r.Status === 'Waiting'; });
  if (!waiting.length) return;
  const dates = waiting.map(function (r) { return r.Date; }).filter(function (d, i, all) { return d >= today && all.indexOf(d) === i; });
  const days = {};
  dates.forEach(function (d) { Object.assign(days, boardDays_([d])); });
  const isOpen = function (r) {
    const busy = days[r.Date] && days[r.Date].rooms[r.Venue];
    return Boolean(busy) && !busy.some(function (p) { return p[0] < minuteOf_(r.End) && p[1] > minuteOf_(r.Start); });
  };
  const room = mailLeft_();
  let taken = 0;
  const portalUrl = ScriptApp.getService().getUrl();
  claimRows_('watches', function (r) { return r.Date < today || (isOpen(r) && taken++ < room); }).forEach(function (r) {
    if (r.Date < today) { finishRow_('watches', r.ID, 'Expired'); return; }
    try {
      // The board can be ten minutes old, so ask the calendar once more.
      if (recheckSlots_([{ venue: r.Venue, date: r.Date, start: r.Start, end: r.End }])[0].free !== true) {
        finishRow_('watches', r.ID, 'Waiting');
        return;
      }
      const mail = emailRoomFree_(r, portalUrl);
      sendDesignedEmail_({ to: r.Email, subject: mail.subject, html: mail.html, text: mail.text });
      finishRow_('watches', r.ID, 'Sent');
    } catch (error) {
      console.error('Watch ' + r.ID + ' failed: ' + error.message);
      finishRow_('watches', r.ID, 'Failed');
    }
  });
}


/** Owner menu: turns the ten-minute timer on or off. */
function togglePortalTimer() {
  assertOwner_();
  const say = function (text) { try { SpreadsheetApp.getUi().alert(text); } catch (e) { console.log(text); } };
  const existing = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'portalTick'; });
  if (existing.length) {
    existing.forEach(function (t) { ScriptApp.deleteTrigger(t); });
    say('Fast rooms and emails are off. The portal still works, but opening a day takes a few seconds and no reminders are sent.');
    return;
  }
  boardSheet_('reminders');
  boardSheet_('watches');
  boardSheet_('outcomes');
  listsSheet_();
  refreshTypicalIfOld_(new Date());
  refreshBoard_(dateText_(new Date()), BOARD.days);
  ScriptApp.newTrigger('portalTick').timeBased().everyMinutes(BOARD.refreshMinutes).create();
  say('Fast rooms and emails are on. Rooms refresh every ' + BOARD.refreshMinutes + ' minutes.');
}
