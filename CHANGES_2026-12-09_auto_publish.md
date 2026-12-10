# 2026-12-09 Timed Auto-publish + Zenodo no longer needs a manual approval click

## Cause
With Zenodo on, `autoPublish()` (pipeline.server.ts) stopped at "awaiting explicit publication approval" for every paper. An editor had to open Admin > DOI and press "Approve publication and register DOI" each time (the daily sweep only resumes papers that were already approved).

## Change
- New switch in Admin > Editorial > Review queue (top of the page): on for 1 hour / 6 hours / 24 hours, or off. It ends by itself.
- While on, a paper that reaches production (after payment or editor acceptance) is approved, registered on Zenodo and published automatically, in the same request; anything Zenodo leaves unfinished is resumed by the sweep, which also approves waiting papers while the switch is on. Turning it on also handles papers already waiting.
- The approval is recorded as the administrator who switched it on (audit: publication_auto_approved, with the end time). 
- Database: migration 0055_auto_publish_window.sql adds editorial_settings.auto_publish_until / auto_publish_by. Apply it first; until then the switch reports that it needs the migration.
- Files: zenodo.server.ts, pipeline.server.ts, zenodo.functions.ts, auto-publish-switch.tsx (new), admin.tsx, zenodo.functions.ts.

## Not run
Full type-check, vitest and build (packages not installed here). Syntax check of the changed files passes.

## Update: works without anyone visiting the site, and e-mails the admin
- Cause of "not working": publication started only when the paper was accepted/paid, ran inside one short request (Hobby limit ~10 s), and anything unfinished waited for the daily cron or an admin opening the page.
- New: `/api/public/publish/process?fast=1` (cheap, does nothing when the switch is off) approves, registers and publishes waiting papers within a few seconds and resumes Zenodo steps. It needs a scheduler: see docs/AUTO_PUBLISH_SCHEDULER.md (GitHub Actions file included, or Supabase pg_cron). Set it up once.
- New: each article published while Auto-publish is on e-mails the administrator who turned it on (title, ID, link, DOI). One mail per article.
- Migration 0056_auto_publish_notify.sql (adds doi_records.auto_approved). Optional but needed for the e-mail on DOI papers.

## Update: "Until I turn it off" button keeps Auto-publish on with no end time (stored as 2099-12-31) until Turn off is pressed.

## Update: no migration needed
The switch state now lives in the audit log (newest auto_publish_enabled / auto_publish_disabled entry), and the "published" e-mail is triggered by the publication_auto_approved entry. The earlier Auto-publish migrations were removed; ignore any you already ran, they are harmless.

## Update 2026-12-09 (late): why Auto-publish did nothing
- It refused papers owned by the administrator who turned it on, so testing with your own paper did nothing, and it failed silently. Now the switch covers your own papers too (audit entry marks self_authored) and any problem (Zenodo not configured, registration failed) is shown in red on the Auto-publish card and logged as auto_publish_problem.
- vercel.json: article pages and server calls are never served from a cache, so a corrected author name shows on the next load.

## Update: author name also changes inside the article text
- Cause: the names/affiliations in the article body come from the uploaded manuscript file, so correcting the author record never changed them.
- Fix: getPublicFullText now replaces the old spelling with the corrected name (from the author_corrected audit entries) in the shown text. New file src/lib/domain/author-names.ts. The original file is not altered. Full text is no longer cached in the browser.
- Only the name text is replaced; affiliations and other wording in the file stay as uploaded.

## Update: stuck papers, and older name corrections
- With Auto-publish on, the sweep and turning it on now also move accepted papers whose fee is cleared (and paid papers stuck before production) into production and publish them. Papers still under review are never skipped.
- Author names in the article text: corrections that were saved before they were logged are found from the older certificates (the name at issue vs the current name) and replaced too. Matching ignores case, dots, commas and spacing.

## Update: publish without review (optional) and Add author
- Auto-publish card: tick "Also publish papers that have not been screened or reviewed yet" before turning it on. Papers with a settled fee are then accepted without review (recorded as not peer reviewed, audit: auto_publish_without_review) and published. Unticked, review is never skipped.
- All research > author certificates panel: new "Add author" button (name, optional e-mail, reason). A published paper's new author gets their certificate at once. One database update is needed: run drizzle/migrations/0057_admin_add_author.sql in the Supabase SQL editor.

## Update: no tick box any more
While Auto-publish is on, papers waiting in the screening / reviewer / editor approval queue (fee settled) are approved automatically and published, together with accepted papers. They are recorded as not peer reviewed (audit: auto_publish_without_review). Turn the switch off to go back to normal review.
