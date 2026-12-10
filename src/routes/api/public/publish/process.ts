import { createFileRoute } from "@tanstack/react-router";

// Safety net: publishes papers that were approved but are still waiting in production (for example if publication failed once).
// Vercel Cron calls it with `Authorization: Bearer <CRON_SECRET>`. Returns counts only.
async function authorised(request: Request) {
  const secrets = [process.env["CRON_SECRET"], process.env["MAIL_CRON_SECRET"]].filter((s): s is string => Boolean(s));
  const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!secrets.length || !token) return false;
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const d = (v: string) => createHash("sha256").update(v, "utf8").digest();
  return secrets.some((s) => timingSafeEqual(d(token), d(s)));
}

const run = async ({ request }: { request: Request }) => {
  if (!(await authorised(request))) return new Response("Unauthorized", { status: 401 });
  const { publishWaiting, screenWaiting, retryAuthorCertificates, retryReviewerCertificates } = await import("@/lib/server/pipeline.server");
  const origin = new URL(request.url).origin;
  // ?fast=1: for a scheduler that calls every minute or few. Does nothing unless Auto-publish is on, so it is cheap; otherwise it publishes
  // waiting papers and resumes Zenodo registrations within a few seconds, which fits a short serverless limit.
  if (new URL(request.url).searchParams.get("fast")) {
    const z = await import("@/lib/server/zenodo.server");
    if (!(await z.autoPublishState().catch(() => ({ active: false }))).active) return new Response(JSON.stringify({ auto_publish: "off" }), { headers: { "content-type": "application/json" } });
    const auto = await z.autoApproveWaiting(origin, 3).catch(() => ({ handled: 0 }));
    const zen = await z.sweepZenodo(origin, 3).catch(() => ({ due: 0, registered: 0, failed: 0, finished: 0 }));
    return new Response(JSON.stringify({ auto_publish: "on", published_now: auto.handled, zenodo: zen }), { headers: { "content-type": "application/json" } });
  }
  // Zenodo: resume due retries and finish publication for papers whose DOI is registered. No-op unless ZENODO_ENVIRONMENT is set.
  const zenodo = await (await import("@/lib/server/zenodo.server")).sweepZenodo(origin).catch(() => ({ due: 0, registered: 0, failed: 0, finished: 0 }));
  // Paid-at-Razorpay-but-unrecorded payments first, so the papers they release are screened in the same run.
  const reconciled = await (await import("@/lib/server/payments.server")).reconcileRazorpayPending(origin).catch(() => ({ checked: 0, settled: 0, errors: [] as string[], configured: false }));
  const screening = await screenWaiting(origin).catch(() => ({ waiting: 0, screened: 0, results: [] }));
  const r = await publishWaiting(origin);
  const certs = await retryAuthorCertificates(origin).catch(() => ({ papers: 0, issued: 0, failed: 0 }));
  const reviewerCerts = await retryReviewerCertificates(origin).catch(() => ({ checked: 0, issued: 0 }));
  return new Response(JSON.stringify({ ...r, payments_reconciled: { checked: reconciled.checked, settled: reconciled.settled }, screening: { waiting: screening.waiting, screened: screening.screened }, zenodo, author_certificates: certs, reviewer_certificates: reviewerCerts }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};

export const Route = createFileRoute("/api/public/publish/process")({ server: { handlers: { GET: run, POST: run } } });
