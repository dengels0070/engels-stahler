import { ChevronRight, Minus, Plus, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { useFamily } from "./context";

export function Branches({ start, close }: { start: string; close: () => void }) {
  const { db, select, explore } = useFamily();
  const { people, groups, via } = db;
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  function pathTo(id: string) {
    const path = new Set<string>();
    for (let key: string | undefined = id; key; key = via.get(key)) path.add(key);
    return path;
  }
  const [expanded, setExpanded] = useState(() => (start === "1" ? new Set(["1", "2", "3"]) : pathTo(start)));
  const term = query.trim().toLowerCase();
  const hits = term
    ? db.ids.filter((id) => {
        const p = people[id];
        return [p.name, p.short, p.alias].some((s) => s?.toLowerCase().includes(term));
      })
    : [];
  useLayoutEffect(() => {
    const trigger = document.querySelector<HTMLButtonElement>("[data-action=home]");
    return () => trigger?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    if (term || document.activeElement?.matches(".branch-search input")) return;
    const row = list.current!.querySelector<HTMLButtonElement>(`[data-person="${CSS.escape(start)}"] .branch-name`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, [start, term]);
  function toggle(id: string) {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  }
  function node(id: string): ReactNode {
    const p = people[id],
      from = via.get(id),
      children = groups.get(id);
    const open = expanded.has(id);
    const role = from ? people[from].kin[id] || (db.slot(id) ? (db.slot(id) % 2 ? "Mother" : "Father") : db.relation(id)) : "Starting person";
    const uncertain = p.uncertain || p.supportedName;
    const detail = [role, uncertain && !/probable|possible|proposed|provisional|uncertain/i.test(role) && "Unconfirmed link", p.dates]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={id}>
        <div className="branch-row" data-person={id} data-proposed={uncertain ? true : undefined}>
          {children ? (
            <button className="branch-toggle" aria-expanded={open} aria-label={(open ? "Collapse " : "Expand ") + p.name} onClick={() => toggle(id)}>
              {open ? <Minus className="icon" /> : <Plus className="icon" />}
            </button>
          ) : (
            <span className="branch-end" />
          )}
          <button className="branch-name" aria-current={start === id ? "true" : undefined} onClick={() => select(`person:${id}`)}>
            <span>
              <b>{p.name}</b>
              <small>{detail}</small>
            </span>
            <ChevronRight className="icon" />
          </button>
        </div>
        {children && open && <ul>{children.map(node)}</ul>}
      </li>
    );
  }
  return (
    <aside id="branches" aria-label="Family branches">
      <div className="branch-head">
        <h2>Family branches</h2>
        <button className="round" aria-label="Close branches" onClick={close}>
          <X className="icon" />
        </button>
      </div>
      <label className="branch-search">
        <Search className="icon" />
        <input
          type="search"
          aria-label="Find a person in branches"
          value={query}
          placeholder={`Search all ${db.ids.length} people`}
          onChange={(e) => {
            setQuery(e.target.value);
            list.current!.scrollTop = 0;
          }}
        />
      </label>
      <div className="branch-tools">
        {term ? (
          <>
            <span>
              {hits.length} {hits.length === 1 ? "match" : "matches"}
            </span>
            <button onClick={() => setQuery("")}>Back to branches</button>
          </>
        ) : (
          <>
            <span>Includes proposed links</span>
            <button onClick={() => setExpanded(new Set(groups.keys()))}>Expand all</button>
            <button
              onClick={() => {
                setExpanded(new Set(["1"]));
                list.current!.scrollTop = 0;
              }}
            >
              Collapse all
            </button>
          </>
        )}
      </div>
      <div className="branch-list" ref={list}>
        {term ? (
          hits.map((id) => (
            <button
              key={id}
              className="branch-name"
              onClick={() => {
                if (id === start) setExpanded(pathTo(id));
                else explore(id);
                setQuery("");
              }}
            >
              <span>
                <b>{people[id].name}</b>
                <small>{[db.relation(id), people[id].dates].filter(Boolean).join(" · ")}</small>
              </span>
              <ChevronRight className="icon" />
            </button>
          ))
        ) : (
          <ul>{node("1")}</ul>
        )}
        {term && !hits.length && <p>Try another spelling or a surname.</p>}
      </div>
    </aside>
  );
}
