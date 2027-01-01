export interface Person {
  name: string;
  short: string;
  dates: string;
  birth: string;
  birthplace: string;
  death: string;
  bio: string;
  proof: string;
  img?: string;
  alias?: string;
  dateNote?: string;
  relation?: string;
  anchor?: string;
  comparison?: [string, number, string][];
  slot?: number;
  uncertain?: boolean;
  kin: Record<string, string>;
  places: string[];
  featured?: string;
  chartNote?: string;
  supportedName?: string;
  fanFamily?: string[];
  fanSiblings?: string[];
  insetLabel?: string;
  fanFamilyLabel?: string;
}
export interface Artifact {
  id: string;
  ids: string[];
  place?: string;
  also?: string[];
  title: string;
  year: string;
  type: string;
  source: string;
  text: string;
  quote?: string;
  note?: string;
  label?: string;
  url?: string;
  memoir?: boolean;
  img?: string;
  thumb?: string;
  imageCaption?: string;
  imageUrl?: string;
  imageKind?: string;
  references?: [string, string][];
}
export interface Archive {
  sharhorod: { id: string; name?: string; subtitle: string; family?: string[] }[][];
  people: Record<string, Person>;
  records: Artifact[];
  places: Record<string, [string, number, number, string]>;
  events: { ids: string[]; ref: string; title: string; year: string; text: string; story?: boolean }[];
  eras: [number, string, string][];
  essay: string;
}
export const views = ["Tree", "Artifacts", "Timeline", "Places", "Summary"] as const;
export type View = (typeof views)[number];
export const branches = ["All branches", "Engels", "Stahler"];
export const mediaKeys = {
  "All artifacts": "all",
  Portraits: "portraits",
  Photographs: "photographs",
  "With images": "images",
  "Photos & scans": "scans",
  Excerpts: "excerpts",
  Related: "related",
  "Text only": "text",
};
export type Media = keyof typeof mediaKeys;
export const formats = Object.keys(mediaKeys) as Media[];
export const isPhoto = (r: Artifact) => !!r.img && /photo|portrait/i.test(r.type) && !/grave|memorial/i.test(r.type);
export function matches(r: Artifact, m: Media) {
  switch (m) {
    case "All artifacts":
      return true;
    case "With images":
      return !!r.img;
    case "Portraits":
      return r.id.startsWith("portrait-");
    case "Photographs":
      return isPhoto(r);
    case "Text only":
      return !r.img;
    default:
      return (
        !!r.img &&
        (r.imageKind || "Photo or scan") === { "Photos & scans": "Photo or scan", Excerpts: "Source excerpt", Related: "Related record" }[m]
      );
  }
}
export function indexArchive(db: Archive) {
  const { people, places, records } = db;
  const ids = Object.keys(people);
  const byId = new Map(records.map((r) => [r.id, r]));
  const slot = (id: string) => people[id]?.slot || Number(id);
  const bySlot = new Map(ids.filter(slot).map((id) => [slot(id), id]));
  // Follow the archive's grouping, including side branches and comparisons.
  // A group can contain parents, siblings, spouses and children.
  const groups = new Map<string, string[]>(),
    via = new Map<string, string>();
  for (const id of ids) {
    const from = people[id].anchor || bySlot.get(Math.floor(slot(id) / 2));
    if (!from) continue;
    via.set(id, from);
    const group = groups.get(from) ?? [];
    group.push(id);
    groups.set(from, group);
  }
  function supported(id: string): boolean {
    while (people[id]) {
      if (people[id].uncertain) return false;
      id = via.get(id) ?? "";
    }
    return true;
  }
  function anchor(id: string) {
    while (people[id].anchor) id = people[id].anchor!;
    return id;
  }
  const levels = (only: boolean) => 1 + Math.floor(Math.log2(Math.max(...ids.filter((i) => slot(i) && (!only || supported(i))).map(slot))));
  const visible = (r: { ids: string[] }, branch: string) =>
    branch === branches[0] || r.ids.some((i) => i === "1" || (slot(anchor(i)).toString(2)[1] === "0" ? "Engels" : "Stahler") === branch);
  const related = (id: string) => ids.filter((i) => people[i].places.includes(id));
  const pins = Object.entries(places)
    .map(([id, [name, lat, lon]]) => ({ id, name, lat, lon, count: related(id).length }))
    .filter((p) => p.count);
  function relation(id: string) {
    const p = people[id];
    if (p.relation) return p.relation;
    if (!Number(id)) return "Relative";
    const level = Math.floor(Math.log2(Number(id)));
    return "Great-" + "great-".repeat(Math.max(0, level - 3)) + "grand" + (Number(id) % 2 ? "mother" : "father");
  }
  return { ...db, ids, byId, groups, via, slot, bySlot, supported, anchor, levels, visible, related, pins, relation };
}
export type Family = ReturnType<typeof indexArchive>;

export function meta(r: Artifact, detail = r.type) {
  return [r.year, r.img && r.imageKind !== "Photo or scan" && r.imageKind, detail].filter(Boolean).join(" · ");
}
