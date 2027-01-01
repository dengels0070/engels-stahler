import { Info, Share, ChevronLeft, ChevronRight, Minus, Plus, Search, X } from "lucide-react";
import { useRef, useState, useLayoutEffect, useEffect, type ReactNode } from "react";

import { meta } from "@/lib/archive";
import type { Artifact } from "@/lib/archive";
import { gestures } from "@/lib/gestures";

import { useFamily, type Overlay } from "./context";
import { Art, PersonRow, Records, Section } from "./rows";
import { Button } from "./ui/button";
function Close() {
  const { show } = useFamily();
  return (
    <Button variant="round" aria-label="Close" onClick={() => show(null)}>
      <X className="icon" />
    </Button>
  );
}
function SearchArchive() {
  const { db, select } = useFamily(),
    [query, set] = useState("");
  const match = (...values: unknown[]) => values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const people = db.ids.filter((id) => {
    const p = db.people[id];
    return match(p.name, p.short, p.dates, p.alias, p.birth, p.birthplace, p.death);
  });
  const places = Object.keys(db.places).filter((id) => match(db.places[id][0]));
  const primary: Artifact[] = [],
    images: Artifact[] = [];
  for (const r of db.records) {
    if (match(r.title, r.year, r.type, r.text, r.quote, r.source, r.url, r.ids.map((i) => db.people[i].short).join(" · "))) primary.push(r);
    else if (match(r.imageCaption, r.imageUrl)) images.push(r);
  }
  return (
    <div className="pad">
      <div className="query">
        <Search className="icon" />
        <input
          id="q"
          type="search"
          placeholder="People, places, artifacts"
          aria-label="Search archive"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              document.querySelector<HTMLButtonElement>("#results button")?.click();
            }
          }}
        />
        <Close />
      </div>
      <div id="results" key={query}>
        {people.map((id) => (
          <PersonRow key={id} id={id} />
        ))}
        {places.map((id) => (
          <button key={id} className="row" onClick={() => select(`place:${id}`)}>
            {db.places[id][0]}
          </button>
        ))}
        <Records items={[...primary, ...images]} />
        {!people.length && !places.length && !primary.length && !images.length && <p className="note">No matches. Try a surname or a year.</p>}
      </div>
    </div>
  );
}
function Viewer({ items, index }: { items: Artifact[]; index: number }) {
  const { share, show } = useFamily(),
    r = items[index],
    ref = useRef<HTMLDivElement>(null),
    pct = useRef<HTMLButtonElement>(null);
  const zoom = useRef<(factor?: number) => void>(null);
  function navigate(step: number) {
    show({ items, index: (index + step + items.length) % items.length });
  }
  useLayoutEffect(() => {
    const el = ref.current!,
      obj = el.firstElementChild as HTMLElement;
    let z = 1,
      x = 0,
      y = 0;
    function apply() {
      obj.style.transform = `translate(${x}px,${y}px) scale(${z})`;
      pct.current!.textContent = Math.round(z * 100) + "%";
    }
    function scale(f?: number, a?: number, b?: number) {
      if (!f) {
        z = 1;
        x = y = 0;
        apply();
        return;
      }
      const rect = el.getBoundingClientRect(),
        k = Math.max(0.5, Math.min(z * f, 18)) / z;
      x += ((a ?? rect.left + rect.width / 2) - rect.left - rect.width / 2 - x) * (1 - k);
      y += ((b ?? rect.top + rect.height / 2) - rect.top - rect.height / 2 - y) * (1 - k);
      z *= k;
      apply();
    }
    zoom.current = scale;
    const dispose = gestures(
      el,
      (dx, dy) => {
        x += dx;
        y += dy;
        apply();
      },
      scale,
    );
    const double = (e: MouseEvent) => scale(z > 1 ? 1 / z : 2, e.clientX, e.clientY);
    el.addEventListener("dblclick", double);
    return () => {
      dispose();
      el.removeEventListener("dblclick", double);
    };
  }, []);
  return (
    <>
      <div className="light">
        <div className="vtools">
          <small>
            {String(index + 1).padStart(4, "0")} / {items.length}
          </small>
          <div className="viewer-actions">
            <Button variant="round" aria-label="Share artifact" title="Share artifact" onClick={share}>
              <Share className="icon" />
            </Button>
            <Button
              variant="round"
              aria-label="Toggle details"
              title="Toggle details"
              onClick={(e) => e.currentTarget.closest("dialog")?.classList.toggle("full")}
            >
              <Info className="icon" />
            </Button>
            <Close />
          </div>
        </div>
        <div className="canvas" ref={ref}>
          <Art r={r} full />
        </div>
        <Button variant="round" className="side left" disabled={items.length === 1} aria-label="Previous artifact" onClick={() => navigate(-1)}>
          <ChevronLeft className="icon" />
        </Button>
        <Button variant="round" className="side right" disabled={items.length === 1} aria-label="Next artifact" onClick={() => navigate(1)}>
          <ChevronRight className="icon" />
        </Button>
        <div className="varrows">
          <div className="vcap">
            <b>{r.title}</b>
            <small>{[r.year, r.source].filter(Boolean).join(" · ")}</small>
          </div>
          <div className="vzoom">
            <Button variant="round" aria-label="Zoom out" onClick={() => zoom.current?.(1 / 1.4)}>
              <Minus className="icon" />
            </Button>
            <button id="vpct" ref={pct} title="Fit artifact" onClick={() => zoom.current?.()}>
              100%
            </button>
            <Button variant="round" aria-label="Zoom in" onClick={() => zoom.current?.(1.4)}>
              <Plus className="icon" />
            </Button>
          </div>
        </div>
      </div>
      <article>
        <small>{meta(r)}</small>
        <h2>{r.title}</h2>
        {r.imageCaption && (
          <div className="image-credit">
            {r.imageCaption}
            {r.imageUrl && (
              <a href={r.imageUrl} target="_blank" rel="noreferrer">
                Image source ↗
              </a>
            )}
          </div>
        )}
        <p>{r.text}</p>
        {r.quote && (
          <>
            <small>{r.label || "Excerpt"}</small>
            <blockquote dir="auto">{r.quote}</blockquote>
          </>
        )}
        <p>
          <small>
            {r.source}
            <br />
            {r.note}
          </small>
        </p>
        {r.memoir ? (
          <button className="row" onClick={() => show("memoir")}>
            Read manuscript excerpts
          </button>
        ) : (
          r.url && (
            <a href={r.url} target="_blank" rel="noreferrer">
              Open source
            </a>
          )
        )}
        {r.references?.length && <Section title="Additional sources" />}
        {r.references?.map(([title, url]) => (
          <a key={title} href={url} target="_blank" rel="noreferrer">
            {title}
          </a>
        ))}
        {r.ids.map((id) => (
          <PersonRow key={id} id={id} />
        ))}
      </article>
    </>
  );
}
function Memoir() {
  const { db, open } = useFamily();
  return (
    <>
      <div className="closer">
        <small>From the family papers</small>
        <Close />
      </div>
      <article className="essay">
        <div className="byline">Rosalind Miriam Rabino Engels</div>
        <h1>In her own words</h1>
        <p>
          Rosalind wrote these accounts for her sons, Eric and Emil Engels. She called her parents Al and Anna. The dates below refer to the saved
          Word files. Each quotation comes from the manuscript named above it.
        </p>
        {["journal", "shop", "levitt", "ann", "movies", "wedding", "letter"].map((id) => {
          const r = db.byId.get(id)!;
          return (
            <section key={id}>
              <h2>{r.title}</h2>
              <small>{r.source}</small>
              <p>{r.text}</p>
              <blockquote>{r.quote}</blockquote>
              <button onClick={() => open(r)}>View family connections</button>
            </section>
          );
        })}
      </article>
    </>
  );
}
function About() {
  const { db } = useFamily();
  return (
    <>
      <div className="closer">
        <h3>About this family tree</h3>
        <Close />
      </div>
      <div className="pad bodycopy">
        <p>
          Compiled for the Engels and Stahler families in December 2026. Profiles marked “family-confirmed” identify relationships supplied by the
          family. Open How we know to see what the records establish. Dotted outlines mark unconfirmed links. Open a name to see the evidence.
          Relatives beyond a proposed link depend on that link too.
        </p>
        <p>
          Start at Danny and follow each branch outward. Each ring shows one generation of direct ancestors. Open a profile and choose Family to see
          siblings and other relatives, or use the plus sign to explore a branch. A question mark beside a sibling’s name means the link is uncertain.
          Drag to move, scroll or pinch to zoom, and choose a name for the family record.
        </p>
        <p>
          Of the {db.records.length} artifacts, {db.records.filter((r) => r.img).length} include a photo, scan, source excerpt or related record.
          Excerpts show text or tables from a digital source. Related shows a different record that helps check the entry. Open a record to zoom in or
          follow its source link. Some FamilySearch links require sign-in. Two entries can refer to the same page. Typeset excerpts and research notes
          are reading copies. Source links open external sites.
        </p>
        <small>Map data © Natural Earth and U.S. Census Bureau. Newsreader is distributed under the SIL Open Font License.</small>
      </div>
    </>
  );
}
export function Dialog({ overlay, children }: { overlay: Overlay; children: ReactNode }) {
  const { show } = useFamily(),
    ref = useRef<HTMLDialogElement>(null);
  const viewer = typeof overlay === "object" && "items" in overlay;
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.scrollTop = 0;
    el.querySelector("input")?.select();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!viewer) return;
    const arrow = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        ref.current?.querySelector<HTMLButtonElement>(e.key === "ArrowRight" ? ".right" : ".left")?.click();
    };
    window.addEventListener("keydown", arrow);
    return () => window.removeEventListener("keydown", arrow);
  }, [viewer]);
  return (
    <dialog
      ref={ref}
      id="modal"
      className={viewer ? "viewer" : overlay === "memoir" ? "reading" : ""}
      aria-label={viewer ? "Artifact" : typeof overlay === "string" ? overlay : "Share"}
      onCancel={() => show(null)}
      closedby={viewer ? "closerequest" : "any"}
    >
      {viewer ? (
        <Viewer key={overlay.items[overlay.index].id} {...overlay} />
      ) : overlay === "search" ? (
        <SearchArchive />
      ) : overlay === "memoir" ? (
        <Memoir />
      ) : overlay === "about" ? (
        <About />
      ) : (
        <>
          <div className="closer">
            <h3>Share this view</h3>
            <Close />
          </div>
          <div className="pad">
            <input readOnly aria-label="Link to this view" value={overlay.url} />
          </div>
        </>
      )}
      {children}
    </dialog>
  );
}
