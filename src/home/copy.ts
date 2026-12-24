/**
 * The home page's copy in English (`/`) and German (`/de/`). Same facts in both; the German is
 * written for Berlin photographers and German magazines, not translated sentence by sentence.
 * The words of the live grid of the next three days are in ./words.js.
 *
 * The planner (`/plan/`) is English only, so where the German names one of its controls it
 * gives the planner's own English word ("View from here").
 */

export type Lang = 'en' | 'de';

/** The live site, for `hreflang` and canonical links. */
export const SITE = 'https://urbaneclipse.oratio.co';

/** The site's legal pages (German first, with a short English part): src/pages/impressum.astro, datenschutz.astro. */
export const LEGAL = {
  impressum: '/impressum/',
  datenschutz: '/datenschutz/',
};

interface Shot {
  id: string;
  body: 'sun' | 'moon';
  title: string;
  text: string;
  when: string;
  where: string;
  href: string;
}

const HREF = {
  'sun-sphere': '/plan/?date=2027-06-10&time=1264&at=52.492250,13.471850&look=307,2.6&lens=400&cam=ff',
  'moon-antenna': '/plan/?date=2027-02-18&time=342.083&at=52.492250,13.471850&look=307,3.2&lens=400&cam=ff',
  'street-henge': '/plan/?date=2027-04-12&time=1171.25&at=52.515750,13.453950&look=280.1,3&lens=200&cam=ff',
};

const en = {
  lang: 'en' as Lang,
  other: 'de' as Lang,
  path: '/',
  switchLabel: 'Deutsch',
  switchTitle: 'Diese Seite auf Deutsch',
  title: 'Urban Eclipse: line up the sun and moon with Berlin',
  description:
    'A planner for photographers: where to stand in Berlin so the sun or moon sits behind the TV tower, the Siegessäule or the Brandenburger Tor, or shines straight down a street, to the minute, with real buildings, light and clouds.',
  ogDescription: 'Line up the sun and moon with Berlin’s TV tower and streets.',
  openPlanner: 'Open the planner',
  // The first screen, whatever the weather (issue #25). Price and maker as Tobias decided there.
  about: {
    what: 'Urban Eclipse shows photographers when and where in Berlin the sun or moon stands behind a landmark or at the end of a street.',
    free: 'Free to use, no sign-up.',
    madeBy: 'Made in Berlin by',
    press: 'Press:',
    pressSubject: 'Press question about Urban Eclipse',
  },
  next: {
    eyebrow: 'The next three days',
    title: 'Is anything worth shooting?',
    working: 'Working out what lines up…',
    showSkipped: 'Show skipped shots',
    noscript: 'The next shots are worked out in your browser, which needs JavaScript.',
    foot: 'Each frame is drawn for its minute: the sky from the sun’s height, cloud and rain from the Open-Meteo forecast. Go, Maybe and Skip say whether the disc and the landmark will be seen. Buildings are checked; trees only as far as the city’s tree register goes. All times are Berlin time. Tap a shot to stand there in the planner.',
  },
  hero: {
    eyebrow: 'For photographers in Berlin',
    title: 'Line up the sun and moon with Berlin',
    lead: 'Find where to stand so the sun or moon sits behind the TV tower, the Siegessäule’s Viktoria or the Brandenburger Tor’s quadriga, or shines straight down a street. To the minute, with the city’s real buildings, light and clouds.',
    examples: 'See example shots',
  },
  shotsTitle: 'Three shots the planner finds',
  shotsLede: 'Each clip is the planner’s viewfinder on a real date, drawn from the city model, not filmed. Open it and you stand on the spot, with the time and lens set.',
  openShot: 'Open this shot',
  shots: [
    {
      id: 'sun-sphere',
      body: 'sun',
      title: 'The sun behind the sphere',
      text: 'From the right spot the TV tower’s sphere covers the sun for a minute or two, and a ring of light flares round it. Further out the sun grows past the sphere’s edge. Round the equinoxes it also sets behind the Viktoria on the Siegessäule and the quadriga on the Brandenburger Tor, seen down Straße des 17. Juni and Unter den Linden.',
      when: 'Thu, 10 Jun 2027 · 9:04 pm',
      where: 'Treptow, across the Spree, 5.3 km SE of the tower, 400 mm',
      href: HREF['sun-sphere'],
    },
    {
      id: 'moon-antenna',
      body: 'moon',
      title: 'The moon on the antenna',
      text: 'A full moon rising or setting behind the thin mast, or a big moon behind the sphere from 4.4 km out. Never hidden behind the sphere, where it simply disappears.',
      when: 'Thu, 18 Feb 2027 · 5:42 am',
      where: 'Treptow, across the Spree, 400 mm',
      href: HREF['moon-antenna'],
    },
    {
      id: 'street-henge',
      body: 'sun',
      title: 'Street henges',
      text: 'Berlin’s own Manhattanhenge: a few evenings a year the sun sets exactly at the end of a long, straight street. Down Karl-Marx-Allee it goes behind the TV tower.',
      when: 'Mon, 12 Apr 2027 · 7:31 pm',
      where: 'Karl-Marx-Allee at Frankfurter Tor, 200 mm',
      href: HREF['street-henge'],
    },
  ] as Shot[],
  stepsTitle: 'How it works',
  steps: [
    { img: 'step-day', title: 'Pick a day', text: 'The panel draws the whole day on one line: the sun’s and moon’s paths, cloud and rain, and a mark for every moment something lines up. Each shot says Go, Maybe or Skip, and why.' },
    { img: 'step-map', title: 'Read the map', text: 'A line runs through the tower for every hour: stand anywhere on it and the sun or moon is behind the tower then. Glowing streets are lined up right now. Hover a line for “View from here”.' },
    { img: 'step-eye', title: 'Stand there', text: 'See the shot through your own camera’s frame, slide the time to the second, and get a year of dates for the spot you are on.' },
  ],
  featuresTitle: 'Made for the field',
  features: [
    ['Your camera’s frame', 'Full-frame, APS-C, MFT, medium format, phone or drone, with the lens you would use. The frame shows how much your lens takes in, with the buildings of the city model.'],
    ['To the second', 'The sun crosses the sphere in a minute or two. Fine timing slides through half an hour in 5-second steps.'],
    ['A year of dates', 'From any spot: every pass behind the tower and down your street for twelve months, checked against the buildings.'],
    ['Clouds included', 'The 16-day forecast drifts over the city, holds back the light and says whether a sunset will catch colour.'],
    ['Go there', 'Directions on foot, the moment in your calendar with an alarm, a link that opens this exact view, and “Where am I?” on site.'],
    ['Drone view', 'Rise to 120 m with the drone’s own lenses, with a warning over the government quarter’s no-fly zone.'],
  ] as [string, string][],
  honestTitle: 'What it knows, and what it doesn’t',
  honest: [
    ['Buildings and ground', ' come from Berlin’s 3D city model (LoD2) and terrain (DGM1), 9 km round the tower. Every view the planner offers is checked against them.'],
    ['Trees are only partly checked.', ' The planner knows the street and park trees of the city’s tree register, draws them bare in winter, and says so when one stands in the way of a shot. Woods inside parks and trees missing from the register it doesn’t know, so a view it calls clear can be leaves on site: look at the spot before you rely on it.'],
    ['The sun and moon', ' are computed for the exact time and place; the tower is modelled from its drawings, antenna included.'],
    ['Clouds', ' come from the Open-Meteo forecast, which reaches 16 days ahead. Beyond that the sky is clear.'],
  ] as [string, string][],
  ctaTitle: 'Find your shot',
  credits: {
    buildings: 'Buildings and terrain: Geoportal Berlin',
    map: 'Map data © OpenStreetMap contributors',
    weather: 'Weather:',
    moon: 'Lunar surface: NASA’s Scientific Visualization Studio',
  },
  flatMap: 'The earlier flat map',
  feedback: 'Feedback',
  feedbackSubject: 'Urban Eclipse feedback',
  impressum: 'Legal notice (Impressum)',
  datenschutz: 'Privacy (Datenschutz)',
};

type Copy = typeof en;

const de: Copy = {
  lang: 'de',
  other: 'en',
  path: '/de/',
  switchLabel: 'English',
  switchTitle: 'This page in English',
  title: 'Urban Eclipse: Sonne und Mond hinter Berlins Wahrzeichen',
  description:
    'Ein Planer für Fotografinnen und Fotografen. Er zeigt, wo du in Berlin stehen musst, damit Sonne oder Mond hinter dem Fernsehturm, der Siegessäule oder dem Brandenburger Tor oder genau am Ende einer Straße steht. Der Planer rechnet minutengenau mit den echten Gebäuden, dem Licht und den Wolken der Stadt.',
  ogDescription: 'Sonne und Mond hinter dem Fernsehturm und in Berlins Straßenfluchten.',
  openPlanner: 'Planer öffnen',
  about: {
    what: 'Urban Eclipse zeigt Fotografinnen und Fotografen, wann und wo in Berlin Sonne oder Mond hinter einem Wahrzeichen oder am Ende einer Straße steht.',
    free: 'Kostenlos und ohne Anmeldung.',
    madeBy: 'Entwickelt in Berlin von',
    press: 'Presse:',
    pressSubject: 'Presseanfrage zu Urban Eclipse',
  },
  next: {
    eyebrow: 'Die nächsten drei Tage',
    title: 'Gibt es etwas, das sich lohnt?',
    working: 'Wird berechnet …',
    showSkipped: 'Ausgeblendete Motive zeigen',
    noscript: 'Die nächsten Motive berechnet dein Browser, und dafür braucht er JavaScript.',
    foot: 'Jedes Bild ist für die Minute der Aufnahme gezeichnet: der Himmel nach dem Sonnenstand, Wolken und Regen nach der Vorhersage von Open-Meteo. Die Einschätzung „Lohnt sich“, „Vielleicht“ oder „Lohnt nicht“ sagt dir, ob Sonne oder Mond und das Wahrzeichen dann zu sehen sind. Gebäude sind geprüft, Bäume nur, soweit sie im Baumkataster der Stadt stehen. Alle Uhrzeiten gelten für Berlin. Tippst du auf ein Motiv, öffnet sich der Planer genau an dessen Standort. Den Planer gibt es bisher nur auf Englisch.',
  },
  hero: {
    eyebrow: 'Für Fotografinnen und Fotografen in Berlin',
    title: 'Sonne und Mond hinter Berlins Wahrzeichen',
    lead: 'Finde den Standort, von dem aus Sonne oder Mond hinter dem Fernsehturm, der Viktoria auf der Siegessäule oder der Quadriga auf dem Brandenburger Tor oder genau am Ende einer Straße steht. Der Planer rechnet minutengenau mit den echten Gebäuden, dem Licht und den Wolken der Stadt.',
    examples: 'Beispiele ansehen',
  },
  shotsTitle: 'Drei Motive, die der Planer findet',
  shotsLede: 'Jeder Clip zeigt den Sucher des Planers an einem echten Tag. Die Bilder sind aus dem 3D-Stadtmodell berechnet, nicht gefilmt. Ein Klick öffnet den Planer an diesem Standort. Uhrzeit und Brennweite sind schon eingestellt.',
  openShot: 'Dieses Motiv öffnen',
  shots: [
    {
      id: 'sun-sphere',
      body: 'sun',
      title: 'Die Sonne hinter der Kugel',
      text: 'Vom richtigen Standort aus verdeckt die Kugel des Fernsehturms die Sonne für ein bis zwei Minuten, und ringsum flammt ein Lichtkranz auf. Aus größerer Entfernung ragt die Sonne über den Rand der Kugel hinaus. Um die Tagundnachtgleichen geht sie außerdem, von der Straße des 17. Juni und Unter den Linden aus gesehen, hinter der Viktoria auf der Siegessäule und der Quadriga auf dem Brandenburger Tor unter.',
      when: 'Do., 10. Juni 2027 · 21:04 Uhr',
      where: 'Treptow, am anderen Spreeufer, 5,3 km südöstlich des Turms, 400 mm',
      href: HREF['sun-sphere'],
    },
    {
      id: 'moon-antenna',
      body: 'moon',
      title: 'Der Mond an der Antenne',
      text: 'Ein Vollmond, der hinter dem schmalen Mast auf- oder untergeht, oder ein großer Mond hinter der Kugel aus 4,4 km Entfernung. Ganz hinter der Kugel schlägt der Planer ihn nie vor, denn dort wäre er einfach weg.',
      when: 'Do., 18. Feb. 2027 · 5:42 Uhr',
      where: 'Treptow, am anderen Spreeufer, 400 mm',
      href: HREF['moon-antenna'],
    },
    {
      id: 'street-henge',
      body: 'sun',
      title: 'Sonne in der Straßenflucht',
      text: 'Berlins eigenes Manhattanhenge: An wenigen Abenden im Jahr geht die Sonne genau am Ende einer langen, geraden Straße unter. Wer die Karl-Marx-Allee hinunterschaut, sieht sie dabei hinter dem Fernsehturm verschwinden.',
      when: 'Mo., 12. Apr. 2027 · 19:31 Uhr',
      where: 'Karl-Marx-Allee am Frankfurter Tor, 200 mm',
      href: HREF['street-henge'],
    },
  ],
  stepsTitle: 'So funktioniert es',
  steps: [
    { img: 'step-day', title: 'Tag wählen', text: 'Die Tagesansicht zeigt den ganzen Tag auf einer Zeitleiste: die Bahnen von Sonne und Mond, Wolken und Regen und eine Markierung für jeden Moment, in dem etwas in einer Linie steht. Jedes Motiv bekommt eine Einschätzung mit Begründung (im Planer „Go“, „Maybe“ oder „Skip“).' },
    { img: 'step-map', title: 'Karte lesen', text: 'Für jede Stunde läuft eine Linie durch den Turm. Wer irgendwo auf ihr steht, sieht Sonne oder Mond zu dieser Stunde hinter dem Turm. Leuchtende Straßen sind genau jetzt auf Sonne oder Mond ausgerichtet. Fährst du mit der Maus über eine Linie, erscheint „View from here“.' },
    { img: 'step-eye', title: 'Hinstellen', text: 'Sieh das Motiv im Bildausschnitt deiner eigenen Kamera, stell die Zeit sekundengenau ein und lass dir alle Termine eines Jahres für deinen Standort anzeigen.' },
  ],
  featuresTitle: 'Für den Einsatz vor Ort',
  features: [
    ['Der Bildausschnitt deiner Kamera', 'Vollformat, APS-C, MFT, Mittelformat, Smartphone oder Drohne, jeweils mit dem Objektiv deiner Wahl. Im Sucher siehst du, wie viel dein Objektiv erfasst. Die Gebäude stammen aus dem 3D-Stadtmodell.'],
    ['Auf die Sekunde', 'Die Sonne wandert in ein bis zwei Minuten über die Kugel. Mit der Feinsteuerung fährst du eine halbe Stunde in 5-Sekunden-Schritten durch.'],
    ['Termine für ein Jahr', 'Für jeden Standort alle Durchgänge hinter dem Turm und in deiner Straßenflucht über zwölf Monate, jeweils mit den Gebäuden abgeglichen.'],
    ['Wolken inklusive', 'Die Wolken der 16-Tage-Vorhersage ziehen über die Stadt, dämpfen das Licht und zeigen, ob ein Sonnenuntergang Farbe bekommt.'],
    ['Hinkommen', 'Wegbeschreibung zu Fuß, Kalendereintrag mit Erinnerung, ein Link zu genau dieser Ansicht und vor Ort „Where am I?“.'],
    ['Drohnenansicht', 'Mit den Objektiven der Drohne bis 120 m Höhe. Über der Flugverbotszone im Regierungsviertel warnt der Planer.'],
  ],
  honestTitle: 'Was der Planer weiß und was nicht',
  honest: [
    ['Gebäude und Gelände', ' stammen im Umkreis von 9 km um den Turm aus Berlins 3D-Stadtmodell (LoD2) und dem Digitalen Geländemodell (DGM1). Jede Ansicht, die der Planer anbietet, ist damit abgeglichen.'],
    ['Bäume sind nur teilweise geprüft.', ' Der Planer kennt die Straßen- und Parkbäume aus dem Baumkataster der Stadt, zeigt sie im Winter ohne Laub und weist darauf hin, wenn einer im Weg steht. Waldstücke in Parks und Bäume, die im Kataster fehlen, kennt er nicht. Deshalb kann eine Sicht, die er als frei meldet, vor Ort im Laub enden. Sieh dir den Standort vorher selbst an.'],
    ['Sonne und Mond', ' sind für den genauen Zeitpunkt und Ort berechnet. Der Turm ist samt Antenne nach seinen Bauplänen modelliert.'],
    ['Wolken', ' kommen aus der Vorhersage von Open-Meteo, die 16 Tage weit reicht. Für spätere Tage zeigt der Planer einen klaren Himmel.'],
  ],
  ctaTitle: 'Finde dein Motiv',
  credits: {
    buildings: 'Gebäude und Gelände: Geoportal Berlin',
    map: 'Kartendaten © OpenStreetMap-Mitwirkende',
    weather: 'Wetter:',
    moon: 'Mondoberfläche: Scientific Visualization Studio der NASA',
  },
  flatMap: 'Die frühere flache Karte',
  feedback: 'Feedback',
  feedbackSubject: 'Feedback zu Urban Eclipse',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
};

export const COPY: Record<Lang, Copy> = { en, de };
