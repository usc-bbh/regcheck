// The course search box: which courses match what the student typed, how many
// the dropdown can show, and whether to say "nothing found".

export const MAX_SUGGESTIONS = 8;
// How many more courses "Show more" adds to the dropdown at a time.
export const MORE_STEP = 20;

// The button at the bottom of the dropdown when there are more matches than
// it shows, or null when there aren't.
export function moreMatches(more) {
  return more > 0 ? `Show ${Math.min(more, MORE_STEP)} more` : null;
}

// Every unique instructor name for a course, skipping TBD.
export function getInstructors(entry) {
  if (!entry?.sections) return [];
  const names = new Set();
  for (const secs of Object.values(entry.sections)) {
    for (const s of secs) {
      if (s.instructor && s.instructor !== "TBD") names.add(s.instructor);
    }
  }
  return [...names];
}

const squash = (s) => s.toLowerCase().replace(/[\s-]/g, "");

// How well a course matches, best first, or null for no match. "ir" is in
// "their" and "required", so ~1,100 descriptions match it; ranked by catalog
// order, they buried the 35 IR courses.
//   0  the subject is the query: "ir" -> IR 210, "csci" -> CSCI 104
//   1  the code starts with it: "ira" -> IRAN 150, "csci10" -> CSCI 104
//   2  the code contains it: "ir" -> POIR 534
//   3  the title or description contains it
//   4  an instructor's name contains it
function rank(code, entry, q) {
  const c = squash(code);
  if (squash(code.split(" ")[0]) === q) return 0;
  if (c.startsWith(q)) return 1;
  if (c.includes(q)) return 2;
  if (!entry) return null;
  if (entry.description && squash(entry.description).includes(q)) return 3;
  return getInstructors(entry).some((name) => squash(name).includes(q)) ? 4 : null;
}

// "CSCI 104" before "CSCI 1040" before "IR 210": subject, then number.
const byCode = (a, b) => a.localeCompare(b, "en", { numeric: true });

/**
 * Matches the query against course code, description and instructor names,
 * best matches first (see rank).
 * Returns:
 *   shown    - up to `limit` courses not yet added, for the dropdown
 *   more     - how many further matches the dropdown can't fit
 *   notFound - true when nothing in the catalog matches at all
 *   allAdded - true when matches exist but every one is already in the schedule
 */
export function searchCourses(catalog, query, added = [], limit = MAX_SUGGESTIONS) {
  const empty = { shown: [], more: 0, notFound: false, allAdded: false };
  if (!catalog || !query.trim()) return empty;
  const q = squash(query);

  const matches = Object.keys(catalog)
    .map((c) => [c, rank(c, catalog[c], q)])
    .filter(([, r]) => r !== null)
    .sort(([a, ra], [b, rb]) => ra - rb || byCode(a, b))
    .map(([c]) => c);

  const open = matches.filter((c) => !added.includes(c));
  return {
    shown: open.slice(0, limit),
    more: Math.max(0, open.length - limit),
    notFound: matches.length === 0,
    allAdded: matches.length > 0 && open.length === 0,
  };
}
