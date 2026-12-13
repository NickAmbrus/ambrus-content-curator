"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addChannels, channelsAdded } from "@/app/(app)/actions";
import { Button, Field, inputClass } from "@/components/ui";
import { ProgressBar, Spinner } from "@/components/ui/pending";
import { extractChannelInputs } from "@/core/channel-paste";

interface Run {
  total: number;
  done: number;
  added: string[];
  failed: { input: string; message: string }[];
  finished: boolean;
  leftOut: number;
  /** A message that ended the run early, for example a reached limit. */
  stopped?: string;
}

const BATCH = 4;

/**
 * Add channels by pasting. The text may be YouTube's whole subscriptions page,
 * or links and @names. Channels are looked up a few at a time so the bar shows
 * real progress.
 */
export function AddChannelsForm({ startOpen = false }: { startOpen?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const busy = run !== null && !run.finished;

  async function start() {
    const { inputs, leftOut } = extractChannelInputs(text);
    if (inputs.length === 0) {
      setRun({ total: 0, done: 0, added: [], failed: [{ input: "", message: "Paste your YouTube subscriptions, a channel link or an @name first." }], finished: true, leftOut: 0 });
      return;
    }
    let state: Run = { total: inputs.length, done: 0, added: [], failed: [], finished: false, leftOut };
    setRun(state);
    for (let i = 0; i < inputs.length; i += BATCH) {
      const batch = inputs.slice(i, i + BATCH);
      let results: Awaited<ReturnType<typeof addChannels>>;
      try {
        results = await addChannels(batch);
      } catch {
        results = batch.map(() => ({ ok: false, message: "The connection dropped. Please try again." }));
      }
      const added = [...state.added];
      const failed = [...state.failed];
      let stopped: string | undefined;
      results.forEach((r, k) => {
        if (r.ok) added.push(r.message);
        else if (r.stop) stopped = r.message;
        else failed.push({ input: batch[k], message: r.message });
      });
      state = { ...state, done: Math.min(inputs.length, i + batch.length), added, failed, stopped };
      setRun(state);
      if (stopped) break;
    }
    if (state.added.length > 0) {
      try {
        await channelsAdded();
      } catch {
        /* the list still refreshes below */
      }
      router.refresh();
    }
    if (state.failed.length === 0 && !state.stopped) setText("");
    setRun({ ...state, finished: true });
  }

  return (
    <div className="flex flex-col gap-3">
      <details className="rounded-xl border border-line bg-surface" open={startOpen}>
        <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">
          Bring over all your YouTube subscriptions at once
        </summary>
        <ol className="flex flex-col gap-5 border-t border-line p-4 text-sm">
          <li>
            <p>
              <span className="font-medium">1. Open your subscriptions list on YouTube.</span> A computer is the easiest place
              for this. Phone steps are further down.
            </p>
            <a
              href="https://www.youtube.com/feed/channels"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-line px-3 font-medium hover:bg-surface-2"
            >
              Open youtube.com/feed/channels
            </a>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/guide/youtube-subscriptions.jpg"
              alt="The All subscriptions page on YouTube, a list of channels with their @names."
              width={980}
              height={580}
              loading="lazy"
              className="mt-3 w-full rounded-lg border border-line"
            />
          </li>
          <li>
            <p>
              <span className="font-medium">2. Scroll to the bottom of that list, then select everything and copy it.</span> Press
              Ctrl+A, then Ctrl+C. On a Mac press ⌘A, then ⌘C. The whole page turns blue, like this:
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/guide/youtube-subscriptions-selected.jpg"
              alt="The same page with all of its text selected."
              width={980}
              height={580}
              loading="lazy"
              className="mt-3 w-full rounded-lg border border-line"
            />
          </li>
          <li>
            <p>
              <span className="font-medium">3. Come back here, click into the box below and paste.</span> Press Ctrl+V, or ⌘V on a
              Mac, then press Add channels. The app picks the channels out of the text.
            </p>
          </li>
        </ol>
        <details className="border-t border-line">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium">On a phone</summary>
          <div className="flex flex-col gap-3 px-4 pb-4 text-sm">
            <p>
              Channels belong to your account. Add them once on a computer and your phone has them too. To do it on the phone
              itself:
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Open youtube.com/feed/channels in the phone&apos;s browser. The YouTube app does not work for this.</li>
              <li>
                Switch to the desktop version of the page. In Chrome: menu, &quot;Desktop site&quot;. In Safari: the &quot;aA&quot;
                button, &quot;Request Desktop Website&quot;.
              </li>
              <li>Press and hold a channel name, choose &quot;Select all&quot;, then &quot;Copy&quot;.</li>
              <li>Come back here and paste into the box below.</li>
            </ol>
            <p>
              One channel at a time works from the YouTube app: open the channel, press Share, &quot;Copy link&quot;, and paste the
              link below.
            </p>
          </div>
        </details>
        <p className="border-t border-line px-4 py-3 text-sm text-muted">
          Planned: import with one press through Google sign-in. Google has to approve this app for that first. Google&apos;s own
          estimate for the approval is about two weeks from the application.
        </p>
      </details>

      <Field label="Paste here" hint="Your copied subscriptions page, or channel links and @names, one per line.">
        <textarea
          name="channels"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          placeholder={"https://www.youtube.com/@veritasium\n@kurzgesagt"}
          className={`${inputClass} max-h-60 py-3 font-mono text-sm`}
        />
      </Field>

      <Button type="button" onClick={start} disabled={busy} aria-busy={busy} variant="secondary">
        {busy ? (
          <>
            <Spinner />
            Looking them up
          </>
        ) : (
          "Add channels"
        )}
      </Button>

      {run && run.total > 0 && !run.finished ? (
        <ProgressBar value={(run.done / run.total) * 100} label={`Channel ${Math.min(run.done + 1, run.total)} of ${run.total}`} />
      ) : null}

      {run && run.finished ? (
        <div className="flex flex-col gap-2 text-sm" role="status">
          {run.added.length > 0 ? (
            <p className="font-medium">
              ✓ Added {run.added.length} {run.added.length === 1 ? "channel" : "channels"}
              {run.added.length <= 3 ? `: ${run.added.join(", ")}` : ""}
            </p>
          ) : null}
          {run.stopped ? <p className="font-medium">{run.stopped}</p> : null}
          {run.leftOut > 0 ? <p>{run.leftOut} more were left out. One paste can add up to 150 channels.</p> : null}
          {run.failed.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {run.failed.map((f, i) => (
                <li key={i}>
                  <span className="font-medium">• {f.message}</span>
                  {f.input ? <span className="block truncate text-muted">{f.input}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <p className="text-sm text-muted">You do this once. From then on, new videos from these channels arrive in your digests by themselves.</p>
    </div>
  );
}
