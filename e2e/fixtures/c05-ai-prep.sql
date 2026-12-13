-- Prerequisite for e2e/specs/integration/coach-ai-recommendations.spec.ts: the AI endpoint allows 20 requests per coach per day, so
-- every run needs the previous runs' recommendations removed; and the specs need one consented member (An) and one
-- member without consent (Linh).
-- Applied ONLY by the E2E test infrastructure (e2e/helpers/integration/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard and _identity.sql (which defines :fx_an_id / :fx_linh_id).
-- It refuses to run unless it is inside that transaction (fail closed: an ERROR, not \quit); never run it by hand.
\set ON_ERROR_STOP on
\if :{?scms_e2e_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the E2E test infrastructure, inside its guarded transaction (e2e/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif
\if :{?fx_class_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'fixture identities (_identity.sql) were not resolved first.'; END $$;
\endif

DELETE FROM ai_recommendations;

-- docs/db/seed-dev.sql v1.5 consents both students; the AI specs rely on exactly one without consent (Linh).
UPDATE member_profiles SET ai_consent = true, ai_consent_at = coalesce(ai_consent_at, now()) WHERE user_id = :fx_an_id;
UPDATE member_profiles SET ai_consent = false, ai_consent_at = NULL WHERE user_id = :fx_linh_id;
