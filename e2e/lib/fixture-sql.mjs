/**
 * How the integration fixture SQL is applied. One place, used by the runner and by e2e/helpers/integration/db.ts.
 *
 * Every script is composed into ONE transaction:
 *
 *     \set ON_ERROR_STOP on        any error stops psql at once (also when a caller forgot -v ON_ERROR_STOP=1)
 *     BEGIN;
 *     \set scms_e2e_fixture_tx 1     the marker every fixture file requires; a file run by hand lacks it and refuses
 *     <ownership guard>            the marker row of THIS run must exist and be younger than 6 hours (division by zero otherwise)
 *     <parts: _identity.sql, a fixture file, ...>
 *     COMMIT;
 *
 * A guard that fails raises an ERROR (never \quit, which would end the script with success), the transaction is aborted
 * and nothing before or after it is committed: a fixture is applied completely or not at all.
 */
export const MARKER_MAX_AGE_HOURS = 6

/** Needs the psql variable `owner_run_id`. Fails (error, exit code 3 with ON_ERROR_STOP) unless the marker of this run matches. */
export const OWNER_GUARD = `
SELECT EXISTS (
  SELECT 1 FROM _scms_e2e_owner
  WHERE run_id = :'owner_run_id' AND created_at > now() - interval '${MARKER_MAX_AGE_HOURS} hours'
) AS owned \\gset
\\if :owned
\\else
  SELECT 1/0 AS refused_database_is_not_owned_by_this_run;
\\endif
`

/** @param {string[]} parts SQL texts, in order; @returns {string} the whole script, one transaction */
export function composeFixtureScript(parts, { ownerGuard = true } = {}) {
  return ['\\set ON_ERROR_STOP on', 'BEGIN;', '\\set scms_e2e_fixture_tx 1', ownerGuard ? OWNER_GUARD : '', ...parts, '\nCOMMIT;\n'].join('\n')
}
