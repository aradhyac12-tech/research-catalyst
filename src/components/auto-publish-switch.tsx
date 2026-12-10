import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { zenodoAutoPublishStatus, zenodoSetAutoPublish } from "@/lib/zenodo.functions";
import { fmtDate } from "@/lib/ui";

/** Timed Auto-publish switch for the editorial page: while on, papers in production are approved, given a DOI and published without a click. */
export function AutoPublishSwitch() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["auto-publish"], queryFn: () => zenodoAutoPublishStatus(), refetchInterval: 30000, retry: false });
  const [busy, setBusy] = useState(false);
  const [unreviewed] = useState(true); // papers waiting for screening or editor/reviewer approval are approved too
  if (!data) return null; // no access to publication tools: nothing to show
  const forever = (u: string | null) => !!u && u >= "2099";
  const set = async (minutes: number | null, indefinite = false) => {
    setBusy(true);
    try {
      const r = await zenodoSetAutoPublish({ data: { minutes, indefinite, includeUnreviewed: unreviewed } });
      toast.success(r.active ? `Auto-publish is on ${forever(r.until) ? "until you turn it off" : `until ${fmtDate(r.until as string)}`}${r.handled ? `. ${r.handled} waiting paper${r.handled === 1 ? "" : "s"} published.` : ""}` : "Auto-publish is off");
      void qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not change auto-publish"); }
    finally { setBusy(false); void qc.invalidateQueries({ queryKey: ["auto-publish"] }); }
  };
  return (
    <section aria-labelledby="ap-h" className="mb-4 space-y-2 rounded border border-border p-4">
      <h3 id="ap-h" className="font-semibold">Auto-publish</h3>
      <p className="text-sm">{data.active ? <>On {forever(data.until) ? <b>until you turn it off</b> : <>until <b>{fmtDate(data.until as string)}</b></>}. Papers waiting for screening, reviewer or editor approval, and accepted papers, are approved, given a DOI and published without anyone pressing Approve.</> : "Off. Accepted papers wait for an editor to approve publication."}</p>
      {data.problem && <p role="alert" className="rounded border border-destructive px-3 py-2 text-sm text-destructive">Last problem ({fmtDate(data.problem.at)}): {data.problem.message}</p>}
      {data.canAdmin ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void set(60)}>{data.active ? "Restart for 1 hour" : "Turn on for 1 hour"}</Button>
          <Button variant="outline" disabled={busy} onClick={() => void set(360)}>6 hours</Button>
          <Button variant="outline" disabled={busy} onClick={() => void set(1440)}>24 hours</Button>
          <Button variant="outline" disabled={busy} onClick={() => void set(null, true)}>Until I turn it off</Button>
          {data.active && <Button variant="outline" disabled={busy} onClick={() => void set(null)}>Turn off</Button>}
        </div>
      ) : <p className="text-sm text-muted-foreground">Only administrators can change this.</p>}
      <p className="text-xs text-muted-foreground">With a time chosen it switches itself off at the end time; “Until I turn it off” stays on until you press Turn off.</p>
    </section>
  );
}
