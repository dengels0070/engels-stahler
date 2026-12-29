import { createContext, use } from "react";

import type { Artifact, Family } from "@/lib/archive";
export type PanelKey = `person:${string}` | `place:${string}`;
export type Overlay = "about" | "memoir" | "search" | { items: Artifact[]; index: number } | { url: string };
interface Session {
  db: Family;
  select: (key: PanelKey) => void;
  show: (overlay: Overlay | null) => void;
  open: (r: Artifact, list?: Artifact[]) => void;
  share: () => void;
  explore: (id: string) => void;
}
export const FamilyContext = createContext<Session | null>(null);
export function useFamily() {
  return use(FamilyContext)!;
}
