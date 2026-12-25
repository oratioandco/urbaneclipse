/**
 * Where to stand, in words, on a home page card: "Mollstraße, near Prenzlauer Allee" or, in
 * German, "Mollstraße, nahe Prenzlauer Allee". The parts come from src/miniature/spotWords.js
 * (the planner's own, so a shot has the same name in both); this only puts them in a language.
 * No DOM and no fetch here, so it runs in node.
 *
 * It names the street next to the spot, nothing more: it never says one may stand there.
 */

/** @param parts what `whereParts` (src/miniature/where.js) gives, or null: no name close by. */
export function standWords(parts, lang = 'en') {
  if (!parts) return '';
  if (parts.place) return parts.place;
  const de = lang === 'de';
  // German writes a corner as "Mollstraße, Ecke Prenzlauer Allee", and "Nähe" like a listing (no article, whose gender the street name decides).
  const near = de ? 'Nähe' : 'near';
  if (parts.near) return `${near} ${parts.street}`;
  if (!parts.other) return parts.street;
  const link = parts.other.corner ? (de ? 'Ecke' : 'corner of') : near;
  return `${parts.street}, ${link} ${parts.other.name}`;
}

/** The card's screen reader label with the place: the planner's own label, then where. */
export function withStand(label, stand, lang = 'en') {
  if (!stand) return label;
  return `${label.replace(/\s*$/, '')} ${lang === 'de' ? 'Standort' : 'Spot'}: ${stand}.`;
}
