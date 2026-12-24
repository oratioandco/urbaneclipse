/**
 * Calendar files (iCalendar, RFC 5545): one shot, or a place's best dates of the year, each with
 * an entry three days before that says to check the weather. Pure: no DOM, no three.js.
 *
 *   calendar(events)                       the file's text
 *   shotEvents(shot, spot, now)            a shot's entry and, while there is time, its weather check
 *   shotLink(shot, spot)                   the address that opens the shot at its moment, with its verdict
 *
 * Why three days: a cloud forecast that says clear a week ahead is hardly better than chance in
 * Berlin; three days ahead it is right a little more often than not (docs/product/SCENARIOS.md).
 */
import { compassName } from './eye.js';
import { wallMinutesOf, wallToInstant } from './berlinClock.js';
import { shotKey } from './dayShots.js';
import { formatClock, formatDay } from './time.js';

/** How early to be there: time to find the spot and set up. */
export const EARLY_MIN = 20;
/** The weather check: so many days before, at this wall-clock hour in Berlin, when people are awake. */
export const CHECK_DAYS = 3;
const CHECK_HOUR = 18;

/** iCalendar wants UTC as 20270322T051000Z, and text with its commas and semicolons escaped. */
const icsTime = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Lines longer than 75 octets fold onto the next, which starts with a space. */
export function icsFold(line) {
  const bytes = new TextEncoder();
  const parts = [];
  let current = '';
  for (const ch of line) {
    if (bytes.encode(current + ch).length > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = '';
    }
    current += ch;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** The file's text. An event is `{ uid, start, end, summary, location, lat, lon, description, url, alarm }`. */
export function calendar(events, now = Date.now()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Urban Eclipse//Berlin//EN'];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@urbaneclipse.oratio.co`,
      `DTSTAMP:${icsTime(now)}`,
      `DTSTART:${icsTime(e.start)}`,
      `DTEND:${icsTime(e.end)}`,
      `SUMMARY:${icsText(e.summary)}`,
      `LOCATION:${icsText(e.location)}`,
      `GEO:${e.lat};${e.lon}`,
      `DESCRIPTION:${icsText(e.description)}`,
      `URL:${e.url}`,
      'BEGIN:VALARM',
      `TRIGGER:${e.alarm}`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(e.summary)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

const dayOf = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
/** When the shot is opened and photographed: on the landmark's axis where the search knows it. */
const momentOf = (shot) => shot.view?.t ?? shot.t;

/**
 * The address that opens a year's shot as its row does (link.js). `spot` is `{ lat, lon, place,
 * lens, cam, fly, base }`: where the search stood, in words and in degrees, and the camera.
 */
export function shotLink(shot, spot) {
  const t = momentOf(shot);
  const day = dayOf(t);
  const minutes = String(Math.round(wallMinutesOf(day, t) * 12) / 12).replace(/(\.\d{3})\d+$/, '$1');
  const round = (deg) => Math.round(deg * 10) / 10;
  const look = `${round((((shot.view?.heading ?? 0) % 360) + 360) % 360)},${round(shot.view?.pitch ?? 0)}`;
  const query = [`date=${day}`, `time=${minutes}`, `at=${spot.lat.toFixed(6)},${spot.lon.toFixed(6)}`, `look=${look}`, `lens=${Math.round(spot.lens)}`, `cam=${spot.cam}`];
  if (spot.fly) query.push(`fly=${Math.round(spot.fly)}`);
  query.push(`shot=${encodeURIComponent(shotKey(shot)).replace(/%3A/g, ':')}`, 'here=year');
  return `${spot.base}?${query.join('&')}`;
}

/**
 * A shot's entries. The name of the shot, its Berlin day and the place make the id, so the same
 * dates added again replace the first ones where the calendar goes by it, however the search's
 * seconds fell. `run` are the neighbouring days the same shot comes back on.
 */
export function shotEvents(shot, spot, now = Date.now(), run = []) {
  const t = momentOf(shot);
  const day = dayOf(t);
  const id = `${shotKey(shot).replace(/[^\w-]+/g, '_')}-${day}-${spot.lat.toFixed(4)}-${spot.lon.toFixed(4)}`;
  const url = shotLink(shot, spot);
  const heading = Math.round((((shot.view?.heading ?? 0) % 360) + 360) % 360);
  const caution = shot.caution ? ` ${shot.caution[0].toUpperCase()}${shot.caution.slice(1)}: look along the line of sight when you get there.` : '';
  const others = run.length ? ` It also comes on ${run.map((s) => `${formatDay(s.t)}, ${formatClock(momentOf(s))}`).join('; ')}.` : '';
  const where = { location: `${spot.place} (${spot.lat.toFixed(6)}, ${spot.lon.toFixed(6)})`, lat: spot.lat.toFixed(6), lon: spot.lon.toFixed(6), url };
  const events = [
    {
      ...where,
      uid: id,
      start: t - EARLY_MIN * 60_000,
      end: t + 10 * 60_000,
      summary: `${shot.title}, ${formatClock(t)}`,
      description: `${shot.title} at ${formatClock(t)} Berlin time.${caution} Stand here: ${spot.place}. Facing ${compassName(heading)} ${heading}\u00b0, ${Math.round(spot.lens)} mm. Be there ${EARLY_MIN} minutes early.${others} Open the view: ${url}`,
      alarm: '-PT1H',
    },
  ];
  const [y, m, d] = day.split('-').map(Number);
  const checkDay = new Date(Date.UTC(y, m - 1, d - CHECK_DAYS)).toISOString().slice(0, 10);
  const check = wallToInstant(checkDay, CHECK_HOUR * 60);
  if (check > now) {
    events.unshift({
      ...where,
      uid: `${id}-weather`,
      start: check,
      end: check + 15 * 60_000,
      summary: `Check the weather: ${shot.title}, ${formatDay(t)}`,
      description: `In three days, ${formatDay(t)} at ${formatClock(t)} Berlin time: ${shot.title}. Open the view for its verdict: ${url} . Three days ahead a clear forecast is right a little more often than not, so look again the evening before.${others}`,
      alarm: 'PT0S',
    });
  }
  return events;
}
