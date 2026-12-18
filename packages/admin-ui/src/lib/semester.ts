/** Semester helpers for the Admin views' semester facets. Semester is not a
 *  first-class field on a Program in the ODB, so it is parsed from the program
 *  reference label. */
import { observingNightAt, programSemester, semesterAt } from '@gemini-hlsw/lucuma-core';

/** The site whose clock the Admin views use. The views cover both sites. The
 *  date at Gemini North is never later than the one at Gemini South, so a
 *  check against it keeps everything still active at either site. */
const ADMIN_SITE = 'GN';

/** Placeholder for a reference that carries no semester (e.g. an internal-id
 *  fallback). */
export const NO_SEMESTER = '—';

/** The semester of a program reference ("G-2027B-1234-Q" → "2027B"), or
 *  {@link NO_SEMESTER} when the reference carries none. */
export function semesterOf(reference: string): string {
  return programSemester(reference) ?? NO_SEMESTER;
}

/** The current Gemini semester ("2027B") at {@link ADMIN_SITE}. There a semester
 *  changes at 14:00 HST on its last day, which is 00:00 UTC on the first day of
 *  the next one. */
export function currentSemester(now: Date = new Date()): string {
  return semesterAt(ADMIN_SITE, now) ?? NO_SEMESTER;
}

/** The current observing night ("2027-02-01") at {@link ADMIN_SITE}. */
export function currentObservingNight(now: Date = new Date()): string {
  return observingNightAt(ADMIN_SITE, now);
}
