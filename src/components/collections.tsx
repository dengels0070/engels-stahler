import Script from "next/script";
import { Fragment, type CSSProperties, useEffect, useRef, useState, useEffectEvent } from "react";

import { meta } from "@/lib/archive";
import type { Archive, Artifact, Family } from "@/lib/archive";
import { chapter } from "@/lib/links";

import { useFamily } from "./context";
import { Art, Records, Portrait } from "./rows";
export function Gallery({ items, index, zoom }: { items: Artifact[]; index: boolean; zoom: number }) {
  const { open } = useFamily();
  if (index)
    return (
      <div className="collection index">
        <Records items={items} />
      </div>
    );
  return (
    <div className="collection gallery" style={{ "--z": zoom } as CSSProperties}>
      {items.map((r) => (
        <button key={r.id} onClick={() => open(r, items)} className="artifact">
          <span className="art">
            <Art r={r} />
          </span>
          <span>
            {r.title}
            <small>{meta(r)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
export function Timeline({ events }: { events: Archive["events"] }) {
  const { db, open } = useFamily();
  const eras = events.map((e) => db.eras.findLast((x) => x[0] <= Number(e.year.match(/\d{4}/)?.[0]))!);
  const items = [...new Set(events.map((e) => db.byId.get(e.ref)!))];
  return (
    <div className="timeline">
      {events.map((e, i) => {
        const era = eras[i],
          ids = e.ids.slice(0, 3),
          r = db.byId.get(e.ref)!;
        return (
          <Fragment key={i}>
            {era !== eras[i - 1] && (
              <div className="era">
                <small>{era[1]}</small>
                <h2>{era[2]}</h2>
              </div>
            )}
            <button className="moment" onClick={() => open(r, items)}>
              <span className="year">{e.year}</span>
              <span className="art">
                <Art r={r} />
              </span>
              <span>
                <h2>{e.title}</h2>
                <p>{e.text}</p>
                <span className="cast">
                  <span className="faces">
                    {ids.map((id) => (
                      <Portrait key={id} id={id} />
                    ))}
                  </span>
                  <small>
                    {ids.map((id) => db.people[id].short).join(", ")}
                    {e.ids.length > 3 && (
                      <i>
                        {" "}
                        …and {e.ids.length - 3} {e.ids.length > 4 ? "others" : "other"}
                      </i>
                    )}
                  </small>
                </span>
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
declare global {
  interface Window {
    mountMap: (container: HTMLElement, places: Family["pins"], onSelect: (id: string) => void) => () => void;
  }
}
export function Places({ build }: { build: string }) {
  const { db, select } = useFamily(),
    ref = useRef<HTMLDivElement>(null),
    [ready, setReady] = useState(false);
  const pick = useEffectEvent((id: string) => select(`place:${id}`));
  useEffect(() => {
    if (ready) return window.mountMap(ref.current!, db.pins, pick);
  }, [db, ready]);
  return (
    <>
      <div id="atlas" ref={ref} className="absolute inset-0" />
      <Script src={"/engels-stahler/map.js?v=" + build} onReady={() => setReady(true)} />
    </>
  );
}
export function Summary({ titles }: { titles: string[] }) {
  const { db, select, open, show } = useFamily(),
    [current, setCurrent] = useState(0);
  const activate = useEffectEvent((e: MouseEvent) => {
    const [type, id] = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.action?.split(":") || [];
    if (type === "person" || type === "place") select(`${type}:${id}`);
    if (type === "record") open(db.records[+id]);
    if (type === "memoir") show("memoir");
  });
  useEffect(() => {
    const stage = document.querySelector("main")!,
      sections = Array.from(stage.querySelectorAll(".chapter"));
    function sync() {
      setCurrent(
        Math.max(
          0,
          sections.findLastIndex((c) => c.getBoundingClientRect().top < innerHeight * 0.4),
        ),
      );
    }
    stage.addEventListener("scroll", sync);
    stage.addEventListener("click", activate);
    return () => {
      stage.removeEventListener("scroll", sync);
      stage.removeEventListener("click", activate);
    };
  }, []);
  return (
    <>
      <article className="essay" dangerouslySetInnerHTML={{ __html: db.essay }} />
      <div className="chapters" aria-label="Chapters">
        {titles.map((title, i) => (
          <button
            key={i}
            className={i === current ? "active" : ""}
            aria-label={title}
            title={title}
            aria-current={i === current ? "location" : undefined}
            onClick={(e) => chapter(i, e.detail > 0)}
          />
        ))}
      </div>
    </>
  );
}
