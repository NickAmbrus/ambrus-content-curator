// "Add a channel": turns what a signed-in person pasted into a followed source.
// POST { "input": string } with the person's access token as a Bearer token.
import { adminClient, json } from "../_shared/admin.ts";
import { resolveAndFollow, TEXT } from "../_shared/resolve.ts";
import { describeError } from "../_shared/youtube_api.ts";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const fail = (status: number, error: string) => json({ ok: false, error }, status, CORS);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return fail(405, "Use POST.");

  try {
    const admin = adminClient();

    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
    if (!token) return fail(401, TEXT.signIn);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const userId = auth?.user?.id;
    if (authError || !userId) return fail(401, TEXT.signIn);

    let payload: unknown = null;
    try {
      payload = await req.json();
    } catch {
      // handled below as empty input, after the rate limit has counted the call
    }
    const result = await resolveAndFollow(admin, userId, (payload as { input?: unknown } | null)?.input);
    return json(result.body, result.status, CORS);
  } catch (e) {
    console.error(`resolve-channel failed: ${describeError(e)}`);
    return fail(500, TEXT.failed);
  }
});
