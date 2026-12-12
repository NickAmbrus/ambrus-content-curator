// Stage 0 probe: can Supabase's servers read YouTube channel feeds?
// Protected by the shared cron secret. Safe to delete after the build.
const CHANNELS = [
  "UC_x5XG1OV2P6uZZ5FSM9Ttw",
  "UCBJycsmduvYEL83R_U4JriQ",
  "UCsXVk37bltHxD1rDPwtNM8Q",
  "UCHnyfMqiRRG1u-2MsSQLbXA",
  "UCYO_jab_esuFRV4b17AJtAw",
  "UC9-y-6csu5WGm29I7JiwpnA",
  "UCX6OQ3DkcsbYNE6H8uQQuVA",
  "UC-lHJZR3Gqxm24_Vd_AJ5Yw",
];

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) {
    return new Response("forbidden", { status: 403 });
  }
  const results = [];
  for (const id of CHANNELS) {
    const started = performance.now();
    try {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`,
        { headers: { "user-agent": "AmbrusContentCurator/0.1 (feed reader)" } },
      );
      const text = await res.text();
      results.push({
        id,
        status: res.status,
        entries: (text.match(/<entry>/g) ?? []).length,
        shorts: (text.match(/youtube\.com\/shorts\//g) ?? []).length,
        ms: Math.round(performance.now() - started),
      });
    } catch (e) {
      results.push({ id, status: 0, error: String(e) });
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return Response.json({ region: Deno.env.get("SB_REGION") ?? null, results });
});
