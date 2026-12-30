/* oxlint-disable jsx-a11y/prefer-tag-over-role -- SVG groups need button semantics. HTML buttons cannot wrap SVG paths. */
import type { ReactNode } from "react";

import type { Family } from "@/lib/archive";
import { cn } from "@/lib/utils";

const palette: Record<number, string> = { 2: "#d1c3b1", 3: "#b7c9d5", 4: "#d1c3b1", 5: "#bcdab6", 6: "#b7c9d5", 7: "#d9bbbb" };
// Leave room for the portrait and the two rings that anchor the overview.
const radius = (level: number) => 172 + 170 * level + 30 * Math.min(level, 2);
const rad = (d: number) => (d * Math.PI) / 180;
const point = (a: number, r: number) => [Math.sin(rad(a)) * r, -Math.cos(rad(a)) * r];
const arc = (a: number, b: number, r: number, R: number) =>
  "M" + point(a, r) + "A" + [r, r, 0, 0, 1, ...point(b, r)] + "L" + point(b, R) + "A" + [R, R, 0, 0, 0, ...point(a, R)] + "Z";
const label = (s: string | undefined, size: number, y: number, c = "") => (
  <text y={y} fontSize={size} textAnchor="middle" className={c}>
    {s}
  </text>
);

interface Entry {
  id: string;
  level: number;
  color: string;
  subtitle: string;
  name: string;
  tentative: boolean;
  next: Entry[];
  lane?: number;
  family?: string[];
}
export function Chart({ db, fan, depth, only }: { db: Family; fan: boolean; depth: number; only: boolean }) {
  const { people: P, bySlot, slot, supported } = db;
  // Each alternative follows the recorded fathers. A lane is a drawing
  // coordinate only. Neither candidate occupies a numbered ancestor slot.
  function comparison(path: Family["sharhorod"][number], lane: number, level: number, color: string): Entry[] {
    if (!path.length || level >= depth) return [];
    const [head, ...tail] = path;
    return [{ ...head, name: P[head.id].short, lane, level, color, tentative: true, next: comparison(tail, lane, level + 1, color) }];
  }
  function branch(i: number, level: number, color: string): Entry[] {
    const id = bySlot.get(i);
    if (!id || level >= depth || (only && P[id].uncertain)) return [];
    const p = P[id],
      tint = palette[i] || color;
    return [
      {
        id,
        level,
        color: tint,
        name: (only && p.supportedName) || p.short || p.name,
        subtitle: ((!only || !p.supportedName) && p.chartNote) || p.dates,
        tentative: !!(p.uncertain || (!only && p.supportedName)),
        next:
          id === "48" && !only
            ? db.sharhorod.flatMap((path, lane) => comparison(path, lane, level + 1, tint))
            : [...branch(i * 2, level + 1, tint), ...branch(i * 2 + 1, level + 1, tint)],
      },
    ];
  }
  const [root] = branch(1, 0, "#fffef8");
  function shape({ id, tentative, lane }: Entry, children: ReactNode) {
    const p = P[id];
    const title = [
      (only && p.supportedName) || p.name,
      lane !== undefined && p.relation,
      (!only || !p.supportedName) && p.chartNote,
      tentative && "Unconfirmed link",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <g key={id + (lane ?? "")} className={cn("sector", tentative && "uncertain")} role="button" tabIndex={0} data-id={id} aria-label={title}>
        {children}
      </g>
    );
  }
  const expanders: ReactNode[] = [];
  function addExpander(id: string, x: number, y: number) {
    if (!db.groups.get(id)?.some((key) => P[key].anchor)) return;
    expanders.push(
      <g
        key={"expand-" + id}
        className="branch-plus"
        role="button"
        tabIndex={0}
        data-branch={id}
        aria-label={"Explore branch of " + P[id].name}
        transform={`translate(${x} ${y})`}
      >
        <circle r="12" />
        <path d="M-5 0H5M0 -5V5" />
      </g>,
    );
  }
  function familyInset(siblings: string[], transform: string, group: boolean, compact: boolean, twoRows: boolean) {
    if (!siblings.length) return null;
    const columns = group ? siblings.length : Math.max(compact ? 4 : 3, Math.ceil(siblings.length / 2));
    const gap = 156 / columns,
      w = Math.min(gap - 4, 92),
      h = compact ? 17 : 24;
    return (
      <g transform={transform}>
        {siblings.map((key, j) => {
          const sibling = P[key],
            row = Math.floor(j / columns),
            count = Math.min(columns, siblings.length - row * columns);
          const x = ((j % columns) - (count - 1) / 2) * gap,
            y = group ? 14 : compact ? 11 + row * 21 : twoRows ? 21 + row * 29 : 38;
          const full = sibling.short === "Infant" ? sibling.name : sibling.short;
          const parts = full.split(" ");
          const first = parts.shift()!;
          const rest = parts.join(" ");
          const size = Math.min((h - 2) / 2, (w - 4) / (Math.max(first.length, rest.length) * 0.56));
          return (
            <g
              key={key}
              className={cn("fan-sibling", sibling.uncertain && "uncertain")}
              transform={`translate(${x} ${y})`}
              role="button"
              tabIndex={0}
              data-id={key}
              aria-label={sibling.name + " · " + sibling.relation}
            >
              <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={5} />
              {rest ? (
                <text textAnchor="middle" fontSize={size} y={-size * 0.14}>
                  {first}{" "}
                  <tspan x="0" dy={size}>
                    {rest}
                  </tspan>
                </text>
              ) : (
                label(first, Math.min(compact ? 11 : 13, (w - 3) / (first.length * 0.54)), compact ? 3.5 : 4)
              )}
            </g>
          );
        })}
      </g>
    );
  }
  if (!fan) {
    let row = 0;
    const lines: ReactNode[] = [],
      cards: ReactNode[] = [];
    function card(entry: Entry): number {
      const { id, next, level, color, subtitle, name } = entry,
        x = level * 254;
      const ys = next.map(card),
        y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : row++ * 94;
      next.forEach((parent, j) =>
        lines.push(
          <path
            key={parent.id + (parent.lane ?? "")}
            data-parent={parent.id}
            className={cn("branch-link", parent.tentative && "proposed")}
            d={`M${x + 110},${y}h17V${ys[j]}h17`}
          />,
        ),
      );
      addExpander(id, x + 110, y);
      cards.push(
        shape(
          entry,
          <g transform={`translate(${x} ${y})`}>
            <rect x="-110" y="-32" width="220" height="64" rx="12" fill={color} fillOpacity=".9" />
            {label(name, Math.min(entry.family ? 18 : 21, 355 / name.length), entry.family ? -11 : subtitle ? 0 : 6)}
            {subtitle && label(subtitle, 12, entry.family ? 3 : 18, subtitle === P[id].chartNote ? "sub tentative" : "sub")}
          </g>,
        ),
      );
      if (entry.family)
        cards.push(<g key={id + "-family-" + entry.lane}>{familyInset(entry.family, `translate(${x} ${y + 5})`, true, true, false)}</g>);
      return y;
    }
    card(root);
    return (
      <>
        {lines}
        {cards}
        {expanders}
      </>
    );
  }
  function wedge(entry: Entry): ReactNode {
    const { level, color, id, name, subtitle, lane, family } = entry,
      p = P[id];
    // At generation eleven a single slot is only six units wide. A lone parent
    // can use both halves of the child's arc without overlapping another entry.
    const index = slot(id),
      loneParent = lane === undefined && level >= 10 && !bySlot.has(index ^ 1),
      step = lane === undefined ? 210 / 2 ** level : 210 / 64,
      start = loneParent ? index - (index % 2) : index,
      a = lane === undefined ? -105 + (start - 2 ** level) * step : lane * step,
      b = a + (loneParent ? 2 : 1) * step;
    const mid = (a + b) / 2,
      r = radius(level - 1),
      R = radius(level),
      center = (r + R) / 2;
    const [cx, cy] = point(mid, center);
    const [ex, ey] = point(mid, R);
    addExpander(id, ex, ey);
    const showFace = p.img && !(only && p.supportedName);
    const siblings = (family || p.fanFamily || p.fanSiblings || []).filter((s) => !only || supported(s));
    const group = siblings.length > 0 && !!(family || p.fanFamily);
    const compact = level >= 5 && siblings.length > 0,
      twoRows = siblings.length > 3;
    const stacked = showFace && level === 4 && !twoRows;
    const tangent = stacked || (level <= 3 && rad(b - a) * center > 180);
    const angle = tangent ? mid : mid + (mid < 0 ? 90 : -90);
    const face = showFace ? (compact ? 28 : tangent ? 62 : twoRows ? 32 : 40) : 0;
    const width = tangent ? center * rad(b - a) * 0.82 : 150 - (face ? face + 5 : 0);
    const height = tangent ? 130 : 2 * (r + 14) * Math.sin(rad(b - a) / 2);
    const size = Math.min(
      compact ? 15 : 40,
      [0, 37, 31, 25, 21, 19, 18, 17][level] || 16,
      width / ((stacked ? Math.max(...name.split(" ").map((w) => w.length)) : name.length) * 0.53),
      height / (subtitle ? 2.15 : 1.22),
    );
    const small = subtitle ? Math.min(15, size * 0.75, width / (subtitle.length * 0.55)) : 0;
    const split = name.lastIndexOf(" ");
    // Keep short labels readable in the narrow outermost wedges.
    const inline = height < 22 && (subtitle === "Provisional" || subtitle === "Family-confirmed") && name.length <= 6;
    const narrow = inline && height < 14;
    const lines = inline ? (
      <text textAnchor="middle" fontSize={narrow ? 9 : 14} y={narrow ? 3 : 4}>
        {name}
        <tspan fontSize={narrow ? 8 : 12} className="sub tentative">
          {" "}
          · {subtitle}
        </tspan>
      </text>
    ) : group ? (
      label(name, Math.min(16, 264 / name.length), family ? -12 : -9)
    ) : stacked ? (
      <>
        {label(name.slice(0, split), size, -13)}
        {label(name.slice(split + 1), size, 8)}
      </>
    ) : (
      label(name, size, subtitle ? 0 : size * 0.32)
    );
    const caption = group
      ? label(family ? subtitle : p.fanFamilyLabel, family ? 11 : 10, family ? 1 : 2, "sub")
      : !inline && subtitle && label(subtitle, small, stacked ? 24 : small * 1.16, subtitle === p.chartNote ? "sub tentative" : "sub");
    const move = group
      ? "0 0"
      : compact
        ? (face ? face + 5 : 0) / 2 + " -27"
        : twoRows
          ? (face ? face + 5 : 0) / 2 + " -36"
          : siblings.length
            ? "0 -26"
            : face
              ? tangent
                ? "0 31"
                : (face + 5) / 2 + " 0"
              : "0 0";
    const transform = `translate(${cx} ${cy}) rotate(${angle})`;
    return (
      <g key={id}>
        {shape(
          entry,
          <>
            <path d={arc(a, b, r, R)} style={narrow ? { strokeWidth: 1.5 } : undefined} fill={color} fillOpacity={1 - (level - 1) * 0.064} />
            <g transform={transform} className="fan-detail">
              {face > 0 && (
                <>
                  <clipPath id={"face-" + id}>
                    <circle r={face / 2} />
                  </clipPath>
                  <g transform={`translate(${tangent ? 0 : -76 + face / 2} ${compact ? -26 : tangent || twoRows ? -37 : 0}) rotate(${-angle})`}>
                    <image
                      x={-face / 2}
                      y={-face / 2}
                      height={face}
                      width={face}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={"url(#face-" + id + ")"}
                      href={p.img}
                    />
                    <circle r={face / 2} fill="none" stroke="#fffaf3" strokeWidth="2" />
                  </g>
                </>
              )}
              <g transform={"translate(" + move + ")"}>
                {lines}
                {caption}
              </g>
              {siblings.length > 0 &&
                !group &&
                label(p.insetLabel || (siblings.length > 1 ? "Siblings" : "Sibling"), compact ? 10 : 12, compact ? -4 : twoRows ? 1 : 15, "sub")}
            </g>
            {level <= 5 && (
              <g transform={transform} aria-hidden="true" className={level <= 2 ? "fan-anchor" : "fan-name"}>
                {level <= 2 ? (
                  <text textAnchor="middle" y="0.32em">
                    {name.split(" ")[0]}
                  </text>
                ) : (
                  label(name, Math.min(level === 3 ? 26 : 20, (level === 3 ? 400 : 270) / name.length), 6)
                )}
              </g>
            )}
          </>,
        )}
        {familyInset(siblings, transform, group, compact, twoRows)}
        {entry.next.map(wedge)}
      </g>
    );
  }
  const me = P[root.id];
  return (
    <>
      {shape(
        root,
        <>
          <circle r="171" fill="var(--paper)" />
          <g className="fan-home">
            <clipPath id="photo">
              <rect x="-62" y="-74" width="124" height="124" rx="15" />
            </clipPath>
            <image x="-62" y="-74" width="124" height="124" preserveAspectRatio="xMidYMid slice" clipPath="url(#photo)" href={me.img} />
            {label(root.name, Math.min(32, 446 / root.name.length), 90)}
            {label(me.dates, 18, 117, "sub")}
          </g>
        </>,
      )}
      {root.next.map(wedge)}
      {expanders}
    </>
  );
}
