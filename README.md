<div align="center">

# HE Venue Explorer

**Every free room in Ateneo HE, on one page.**

A Google Apps Script web app that reads the CFMO calendars for all 152 HE venues, shows what's free, and fills in the CFMO reservation form for you.

[**Open the portal →**](https://script.google.com/a/macros/student.ateneo.edu/s/AKfycbw_zN1l9PCFGz35TdrD-ClBp77L8Csi8Sd7rPUljYO7Z3L7uvLhKkhGQb2rvokNbfYB/exec)

<sub>Needs an @student.ateneo.edu Google account to book. Anyone can see what's free right now.</sub>

<br>

<img src="docs/screenshots/home.png" alt="Home page with a plain-words search bar and a Free right now board" width="900">

<sub>Screenshots use sample bookings and made-up people.</sub>

</div>

---

## What it does

Booking a room used to mean opening CFMO calendars one at a time, writing down the gaps, then typing the same org details into the request form again. This does it in three steps: say what you need, pick a room, and send the form when it opens.

### Find a room

<img src="docs/screenshots/rooms.png" alt="Search results with a best match card, filters and a campus map" width="900">

- **Search in plain words.** "GA for 80, Friday 4:30 to 6, with a mic" sets the day, time, headcount and equipment. It understands room names, some Taglish and common typos, and lists the words it skipped. It's pattern matching, not AI.
- **Best match first.** One large card for the best fit, then slimmer rows for the rest. Starred rooms stay on top.
- **Campus map.** Buildings get bluer as more rooms are free. Tap one to filter the list.
- **Room details.** The room's week, its popular times over the last eight weeks, and who booked it.
- **Honest about gaps.** A day with far fewer bookings than usual gets a "classes may not be posted yet" note, and holidays don't count toward CFMO's 3 working days.

### Book it

<table>
<tr>
<td width="50%"><img src="docs/screenshots/book.png" alt="Three-step booking form with a ticket that fills in beside it"></td>
<td width="50%"><img src="docs/screenshots/requests.png" alt="Saved requests shown as tickets stamped Sent and Approved"></td>
</tr>
</table>

- **Three steps.** The same questions as the CFMO form, with a ticket that fills in as you type.
- **Weekly repeats, backup rooms and templates** for events that happen often.
- **Requests as tickets.** The room is checked again before the form opens, and your backup is offered if it was just taken.
- **Emails that help.** A reminder 20 minutes before the form opens, a note when a watched room frees up, and one "Did CFMO reply?" a few days after sending.

You still press Submit on the CFMO form yourself.

### On a phone

<p align="center">
<img src="docs/screenshots/phone-guide.png" alt="Agi's first-visit guide on a phone" width="250">
<img src="docs/screenshots/phone-rooms.png" alt="Room list on a phone" width="250">
<img src="docs/screenshots/phone-map.png" alt="Campus map on a phone" width="250">
</p>

The bird is Agi, a Blue Eagle with a student ID. He explains the site on your first visit, gives tips for the page you're on, and falls asleep when the CFMO form is closed.

## Plans

Everyone with a student account gets Free. Pro is unlocked with a one-person access key that the maintainer approves.

| | Free | Pro |
|---|---|---|
| New days you can open per day | 10 | 300 |
| Days loaded at once | 1 | 14 |
| Booking-name lookups per day | 15 | 300 |
| Room checks per day | 20 | 600 |
| Booked rooms you can watch | 2 | 10 |
| CFMO form filled in | No | 150 per day |
| Reminders, repeats, backups, templates | No | Yes |

Filtering a day you already opened doesn't use anything up.

Students ask for a key from the **Plan** page. The request lands in the access sheet and the owner gets an email. Picking *Approve* in that row emails the key right away. Keys are stored hashed and work for the one account that redeems them.

## For the owner

<table>
<tr>
<td width="58%"><img src="docs/screenshots/stats.png" alt="Site stats page with daily users, top rooms and how far people get"></td>
<td width="42%"><img src="docs/screenshots/daily-email.png" alt="Daily report email that starts with what needs checking"></td>
</tr>
</table>

- **Site stats:** daily users, top rooms, busiest hours, where people stop, searches that found nothing, and CFMO approvals by room.
- **Daily email:** around 9 PM on days with activity. Forms filled in for other orgs and errors come first, then the day's totals next to a usual day.
- **Lists tab:** the holidays, and the names that count as Celadon.

### What gets logged

For signed-in people: their email, the rooms and times they look up, bookings they start, forms they fill in, what they say CFMO answered, and errors. The activity log is cleared after 90 days. The site says this in its footer.

## How it's built

There's no server or build step. Everything runs in an Apps Script project attached to a Google Sheet.

```
apps-script/
├── Code.gs            Sheet menu, calendar reads, CFMO form schema and checks
├── Board.gs           Bookings loaded ahead, rechecks, reminders, watches, popular times, the 10-minute timer
├── Insights.gs        Holidays, unusually empty days, follow-ups, the owner's stats
├── Portal.gs          Web app: doGet / doPost and the api* functions the page calls
├── Access.gs          Plans, daily limits, access keys, issue reports
├── Activity.gs        The activity log and when the daily report is sent
├── Emails.gs          Every email design
├── Setup.gs           buildWorkbook(): builds and styles the sheet
├── PortalPage.html    Page shell
├── PortalApp.html     Client app
├── PortalSearch.html  Plain-words search
├── PortalMap.html     Campus map shapes, generated by tools/build-map.js
├── PortalMascot.html  Agi and what he says
├── PortalStyles.html  All the styles
├── RequestShared.html Form rules shared by the portal and the sheet dialog
├── RequestDialog.html "New venue request" dialog inside the sheet
└── appsscript.json    Manifest
```

A few details that took a while to get right:

- **Several Google accounts signed in.** `google.script.run` can fail when a browser has more than one account signed in. Form submissions use real page POSTs with a short-lived signed token, and lookups fall back to a full-page reload when the live call fails.
- **Calendar edge cases.** Events are clipped per day, deduplicated, and dropped if they're cancelled, zero-length or marked free, so a three-hour event shows once rather than three times.
- **Prefilled Google Forms.** Choices with an "Other" option use `__other_option__`, dates are split into year, month and day fields, and the Conforme question is left for the student to answer. If the form shows old answers, the student has a saved draft. Clearing it fixes that.
- **Speed.** A timer reads all 152 calendars every 10 minutes and keeps the next 14 days ready, so filtering happens in the browser. A room is always read live again before a form is opened.
- **Emails.** Table-based HTML with inline styles, because Gmail strips SVG and embedded images. Each one has a plain-text version.

## Setting it up yourself

1. Make a Google Sheet, then open **Extensions › Apps Script**.
2. Add each file in `apps-script/` with the same name. Use a Script file for `.gs` and an HTML file for `.html`. Paste `appsscript.json` into the manifest (turn on *Show "appsscript.json"* in Project Settings).
3. Run `buildWorkbook` once from the editor and accept the permissions. This creates every tab.
4. Back in the sheet, use **HE Venue Explorer › Refresh venue registry** to pull the venue calendars.
5. For the portal and Pro keys, run **HE Venue Explorer › Access keys (owner) › Set up access backend**.
6. **Deploy › New deployment › Web app**. Set *Execute as* to **Me** and *Who has access* to your domain.
7. Run **Turn fast rooms and emails on or off** in the same menu to start the 10-minute timer. Without it, the site is slower and sends no reminders.

Owner tools live under **HE Venue Explorer › Access keys (owner)**: generate keys, send keys to approved requests, revoke access, and **Email me sample emails** to preview every email design.

## Credits

Made by **Keene Brigado**. Special thanks to **David Yu**.

Venue data comes from the public CFMO venue calendars. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). This is a student-made tool and isn't affiliated with or endorsed by CFMO or the Ateneo de Manila University.
