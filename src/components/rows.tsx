import { ChevronRight, BookOpen } from "lucide-react";

import { meta } from "@/lib/archive";
import type { Artifact } from "@/lib/archive";

import { useFamily } from "./context";

export function Portrait({ id }: { id: string }) {
  const p = useFamily().db.people[id];
  return (
    <span className="portrait">
      {p.img ? (
        <img src={p.img} alt="" />
      ) : (
        p.name
          .split(" ")
          .filter((s) => !s.startsWith("("))
          .map((x) => x[0])
          .filter((_, i, a) => i === 0 || i === a.length - 1)
          .join("")
      )}
    </span>
  );
}
export function PersonRow({ id, relation }: { id: string; relation?: string }) {
  const { db, select } = useFamily(),
    p = db.people[id];
  return (
    <button className="row" onClick={() => select(`person:${id}`)}>
      <Portrait id={id} />
      <span>
        <b>{p.name}</b>
        <small>{[relation || db.relation(id), p.dates].filter(Boolean).join(" · ")}</small>
      </span>
      <ChevronRight className="icon" />
    </button>
  );
}
export function Art({ r, full = false }: { r: Artifact; full?: boolean }) {
  const text = r.quote || r.text;
  return r.img ? (
    <img alt={r.imageCaption || r.title} loading={full ? "eager" : "lazy"} draggable={false} src={full ? r.img : r.thumb} />
  ) : (
    <span className="paper">
      <small>
        {r.type} · {r.year}
      </small>
      <b>{r.title}</b>
      {text.slice(0, 125)}
      {text.length > 125 ? "…" : ""}
    </span>
  );
}
export function Records({ items }: { items: Artifact[] }) {
  const { open } = useFamily();
  return items.map((r) => (
    <button key={r.id} className="row" onClick={() => open(r, items)}>
      {r.img ? <img loading="lazy" className="record" alt="" src={r.thumb} /> : <BookOpen className="icon" />}
      <span>
        <b>{r.title}</b>
        <small>{meta(r, r.source)}</small>
      </span>
      <ChevronRight className="icon" />
    </button>
  ));
}
export function Section({ title, count }: { title: string; count?: number | string }) {
  return (
    <h3 className="section">
      {title}
      <small>{count}</small>
    </h3>
  );
}
