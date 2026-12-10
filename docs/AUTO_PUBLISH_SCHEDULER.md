# Auto-publish without anyone visiting the site

Auto-publish needs something to call the server every few minutes, because the Vercel Hobby plan only allows a daily cron and its functions stop after about 10 seconds. Pick ONE:

## Option A: GitHub Actions (no cost, nothing in the database)
The repo already contains `.github/workflows/auto-publish.yml` (every 5 minutes). In GitHub: Settings > Secrets and variables > Actions, add `SITE_URL` (for example https://your-site.com, no trailing slash) and `CRON_SECRET` (same value as on Vercel).

## Option B: Supabase pg_cron (every minute)
Run once in the Supabase SQL editor, replacing the two values:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('auto-publish', '* * * * *', $$
  select net.http_get(url := 'https://YOUR-SITE/api/public/publish/process?fast=1',
                      headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'));
$$);
-- to stop it: select cron.unschedule('auto-publish');
```

Both call `/api/public/publish/process?fast=1`. When Auto-publish is off it returns at once and does nothing.

No database migration is needed for Auto-publish: its on/off state is kept in the audit log.
