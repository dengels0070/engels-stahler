import { branches, formats, mediaKeys, views, type Family, type View, type Media } from "./archive";
export interface Route {
  view: View;
  branch: string;
  media: Media;
  index: boolean;
  everything: boolean;
}
export const home: Route = { view: "Tree", branch: branches[0], media: "All artifacts", index: false, everything: false };
const mergedPeople = new Map([
  ["getzel-danzig", "38"],
  ["marek-plunge", "mark-darbenai"],
  ["jakub-provisional", "jakub-plunge-father"],
  ["nokhum-darbenai", "jacobsohn-father"],
  ["khana-darbenai", "keersusky-mother"],
]);
export function parseLink(url: URL, db: Family) {
  const [kind, key] = url.hash.slice(1).split(":"),
    params = url.searchParams;
  // Preserve bookmarks shared before profiles were merged.
  const id = kind === "person" || kind === "fan" || kind === "branches" ? (mergedPeople.get(key) ?? key) : key;
  const view = kind === "record" ? "Artifacts" : kind === "place" ? "Places" : kind === "view" ? views.find((v) => v === id) || "Tree" : "Tree";
  const route: Route = { ...home, view };
  if (view === "Artifacts" || view === "Timeline") {
    route.branch = branches.find((b) => b === params.get("branch")) || branches[0];
    route.media = formats.find((f) => mediaKeys[f] === params.get("media")) || home.media;
    route.index = params.get("mode") === "Index";
    route.everything = params.get("mode") === "Everything";
  }
  const person = Object.hasOwn(db.people, id);
  const panel =
    kind === "person" && person ? (`person:${id}` as const) : kind === "place" && Object.hasOwn(db.places, id) ? (`place:${id}` as const) : undefined;
  const focus = kind === "fan" && person && db.slot(id) ? { id, branch: true } : undefined;
  const index = kind === "record" ? db.records.findIndex((r) => r.id === id) : -1;
  return { route, panel, focus, branchId: kind === "branches" && person ? id : undefined, overlay: index >= 0 ? { items: db.records, index } : null };
}
export function familyURL(build: string, route: Route, selection?: string) {
  const url = new URL(location.href);
  url.search = "?v=" + build;
  url.hash = selection || (route.view === "Tree" ? "" : "view:" + route.view);
  if (!selection && ["Artifacts", "Timeline"].includes(route.view)) {
    if (route.branch !== home.branch) url.searchParams.set("branch", route.branch);
    if (route.view === "Artifacts" && route.media !== home.media) url.searchParams.set("media", mediaKeys[route.media]);
    if (route.view === "Artifacts" ? route.index : route.everything)
      url.searchParams.set("mode", route.view === "Artifacts" ? "Index" : "Everything");
  }
  return url.href;
}

export function chapter(i: number, animate: boolean) {
  const node = document.querySelectorAll<HTMLElement>(".chapter")[i];
  node?.closest("main")?.scrollTo({
    top: i ? node.offsetTop - 100 : 0,
    behavior: animate && matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "instant",
  });
}
