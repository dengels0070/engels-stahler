"use client";

import { ChevronDown, SlidersHorizontal, Search, Share, List, Download, Minus, Plus } from "lucide-react";
import { useEffect, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { branches, formats, indexArchive, matches, views, type Family } from "@/lib/archive";
import { parseLink, chapter, home, familyURL, type Route } from "@/lib/links";

import { Branches } from "./branches";
import { Gallery, Timeline, Summary, Places } from "./collections";
import { FamilyContext, type Overlay, type PanelKey } from "./context";
import { Dialog } from "./dialogs";
import { Panel, type PanelState } from "./panel";
import { Tree, type Focus } from "./tree";
import { Button } from "./ui/button";
import { Menu } from "./ui/menu";

const subscribe = () => () => {};
function snapshot() {
  return document.getElementById("archive")!.textContent;
}
export function FamilyApp({ build }: { build: string }) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const db = useMemo(() => (raw ? indexArchive(JSON.parse(raw)) : null), [raw]);
  return db ? <Explorer db={db} build={build} /> : <output className="grid h-dvh place-items-center">Opening the family tree…</output>;
}
function Explorer({ db, build }: { db: Family; build: string }) {
  const [reset, setReset] = useState(0);
  const [link] = useState(() => parseLink(new URL(location.href), db));
  const [route, setRoute] = useState(link.route),
    [focus, setFocus] = useState<Focus | undefined>(link.focus);
  const [branchId, setBranchId] = useState(link.branchId);
  const [stack, update] = useState<PanelState[]>(() => (link.panel ? [{ key: link.panel, tab: "Story", scroll: 0 }] : []));
  const [overlay, show] = useState<Overlay | null>(link.overlay),
    [zoom, setZoom] = useState(1);
  const [latest, setLatest] = useState(""),
    [copied, setCopied] = useState(false),
    timer = useRef<number>(undefined);
  const { view, branch, media, index, everything } = route;
  const panel = stack.at(-1)?.key;
  const record = overlay && typeof overlay === "object" && "items" in overlay ? overlay.items[overlay.index] : null;
  const chosen = panel?.startsWith("person:") ? panel.slice(7) : focus?.branch ? undefined : focus?.id;
  const selection = record
    ? "record:" + record.id
    : (panel ?? (branchId ? "branches:" + branchId : view === "Tree" && focus?.branch ? "fan:" + focus.id : undefined));
  const titles = useMemo(
    () => Array.from(new DOMParser().parseFromString(db.essay, "text/html").querySelectorAll(".chapter h2"), (h) => h.textContent),
    [db],
  );
  const images = useMemo(() => db.records.filter((r) => r.img).length, [db]);
  const items = useMemo(() => db.records.filter((r) => db.visible(r, branch) && matches(r, media)), [db, branch, media]);
  const events = useMemo(() => db.events.filter((e) => db.visible(e, branch) && (everything || e.story)), [db, branch, everything]);
  function select(key: PanelKey) {
    const scroll = document.querySelector("#panel")?.scrollTop || 0;
    show(null);
    update((prev) => [
      ...prev.map((p, i) => (i === prev.length - 1 ? { ...p, scroll } : p)).filter((p) => p.key !== key),
      { key, tab: "Story", scroll: 0 },
    ]);
  }
  const navigate = useCallback((next: Route, target?: Focus) => {
    update([]);
    show(null);
    setBranchId(undefined);
    setRoute(next);
    setFocus(target);
    document.querySelector("main")?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      opts = { signal: controller.signal };
    window.addEventListener("pointerdown", () => document.body.setAttribute("data-pointer", ""), { ...opts, capture: true });
    window.addEventListener("keydown", () => document.body.removeAttribute("data-pointer"), { ...opts, capture: true });
    window.addEventListener(
      "hashchange",
      () => {
        const next = parseLink(new URL(location.href), db);
        setReset((n) => n + 1);
        navigate(next.route, next.focus);
        setBranchId(next.branchId);
        if (next.panel) update([{ key: next.panel, tab: "Story", scroll: 0 }]);
        show(next.overlay);
      },
      opts,
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (document.querySelector("dialog[open]")) return;
        if (e.key === "Escape") {
          if (document.getElementById("panel")) update([]);
          else setBranchId(undefined);
        }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          show("search");
        }
      },
      opts,
    );
    async function check(initial = false) {
      if (location.protocol !== "https:" || document.hidden) return;
      try {
        const res = await fetch("version.json?check=" + Date.now(), { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const version = await res.json();
        if (!/^[a-f0-9]{12}$/.test(version.build) || version.build === build) return;
        // Replace stale HTML on arrival. Leave an active reader in control of switching editions.
        const url = new URL(location.href);
        if (initial && !navigator.userActivation.hasBeenActive && !document.hidden && url.searchParams.get("v") !== version.build) {
          url.searchParams.set("v", version.build);
          location.replace(url);
          return;
        }
        setLatest(version.build);
      } catch {
        /* The current edition remains usable without a connection. */
      }
    }
    const recheck = () => void check();
    window.addEventListener("pageshow", recheck, opts);
    document.addEventListener("visibilitychange", recheck, opts);
    void check(true);
    return () => {
      controller.abort();
      clearTimeout(timer.current);
    };
  }, [db, build, navigate]);
  function explore(id: string) {
    if (view !== "Tree") navigate(home);
    else update([]);
    setBranchId(id);
  }
  async function share() {
    const url = familyURL(build, route, selection);
    try {
      const title = record?.title || (panel?.startsWith("person:") ? db.people[panel.slice(7)].name + " · Family history" : document.title);
      if (navigator.share && matchMedia("(pointer:coarse)").matches) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 4200);
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) show({ url });
    }
  }
  function download() {
    window.open("Engels-Stahler-Family.pdf?v=" + build, "_blank", "noopener");
  }
  const status = copied && <output id="toast">Link copied</output>;
  const modes = view === "Artifacts" ? ["Gallery", "Index"] : view === "Timeline" ? ["Stories", "All events"] : [];
  const filters = [view === "Artifacts" && media !== home.media && media, branch !== home.branch && branch].filter(Boolean).join(" · ");
  const mode = view === "Artifacts" ? index : everything;
  return (
    <FamilyContext value={{ db, select, show, share, explore, open: (r, list = db.records) => show({ items: list, index: list.indexOf(r) }) }}>
      <main id="stage" data-view={view} data-media={media}>
        {view === "Tree" && (
          <Tree key={reset + "-" + (focus?.id || "home") + (focus?.branch ? "-branch" : "")} focus={focus} chosen={chosen} close={() => update([])} />
        )}
        {view === "Places" && <Places build={build} />}
        {view === "Summary" && <Summary titles={titles} />}
        {view === "Timeline" && <Timeline events={events} />}
        {view === "Artifacts" && <Gallery items={items} index={index} zoom={zoom} />}
      </main>
      <header>
        <Menu
          className="logo"
          label="Family Tree"
          action="home"
          options={
            <>
              <small>
                Engels &amp; Stahler
                <br />
                {db.ids.length} people · {db.records.length} artifacts
                <br />
                {images} with images
              </small>
              <button onClick={() => explore(chosen || "1")}>Explore branches</button>
              <button onClick={() => navigate({ ...home, view: "Artifacts", media: "Portraits" })}>Portraits</button>
              <button onClick={() => navigate({ ...home, view: "Artifacts", media: "Photographs" })}>Family photographs</button>
              <button onClick={() => navigate({ ...home, view: "Artifacts", media: "With images" })}>Browse images</button>
              <button onClick={() => show("memoir")}>Rosalind’s manuscripts</button>
              <button
                onClick={() => {
                  setReset((n) => n + 1);
                  navigate(home);
                }}
              >
                Reset tree
              </button>
              <button onClick={() => show("about")}>About the records</button>
              <button onClick={download}>Download the PDF</button>
            </>
          }
        >
          Family Tree <ChevronDown className="icon" />
        </Menu>
        {modes.length > 0 && (
          <div id="modes">
            <div className="group">
              {modes.map((m, i) => (
                <button
                  key={m}
                  aria-pressed={mode === !!i}
                  className={mode === !!i ? "active" : ""}
                  onClick={() => navigate({ ...route, ...(view === "Artifacts" ? { index: !!i } : { everything: !!i }) })}
                >
                  {m}
                </button>
              ))}
            </div>
            <Menu
              action="filter"
              label="Filters"
              className="filters"
              options={
                <>
                  {view === "Artifacts" && (
                    <>
                      <small>Artifacts</small>
                      {formats
                        .filter((f) => db.records.some((r) => matches(r, f)))
                        .map((f) => (
                          <button
                            key={f}
                            aria-current={media === f}
                            className={media === f ? "active" : ""}
                            onClick={() => navigate({ ...route, media: f })}
                          >
                            {f}
                            <span>{db.records.filter((r) => db.visible(r, branch) && matches(r, f)).length}</span>
                          </button>
                        ))}
                    </>
                  )}
                  <small>Branches</small>
                  {branches.map((b) => (
                    <button
                      key={b}
                      aria-current={branch === b}
                      className={branch === b ? "active" : ""}
                      onClick={() => navigate({ ...route, branch: b })}
                    >
                      {b}
                      <span>
                        {view === "Artifacts"
                          ? db.records.filter((r) => db.visible(r, b) && matches(r, media)).length
                          : db.events.filter((e) => db.visible(e, b) && (everything || e.story)).length}
                      </span>
                    </button>
                  ))}
                </>
              }
            >
              <SlidersHorizontal className="icon" />
              {filters && <span>{filters}</span>}
            </Menu>
          </div>
        )}
        <div className="tools">
          {view === "Summary" && (
            <Menu
              action="contents"
              label="Chapters"
              options={titles.map((t, i) => (
                <button key={i} onClick={(e) => chapter(i, e.detail > 0)}>
                  {i + 1}. {t}
                </button>
              ))}
            >
              <List className="icon" />
              <span>Chapters</span>
            </Menu>
          )}
          <Button variant="glass" aria-label="Search" title="Search" onClick={() => show("search")}>
            <Search className="icon" />
            <span>Search</span>
            <kbd>⌘ K</kbd>
          </Button>
          <Button variant="tool" aria-label="Share this view" title="Share this view" onClick={share}>
            <Share className="icon" />
          </Button>
        </div>
      </header>
      <footer>
        <nav className="glass" aria-label="Family archive">
          {views.map((v) => (
            <button
              key={v}
              aria-current={v === view ? "page" : undefined}
              className={v === view ? "active" : ""}
              onClick={() => navigate({ ...route, view: v })}
            >
              {v}
            </button>
          ))}
        </nav>
        {(view === "Summary" || (view === "Artifacts" && !index)) && (
          <div id="controls">
            {view === "Summary" && (
              <Button variant="glass" onClick={download}>
                <Download className="icon" /> Download
              </Button>
            )}
            {view === "Artifacts" && !index && (
              <div className="glass gzoom">
                <Button variant="round" aria-label="Smaller images" onClick={() => setZoom(Math.max(0.6, zoom * 0.8))}>
                  <Minus className="icon" />
                </Button>
                <button title="Reset image size" onClick={() => setZoom(1)}>
                  {Math.round(zoom * 100)}%
                </button>
                <Button variant="round" aria-label="Larger images" onClick={() => setZoom(Math.min(2.4, zoom * 1.25))}>
                  <Plus className="icon" />
                </Button>
              </div>
            )}
          </div>
        )}
      </footer>
      {branchId && <Branches key={branchId} start={branchId} close={() => setBranchId(undefined)} />}
      {panel && <Panel stack={stack} update={update} focus={(id, branch = false) => navigate({ ...route, view: "Tree" }, { id, branch })} />}
      {overlay ? (
        <Dialog key={typeof overlay === "string" ? overlay : "items" in overlay ? "viewer" : "share"} overlay={overlay}>
          {status}
        </Dialog>
      ) : (
        status
      )}
      {latest && (
        <button id="refresh-edition" onClick={() => location.assign(familyURL(latest, route, selection))}>
          Open the latest family edition →
        </button>
      )}
    </FamilyContext>
  );
}
