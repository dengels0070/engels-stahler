import { Share, Network, ArrowLeft, ChevronRight, ChartPie, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { isPhoto, type Artifact, type Family } from "@/lib/archive";

import { useFamily, type PanelKey } from "./context";
import { Art, PersonRow, Portrait, Records, Section } from "./rows";
export interface PanelState {
  key: PanelKey;
  tab: string;
  scroll: number;
}
function relatives(db: Family, id: string) {
  const p = db.people[id],
    kin = new Map<string, string>();
  if (+id)
    for (const [j, rel] of [
      [+id * 2, "Father"],
      [+id * 2 + 1, "Mother"],
      [Math.floor(+id / 2), "Child"],
    ] as const) {
      if (!db.people[j]) continue;
      const proposed = rel === "Child" ? p.uncertain : db.people[j].uncertain;
      kin.set(String(j), proposed ? "Proposed " + rel.toLowerCase() : rel);
    }
  for (const [key, rel] of Object.entries(p.kin)) kin.set(key, rel);
  const siblings: [string, string][] = [],
    others: [string, string][] = [];
  for (const pair of kin) (/\b(brother|sister|sibling)$/i.test(pair[1]) ? siblings : others).push(pair);
  return { siblings, others };
}
function Strip({ images }: { images: Artifact[] }) {
  const { open } = useFamily();
  return images.length ? (
    <div className="strip">
      {images.map((r) => (
        <button key={r.id} title={r.title} onClick={() => open(r, images)}>
          <Art r={r} />
        </button>
      ))}
    </div>
  ) : null;
}
function count(items: Artifact[]) {
  return items.length + " total · " + items.filter((r) => r.img).length + " with images";
}
function Place({ id }: { id: string }) {
  const { db } = useFamily(),
    ids = db.related(id),
    records = db.records.filter((r) => r.place === id || r.also?.includes(id));
  const images = records.filter((r) => r.img).toSorted((a, b) => Number(isPhoto(b)) - Number(isPhoto(a)));
  return (
    <>
      <h1 className="my-[18px]">{db.places[id][0]}</h1>
      <p className="meta">
        {ids.length} {ids.length === 1 ? "person" : "people"} · {records.length} records · {images.length} images
      </p>
      <Strip images={images} />
      <p className="bodycopy">{db.places[id][3]}</p>
      <Section title="People" count={ids.length} />
      {ids.map((key) => (
        <PersonRow key={key} id={key} />
      ))}
      <Section title="Related records" count={count(records)} />
      <Records items={records} />
    </>
  );
}
const rows = (entries: [string, string][]) => entries.map(([key, rel]) => <PersonRow key={key} id={key} relation={rel} />);
const fact = (name: string, value: string) => (
  <div>
    <dt>{name}</dt>
    <dd>{value === "Private" ? "Not shared" : value || "Unknown"}</dd>
  </div>
);
function Profile({
  id,
  tab,
  change,
  focus,
}: {
  id: string;
  tab: string;
  change: (tab: string) => void;
  focus: (id: string, branch?: boolean) => void;
}) {
  const { db, open, show, select, explore } = useFamily(),
    p = db.people[id],
    relation = db.relation(id);
  const records = db.records.filter((r) => r.ids.includes(id)),
    events = db.events.filter((e) => e.ids.includes(id));
  const images = records.filter((r) => r.img).toSorted((a, b) => Number(b.id === p.featured) - Number(a.id === p.featured));
  const portrait = db.byId.get(`portrait-${id}`);
  const { siblings, others } = relatives(db, id);
  const sourceLinks = (links: [string, string][]) =>
    links.map(([key, title]) => (
      <button key={key} onClick={() => open(db.byId.get(key)!)}>
        {title} <ChevronRight className="icon" />
      </button>
    ));
  const comparison = p.comparison ? (
    <section className="comparison">
      <h3>Sharhorod tree · provisional</h3>
      <p>{p.proof}</p>
      {p.comparison.map(([key, level, role]) => (
        <button key={key} className={"tier-" + level} onClick={() => select(`person:${key}`)}>
          <b>{db.people[key].name}</b>
          <small>{role}</small>
        </button>
      ))}
    </section>
  ) : id === "48" || id.startsWith("sh-") ? (
    <button className="compare-link" onClick={() => select("person:sh-moysha")}>
      Sharhorod tree · provisional
    </button>
  ) : null;
  const anchor = db.anchor(id);
  const inset = [...(db.people[anchor].fanFamily || []), ...(db.people[anchor].fanSiblings || [])].includes(id);
  const chartId = inset || id.startsWith("sh-") ? id : anchor;
  const preview = siblings.slice(0, 2).map(([key, rel]) => db.people[key].short.split(" ")[0] + (/^(brother|sister|sibling)$/i.test(rel) ? "" : "?"));
  if (siblings.length > 2) preview.push("+" + (siblings.length - 2));
  const list = records.length ? (
    <>
      <Section title="Artifacts" count={count(records)} />
      <Records items={records} />
    </>
  ) : (
    <p className="note">From family recollection. No separate document is attached.</p>
  );
  return (
    <>
      <div className="profile">
        {portrait ? (
          <button
            className="shrink-0 rounded-full"
            aria-label={`View portrait of ${p.name}`}
            onClick={() => open(portrait, [portrait, ...images.filter((r) => r !== portrait)])}
          >
            <Portrait id={id} />
          </button>
        ) : (
          <Portrait id={id} />
        )}
        <div>
          <h1>{p.name}</h1>
          {portrait && portrait.type !== "Portrait" && <small className="block italic">{portrait.type}</small>}
          <small>
            {id === "1" ? "Starting person" : relation}
            {p.uncertain && !/probable|possible|proposed|provisional/i.test(relation) && " · Unconfirmed link"}
          </small>
        </div>
      </div>
      <div className="actions">
        <button onClick={() => focus(chartId)}>
          <ChartPie className="icon" />
          {chartId === id ? "Show in tree" : "Show " + db.people[anchor].short.split(" ")[0] + " in tree"}
        </button>
        <button aria-label="Explore family branch" onClick={() => explore(id)}>
          <Network className="icon" /> Branches
        </button>
      </div>
      <div className="tabs">
        {["Story", "Family", "Artifacts", "Places"].map((t) => (
          <button key={t} aria-pressed={tab === t} className={tab === t ? "active" : ""} onClick={() => change(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Story" && (
        <>
          {comparison}
          {p.birth === "Private" && p.death === "Private" ? (
            <p className="privacy">Birth details are private.</p>
          ) : (
            <dl className="facts">
              {fact("Born", p.birth)}
              {fact("Birthplace", p.birthplace)}
              {!["Living", "Private"].includes(p.death) && fact("Death date", p.death)}
            </dl>
          )}
          {id === "32" && (
            <section className="jacobs-sources">
              <h3>Moses’s older sisters</h3>
              <p>
                In April 1834, the clerk listed two daughters of Nokhum. Feiga was eight and Reuza about four. The family identifies their father as
                Moses’s father. The girls’ mother is unnamed.
              </p>
              {sourceLinks([["nokhum-daughters", "Feiga and Reuza in 1834"]])}
              <h3>Where were Nokhum and his brothers?</h3>
              <p>
                In 1816, Moses’s father Nokhum would have been about ten and his brother Iankel about twelve. The Darbėnai clerk listed 44 men and
                boys. None was aged six through fifteen. The brothers’ names turn up later with ages from 1818.
              </p>
              {sourceLinks([["darbenai-ages", "See all 44 ages"]])}
              <h3>Mark, Moses’s great-grandfather</h3>
              <p>
                The family accepts Mark as the father of Movsha. The 1816 register gives his name through Movsha’s patronymic. We are still looking
                for a record naming Mark’s parents.
              </p>
              {sourceLinks([["mark-family", "Mark and his family"]])}
              <button onClick={() => open(db.byId.get("girsh-fruma")!)}>
                Read the 1816 entry <ChevronRight className="icon" />
              </button>
              {sourceLinks([["judel-three-lists", "Where did Judel go?"]])}
              <button onClick={() => select("person:movsha-darbenai")}>
                Who were Movsha’s parents? <ChevronRight className="icon" />
              </button>
              <h3>Who was in the photograph?</h3>
              <p>
                In 1923 Arnold Levy photographed three men named Jacobs in Dorbyan. The man in the middle was probably Samuel, a Paterson pharmacist.
                His sister Lena married the photographer.
              </p>
              {sourceLinks([
                ["dorbyan-1923", "Three Jacobs men in Dorbyan"],
                ["samuel-druggist", "How we identified Samuel"],
                ["lena-engagement", "Lena’s engagement notice"],
                ["fannie-straight", "Fannie’s six siblings"],
                ["harris-households", "Two fathers named Harris Jacobs"],
                ["saint-john-boys", "Two brothers in Saint John"],
              ])}
              <h3>Was Moses the cousin in Paterson?</h3>
              <p>
                Levy’s aunt chose Paterson because her late husband Isaac had cousins there. One was “Moushe Nokes Jacobs.” Moses lived there when she
                arrived in 1892. We still need a record tying the two names to the same man.
              </p>
              {sourceLinks([
                ["moushe-nokes", "Read Levy’s account"],
                ["nokes-name", "What did “Nokes” mean?"],
                ["jacobs-paterson-1892", "Compare the 1892 directory"],
                ["morris-kassel", "Another Morris Jacobs"],
              ])}
              <details className="more">
                <summary>Weddings and family gatherings</summary>
                {sourceLinks([
                  ["olga-wedding", "Olga’s bridesmaid · 1896"],
                  ["pauline-wedding", "Pauline’s wedding · 1897"],
                  ["pauline-cohen", "Pauline’s two surnames"],
                  ["urdang-guests", "The Urdang guest list · 1909"],
                  ["jacobson-dinner", "The foundation dinner · 1934"],
                ])}
              </details>
              <h3>Why about 1834?</h3>
              <p>April 10, 1817 would make Moses 93 in 1910. The census gives 75. Earlier returns disagree, and his birthday is still unknown.</p>
              {sourceLinks([
                ["familysearch-moses-jacobs-census", "1910 census · age 75"],
                ["widower11", "1911 marriage notice · age 75"],
                ["morris13-pat", "1913 death list · age 80"],
              ])}
              <h3>Who were his parents?</h3>
              <p>
                The family identifies Moses’s parents, Chaim Nochum Jacobsohn and Anna Keersusky, as Nokhum Yakub and Khana of Darbėnai. In the family
                account, Nokhum’s father Movsha was Moses’s paternal grandfather. The 1834 register names two daughters of Nokhum and no son named
                Moses.
              </p>
              <button onClick={() => open(db.byId.get("darbenai-family-account")!)}>
                Read the family account <ChevronRight className="icon" />
              </button>
              <button onClick={() => open(db.byId.get("darbenai-45")!)}>
                Read the 1834 household <ChevronRight className="icon" />
              </button>
              <button onClick={() => focus("32", true)}>
                Show parents in tree <ChartPie className="icon" />
              </button>
              <button onClick={() => open(db.byId.get("jacobson-museum")!)}>
                The Jacobson tree in Saint John <ChevronRight className="icon" />
              </button>
              <button onClick={() => open(db.byId.get("rebecca-index11")!)}>
                The 1911 marriage file <ChevronRight className="icon" />
              </button>
            </section>
          )}
          {id === "mark-darbenai" && (
            <section className="jacobs-sources">
              <h3>Mark’s parents in Plungė</h3>
              <p>
                The family identifies Mark with Marek Jakubowicz. The four children in 1765 could include the three brothers. Neither the 1765 nor the
                1784 list gives their names.
              </p>
              <button onClick={() => select("person:jakub-plunge-father")}>
                Jakub · father · family-confirmed <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:seynia-plunge")}>
                Seynia · mother · family-confirmed <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:icel-leybowicz")}>
                Icel Leybowicz · lodger <ChevronRight className="icon" />
              </button>
              {sourceLinks([
                ["jakub-plunge", "Four children in Plungė"],
                ["plunge-64", "Marek and Icel in 1784"],
                ["yakub-name", "Does Yakub tell us who Mark’s father was?"],
                ["third-name-test", "Could we predict the last name?"],
                ["mark-jakubowicz", "Two men whose names fit in 1765"],
              ])}
              <h3>Was the elder of Kretinga our Mark?</h3>
              <p>
                Zelik’s son Markus was born around 1789. Eight years later, Marek Berelowicz represented Kretinga as an elder. Could the boy have
                carried his grandfather’s name while his grandfather was still alive?
              </p>
              {sourceLinks([
                ["markus-timing", "Was Markus named for his grandfather?"],
                ["grandfather-names", "Compare 223 households in 1784"],
                ["two-natans", "Two Natans in one Darbėnai family"],
                ["mark-and-marek", "Compare the three brothers with the elder"],
                ["marek-funds", "Read the witness’s testimony"],
                ["kretinga-plots", "The 1797 sale in Kretinga"],
                ["mark-family", "See the family diagram"],
                ["kretinga-elder", "Could Berel be generation ten?"],
                ["telsiai-summons", "Why the elders came to Telšiai"],
                ["marek-1798", "Read the 1798 court entry"],
                ["majewski-1794", "The day before the 1794 sale"],
                ["palanga-marek", "Compare the two Mareks"],
                ["dorbiany-elders", "Who spoke for Darbėnai?"],
                ["dorbiany-roll", "Find the town on leaf 190"],
                ["laukzeme-jacobs", "A Jacobs family from Laukžemė"],
                ["darbenai-1825", "Read about the 1825 fire"],
                ["gindas", "An aunt and niece, both eight"],
                ["seven-yakobs", "Seven names in a row"],
                ["markus-debt", "Markus and Mark in 1793"],
              ])}
              <button onClick={() => select("person:movsha-darbenai")}>
                Movsha · family-confirmed son <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:zelik-darbenai")}>
                Zelik Yakub · family-confirmed son <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:faivish-mark")}>
                Faivish Markovich Yakob · family-confirmed son <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:judel-darbenai")}>
                Judel · provisional link <ChevronRight className="icon" />
              </button>
              <h3>Did Judel and Movsha share a father?</h3>
              <p>
                The 1764–65 census calls him Idel Jakubowicz, son of Jakub. The 1784 list calls him Judel Markowicz, son of Mark. His wife Krejna and
                son Wigdor help identify him in both lists, but the clerks disagree about his father.
              </p>
              {sourceLinks([
                ["idel-krena", "Find Krejna and Wigdor in both lists"],
                ["judel-household", "Read household 14"],
                ["judel-three-lists", "Compare the three lists"],
                ["dorbiany-1756", "The 1756 estate inventory"],
                ["dorbiany-1800", "One inventory, two dates"],
              ])}
              <h3>How Mark connects to Nokhum</h3>
              <p>
                In 1834 the clerk listed Movsha son of Mark in household 44. Next came Iankel, Nokhum and Faivush, all sons of a Movsha, in household
                45. The family reads those entries together. The sons’ original 1818 registration could help identify their grandfather.
              </p>
              {sourceLinks([
                ["mark-households", "Compare the two entries"],
                ["movsha-bliuma", "Bliuma and Fruma in 1816"],
                ["dorbiany-map", "Explore the 1781 town map"],
                ["dorbiany-markus", "Find Judel in the map key"],
                ["darbenai-deadline", "Why 1818 mattered"],
                ["darbenai-neighbors", "Compare three towns"],
                ["girsh-fruma", "Read the 1816 household"],
                ["darbenai-ages", "See all 44 ages"],
              ])}
              <button onClick={() => focus("movsha-darbenai", true)}>
                See Mark and Movsha in the tree <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:32")}>
                Return to Moses Jacobs <ChevronRight className="icon" />
              </button>
            </section>
          )}
          {id === "movsha-darbenai" && (
            <section className="jacobs-sources">
              <button onClick={() => select("person:mark-darbenai")}>
                Mark · family-confirmed father <ChevronRight className="icon" />
              </button>
              <h3>Where did Movsha come from?</h3>
              {sourceLinks([
                ["kretinga-elder", "Two towns, two elders"],
                ["laukzeme-jacobs", "The story from Laukžemė"],
                ["darbenai-1825", "The 1825 fire"],
              ])}
              <h3>Movsha’s children</h3>
              {sourceLinks([
                ["gindas", "Two girls named Ginda"],
                ["iudel-children", "Iudel’s four children"],
                ["girsh-sons", "Girsh’s second wife and sons"],
                ["seven-yakobs", "Seven names in a row"],
              ])}
              <h3>Three sons of Mark</h3>
              <p>
                In 1816 the clerk listed Movsha and Zelik as 61. In 1834 he recorded that Faivish had been 59 in 1818. All three men appear in
                Darbėnai with the surname Yakub and the patronymic Markovich.
              </p>
              {sourceLinks([
                ["zelik-yakub", "Compare Movsha and Zelik"],
                ["faivish-58", "Faivish in household 58"],
                ["markus-zelik", "Follow Zelik’s son Markus"],
                ["ziman-71", "Two marriages in the Ziman family?"],
                ["judel-three-lists", "Compare the three lists"],
                ["marko-poll", "The names in 1784"],
              ])}
              <h3>One family, two household numbers?</h3>
              <p>
                In 1816 Girsh and his father Movsha, son of Mark, shared a household. In 1834 we probably see Girsh again in 115 and his father in 44.
                The number 45 alone cannot rule out the three brothers as sons of the same Movsha.
              </p>
              {sourceLinks([
                ["girsh-fruma", "Girsh and Fruma in 1816"],
                ["movsha-bliuma", "Movsha’s wife Bliuma"],
                ["darbenai-ages", "See all 44 ages"],
                ["zelman-five", "A five-year-old in 1816"],
                ["darbenai-1816-count", "Where the 1816 register ends"],
                ["darbenai-two-households", "Compare households 44 and 45"],
                ["darbenai-recount", "Why the count changed"],
                ["sertupe-yakob", "A landowner named Yankel Yakob"],
                ["ayzik-trader", "The fisherman and the trader"],
                ["moushe-nokes", "Two cousins in Paterson"],
              ])}
              <h3>The town’s records</h3>
              <p>
                The 1764–65 census names families in Darbėnai, but we could not identify Movsha son of Mark among them. We have yet to see the
                petition that followed the 1831 fire. It may name families who lost their homes.
              </p>
              {sourceLinks([
                ["darbenai-1764", "The 1764 census reference"],
                ["darbenai-fire", "The fire of 1831"],
                ["darbenai-stones", "The cemetery survey"],
              ])}
            </section>
          )}
          <div className="bodycopy whitespace-pre-line">{p.bio}</div>
          {id === "isaac-provisional" && (
            <section className="jacobs-sources">
              <h3>Follow the evidence</h3>
              {sourceLinks([
                ["plunge-1721", "Read the 1721 inventory entry"],
                ["jakub-plunge", "Compare Marek’s household in 1765"],
                ["jankiel-izakowicz", "Could the homeowner be Jankiel?"],
              ])}
              <h3>Three families to compare</h3>
              <button onClick={() => select("person:jokubas-1721")}>
                Jokūbas on Church Street <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:jankiel-1765")}>
                Jankiel in Plungė <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:nota-jakubowicz")}>
                Nota and his father Jakub Izak <ChevronRight className="icon" />
              </button>
              <p>Jankiel Izakowicz was living with his wife in 1765, when Seynia was already widowed. His name also means Jakub, son of Isaac.</p>
              <button onClick={() => select("person:jakub-plunge-father")}>
                Jakub · son · family-confirmed <ChevronRight className="icon" />
              </button>
            </section>
          )}
          {id === "jakub-plunge-father" && (
            <section className="jacobs-sources">
              <h3>Isaac, Jakub’s father</h3>
              <p>
                The family confirms Isaac as Jakub’s father. A 1721 inventory names a homeowner whose name also means Jakub, son of Isaac. His
                identity remains uncertain.
              </p>
              <button onClick={() => select("person:isaac-provisional")}>
                Isaac · father · family-confirmed <ChevronRight className="icon" />
              </button>
              <h3>Mark’s household</h3>
              <button onClick={() => select("person:mark-darbenai")}>
                Mark · son · family-confirmed <ChevronRight className="icon" />
              </button>
              <button onClick={() => select("person:seynia-plunge")}>
                Seynia · wife · family-confirmed <ChevronRight className="icon" />
              </button>
              <h3>Compare the records</h3>
              <button onClick={() => select("person:pesia-wulf")}>
                Pesia and Markus in Darbėnai <ChevronRight className="icon" />
              </button>
              {sourceLinks([
                ["jakub-plunge", "Read the 1765 entry in Plungė"],
                ["mark-jakubowicz", "Compare the two candidates"],
                ["plunge-widow", "Which Mark left a widow in Plungė?"],
                ["yakub-name", "How the Yakub name passed down"],
              ])}
            </section>
          )}
          {["jakub-izak", "nota-jakubowicz", "pesse-nota", "wulp-nota"].includes(id) && (
            <section className="jacobs-sources">{sourceLinks([["nota-household", "See Nota’s family in Darbėnai"]])}</section>
          )}
          {["seynia-plunge", "icel-leybowicz"].includes(id) && (
            <section className="jacobs-sources">
              <h3>The Plungė household</h3>
              <button onClick={() => select("person:mark-darbenai")}>
                Marek Jakubowicz · head of household <ChevronRight className="icon" />
              </button>
              {sourceLinks([
                ["jakub-plunge", "Read the 1765 entry in Plungė"],
                ["plunge-64", "Marek and Icel in 1784"],
              ])}
            </section>
          )}
          {["pesia-wulf", "markus-pesia"].includes(id) && (
            <section className="jacobs-sources">{sourceLinks([["pesse-pesia", "See Pesse in the Darbėnai census"]])}</section>
          )}
          {["girsh-darbenai", "ginda-movsha-darbenai", "ginda-girsh-darbenai", "ester-girsh-darbenai"].includes(id) && (
            <section className="jacobs-sources">
              {sourceLinks([
                ["gindas", "See the two Gindas"],
                ["girsh-sons", "Girsh’s household in 1834"],
              ])}
            </section>
          )}
          {["jacobsohn-father", "feiga-nokhum-darbenai", "reuza-darbenai"].includes(id) && (
            <section className="jacobs-sources">{sourceLinks([["nokhum-daughters", "Feiga and Reuza in 1834"]])}</section>
          )}
          {["iudel-darbenai", "iosel-darbenai"].includes(id) && (
            <section className="jacobs-sources">
              {sourceLinks([
                ["iudel-children", "Read household 44"],
                ["seven-yakobs", "Seven names in a row"],
              ])}
            </section>
          )}
          {["judel-darbenai", "zelik-darbenai", "krejna-darbenai", "wigdor-darbenai", "rywka-darbenai", "sholom-levi", "rokha-darbenai"].includes(
            id,
          ) && (
            <section className="jacobs-sources">
              {id === "judel-darbenai" && (
                <>
                  <button onClick={() => select("person:krejna-darbenai")}>
                    Krejna · wife <ChevronRight className="icon" />
                  </button>
                  <button onClick={() => select("person:wigdor-darbenai")}>
                    Wigdor · son <ChevronRight className="icon" />
                  </button>
                </>
              )}
              {id === "zelik-darbenai" &&
                sourceLinks([
                  ["zelik-yakub", "Compare Movsha and Zelik"],
                  ["zelik-41", "Sroel and Efraim in household 41"],
                  ["iosel-57", "Iosel · family-confirmed son in household 57"],
                  ["iankel-47", "Iankel · possible son in household 47"],
                ])}
              {sourceLinks([
                id === "zelik-darbenai" || id === "sholom-levi" || id === "rokha-darbenai"
                  ? ["sholom-household", "Sholom in household 13"]
                  : ["judel-household", "Read household 14"],
                ["mark-family", "See the family diagram"],
              ])}
              <button onClick={() => select("person:mark-darbenai")}>
                Return to Mark <ChevronRight className="icon" />
              </button>
            </section>
          )}
          <details className="sources">
            <summary>How we know</summary>
            {p.dateNote && <p>{p.dateNote}</p>}
            <p>{p.proof}</p>
          </details>
          {id === "5" && (
            <div className="actions">
              <button onClick={() => show("memoir")}>Read Rosalind’s family manuscripts</button>
            </div>
          )}
          {siblings.length > 0 && (
            <button className="sibling-link" onClick={() => change("Family")}>
              <b>{siblings.length === 1 ? "Sibling" : "Siblings"}</b>
              <span>{preview.join(" · ")}</span>
              <ChevronRight className="icon" />
            </button>
          )}
          {images.length > 0 && (
            <>
              <div className="rail-title">
                <Section title="Artifacts" />
                <button onClick={() => change("Artifacts")}>
                  {images.length} {images.length === 1 ? "image" : "images"}
                  <ChevronRight className="icon" />
                </button>
              </div>
              <Strip images={images} />
            </>
          )}
          {events.length > 0 && (
            <>
              <Section title="Life events" />
              {events.map((e, i) => (
                <button key={i} className="row story" onClick={() => open(db.byId.get(e.ref)!)}>
                  <span>
                    <small>{e.year}</small>
                    <b>{e.title}</b>
                    {e.text}
                  </span>
                </button>
              ))}
            </>
          )}
          {images.length === 0 && list}
        </>
      )}
      {tab === "Family" && (
        <>
          {siblings.length > 0 && (
            <>
              <Section title="Siblings" count={siblings.length} />
              {rows(siblings)}
              {others.length > 0 && <Section title="Other family" />}
            </>
          )}
          {rows(others)}
          {comparison}
          {!siblings.length && !others.length && <p>No connected relatives.</p>}
        </>
      )}
      {tab === "Artifacts" && list}
      {tab === "Places" &&
        (p.places.length ? (
          p.places.map((key) => (
            <button key={key} className="row" onClick={() => select(`place:${key}`)}>
              {db.places[key][0]}
              <ChevronRight className="icon" />
            </button>
          ))
        ) : (
          <p className="note">No confirmed place recorded.</p>
        ))}
    </>
  );
}
export function Panel({
  stack,
  update,
  focus,
}: {
  stack: PanelState[];
  update: (stack: PanelState[]) => void;
  focus: (id: string, branch?: boolean) => void;
}) {
  const { db, share } = useFamily();
  const current = stack.at(-1)!,
    ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current!,
      trigger = document.activeElement;
    panel.focus({ preventScroll: true });
    return () => {
      if (panel.contains(document.activeElement) && (trigger instanceof HTMLElement || trigger instanceof SVGElement))
        trigger.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    const panel = ref.current!;
    panel.scrollTop = current.scroll;
    const heading = panel.querySelector("h1")!;
    const toolbar = panel.querySelector(".closer")!;
    function syncTitle() {
      panel.toggleAttribute("data-scrolled", heading.getBoundingClientRect().bottom <= toolbar.getBoundingClientRect().bottom);
    }
    syncTitle();
    panel.addEventListener("scroll", syncTitle);
    return () => panel.removeEventListener("scroll", syncTitle);
  }, [current]);
  const [type, id] = current.key.split(":");
  const title = type === "place" ? db.places[id][0] : db.people[id].name;
  return (
    <aside id="panel" aria-label={title} tabIndex={-1} ref={ref}>
      <div className="closer">
        {stack.length > 1 ? (
          <button onClick={() => update(stack.slice(0, -1))}>
            <ArrowLeft className="icon" /> Back
          </button>
        ) : (
          <small>{type === "place" ? "Places" : ""}</small>
        )}
        <span className="panel-title" aria-hidden="true">
          {title}
        </span>
        <button className="round" aria-label={type === "place" ? "Share place" : "Share profile"} title="Share" onClick={share}>
          <Share className="icon" />
        </button>
        <button className="round" aria-label="Close" onClick={() => update([])}>
          <X className="icon" />
        </button>
      </div>
      <div className="pad" key={current.key}>
        {type === "place" ? (
          <Place id={id} />
        ) : (
          <Profile id={id} tab={current.tab} change={(tab) => update([...stack.slice(0, -1), { ...current, tab, scroll: 0 }])} focus={focus} />
        )}
      </div>
    </aside>
  );
}
