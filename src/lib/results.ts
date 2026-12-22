// Hard-to-guess path for the private RSVP list. Not linked from the invitation.
export const RESULTS_SLUG = "rsvp-results-6985f9c8f9d08d652730ca155e2938ee";

export function isResultsSlug(slug: string): boolean {
  return slug === RESULTS_SLUG;
}
