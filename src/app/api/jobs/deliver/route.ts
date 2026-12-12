import type { NextRequest } from "next/server";
import { deliverDue } from "@/lib/deliver";
import { isAuthorizedJob } from "@/lib/jobs";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/** The database's scheduler calls this every five minutes with the shared secret. */
export async function POST(request: NextRequest) {
  if (!isAuthorizedJob(request)) return new Response("Forbidden", { status: 403 });
  const admin = createAdminClient();
  const started = new Date();
  try {
    const summary = await deliverDue(admin, started);
    if (summary.checked > 0) {
      await admin.from("job_runs").insert({ job: "deliver", started_at: started.toISOString(), finished_at: new Date().toISOString(), ok: summary.failed === 0, detail: summary as never });
    }
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    await admin.from("job_runs").insert({ job: "deliver", started_at: started.toISOString(), finished_at: new Date().toISOString(), ok: false, detail: { error: (err as Error).message } });
    return Response.json({ ok: false }, { status: 500 });
  }
}
