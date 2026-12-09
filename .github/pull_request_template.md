<!-- Title: <type>(<scope>): <subject>, e.g. feat(payments): handle late VietQR webhooks -->
<!-- Feature branches target dev (Create a merge commit). Only dev targets main (Create a merge commit). -->

## Summary

-

## Related

<!-- Requirement and use case codes, e.g. FR-3.6, UC35. Write "None" if not applicable. -->

## Testing

<!-- What you ran and what you checked, e.g. dotnet test, npm run build, manual check of /health. -->

-

## Checklist

- [ ] Branch name and commits follow `AGENTS.md` (English only, Conventional Commits, no AI attribution)
- [ ] No secrets, personal settings (`appsettings.Local.json`, `.env.local`), or `docs/decisions/` committed
- [ ] `docs/HANDOFF.md` updated if project status, milestones, or next steps changed
- [ ] `docs/design/DESIGN.md` updated if architecture or technical conventions changed
- [ ] `docs/db/` updated in a new `v<major>.<minor>-YYYY-MM-DD/` folder + `docs/db/CHANGELOG.md` + regenerated `modules/` & `README.md` (if schema changed)
- [ ] `docs/requirements/SRS-SCMS-VI.md` rebuilt via `python3 tools/build.py vi` with 0 reference errors (if SRS/UC changed)
- [ ] Code checks pass (`dotnet build`, `dotnet test`, `dotnet format` for BE; `npm run lint`, `npm run build` for FE)
