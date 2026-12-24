/**
 * The home page's words in its two languages: `/` is English, `/de/` German (issue #6). The
 * German is written for Berlin readers, not translated word for word. Pure, no DOM.
 *
 * The planner (`/plan/`) stays English. Its shot cards are reused on the home page, so the
 * German page puts German words on them here (`deCard`), from the same shot and verdict: the
 * planner's own code is not touched.
 */

export const LANGS = ['en', 'de'];
export const langOf = (value) => (value === 'de' ? 'de' : 'en');

/** "a and b", "a, b and c". */
const listedWith = (and) => (words) => (words.length < 3 ? words.join(` ${and} `) : `${words.slice(0, -1).join(', ')} ${and} ${words[words.length - 1]}`);

/** German numbers: "5,3". */
const deNumber = (value) => String(value).replace('.', ',');
const NB = '\u00a0';

/** The verdict's reasons (src/miniature/verdict.js `assess`) as a German weather line says them. */
export const DE_REASON = {
  fog: 'Nebel',
  'thick haze': 'starker Dunst',
  'rain likely': 'Regen wahrscheinlich',
  'horizon cloud': 'Wolken am Horizont',
  'low cloud': 'tiefe Wolken',
  overcast: 'bedeckt',
  hazy: 'diesig',
  'mixed cloud': 'wechselnd bewölkt',
  'horizon unchecked': 'Horizont ungewiss',
  'clear light': 'klare Sicht',
  'high cloud': 'hohe Schleierwolken',
  'light cloud': 'leicht bewölkt',
};

/** What a shot has not been checked against (src/miniature/spectacle.js `TREES_*`), for its card. */
export const DE_CAUTION = {
  'trees unchecked': 'Bäume ungeprüft',
  'street trees in the way': 'Straßenbäume im Weg',
  'bare trees in the frame': 'kahle Bäume im Bild',
};

/** Go, Maybe, Skip (verdict.js `VERDICT_WORD`) and the kinds of no forecast. */
export const DE_VERDICT = { good: 'Lohnt sich', fair: 'Vielleicht', poor: 'Lohnt nicht' };
const DE_MISSING = { 'No forecast yet': 'Noch keine Vorhersage', 'No forecast': 'Keine Vorhersage', 'Forecast loading': 'Vorhersage lädt', Passed: 'Vorbei' };

const EN_WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DE_WEEKDAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export const WORDS = {
  en: {
    locale: 'en-GB',
    today: 'Today',
    tomorrow: 'Tomorrow',
    date: (t) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''),
    reason: (r) => r,
    listed: listedWith('and'),
    reasons: listedWith('and'),
    counts: { go: () => 'go', maybe: () => 'maybe', unrated: (n) => (n === 1 ? 'shot, no forecast' : 'shots, no forecast'), skipped: () => 'skipped' },
    noneLeft: (today) => `No shots left ${today ? 'today' : 'on this day'}.`,
    noneLined: 'Nothing lines up on this day.',
    nothingWorth: (why) => `Nothing worth shooting${why ? `: ${why}` : ''}.`,
    moreHidden: (n, why) => `${n} more hidden${why ? `: ${why}` : ''}.`,
    answer: {
      none: 'Nothing lines up in the next three days.',
      lined: (n) => `${n} ${n === 1 ? 'shot lines' : 'shots line'} up in the next three days.`,
      loading: 'Checking the forecast…',
      unrated: 'No forecast, so no verdict.',
      nothingWorth: (why) => `Nothing worth shooting in the next three days${why ? `: ${why}` : ''}.`,
      day: (g) => (g.i < 2 ? g.name.toLowerCase() : `on ${g.name}`),
      allDays: 'on all three days',
      yes: (what, when) => `Yes: ${what}, ${when}.`,
    },
    page: {
      blind: 'The next shots could not be worked out.',
      upNext: 'Up next',
      nextChance: 'Next chance',
      fetched: (when) => `Forecast fetched ${when}, Berlin time.`,
      aheadSearching: 'Looking for the next day that could work…',
      aheadRated: 'Below is the first day the forecast gives a chance. It can still change: look again the day before.',
      aheadUnrated: 'The 16-day forecast shows no chance. On the day below the sun or moon lines up, but the forecast does not reach it yet.',
      aheadFailed: 'The forecast for the days after did not load, so the next chance is unknown. ',
      showSkipped: 'Show skipped shots',
      hideSkipped: 'Hide skipped shots',
      tryAgain: 'Try again',
      forecastFailed: 'The weather forecast could not be loaded, so these shots have no verdict: they line up, but nothing says whether the sky lets them through. ',
      beyondForecast: 'The forecast reaches 16 days ahead, and these days are beyond it: the shots line up, without a verdict.',
      cityBlind: 'Where the tower can be seen from and which streets line up is worked out from city data, and that did not load. ',
      sphereMissing: 'Shots behind the tower’s sphere are missing: the city data did not load. ',
      streetsMissing: 'Street shots are missing: the city data did not load. ',
      bestOnly: 'Show the best only',
      showAll: (total, group, upNext) => `Show all ${total} shots of ${group.name === group.weekday ? group.weekday : group.name.toLowerCase()}${upNext ? ', one of them up next' : ''}`,
      openDay: 'Open this day in the planner',
    },
  },
  de: {
    locale: 'de-DE',
    today: 'Heute',
    tomorrow: 'Morgen',
    date: (t) => new Date(t).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: 'numeric', month: 'short' }),
    reason: (r) => DE_REASON[r] ?? r,
    listed: listedWith('und'),
    // Reasons are adjectives and phrases mixed: German lists them with commas, not „und“.
    reasons: (words) => words.join(', '),
    counts: { go: (n) => (n === 1 ? 'lohnt sich' : 'lohnen sich'), maybe: () => 'vielleicht', unrated: () => 'ohne Vorhersage', skipped: (n) => (n === 1 ? 'lohnt nicht' : 'lohnen nicht') },
    noneLeft: (today) => (today ? 'Heute kommt nichts mehr.' : 'An diesem Tag kommt nichts mehr.'),
    noneLined: 'An diesem Tag steht nichts in einer Linie.',
    nothingWorth: (why) => `Nichts lohnt sich${why ? `: ${why}` : ''}.`,
    moreHidden: (n, why) => `${n} weitere ausgeblendet${why ? `: ${why}` : ''}.`,
    answer: {
      none: 'In den nächsten drei Tagen steht nichts in einer Linie.',
      lined: (n) => (n === 1 ? 'In den nächsten drei Tagen gibt es ein Motiv.' : `In den nächsten drei Tagen gibt es ${n} Motive.`),
      // „gibt es“ once per answer: the second sentence says it another way.
      loading: 'Die Wettervorhersage wird geprüft …',
      unrated: 'Ohne Wettervorhersage lässt sich keins einschätzen.',
      nothingWorth: (why) => `In den nächsten drei Tagen lohnt sich nichts${why ? `: ${why}` : ''}.`,
      day: (g) => (g.i < 2 ? g.name.toLowerCase() : `am ${g.name}`),
      allDays: 'an allen drei Tagen',
      yes: (what, when) => `Ja, ${when}: ${what}.`,
    },
    page: {
      blind: 'Die nächsten Motive ließen sich nicht berechnen.',
      upNext: 'Als Nächstes',
      nextChance: 'Nächste Chance',
      fetched: (when) => `Vorhersage abgerufen: ${when} Uhr, Berliner Zeit.`,
      aheadSearching: 'Suche den nächsten Tag mit einer Chance …',
      aheadRated: 'Unten steht der erste Tag, an dem es laut Vorhersage klappen könnte. Die Vorhersage kann sich noch ändern. Schau am Tag davor noch einmal nach.',
      aheadUnrated: 'Die 16-Tage-Vorhersage zeigt keine Chance. Am Tag unten steht Sonne oder Mond an der richtigen Stelle, aber so weit reicht die Vorhersage noch nicht.',
      aheadFailed: 'Die Vorhersage für die folgenden Tage ließ sich nicht laden. Deshalb lässt sich die nächste Chance gerade nicht bestimmen. ',
      showSkipped: 'Ausgeblendete Motive zeigen',
      hideSkipped: 'Wieder ausblenden',
      tryAgain: 'Erneut versuchen',
      forecastFailed: 'Die Wettervorhersage ließ sich nicht laden. Sonne und Mond stehen richtig, aber ob der Himmel mitspielt, ist offen. ',
      beyondForecast: 'Diese Tage liegen jenseits der 16-Tage-Vorhersage. Sonne und Mond stehen richtig, eine Einschätzung gibt es noch nicht.',
      cityBlind: 'Die Stadtdaten ließen sich nicht laden. Ohne sie ist offen, von wo aus der Turm zu sehen ist und welche Straßen ausgerichtet sind. ',
      sphereMissing: 'Motive hinter der Turmkugel fehlen, weil sich die Stadtdaten nicht laden ließen. ',
      streetsMissing: 'Straßenmotive fehlen, weil sich die Stadtdaten nicht laden ließen. ',
      bestOnly: 'Nur die besten zeigen',
      showAll: (total, group, upNext) => `Alle ${total} Motive ${group.i === 0 ? 'heute' : group.i === 1 ? 'morgen' : `am ${group.weekday}`}${upNext ? ', darunter das nächste' : ''}`,
      openDay: 'Diesen Tag im Planer öffnen',
    },
  },
};

/** The weekday's name in the page's language, at noon of a day that starts at `from`. */
export function weekdayName(from, lang = 'en') {
  const noon = new Date(from + 43_200_000);
  const english = noon.toLocaleDateString('en-GB', { timeZone: 'Europe/Berlin', weekday: 'long' });
  return lang === 'de' ? DE_WEEKDAY[EN_WEEKDAY.indexOf(english)] : english;
}

/** The time on the Berlin clock, as a German reads it: "21:04". */
export const deClock = (t) => new Date(t).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });

/** How long until a shot, in German: "in 25 Min.", "in 3 Std. 20 Min.", "in 2 Tagen". */
export function deCountdown(t, now) {
  const minutes = Math.round((t - now) / 60_000);
  if (minutes <= 0) return 'jetzt';
  if (minutes < 60) return `in ${minutes} Min.`;
  if (minutes < 24 * 60) {
    const rest = minutes % 60;
    return `in ${Math.floor(minutes / 60)} Std.${rest ? ` ${rest} Min.` : ''}`;
  }
  const days = Math.round(minutes / (24 * 60));
  return days === 1 ? 'in einem Tag' : `in ${days} Tagen`;
}

/** The planner's compass points (src/lib/dailyPaths.ts `compassPoint`) as German writes them: E is O. */
const deCompass = (point) => point.replace(/E/g, 'O');
const DE_SIDE = { east: 'östlich', west: 'westlich' };
const DE_NAME = { 'TV tower': 'Fernsehturm', 'TV antenna': 'Antenne des Fernsehturms' };
const DE_BODY = { sun: 'Sonne', moon: 'Mond' };

/** Where to stand, from the planner's English (`stand` in dayShots.js and landmarkShots.js). */
export function deStand(stand) {
  const m = String(stand).match(/^([\d.]+) (k?m) ([NESW]{1,3}|east|west)$/);
  if (!m) return null;
  const side = DE_SIDE[m[3]] ?? deCompass(m[3]);
  return `${deNumber(m[1])}${NB}${m[2]} ${side}`;
}

const DE_PLACE = {
  'TV tower’s sphere': 'der Kugel des Fernsehturms',
  'TV tower’s antenna': 'der Antenne des Fernsehturms',
  'Siegessäule’s Viktoria': 'der Viktoria auf der Siegessäule',
  'Brandenburger Tor’s quadriga': 'der Quadriga auf dem Brandenburger Tor',
};
const DE_BIG = { Sun: 'Große Sonne', sun: 'Große Sonne', Moon: 'Großer Mond', moon: 'Großer Mond' };
const times = (n) => `${deNumber(n)}-mal so groß wie`;

/**
 * A shot's title in German, from the planner's English one (`towerSentence` in towerShots.js,
 * the rows of dayShots.js and landmarkShots.js), or '' for a wording it does not know yet.
 */
export function deTitle(title) {
  const text = String(title ?? '');
  let m;
  if ((m = text.match(/^(Sun|Moon) behind the (.+)$/)) && DE_PLACE[m[2]]) return `${DE_BODY[m[1].toLowerCase()]} hinter ${DE_PLACE[m[2]]}`;
  if ((m = text.match(/^(Sun|Moon) at the edge of the TV tower’s sphere$/))) return `${DE_BODY[m[1].toLowerCase()]} am Rand der Kugel des Fernsehturms`;
  if (text === 'Ring of sun round the TV tower’s sphere') return 'Sonnenkranz um die Kugel des Fernsehturms';
  if ((m = text.match(/^Big moon behind the TV tower(?:, ([\d.]+)× the sphere)?$/))) return `Großer Mond hinter dem Fernsehturm${m[1] ? `, ${times(m[1])} die Kugel` : ''}`;
  if ((m = text.match(/^(Moonrise|Moonset) behind the TV tower’s antenna$/))) return `${m[1] === 'Moonrise' ? 'Mondaufgang' : 'Monduntergang'} hinter der Antenne des Fernsehturms`;
  if ((m = text.match(/^Big (sun|moon) behind the (.+), ([\d.]+)× the figure$/)) && DE_PLACE[m[2]]) return `${DE_BIG[m[1]]} hinter ${DE_PLACE[m[2]]}, ${times(m[3])} die Figur`;
  if ((m = text.match(/^(Sun|Moon) down (.+)$/))) return `${DE_BODY[m[1].toLowerCase()]} in der Straßenflucht: ${m[2]}`;
  return '';
}

/**
 * The German words of one shot card (`shotCard` in src/miniature/shotCard.js), from the shot
 * and its verdict: `{ word, reason, name, what, badge, badgeTitle, time, label }`. `day` is the
 * day's German name for the card's accessible name.
 */
export function deCard(shot, verdict, { day = '', altitudeDeg = null } = {}) {
  const word = verdict ? (verdict.grade && DE_VERDICT[verdict.grade]) || DE_MISSING[verdict.word] || verdict.word : '';
  const reason = verdict?.reason ? DE_REASON[verdict.reason] ?? verdict.reason : '';
  const name = DE_NAME[shot.short] ?? shot.short ?? '';
  const body = DE_BODY[shot.body] ?? '';
  const stand = shot.stand ? deStand(shot.stand) : null;
  let what;
  if (stand) what = `${body} · ${stand}`;
  else if (shot.kind === 'street' && altitudeDeg !== null) what = `${body} · ${Math.round(altitudeDeg)}° hoch`;
  else if (shot.kind === 'street' || shot.stand) what = body;
  else what = `${body} ${shot.where === 'antenna' ? 'an der Antenne' : 'dahinter'}`;
  // What is not checked is never dropped: a caution without German words keeps the planner's.
  if (shot.caution) what += ` · ${DE_CAUTION[shot.caution] ?? shot.caution}`;
  const time = deClock(shot.t);
  const said = verdict ? (reason ? `${word}, ${reason}. ` : `${word}. `) : '';
  return {
    word,
    reason,
    title: deTitle(shot.title),
    name,
    what,
    time,
    badge: 'In Straßenachse',
    badgeTitle: shot.towerStreet ? `Auch mit dem Fernsehturm in der Straßenachse (${shot.towerStreet.name}, ${deClock(shot.towerStreet.t)} Uhr). Tippen öffnet den Standort.` : '',
    label: `${day ? `${day} ` : ''}${time}, ${body} ${name ? `– ${name}` : ''}. ${said}`.replace(/\s+/g, ' ').trim(),
  };
}
