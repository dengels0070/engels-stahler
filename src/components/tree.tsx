import { ChevronDown, Layers, Maximize, Minus, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState, useEffectEvent, useMemo, memo } from "react";

import { gestures } from "@/lib/gestures";

import { Chart } from "./chart";
import { useFamily } from "./context";
import { Button } from "./ui/button";
import { Menu } from "./ui/menu";

const Drawing = memo(Chart);
export type Focus = { id: string; branch: boolean };
export function Tree({ focus, chosen, close }: { focus?: Focus; chosen?: string; close: () => void }) {
  const { db, select, explore } = useFamily();
  const [only, setOnly] = useState(false),
    [fan, setFan] = useState(true),
    [limit, setLimit] = useState(Infinity);
  const max = db.levels(only),
    depth = Math.min(limit, max);
  const canvas = useRef<HTMLDivElement>(null),
    root = useRef<SVGGElement>(null),
    pct = useRef<HTMLButtonElement>(null),
    help = useRef<HTMLDivElement>(null),
    tip = useRef<HTMLDivElement>(null);
  const actions = useRef<{ fit: () => void; zoom: (factor: number, fade: boolean) => void; branch: (id: string) => void }>(null);
  const activate = useEffectEvent((target: Element | null) => {
    const branch = target?.closest<SVGGElement>("[data-branch]")?.dataset.branch;
    if (branch) {
      tip.current!.hidden = true;
      return explore(branch);
    }
    const id = target?.closest<SVGGElement>("[data-id]")?.dataset.id;
    if (id) select(`person:${id}`);
    else close();
  });
  const drawing = useMemo(() => ({ db, fan, depth, only }), [db, fan, depth, only]);
  useLayoutEffect(() => {
    const { db, fan } = drawing;
    const el = canvas.current!,
      g = root.current!,
      box = g.getBBox(),
      portrait = g.querySelector<SVGGElement>(".fan-home"),
      tooltip = tip.current!;
    const controller = new AbortController(),
      opts = { signal: controller.signal };
    let x = 0,
      y = 0,
      z = 1;
    function viewport() {
      const top = innerWidth < 841 ? 78 : 88,
        bottom = innerWidth < 841 ? 150 : 93;
      // Center the portrait when there is room on both sides of the fan.
      const centered = fan && innerWidth >= 841;
      const w = centered ? innerWidth * 0.76 : innerWidth - (innerWidth < 600 ? 16 : 56),
        h = Math.max(150, innerHeight - top - bottom);
      const width = centered ? 2 * Math.max(-box.x, box.x + box.width) : box.width;
      return {
        cx: innerWidth / 2,
        cy: top + h / 2,
        fit: Math.min(w / width, (centered ? Math.min(h, innerHeight * 0.7) : h) / box.height, 1.75),
        centered,
      };
    }
    let v = viewport();
    // A requested branch can span the phone even when its scale is small.
    let framed = false;
    function transform() {
      tooltip.hidden = true;
      help.current!.hidden = true;
      g.setAttribute("transform", `translate(${x} ${y}) scale(${z})`);
      const simplified = fan && !framed && z < 0.9;
      g.classList.toggle("simplified", simplified);
      g.classList.toggle("overview", simplified && z < Math.max(0.5, Math.min(0.75, v.fit * 1.05)));
      g.classList.toggle("mini", simplified && z < 0.2);
      // Only the six first names inherit this size. Cap it to keep them inside their wedges.
      if (simplified) g.setAttribute("font-size", String(Math.min(91, Math.max(43, 13 / z))));
      portrait?.setAttribute("transform", `scale(${Math.min(1.45, Math.max(1, 0.21 / z))})`);
      pct.current!.textContent = Math.round(z * 100) + "%";
    }
    function fit() {
      g.classList.remove("fade-labels");
      framed = false;
      z = v.fit;
      x = v.centered ? v.cx : v.cx - (box.x + box.width / 2) * z;
      y = v.cy - (box.y + box.height / 2) * z;
      transform();
    }
    function zoom(f: number, a = v.cx, b = v.cy, fade = true) {
      g.classList.toggle("fade-labels", fade);
      const min = matchMedia("(pointer:coarse)").matches ? v.fit : 0.06;
      const next = Math.max(min, Math.min(7, z * f));
      if (next === v.fit && f < 1) {
        fit();
        return;
      }
      if (f < 1) framed = false;
      x = a - ((a - x) * next) / z;
      y = b - ((b - y) * next) / z;
      z = next;
      transform();
    }
    actions.current = { fit, zoom: (factor, fade) => zoom(factor, v.cx, v.cy, fade), branch: (id) => frame({ id, branch: true }) };
    fit();
    help.current!.hidden = !(innerWidth < 600 && innerHeight > 580 && fan);
    if (focus) frame(focus);
    function frame(target: Focus) {
      const comparison = target.id.startsWith("sh-");
      const prefix = db.slot(comparison ? "48" : target.id).toString(2);
      // Fit the two parent-child pairs on phones without shrinking their provisional labels.
      const adelsonPairs = target.branch && target.id === "58" && innerWidth < 600 && !drawing.only && drawing.depth >= 8;
      const boxes = Array.from(g.querySelectorAll<SVGGElement>("[data-id]"))
        .filter((node) => {
          const id = node.dataset.id!;
          if (adelsonPairs && id === target.id) return false;
          if (!target.branch && !comparison) return id === target.id;
          if (id.startsWith("sh-")) return db.slot("48").toString(2).startsWith(prefix);
          return node.classList.contains("sector") && db.slot(id).toString(2).startsWith(prefix);
        })
        .map((node) => node.getBoundingClientRect());
      if (boxes.length) {
        const left = Math.min(...boxes.map((b) => b.left)),
          top = Math.min(...boxes.map((b) => b.top)),
          right = Math.max(...boxes.map((b) => b.right)),
          bottom = Math.max(...boxes.map((b) => b.bottom));
        const a = ((left + right) / 2 - x) / z,
          b = ((top + bottom) / 2 - y) / z;
        z = Math.min(1.65, (z * (innerWidth - 36)) / (right - left), (z * Math.max(160, innerHeight - 285)) / (bottom - top));
        framed = true;
        x = v.cx - a * z;
        y = v.cy - b * z;
        transform();
      }
    }
    const dispose = gestures(
      el,
      (a, b) => {
        x += a;
        y += b;
        transform();
      },
      zoom,
      activate,
    );
    el.addEventListener(
      "keydown",
      (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          activate(e.target as Element);
        }
      },
      opts,
    );
    el.addEventListener(
      "pointermove",
      (e) => {
        const node = (e.target as Element).closest<SVGGElement>("[data-id], [data-branch]");
        const hovered = node?.dataset;
        const id = hovered?.branch || hovered?.id;
        if (!node || !id || e.buttons || e.pointerType !== "mouse") {
          tooltip.hidden = true;
          return;
        }
        const p = db.people[id];
        tooltip.firstElementChild!.textContent = hovered?.branch ? "Explore " + p.name + "’s branch" : p.name;
        const overview = g.classList.contains("overview");
        tooltip.lastElementChild!.textContent = [
          !overview && p.dates,
          !overview && p.birthplace,
          (p.uncertain || node?.classList.contains("uncertain")) && "Unconfirmed link",
        ]
          .filter((s) => s && s !== "Unknown" && s !== "Private")
          .join(" · ");
        tooltip.hidden = false;
        tooltip.style.left = Math.max(5, Math.min(innerWidth - tooltip.offsetWidth - 8, e.clientX - tooltip.offsetWidth / 2)) + "px";
        // Keep the hover card clear of the portrait even when pointing at the name.
        const image = node.querySelector("image");
        const photo = image && getComputedStyle(image).visibility === "visible" ? image.getBoundingClientRect() : undefined;
        const above = Math.min(e.clientY, photo?.top ?? e.clientY) - tooltip.offsetHeight - 12;
        const below = Math.max(e.clientY, photo?.bottom ?? e.clientY) + 12;
        tooltip.style.top = (above < 5 && below + tooltip.offsetHeight < innerHeight ? below : Math.max(5, above)) + "px";
      },
      opts,
    );
    el.addEventListener("pointerleave", () => (tooltip.hidden = true), opts);
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.metaKey || e.ctrlKey || document.querySelector("dialog[open], #branches")) return;
        if (["+", "=", "-"].includes(e.key)) zoom(e.key === "-" ? 0.8 : 1.25, v.cx, v.cy, false);
        if (e.key === "0") fit();
      },
      opts,
    );
    window.addEventListener(
      "resize",
      () => {
        const prev = v;
        v = viewport();
        if (z <= prev.fit || z <= v.fit) fit();
        else if (prev.cx !== v.cx) {
          x += v.cx - prev.cx;
          y += v.cy - prev.cy;
          transform();
        }
      },
      opts,
    );
    return () => {
      controller.abort();
      dispose();
    };
  }, [drawing, focus]);
  useLayoutEffect(() => {
    const { db } = drawing;
    const g = root.current!;
    tip.current!.hidden = true;

    if (!chosen) return;
    const matches = Array.from(g.querySelectorAll('[data-id="' + CSS.escape(chosen) + '"]'));
    if (!matches.length && !chosen.startsWith("sh-")) {
      const anchor = g.querySelector('[data-id="' + CSS.escape(db.anchor(chosen)) + '"]');
      if (anchor) matches.push(anchor);
    }
    for (const node of matches) node.classList.add("chosen");
    return () => {
      for (const node of matches) node.classList.remove("chosen");
    };
  }, [chosen, drawing]);
  function toggle() {
    setOnly(!only);
    setLimit(Infinity);
    close();
  }
  return (
    <>
      <div className="canvas" ref={canvas}>
        <svg width="100%" height="100%">
          <g id="root" ref={root}>
            <Drawing {...drawing} />
          </g>
        </svg>
      </div>
      <div id="tip" ref={tip} hidden>
        <b />
        <span />
      </div>
      <div className="touchhelp" ref={help} hidden>
        Pinch to zoom · Drag to explore
      </div>
      {only && (
        <button className="legend" onClick={toggle}>
          Show unconfirmed links
        </button>
      )}
      <div id="controls">
        <Menu
          label="Generations"
          action="gens"
          options={
            <>
              <small>
                {db.levels(true)} generations including provisional links
                <br />
                Counting Danny as generation one
                <br />
                Dotted outlines mark unconfirmed links
              </small>
              <button onClick={toggle}>{only ? "Include proposed links" : "Hide proposed links"}</button>
              {Array.from({ length: max - 1 }, (_, i) => (
                <button
                  key={i}
                  className={depth === i + 2 ? "active" : ""}
                  onClick={() => {
                    setLimit(i + 2);
                    close();
                  }}
                >
                  {i + 2} generations
                </button>
              ))}
            </>
          }
        >
          <Layers className="icon" />
          {depth}
          <span className="compact">generations</span>
          <ChevronDown className="icon" />
        </Menu>
        <Menu
          label="Chart style"
          action="chart"
          options={
            <>
              {["Fan chart", "Pedigree"].map((name, i) => (
                <button
                  key={name}
                  className={fan === !i ? "active" : ""}
                  onClick={() => {
                    setFan(!i);
                    close();
                  }}
                >
                  {name}
                </button>
              ))}
              {!only && depth >= 8 && (
                <button
                  onClick={() => {
                    close();
                    actions.current?.branch("32");
                  }}
                >
                  Zoom to Moses Jacobs · parents
                </button>
              )}
              {!only && depth >= 8 && (
                <button
                  onClick={() => {
                    close();
                    actions.current?.branch("58");
                  }}
                >
                  Zoom to Adelson · provisional
                </button>
              )}
              {!only && depth >= 6 && (
                <button
                  onClick={() => {
                    close();
                    actions.current?.branch("21");
                  }}
                >
                  Zoom to Garber · provisional
                </button>
              )}
              {!only && depth >= 7 && (
                <button
                  onClick={() => {
                    close();
                    actions.current?.branch("48");
                  }}
                >
                  Zoom to Sharhorod · provisional
                </button>
              )}
              {!only && (
                <button
                  onClick={() => {
                    close();
                    select("person:sh-moysha");
                  }}
                >
                  Sharhorod tree · provisional
                </button>
              )}
            </>
          }
        >
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 13a10 10 0 0 1 20 0l-10 7zM5 6l7 14 7-14M12 3v17" strokeLinejoin="round" />
          </svg>
          <span className="compact">{fan ? "Fan chart" : "Pedigree"}</span>
          <ChevronDown className="icon" />
        </Menu>
        <div className="glass">
          <Button variant="round" aria-label="Zoom out" onClick={(e) => actions.current?.zoom(0.8, e.detail > 0)}>
            <Minus className="icon" />
          </Button>
          <button ref={pct} id="pct" aria-label="Reset tree zoom" title="Fit tree" onClick={() => actions.current?.fit()} />
          <Button variant="round" aria-label="Zoom in" onClick={(e) => actions.current?.zoom(1.25, e.detail > 0)}>
            <Plus className="icon" />
          </Button>
        </div>
        <Button variant="tool" aria-label="Fit tree" onClick={() => actions.current?.fit()}>
          <Maximize className="icon" />
        </Button>
      </div>
    </>
  );
}
