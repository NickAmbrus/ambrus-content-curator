"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { renameText } from "@/app/texts-actions";
import { cleanOverrides, normalizeText, renamed, TEXT_MAX, type TextOverrides as Overrides } from "@/core/texts";

const OWNER_FLAG = "curator.owner";
const OWNER_EVENT = "curator-owner";
const CACHE_KEY = "curator.texts";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE", "TITLE"]);

/** Marks this browser as the owner's, so the edit button also shows on public pages. The server checks again on every save. */
export function OwnerFlag({ owner }: { owner: boolean }) {
  useEffect(() => {
    try {
      if (owner) localStorage.setItem(OWNER_FLAG, "1");
      else localStorage.removeItem(OWNER_FLAG);
    } catch {
      // Private mode: the button then shows on signed-in pages only.
    }
    window.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: owner }));
  }, [owner]);
  return null;
}

interface Shown {
  original: string;
  raw: string;
  shown: string;
}

/** React has taken over this part of the page. Texts are only changed after that, so loading is never disturbed. */
function reactOwned(node: Node): boolean {
  for (const target of [node, node.parentNode]) {
    if (!target) continue;
    for (const key in target) if (key.startsWith("__reactFiber$") || key.startsWith("__reactProps$")) return true;
  }
  return false;
}

function skipped(node: Text): boolean {
  const parent = node.parentElement;
  if (!parent || SKIP_TAGS.has(parent.tagName) || parent.isContentEditable) return true;
  return parent.closest("[data-text-editor]") !== null;
}

function textNodes(root: Node): Text[] {
  const out: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) return [root as Text];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

/**
 * Applies the owner's renamed texts to the page, and gives the owner an edit mode:
 * click any text, type the new one, save. Renames are stored once for the whole site.
 */
export function TextOverrides() {
  const [overrides, setOverrides] = useState<Overrides>({});
  const [owner, setOwner] = useState(false);
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<{ original: string; value: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const overridesRef = useRef<Overrides>({});
  const shownRef = useRef(new WeakMap<Text, Shown>());

  // Load the renames: first the copy this browser kept, then the current ones from the server.
  useEffect(() => {
    let alive = true;
    // Read after the first paint so the server's page and the browser's first render agree.
    queueMicrotask(() => {
      if (!alive) return;
      try {
        const kept = cleanOverrides(JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}"));
        if (Object.keys(kept).length > 0) setOverrides(kept);
        if (localStorage.getItem(OWNER_FLAG) === "1") setOwner(true);
      } catch {
        // No stored copy.
      }
    });
    fetch("/api/texts")
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!alive || !body) return;
        const fresh = cleanOverrides(body.overrides);
        setOverrides(fresh);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
        } catch {
          // Nothing to keep.
        }
      })
      .catch(() => {});
    const onOwner = (e: Event) => setOwner(Boolean((e as CustomEvent).detail));
    window.addEventListener(OWNER_EVENT, onOwner);
    return () => {
      alive = false;
      window.removeEventListener(OWNER_EVENT, onOwner);
    };
  }, []);

  // Keep the page's texts in step with the renames, also for parts that appear later.
  useEffect(() => {
    overridesRef.current = overrides;
    const shown = shownRef.current;
    const waiting = new Set<Text>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let tries = 0;

    const apply = (node: Text, force = false) => {
      if (!node.isConnected || skipped(node)) return;
      const rec = shown.get(node);
      if (rec && rec.shown === node.data) return;
      const next = renamed(node.data, overridesRef.current);
      if (next === null) {
        shown.delete(node);
        return;
      }
      if (!force && !reactOwned(node)) {
        waiting.add(node);
        if (timer === null) timer = setTimeout(retry, 120);
        return;
      }
      const raw = node.data;
      node.data = next;
      shown.set(node, { original: normalizeText(raw), raw, shown: next });
    };
    const retry = () => {
      timer = null;
      tries += 1;
      const batch = [...waiting];
      waiting.clear();
      for (const node of batch) apply(node, tries > 25);
    };

    // Put back every text this component changed, then apply the current renames.
    for (const node of textNodes(document.body)) {
      const rec = shown.get(node);
      if (rec && rec.shown === node.data) node.data = rec.raw;
      shown.delete(node);
    }
    if (Object.keys(overrides).length === 0) return;
    for (const node of textNodes(document.body)) apply(node);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          if (record.target.nodeType === Node.TEXT_NODE) apply(record.target as Text);
          continue;
        }
        for (const added of record.addedNodes) for (const node of textNodes(added)) apply(node);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (timer !== null) clearTimeout(timer);
    };
  }, [overrides]);

  // Edit mode: a click on any text opens it for renaming and does nothing else.
  useEffect(() => {
    if (!editing) return;
    const inEditor = (el: EventTarget | null) => el instanceof Element && el.closest("[data-text-editor]") !== null;
    let hovered: Element | null = null;
    const clearHover = () => {
      hovered?.removeAttribute("data-text-edit-hover");
      hovered = null;
    };
    const findText = (e: MouseEvent): Text | null => {
      const el = e.target as Element;
      const doc = document as Document & {
        caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null;
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      };
      const hit = doc.caretPositionFromPoint?.(e.clientX, e.clientY)?.offsetNode ?? doc.caretRangeFromPoint?.(e.clientX, e.clientY)?.startContainer ?? null;
      if (hit && hit.nodeType === Node.TEXT_NODE && el.contains(hit) && normalizeText((hit as Text).data)) return hit as Text;
      return textNodes(el).find((n) => normalizeText(n.data) && !skipped(n)) ?? null;
    };
    const onClick = (e: MouseEvent) => {
      if (inEditor(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const node = e.target instanceof Element ? findText(e) : null;
      if (!node || skipped(node)) return;
      const rec = shownRef.current.get(node);
      const original = rec && rec.shown === node.data ? rec.original : normalizeText(node.data);
      setMessage(null);
      setListOpen(false);
      setTarget({ original, value: overridesRef.current[original] ?? original });
    };
    const block = (e: Event) => {
      if (inEditor(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onOver = (e: MouseEvent) => {
      clearHover();
      if (inEditor(e.target) || !(e.target instanceof Element)) return;
      if (!textNodes(e.target).some((n) => n.parentElement === e.target && normalizeText(n.data))) return;
      hovered = e.target;
      hovered.setAttribute("data-text-edit-hover", "");
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", block, true);
    window.addEventListener("auxclick", block, true);
    window.addEventListener("mouseover", onOver, true);
    return () => {
      clearHover();
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", block, true);
      window.removeEventListener("auxclick", block, true);
      window.removeEventListener("mouseover", onOver, true);
    };
  }, [editing]);

  const save = useCallback(async (original: string, value: string) => {
    setBusy(true);
    setMessage(null);
    const result = await renameText(original, value).catch(() => ({ ok: false as const, error: "Saving did not work. Please try again." }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setOverrides(result.overrides);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(result.overrides));
    } catch {
      // Nothing to keep.
    }
    setTarget(null);
    setMessage("Saved. Everyone sees it within a minute.");
  }, []);

  if (!owner) return null;
  const count = Object.keys(overrides).length;
  const button = "inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
  const primary = "inline-flex min-h-10 items-center justify-center rounded-lg bg-accent px-3 text-sm font-medium text-accent-text disabled:opacity-60";

  if (!editing) {
    return (
      <div data-text-editor className="fixed bottom-24 right-3 z-50 print:hidden">
        <button type="button" className={`${button} shadow-md`} onClick={() => setEditing(true)}>
          Edit texts
        </button>
      </div>
    );
  }

  return (
    <div data-text-editor className="print:hidden">
      <style>{"[data-text-edit-hover]{outline:2px dashed var(--accent);outline-offset:2px;cursor:text !important}"}</style>
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface p-3 shadow-lg" role="region" aria-label="Edit texts">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {target ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void save(target.original, target.value);
              }}
            >
              <p className="text-xs text-muted">
                Original: <span className="text-text">{target.original}</span>
              </p>
              <label className="text-sm font-medium" htmlFor="text-edit-box">
                New text
              </label>
              <textarea
                id="text-edit-box"
                autoFocus
                rows={2}
                maxLength={TEXT_MAX}
                value={target.value}
                onChange={(e) => setTarget({ ...target, value: e.target.value })}
                className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-base"
              />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary} disabled={busy}>
                  {busy ? "Saving" : "Save"}
                </button>
                {overrides[target.original] ? (
                  <button type="button" className={button} disabled={busy} onClick={() => void save(target.original, "")}>
                    Back to the original
                  </button>
                ) : null}
                <button type="button" className={button} disabled={busy} onClick={() => setTarget(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-medium">Edit mode.</span> Click any text to rename it. Links and buttons do nothing while this is on.
              </p>
              <button type="button" className={button} onClick={() => setListOpen((v) => !v)}>
                {listOpen ? "Hide renamed texts" : `Renamed texts (${count})`}
              </button>
              <button
                type="button"
                className={primary}
                onClick={() => {
                  setEditing(false);
                  setListOpen(false);
                  setMessage(null);
                }}
              >
                Done
              </button>
            </div>
          )}
          {message ? (
            <p className="text-sm text-muted" role="status">
              {message}
            </p>
          ) : null}
          {listOpen && !target ? (
            <ul className="max-h-56 overflow-y-auto rounded-lg border border-line">
              {count === 0 ? <li className="p-3 text-sm text-muted">No text is renamed.</li> : null}
              {Object.entries(overrides).map(([original, value]) => (
                <li key={original} className="flex items-center gap-3 border-b border-line p-3 text-sm last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-muted">{original}</span>
                    <span className="block truncate">{value}</span>
                  </span>
                  <button type="button" className={button} disabled={busy} onClick={() => setTarget({ original, value })}>
                    Change
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
