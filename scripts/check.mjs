import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

import { chromium } from "playwright-core";

const base = process.argv[2] || "https://family.test/engels-stahler/";
const data = JSON.parse(await readFile("archive.json", "utf8"));
// Social crawlers only see the initial HTML. Keep the preview ahead of the large archive.
const site = "https://dengels0070.github.io/engels-stahler/";
const { build } = JSON.parse(await readFile("out/version.json", "utf8"));
const head = (await readFile("out/index.html", "utf8")).split('<script id="archive"', 1)[0];
assert(head.includes(`rel="canonical" href="${site}"`));
assert(head.includes('name="twitter:card" content="summary_large_image"'));
for (const tag of ['property="og:image"', 'name="twitter:image"']) {
  assert(head.includes(`${tag} content="${site}family-tree.png?v=${build}"`));
}
const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];
try {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width < 500 ? 844 : 900 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(process.argv[2] || process.env.CI ? 30000 : 7000);
    if (!process.argv[2])
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        const path = resolve("out", decodeURIComponent(url.pathname.slice("/engels-stahler/".length)) || "index.html");
        if (!url.href.startsWith(base) || !path.startsWith(resolve("out") + sep)) return route.abort();
        await route.fulfill({ path }).catch(() => route.fulfill({ status: 404, body: "missing" }));
      });
    page.on("pageerror", (e) => {
      problems.push(e.message);
      console.error(e.message.slice(0, 220));
    });
    page.on("response", (r) => {
      if (r.status() >= 400) problems.push(r.status() + " " + r.url());
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") problems.push(msg.text().slice(0, 180));
    });
    const loc = (selector) => page.locator(selector);
    const click = (selector) => loc(selector).first().click();
    const button = (name, selector = "body") =>
      loc(selector)
        .getByRole("button", { name, exact: true })
        .or(loc(selector).getByRole("menuitem", { name, exact: true }))
        .first()
        .click();
    const count = async (selector) => loc(selector).count();
    const goto = async (hash = "") => page.goto(base + "?check=" + Date.now() + hash, { waitUntil: "domcontentloaded" });
    if (width === 1366) {
      const preview = await page.goto(base + "family-tree.png?v=" + build);
      assert.equal(preview?.headers()["content-type"], "image/png");
      assert.deepEqual(
        await loc("img").evaluate(async (img) => {
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        }),
        [1200, 630],
      );
    }
    await goto();
    await loc(".sector").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const archive = await loc("#archive").textContent();
    assert.deepEqual(JSON.parse(archive), data);
    assert.equal(await count("#archive"), 1);
    assert.equal(await loc('meta[name="engels-build"]').getAttribute("content"), JSON.parse(await readFile("public/version.json", "utf8")).build);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("header")).position), "absolute");
    assert(!/Research leads|research-leads|privatePortrait|data:image|file:\/\/|\/Users\//.test(archive));
    const ids = await loc('.sector:not([data-id^="sh-"])').evaluateAll((els) => els.map((el) => el.dataset.id));
    const expected = Object.keys(data.people).filter((id) => Number(id) || data.people[id].slot);
    assert.deepEqual(ids.toSorted(), expected.toSorted());
    const visibleNames = () => loc("#root text:visible").allTextContents();
    const fanLabels = await visibleNames();
    assert.deepEqual(fanLabels.toSorted(), [data.people[1].short, ...[2, 3, 4, 5, 6, 7].map((id) => data.people[id].short.split(" ")[0])].toSorted());
    assert.equal(await count("#root image:visible"), 1);
    assert.equal(await count(".branch-plus:visible"), 0);
    console.log({
      width,
      people: Object.keys(data.people).length,
      artifacts: data.records.length,
      sectors: ids.length,
      portraits: await count(".sector image"),
      labels: fanLabels,
    });
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/engels-next-" + width + ".png" });
    const transform = () => loc("#root").getAttribute("transform");
    const fit = await transform();
    for (let i = 0; i < 12 && !(await loc(".fan-name").first().isVisible()); i++) await page.keyboard.press("+");
    assert((await visibleNames()).includes(data.people[8].short));
    assert.equal(await count("#root [data-id]:not(.sector)"), 0);
    for (let i = 0; i < 4 && !(await loc(".branch-plus").first().isVisible()); i++) await page.keyboard.press("+");
    assert((await visibleNames()).includes(data.people[4].dates));
    assert(await loc(".branch-plus").first().isVisible());
    const photos = loc(".fan-detail image:visible");
    assert.equal(await photos.count(), expected.filter((id) => id !== "1" && data.people[id].img).length);
    // Compare in the rotated tile's coordinates. Screen-aligned rectangles
    // would flag diagonal names even when they clear the circular portrait.
    const overlaps = await photos.evaluateAll((images) =>
      images.flatMap((image) => {
        const tile = image.closest(".fan-detail");
        const center = new DOMPoint().matrixTransform(tile.getCTM().inverse().multiply(image.getCTM()));
        const bottom = center.y + image.height.baseVal.value / 2;
        return [...tile.querySelectorAll("text")]
          .filter((text) => {
            const top = new DOMPoint(0, text.getBBox().y).matrixTransform(tile.getCTM().inverse().multiply(text.getCTM()));
            return top.y < bottom + 4;
          })
          .map((text) => text.textContent);
      }),
    );
    assert.deepEqual(overlaps, [], "Portraits need clear space above their labels");
    await button("Fit tree");
    assert.deepEqual(await visibleNames(), fanLabels);
    assert.equal(await transform(), fit);
    await button("Family Tree");
    await page.keyboard.press("Escape");
    assert(await loc('[data-action="home"]').evaluate((button) => button === document.activeElement));
    await button("Family Tree");
    await button("Explore branches");
    const branchRow = (id) => loc(`#branches [data-person="${id}"]`);
    await button("Expand all", "#branches");
    const all = await loc("#branches [data-person]").evaluateAll((rows) =>
      rows.map((row) => [row.dataset.person, row.querySelector("b").textContent]),
    );
    assert.equal(all.length, Object.keys(data.people).length);
    assert.deepEqual(Object.fromEntries(all), Object.fromEntries(Object.entries(data.people).map(([id, p]) => [id, p.name])));
    assert(await loc(".branch-list").evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert.match(await branchRow("isaac-provisional").innerText(), /Father · family-confirmed/);
    assert.match(await branchRow("jakub-plunge-father").innerText(), /Father · family-confirmed/);
    assert.match(await branchRow("jakub-markus").innerText(), /kinship unknown/);
    assert.match(await branchRow("izak-kretinga").innerText(), /kinship unknown/);
    for (const id of ["marek-elder", "jankiel-dawidowicz", "hirsz-dawidowicz", "jankiel-1765", "jakub-izak", "icel-leybowicz", "pesia-wulf"]) {
      assert.match(await branchRow(id).innerText(), /kinship unknown/);
      assert.equal(data.people["mark-darbenai"].kin[id], undefined);
    }
    assert.match(await branchRow("jokubas-1721").innerText(), /provisional/i);
    assert.equal(data.people["jokubas-1721"].kin["jakub-plunge-father"], "Same man · provisional");
    assert.deepEqual(data.people["marek-elder"].kin, {});
    assert.equal(data.people["markus-darbenai"].death, "1860");
    assert.match(data.people["markus-darbenai"].bio, /Mordechai/);
    for (const id of ["boy-girsh58", "older-berel"]) {
      assert.match(await branchRow(id).innerText(), /name tentative/);
    }
    assert.equal(data.people["vigder-berel"].birth, "c. 1842");
    assert.equal(data.people["vigder-berel"].uncertain, true);
    assert.deepEqual(Object.keys(data.people["vigder-berel"].kin), [
      "berel-faivish",
      "malka-turk",
      "sarah-jacobs-smith",
      "barney-jacobs",
      "nathan-h-jacobs",
      "norman-jacobs",
      "rachel-jacobs-israel",
    ]);
    assert.equal(data.people["gitel-abram"].death, "1814");
    assert.match(data.people["wife-berel58"].name, /possibly Sona/);
    assert.equal(data.people["jakub-markus"].kin["judel-darbenai"], undefined);
    assert.equal(data.people["mark-darbenai"].kin["izak-kretinga"], undefined);
    assert.equal(data.people["markus-kretinga"].kin["movsha-darbenai"], undefined);
    assert.equal(data.people["mowsza-jankiel"].kin["zelik-darbenai"], undefined);
    assert.equal(data.people["rokha-darbenai"].kin["ginda-sholom"], undefined);
    await button("Collapse all", "#branches");
    assert.equal(await count("#branches [data-person]"), 3);
    await button("Expand Emil Engels", "#branches");
    assert.equal(await branchRow("4").count(), 1);
    await button("Collapse Emil Engels", "#branches");
    assert.equal(await branchRow("4").count(), 0);
    await loc(".branch-search input").fill("Movsha Yakub");
    await loc(".branch-list > .branch-name").filter({ hasText: "Movsha Yakub of Darbėnai" }).click();
    await branchRow("movsha-darbenai").locator("[aria-current]").waitFor();
    await button("Expand Iosel Yakob", "#branches");
    for (const id of ["david-yakob-1877", "movsha-yakob-1877", "yankel-yakob-1877"]) {
      assert.match(await branchRow(id).innerText(), /Son · family-accepted, unproven/);
      assert.equal(data.people[id].kin["iosel-darbenai"], "Father · family-accepted, unproven");
    }
    assert.equal(data.people["louis-jacobson-halifax"].kin["david-yakob-1877"], undefined);
    assert.equal(data.people["david-yakob-1877"].kin["louis-jacobson-halifax"], undefined);
    const hirsh = branchRow("hirsh-jacob");
    assert.match(await hirsh.innerText(), /Possible son · provisional/);
    assert.equal(await hirsh.evaluate((row) => getComputedStyle(row, "::before").borderTopStyle), "dotted");
    await button("Expand Hirsh Jacob", "#branches");
    assert.match(await branchRow("chana-eta-jacob").innerText(), /Chana Eta Zucker\s+Wife/);
    for (const id of ["chia-bloom", "esther-jacobson", "lena-jacobson-cohen", "joseph-jacobson-mi"]) {
      const child = data.people[id];
      assert.equal(child.anchor, "hirsh-jacob");
      const accepted = id === "chia-bloom" || id === "lena-jacobson-cohen";
      assert.equal(child.kin["hirsh-jacob"], accepted ? "Father" : "Probable father");
      assert.equal(child.kin["chana-eta-jacob"], accepted ? "Mother" : "Probable mother");
      assert.match(await branchRow(id).innerText(), accepted ? /Daughter/ : /Probable (daughter|son)/);
    }
    await button("Collapse Iosel Yakob", "#branches");
    assert.equal(await hirsh.count(), 0);
    await button("Expand Mark", "#branches");
    assert.match(await branchRow("zelik-darbenai").innerText(), /Son · family-confirmed/);
    await button("Expand Zelik Yakub", "#branches");
    assert.match(await branchRow("rokha-darbenai").innerText(), /Daughter · family-confirmed/);
    await branchRow("rokha-darbenai").locator(".branch-name").click();
    assert.equal(await loc("#panel h1").innerText(), "Rokha");
    assert.match(await loc("#panel .bodycopy").innerText(), /spelling of her name is uncertain/);
    await button("Sholom in household 13", "#panel");
    assert.match(await loc(".viewer").innerText(), /Rokha/);
    await button("Close", ".viewer");
    await button("Close", "#panel");
    assert.match(await branchRow("sholom-levi").innerText(), /Son-in-law · family-confirmed/);
    await branchRow("sholom-levi").locator(".branch-name").click();
    await button("Sholom in household 13", "#panel");
    assert.equal(await loc(".viewer h2").innerText(), "Sholom Levi in Zelik’s household");
    await button("Close", ".viewer");
    await button("Close", "#panel");
    await branchRow("markus-darbenai").locator(".branch-name").click();
    assert.equal(await loc("#panel h1").innerText(), "Markus Zelikovich Yakub");
    await button("Close", "#panel");
    await branchRow("markus-darbenai").waitFor();
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/branches-" + width + ".png" });
    await button("Close branches");
    assert.equal(await transform(), fit);
    console.log(width, "All", all.length, "branch profiles verified");
    await goto("#branches:movsha-darbenai");
    await branchRow("girsh-darbenai").waitFor();
    for (const [key, name] of [
      ["girsh", "Girsh Yakub"],
      ["iudel", "Iudel Yankel Yakob"],
      ["iosel", "Iosel Yakob"],
      ["mark", "Mark"],
    ]) {
      assert.equal(
        await branchRow(key + "-darbenai")
          .locator("b")
          .innerText(),
        name,
      );
    }
    await branchRow("girsh-darbenai").locator(".branch-name").click();
    await button("Explore family branch", "#panel");
    await branchRow("fruma-darbenai").waitFor();
    await page.keyboard.press("Escape");
    await loc("#branches").waitFor({ state: "detached" });
    assert.equal(await count(".recent-story"), 0);
    assert.doesNotMatch(await loc("#stage").innerText(), /New · November 1797|Two towns, two elders/i);
    const mark = loc('.sector:not(.uncertain)[data-id="mark-darbenai"]');
    assert.deepEqual(await mark.locator("text").allTextContents(), ["Mark · Family-confirmed"]);
    const solid = async (node) => {
      const dash = await node.evaluate((el) => getComputedStyle(el).strokeDasharray);
      assert.equal(dash, "none");
      console.log(width, "Mark solid link", dash);
    };
    await solid(mark.locator("path"));
    const jakub = loc('.sector:not(.uncertain)[data-id="jakub-plunge-father"]');
    const seynia = loc('.sector:not(.uncertain)[data-id="seynia-plunge"]');
    for (const [node, name] of [
      [jakub, "Jakub"],
      [seynia, "Seynia"],
    ]) {
      assert.deepEqual(await node.locator("text").allTextContents(), [name + " · Family-confirmed"]);
      await solid(node.locator("path"));
    }
    await goto("#person:marek-plunge");
    await loc("#panel h1")
      .filter({ hasText: /^Mark$/ })
      .waitFor();
    await button("Seynia · mother · family-confirmed", "#panel");
    assert.match(await loc("#panel .profile small").innerText(), /Mother of Mark · family-confirmed · generation 10/);
    await goto("#person:jakub-provisional");
    assert.match(await loc("#panel .profile small").innerText(), /Father of Mark · family-confirmed · generation 10/);
    assert.deepEqual(data.people["jakub-plunge-father"].kin, {
      "mark-darbenai": "Son · family-confirmed",
      "seynia-plunge": "Wife · family-confirmed",
      "isaac-provisional": "Father · family-confirmed",
      "jokubas-1721": "Same man · provisional",
    });
    const isaac = loc('.sector:not(.uncertain)[data-id="isaac-provisional"]');
    assert.deepEqual(await isaac.locator("text").allTextContents(), ["Isaac · Family-confirmed"]);
    assert.equal(await isaac.locator("path").evaluate((el) => getComputedStyle(el).strokeDasharray), "none");
    await button("Isaac · father · family-confirmed", "#panel");
    assert.match(await loc("#panel .profile small").innerText(), /Father of Jakub · family-confirmed · generation 11/);
    await button("Read the 1721 inventory entry", "#panel");
    assert.match(await loc(".viewer").innerText(), /Jokūbas Isakavičius/);
    await button("Close", ".viewer");
    await button("Could the homeowner be Jankiel?", "#panel");
    assert.match(await loc(".viewer").innerText(), /Jankiel Izakowicz z Żoną/);
    await loc('.viewer img[src*="record-jankiel-izakowicz"]')
      .first()
      .evaluate((img) => img.decode());
    await button("Close", ".viewer");
    await button("Nota and his father Jakub Izak", "#panel");
    await button("See Nota’s family in Darbėnai", "#panel");
    await loc('.viewer img[src*="record-nota-household"]')
      .first()
      .evaluate((img) => img.decode());
    assert.match(await loc(".viewer").innerText(), /Nosin son of Jakub/);
    await goto("#person:isaac-provisional");
    await button("Jakub · son · family-confirmed", "#panel");
    assert.deepEqual(data.people["icel-leybowicz"].kin, {});
    await button("Mark · son · family-confirmed", "#panel");
    await button("Icel Leybowicz · lodger", "#panel");
    await button("Marek and Icel in 1784", "#panel");
    assert.match(await loc(".viewer").innerText(), /two unnamed sons/);
    await button("Close", ".viewer");
    await goto("#person:jakub-plunge-father");
    await button("Pesia and Markus in Darbėnai", "#panel");
    await button("See Pesse in the Darbėnai census", "#panel");
    await loc('.viewer img[src*="record-pesse-pesia"]')
      .first()
      .evaluate((img) => img.decode());
    await button("Close", ".viewer");
    await goto("#person:jakub-plunge-father");
    await button("Read the 1765 entry in Plungė", "#panel");
    await loc('.viewer img[src*="record-jakub-plunge"]')
      .first()
      .evaluate((img) => img.decode());
    await button("Close", ".viewer");
    await button("Which Mark left a widow in Plungė?", "#panel");
    assert.match(await loc(".viewer").innerText(), /son of Moses/);
    await button("Close", ".viewer");
    await button("Mark · son · family-confirmed", "#panel");
    await button("Jakub · father · family-confirmed", "#panel");
    assert.equal(await loc("#panel h1").innerText(), "Jakub");
    await goto("#record:kretinga-elder");
    assert.equal(await loc(".viewer h2").innerText(), "Two towns, two elders");
    await loc('.viewer img[src*="record-kretinga-elder"]')
      .first()
      .evaluate((img) => img.decode());
    if (width < 841) {
      const figure = await loc(".viewer .canvas img").first().boundingBox();
      const zoom = await loc(".viewer .vzoom").boundingBox();
      for (const side of ["left", "right"]) {
        const arrow = await loc(".viewer .side." + side).boundingBox();
        assert(arrow.y >= figure.y + figure.height && arrow.x + arrow.width <= zoom.x);
      }
    }
    console.log(width, "Court record opens directly without the tree callout");
    await page.screenshot({ path: "/tmp/engels-kretinga-elder-" + width + ".png" });
    await button("Close", ".viewer");
    await goto("#person:mark-darbenai");
    assert.equal(await loc("#panel h1").innerText(), "Mark");
    assert.match(await loc("#panel .profile small").textContent(), /Father of Movsha · family-confirmed/);
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/engels-mark-" + width + ".png" });
    await button("Compare the two entries", "#panel");
    assert.equal(await loc(".viewer h2").innerText(), "Were there two Movshas?");
    await button("Close", ".viewer");
    for (const [caption, id] of [
      ["Four children in Plungė", "jakub-plunge"],
      ["Does Yakub tell us who Mark’s father was?", "yakub-name"],
      ["Compare 223 households in 1784", "grandfather-names"],
      ["Could we predict the last name?", "third-name-test"],
      ["Two men whose names fit in 1765", "mark-jakubowicz"],
      ["Two Natans in one Darbėnai family", "two-natans"],
      ["Was Markus named for his grandfather?", "markus-timing"],
      ["Compare the three brothers with the elder", "mark-and-marek"],
      ["Read the witness’s testimony", "marek-funds"],
      ["Could Berel be generation ten?", "kretinga-elder"],
      ["Why the elders came to Telšiai", "telsiai-summons"],
      ["Read the 1798 court entry", "marek-1798"],
      ["The day before the 1794 sale", "majewski-1794"],
      ["Find Krejna and Wigdor in both lists", "idel-krena"],
      ["Compare the two Mareks", "palanga-marek"],
      ["Who spoke for Darbėnai?", "dorbiany-elders"],
      ["Find the town on leaf 190", "dorbiany-roll"],
      ["A Jacobs family from Laukžemė", "laukzeme-jacobs"],
      ["Read about the 1825 fire", "darbenai-1825"],
      ["See the family diagram", "mark-family"],
      ["An aunt and niece, both eight", "gindas"],
      ["Seven names in a row", "seven-yakobs"],
      ["Markus and Mark in 1793", "markus-debt"],
      ["Read household 14", "judel-household"],
      ["The 1797 sale in Kretinga", "kretinga-plots"],
      ["Bliuma and Fruma in 1816", "movsha-bliuma"],
      ["Compare the three lists", "judel-three-lists"],
      ["The 1756 estate inventory", "dorbiany-1756"],
      ["One inventory, two dates", "dorbiany-1800"],
      ["Explore the 1781 town map", "dorbiany-map"],
      ["Find Judel in the map key", "dorbiany-markus"],
      ["Why 1818 mattered", "darbenai-deadline"],
      ["Compare three towns", "darbenai-neighbors"],
    ]) {
      await button(caption, "#panel");
      assert.equal(await loc(".viewer h2").innerText(), data.records.find((r) => r.id === id).title);
      await button("Close", ".viewer");
    }
    await button("See Mark and Movsha in the tree", "#panel");
    await loc("#panel").waitFor({ state: "detached" });
    for (const id of ["mark-darbenai", "movsha-darbenai"]) {
      const node = loc('.sector[data-id="' + id + '"]');
      const box = await node.locator("text").first().boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width && box.y > 60 && box.y + box.height < page.viewportSize().height - 130);
      console.log(width, "Mark branch", await node.locator("text").allTextContents());
    }
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/engels-mark-tree-" + width + ".png" });
    await mark.locator("text").first().click();
    await button("Return to Moses Jacobs", "#panel");
    assert.equal(await loc("#panel h1").innerText(), "Moses Jacobs");
    assert.match(await loc("#panel .facts").innerText(), /c\. 1834/);
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/engels-jacobs-" + width + ".png" });

    await button("Who were Movsha’s parents?", "#panel");
    await loc("#panel h1").filter({ hasText: "Movsha Yakub of Darbėnai" }).waitFor();
    for (const [title, id] of [
      ["Faivish in household 58", "faivish-58"],
      ["Compare Movsha and Zelik", "zelik-yakub"],
      ["Follow Zelik’s son Markus", "markus-zelik"],
      ["Two marriages in the Ziman family?", "ziman-71"],
      ["The names in 1784", "marko-poll"],
      ["See all 44 ages", "darbenai-ages"],
      ["A five-year-old in 1816", "zelman-five"],
      ["Compare households 44 and 45", "darbenai-two-households"],
      ["Why the count changed", "darbenai-recount"],
      ["A landowner named Yankel Yakob", "sertupe-yakob"],
      ["Girsh and Fruma in 1816", "girsh-fruma"],
      ["Where the 1816 register ends", "darbenai-1816-count"],
      ["The 1764 census reference", "darbenai-1764"],
      ["The fire of 1831", "darbenai-fire"],
      ["The cemetery survey", "darbenai-stones"],
      ["The fisherman and the trader", "ayzik-trader"],
      ["Two cousins in Paterson", "moushe-nokes"],
    ]) {
      await button(title, "#panel");
      assert.equal(await loc(".viewer h2").innerText(), data.records.find((r) => r.id === id).title);
      await button("Close", ".viewer");
    }
    await button("Back", "#panel");
    await loc("#panel summary").filter({ hasText: "Weddings and family gatherings" }).click();
    for (const [title, id] of [
      ["See all 44 ages", "darbenai-ages"],
      ["Fannie’s six siblings", "fannie-straight"],
      ["Two fathers named Harris Jacobs", "harris-households"],
      ["Two brothers in Saint John", "saint-john-boys"],
      ["Pauline’s two surnames", "pauline-cohen"],
      ["Read the 1816 entry", "girsh-fruma"],
      ["How we identified Samuel", "samuel-druggist"],
      ["Lena’s engagement notice", "lena-engagement"],
      ["What did “Nokes” mean?", "nokes-name"],
      ["Another Morris Jacobs", "morris-kassel"],
      ["Olga’s bridesmaid · 1896", "olga-wedding"],
      ["Pauline’s wedding · 1897", "pauline-wedding"],
      ["The Urdang guest list · 1909", "urdang-guests"],
      ["The foundation dinner · 1934", "jacobson-dinner"],
      ["Read Levy’s account", "moushe-nokes"],
      ["Compare the 1892 directory", "jacobs-paterson-1892"],
      ["Three Jacobs men in Dorbyan", "dorbyan-1923"],
      ["1910 census · age 75", "familysearch-moses-jacobs-census"],
      ["1911 marriage notice · age 75", "widower11"],
      ["1913 death list · age 80", "morris13-pat"],
      ["Read the family account", "darbenai-family-account"],
      ["Read the 1834 household", "darbenai-45"],
      ["Feiga and Reuza in 1834", "nokhum-daughters"],
      ["The Jacobson tree in Saint John", "jacobson-museum"],
      ["The 1911 marriage file", "rebecca-index11"],
    ]) {
      await button(title, "#panel");
      assert.equal(await loc(".viewer h2").innerText(), data.records.find((r) => r.id === id).title);
      await button("Close", ".viewer");
    }
    await button("Show parents in tree", "#panel");
    await loc("#panel").waitFor({ state: "detached" });
    for (const id of ["32", "jacobsohn-father", "keersusky-mother", "movsha-darbenai"]) {
      const node = loc('.sector[data-id="' + id + '"]');
      const box = await node.locator("text").first().boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width && box.y > 60 && box.y + box.height < page.viewportSize().height - 135);
      console.log(width, "Moses branch", await node.locator("text").allTextContents());
    }
    if (!process.argv[2]) await page.screenshot({ path: "/tmp/engels-parents-" + width + ".png" });
    await button("Fit tree");
    assert.equal(await count(".recent-story"), 0);
    await button("Chart style");
    await button("Zoom to Moses Jacobs · parents");
    console.log(width, "clean chart, age sources, household and branch passed");
    for (const [child, parent, label] of [
      ["isaac-provisional", "pawel-plunge", "Father · family-accepted, provisional"],
      ["16", "33", "Mother · family-accepted, provisional"],
      ["22", "44", "Father · family-accepted, provisional"],
      ["44", "88", "Father · family-accepted, provisional"],
      ["124", "248", "Father · family-accepted, provisional"],
      ["jakub-plunge-father", "isaac-provisional", "Father · family-confirmed"],
      ["mark-darbenai", "jakub-plunge-father", "Father · family-confirmed"],
      ["mark-darbenai", "seynia-plunge", "Mother · family-confirmed"],
      ["movsha-darbenai", "mark-darbenai", "Father · family-confirmed"],
      ["16", "32", "Father · family-confirmed"],
      ["32", "jacobsohn-father", "Father · family-confirmed"],
      ["32", "keersusky-mother", "Mother · family-confirmed"],
      ["jacobsohn-father", "movsha-darbenai", "Father · family-confirmed"],
      ["17", "34", "Father · family-confirmed"],
      ["21", "42", "Father · family-confirmed"],
      ["21", "mera-zejlman", "Mother · family-accepted, provisional"],
      ["shmuel-gerber", "21", "Sister · family-accepted, provisional"],
      ["42", "sora-reiza", "Mother · family-accepted, provisional"],
      ["sora-reiza", "iosel-sora", "Father · family-accepted, provisional"],
      ["sora-reiza", "reyza-nachman", "Mother · family-confirmed"],
      ["reyza-nachman", "nachman-reyza", "Father"],
      ["iosel-sora", "shevel-iosel", "Father"],
      ["iosel-sora", "minka-shevel", "Mother · accepted by family standard"],
      ["shevel-iosel", "judel-shevel", "Father"],
      ["minka-shevel", "gierszon-minka", "Father · family-accepted, provisional"],
      ["gierszon-minka", "hirsz-gierszon", "Father · family-confirmed"],
      ["84", "itka", "Mother · family-accepted, provisional"],
      ["itka", "itka-leib", "Father"],
      ["mera-zejlman", "eliash-zalmen", "Father · family-accepted, provisional"],
      ["eliash-zalmen", "leyb-father-eliash", "Father"],
      ["42", "84", "Father"],
      ["84", "168", "Father"],
      ["168", "336", "Father"],
      ["34", "68", "Father · family-confirmed"],
      ["sora-dobrin", "68", "Father · family-confirmed"],
      ["68", "136", "Father"],
      ["61", "122", "Father · family-accepted, provisional"],
      ["61", "123", "Mother · family-accepted, provisional"],
      ["40", "80", "Father · family-accepted, provisional"],
      ["23", "47", "Mother · family-accepted, provisional"],
      ["47", "94", "Father · family-accepted, provisional"],
      ["125", "251", "Mother · family-accepted, provisional"],
      ["251", "502", "Father · family-accepted, provisional"],
      ["sora-dobrin", "34", "Brother · family-confirmed"],
      ["35", "71", "Mother · family-confirmed"],
      ["71", "142", "Father"],
      ["9", "18", "Father · family-confirmed"],
      ["9", "19", "Mother · family-confirmed"],
      ["19", "38", "Father · family-confirmed"],
      ["ida-danzig", "38", "Father"],
      ["19", "esther-ida-danzig", "Mother · family-confirmed"],
      ["ida-danzig", "esther-ida-danzig", "Mother"],
    ]) {
      await goto("#person:" + child);
      await button("Family", "#panel");
      const row = loc("#panel .row").filter({ has: page.getByText(data.people[parent].name, { exact: true }) });
      await row.waitFor();
      assert((await row.textContent()).includes(label));
      await row.click();
      await loc("#panel h1").filter({ hasText: data.people[parent].name }).waitFor();
      await button("Show in tree", "#panel");
      const sector = loc('.sector.chosen[data-id="' + parent + '"]');
      await sector.waitFor();
      const text = sector.locator("text").first();
      const box = await text.boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width && box.y > 0 && box.y + box.height < page.viewportSize().height);
      assert((await sector.textContent()).includes(data.people[parent].short.split(" ")[0]));
      console.log(width, data.people[child].short, label, await sector.locator("text").allTextContents(), box);
    }
    for (const [old, id, alias] of [
      ["nokhum-darbenai", "jacobsohn-father", "Nokhum Yakub"],
      ["getzel-danzig", "38", "Getzil"],
      ["khana-darbenai", "keersusky-mother", "Khana of Darbėnai"],
    ]) {
      assert(!data.people[old]);
      await goto("#person:" + old);
      const name = data.people[id].name;
      await loc("#panel h1").filter({ hasText: name }).waitFor();
      assert((await loc("#panel .bodycopy").first().innerText()).includes(alias));
      await button("Close", "#panel");
      await button("Search");
      await loc("#q").fill(alias);
      await loc("#results .row b").filter({ hasText: name }).click();
      await loc("#panel h1").filter({ hasText: name }).waitFor();
      console.log(width, "Bookmark and search", alias, name);
    }
    await goto("#person:mark-darbenai");
    await loc("#panel h1")
      .filter({ hasText: /^Mark$/ })
      .waitFor();
    await button("Family", "#panel");
    for (const [source, pairs] of [
      [
        "mark-darbenai",
        [
          ["jakub-plunge-father", "Father · family-confirmed"],
          ["seynia-plunge", "Mother · family-confirmed"],
          ["movsha-darbenai", "Son · family-confirmed"],
          ["zelik-darbenai", "Son · family-confirmed"],
          ["faivish-mark", "Son · family-confirmed"],
          ["judel-darbenai", "Possible son · provisional"],
        ],
      ],
      [
        "jakub-plunge-father",
        [
          ["mark-darbenai", "Son · family-confirmed"],
          ["seynia-plunge", "Wife · family-confirmed"],
          ["isaac-provisional", "Father · family-confirmed"],
        ],
      ],
      [
        "seynia-plunge",
        [
          ["mark-darbenai", "Son · family-confirmed"],
          ["jakub-plunge-father", "Husband · family-confirmed"],
        ],
      ],
      [
        "berk-svencionys",
        [
          ["jankiel-berkowicz", "Son · family-confirmed, provisional"],
          ["kuszel-berko", "Son · family-confirmed, provisional"],
          ["hirsz-gierszon", "Father · family-confirmed, provisional"],
          ["gierszon-minka", "Brother · family-confirmed, provisional"],
        ],
      ],
      [
        "jankiel-berkowicz",
        [
          ["gita-jankielowna", "Daughter · family-confirmed, provisional"],
          ["malka-jankiel", "Wife · family-confirmed, provisional"],
          ["izrael-jankiel", "Son · family-confirmed, provisional"],
          ["berk-svencionys", "Father · family-confirmed, provisional"],
          ["kuszel-berko", "Brother · family-confirmed, provisional"],
        ],
      ],
      [
        "gita-jankielowna",
        [
          ["izrael-jankiel", "Brother · family-confirmed, provisional"],
          ["matys-brumberg", "Husband"],
          ["chaim-matys", "Son"],
          ["jankiel-berkowicz", "Father · family-confirmed, provisional"],
        ],
      ],
      ["malka-jankiel", [["jankiel-berkowicz", "Husband · family-confirmed, provisional"]]],
      [
        "izrael-jankiel",
        [
          ["jankiel-berkowicz", "Father · family-confirmed, provisional"],
          ["gita-jankielowna", "Sister · family-confirmed, provisional"],
        ],
      ],
      [
        "matys-brumberg",
        [
          ["jochel-mowsza", "Brother · family-confirmed, provisional"],
          ["rocha-matys", "Daughter"],
          ["sora-matys", "Daughter"],
          ["chaim-matys", "Son"],
          ["chana-matys", "Probable daughter"],
          ["mowsza-chaim-brumberg", "Probable father"],
          ["gita-jankielowna", "Wife"],
        ],
      ],
      [
        "chaim-matys",
        [
          ["chana-chaim-brumberg", "Wife"],
          ["rochel-chaim-brumberg", "Daughter"],
          ["minda-chaim", "Daughter"],
          ["matys-itsik-brumberg", "Son"],
          ["nokhemia-chaim", "Son"],
          ["sora-riva-chaim", "Daughter"],
          ["matys-brumberg", "Father"],
          ["gita-jankielowna", "Mother"],
        ],
      ],
      ["matys-itsik-brumberg", [["chaim-matys", "Father"]]],
      [
        "mowsza-chaim-brumberg",
        [
          ["jochel-mowsza", "Possible son"],
          ["chaim-mowsza-brumberg", "Father · family-confirmed, provisional"],
          ["feyga-mowsza", "Wife"],
          ["monia-brumberg", "Son"],
          ["matys-brumberg", "Probable son"],
        ],
      ],
      [
        "chaim-mowsza-brumberg",
        [
          ["jakub-chaim-1761", "Father"],
          ["mowsza-chaim-brumberg", "Son · family-confirmed, provisional"],
        ],
      ],
      ["jakub-chaim-1761", [["chaim-mowsza-brumberg", "Son"]]],
      [
        "jochel-mowsza",
        [
          ["chawa-jochel", "Wife"],
          ["chaim-jochel", "Son"],
          ["abram-jochel", "Son"],
          ["dawid-jochel", "Son"],
          ["matys-brumberg", "Brother · family-confirmed, provisional"],
          ["mowsza-chaim-brumberg", "Possible father"],
        ],
      ],
      [
        "chawa-jochel",
        [
          ["chaim-jochel", "Son"],
          ["abram-jochel", "Son"],
          ["dawid-jochel", "Son"],
          ["jochel-mowsza", "Husband"],
        ],
      ],
      [
        "chaim-jochel",
        [
          ["abram-jochel", "Brother"],
          ["dawid-jochel", "Brother"],
          ["rocha-chaim-jochel", "Wife"],
          ["jochel-icyk-chaim", "Son"],
          ["bentsel-chaim", "Son"],
          ["zlata-chaim-jochel", "Daughter"],
          ["jochel-mowsza", "Father"],
          ["chawa-jochel", "Mother"],
        ],
      ],
      [
        "abram-jochel",
        [
          ["dawid-jochel", "Brother"],
          ["beyla-abram-jochel", "Wife"],
          ["chana-feyga-abram", "Daughter"],
          ["jochel-abram", "Son"],
          ["sora-abram-jochel", "Daughter"],
          ["jochel-mowsza", "Father"],
          ["chawa-jochel", "Mother"],
          ["chaim-jochel", "Brother"],
        ],
      ],
      [
        "dawid-jochel",
        [
          ["rocha-dawid-jochel", "Wife"],
          ["chana-dawid-jochel", "Daughter"],
          ["son-dawid-jochel", "Son"],
          ["jochel-mowsza", "Father"],
          ["chawa-jochel", "Mother"],
          ["chaim-jochel", "Brother"],
          ["abram-jochel", "Brother"],
        ],
      ],
      [
        "rocha-chaim-jochel",
        [
          ["chana-chaim-brumberg", "Sister · family-confirmed, provisional"],
          ["itsik-rocha-jochel", "Father"],
          ["jochel-icyk-chaim", "Son"],
          ["chaim-jochel", "Husband"],
        ],
      ],
      ["itsik-rocha-jochel", [["rocha-chaim-jochel", "Daughter"]]],
      [
        "jochel-icyk-chaim",
        [
          ["bentsel-chaim", "Brother"],
          ["bentsel-jochel-icyk", "Son"],
          ["chaim-jochel", "Father"],
          ["rocha-chaim-jochel", "Mother"],
        ],
      ],
      [
        "bentsel-chaim",
        [
          ["telya-bentsel", "Wife"],
          ["chaim-jochel", "Father"],
          ["jochel-icyk-chaim", "Brother"],
        ],
      ],
      ["bentsel-jochel-icyk", [["jochel-icyk-chaim", "Father"]]],
      [
        "telya-bentsel",
        [
          ["chaim-telya", "Father"],
          ["bentsel-chaim", "Husband"],
        ],
      ],
      ["chaim-telya", [["telya-bentsel", "Daughter"]]],
      ["zlata-chaim-jochel", [["chaim-jochel", "Father"]]],
      [
        "beyla-abram-jochel",
        [
          ["rocha-dawid-jochel", "Sister · family-confirmed, provisional"],
          ["shlema-beyla", "Father · family-confirmed, provisional"],
          ["abram-jochel", "Husband"],
        ],
      ],
      [
        "shlema-beyla",
        [
          ["kopel-szymel-hurwicz", "Father"],
          ["feyga-szymel", "Wife"],
          ["etka-szymel", "Daughter"],
          ["leje-szymel", "Wife"],
          ["daughter12-szymel", "Daughter"],
          ["beyla-abram-jochel", "Daughter · family-confirmed, provisional"],
        ],
      ],
      ["kopel-szymel-hurwicz", [["shlema-beyla", "Son"]]],
      [
        "feyga-szymel",
        [
          ["etka-szymel", "Probable daughter"],
          ["shlema-beyla", "Husband"],
        ],
      ],
      [
        "etka-szymel",
        [
          ["shlema-beyla", "Father"],
          ["feyga-szymel", "Probable mother"],
          ["rafal-bystrzycki", "Husband"],
          ["basia-rocha-rafal", "Daughter"],
        ],
      ],
      [
        "rafal-bystrzycki",
        [
          ["mejer-rafal", "Father"],
          ["basia-rocha-rafal", "Daughter"],
          ["erukhim-rafal", "Son"],
          ["shimel-rafal", "Son"],
          ["etka-szymel", "Wife"],
        ],
      ],
      ["mejer-rafal", [["rafal-bystrzycki", "Son"]]],
      [
        "basia-rocha-rafal",
        [
          ["rafal-bystrzycki", "Father"],
          ["etka-szymel", "Mother"],
        ],
      ],
      ["erukhim-rafal", [["rafal-bystrzycki", "Father"]]],
      ["shimel-rafal", [["rafal-bystrzycki", "Father"]]],
      [
        "leje-szymel",
        [
          ["josiel-leje", "Father"],
          ["shlema-beyla", "Husband"],
        ],
      ],
      ["josiel-leje", [["leje-szymel", "Daughter"]]],
      ["daughter12-szymel", [["shlema-beyla", "Father"]]],
      [
        "osna-zak",
        [
          ["orel-zelik-zak", "Husband"],
          ["monia-brumberg", "Father · family-confirmed, provisional"],
        ],
      ],
      [
        "orel-zelik-zak",
        [
          ["abram-orel-zak", "Father"],
          ["dwosia-orel", "Daughter"],
          ["osna-zak", "Wife"],
        ],
      ],
      ["abram-orel-zak", [["orel-zelik-zak", "Son"]]],
      ["dwosia-orel", [["orel-zelik-zak", "Father"]]],
      ["chana-feyga-abram", [["abram-jochel", "Father"]]],
      [
        "jochel-abram",
        [
          ["sora-jochel", "Wife"],
          ["leyba-jochel", "Son"],
          ["tsivya-jochel", "Daughter"],
          ["gita-jochel", "Daughter"],
          ["abram-jochel", "Father"],
        ],
      ],
      [
        "sora-jochel",
        [
          ["idel-sora-jochel", "Father"],
          ["jochel-abram", "Husband"],
        ],
      ],
      ["idel-sora-jochel", [["sora-jochel", "Daughter"]]],
      ["leyba-jochel", [["jochel-abram", "Father"]]],
      ["tsivya-jochel", [["jochel-abram", "Father"]]],
      ["gita-jochel", [["jochel-abram", "Father"]]],
      ["sora-abram-jochel", [["abram-jochel", "Father"]]],
      [
        "rocha-dawid-jochel",
        [
          ["beyla-abram-jochel", "Sister · family-confirmed, provisional"],
          ["shlema-rocha", "Father"],
          ["dawid-jochel", "Husband"],
        ],
      ],
      ["shlema-rocha", [["rocha-dawid-jochel", "Daughter"]]],
      ["chana-dawid-jochel", [["dawid-jochel", "Father"]]],
      ["son-dawid-jochel", [["dawid-jochel", "Father"]]],
      [
        "monia-brumberg",
        [
          ["abram-monia", "Son · family-confirmed, provisional"],
          ["osna-zak", "Daughter · family-confirmed, provisional"],
        ],
      ],
      ["chana-chaim-brumberg", [["rocha-chaim-jochel", "Sister · family-confirmed, provisional"]]],
      [
        "abram-monia",
        [
          ["pryza-abram", "Wife"],
          ["chaim-mejer-abram", "Son"],
          ["beyla-sorka-abram", "Daughter"],
          ["szprynca-abram", "Daughter"],
          ["dwosia-abram", "Daughter"],
          ["daughter16-abram", "Daughter"],
          ["minka-abram", "Daughter"],
          ["monia-brumberg", "Father · family-confirmed, provisional"],
        ],
      ],
      [
        "pryza-abram",
        [
          ["szloma-pryza", "Father"],
          ["chaim-mejer-abram", "Son"],
          ["beyla-sorka-abram", "Probable daughter"],
          ["szprynca-abram", "Probable daughter"],
          ["abram-monia", "Husband"],
        ],
      ],
      ["szloma-pryza", [["pryza-abram", "Daughter"]]],
      [
        "chaim-mejer-abram",
        [
          ["wife-chaim-mejer", "Wife"],
          ["son-chaim-mejer", "Son"],
          ["sheina-chaim-mejer", "Daughter"],
          ["elka-chaim-mejer", "Daughter"],
          ["abram-monia", "Father"],
          ["pryza-abram", "Mother"],
        ],
      ],
      [
        "beyla-sorka-abram",
        [
          ["abram-monia", "Father"],
          ["pryza-abram", "Probable mother"],
        ],
      ],
      [
        "szprynca-abram",
        [
          ["abram-monia", "Father"],
          ["pryza-abram", "Probable mother"],
        ],
      ],
      ["dwosia-abram", [["abram-monia", "Father"]]],
      ["daughter16-abram", [["abram-monia", "Father"]]],
      ["minka-abram", [["abram-monia", "Father"]]],
      ["wife-chaim-mejer", [["chaim-mejer-abram", "Husband"]]],
      ["son-chaim-mejer", [["chaim-mejer-abram", "Father"]]],
      ["sheina-chaim-mejer", [["chaim-mejer-abram", "Father"]]],
      ["elka-chaim-mejer", [["chaim-mejer-abram", "Father"]]],
      [
        "chaim-monia",
        [
          ["rywka-chaim-monia", "Wife"],
          ["monia-brumberg", "Father"],
          ["dwosia-monia", "Mother"],
          ["mejer-monia", "Brother"],
        ],
      ],
      [
        "kuszel-berko",
        [
          ["berk-svencionys", "Father · family-confirmed, provisional"],
          ["gitel-kuszel", "Wife"],
          ["rubin-kuszel", "Son"],
          ["jankiel-berkowicz", "Brother · family-confirmed, provisional"],
        ],
      ],
      ["gitel-kuszel", [["kuszel-berko", "Husband"]]],
      [
        "rubin-kuszel",
        [
          ["itka-rubin", "Probable wife"],
          ["morduch-rubin", "Probable son"],
          ["ester-leia-rubin", "Probable daughter"],
          ["kuszel-berko", "Father"],
        ],
      ],
      [
        "itka-rubin",
        [
          ["morduch-itka", "Father"],
          ["rubin-kuszel", "Probable husband"],
        ],
      ],
      ["morduch-itka", [["itka-rubin", "Daughter"]]],
      [
        "morduch-rubin",
        [
          ["ester-leia-rubin", "Sister"],
          ["rubin-kuszel", "Probable father"],
        ],
      ],
      [
        "ester-leia-rubin",
        [
          ["rubin-kuszel", "Probable father"],
          ["morduch-rubin", "Brother"],
        ],
      ],
      ["gierszon-minka", [["berk-svencionys", "Brother · family-confirmed, provisional"]]],
      ["hirsz-gierszon", [["berk-svencionys", "Son · family-confirmed, provisional"]]],
      ["pesia-wulf", [["markus-pesia", "Husband · family-confirmed"]]],
      ["markus-pesia", [["pesia-wulf", "Wife · family-confirmed"]]],
      ["isaac-provisional", [["jakub-plunge-father", "Son · family-confirmed"]]],
      ["jokubas-1721", [["isaac-1721", "Father · family-confirmed"]]],
      ["isaac-1721", [["jokubas-1721", "Son · family-confirmed"]]],
      ["jankiel-1765", [["isaac-1765", "Father · family-confirmed"]]],
      ["isaac-1765", [["jankiel-1765", "Son · family-confirmed"]]],
      ["jakub-izak", [["nota-jakubowicz", "Son · family-confirmed"]]],
      [
        "nota-jakubowicz",
        [
          ["jakub-izak", "Father · family-confirmed"],
          ["pesse-nota", "Wife · family-confirmed"],
          ["wulp-nota", "Son · family-confirmed"],
        ],
      ],
      ["pesse-nota", [["nota-jakubowicz", "Husband · family-confirmed"]]],
      ["wulp-nota", [["nota-jakubowicz", "Father · family-confirmed"]]],
      [
        "movsha-darbenai",
        [
          ["zelik-darbenai", "Brother · family-confirmed"],
          ["faivish-mark", "Brother · family-confirmed"],
          ["bliuma-darbenai", "Wife in 1816"],
          ["girsh-darbenai", "Son"],
        ],
      ],
      [
        "girsh-darbenai",
        [
          ["fruma-darbenai", "Wife"],
          ["ginda-girsh-darbenai", "Daughter"],
          ["khaya-girsh-darbenai", "Second wife"],
          ["older-girsh-darbenai", "Son"],
          ["younger-girsh-darbenai", "Son"],
        ],
      ],
      [
        "ginda-movsha-darbenai",
        [
          ["movsha-darbenai", "Father"],
          ["ginda-girsh-darbenai", "Niece"],
        ],
      ],
      [
        "ginda-girsh-darbenai",
        [
          ["girsh-darbenai", "Father"],
          ["ginda-movsha-darbenai", "Aunt"],
        ],
      ],
      [
        "iudel-darbenai",
        [
          ["feiga-iudel-darbenai", "Daughter"],
          ["son-iudel-darbenai", "Son"],
          ["leiba-iudel-darbenai", "Son"],
          ["daughter-iudel-darbenai", "Daughter"],
        ],
      ],
      [
        "32",
        [
          ["feiga-nokhum-darbenai", "Older sister through Nokhum"],
          ["reuza-darbenai", "Older sister through Nokhum"],
        ],
      ],
      [
        "zelik-darbenai",
        [
          ["mark-darbenai", "Father · family-confirmed"],
          ["movsha-darbenai", "Brother · family-confirmed"],
          ["faivish-mark", "Brother · family-confirmed"],
          ["sholom-levi", "Son-in-law · family-confirmed"],
          ["rokha-darbenai", "Daughter · family-confirmed"],
          ["markus-darbenai", "Son"],
          ["iosel-zelik", "Son · family-confirmed"],
          ["iankel-zelik", "Possible son · provisional"],
        ],
      ],
      [
        "iosel-zelik",
        [
          ["zelik-darbenai", "Father · family-confirmed"],
          ["mira-57", "Wife"],
          ["zelik-iosel", "Son"],
          ["ryfka-iosel57", "Daughter · name tentative"],
        ],
      ],
      [
        "iankel-zelik",
        [
          ["zelik-darbenai", "Possible father · provisional"],
          ["nison-iankel", "Son"],
          ["maryasha-47", "Probable wife"],
          ["sesna-iankel", "Daughter · name tentative"],
        ],
      ],
      [
        "nison-iankel",
        [
          ["iankel-zelik", "Father"],
          ["wife-47", "Probable wife"],
        ],
      ],
      [
        "judel-darbenai",
        [
          ["mark-darbenai", "Possible father · provisional"],
          ["krejna-darbenai", "Wife"],
          ["wigdor-darbenai", "Son"],
          ["rywka-darbenai", "Daughter-in-law"],
        ],
      ],
      [
        "faivish-mark",
        [
          ["wife-faivish", "Wife · family-confirmed"],
          ["mark-darbenai", "Father · family-confirmed"],
          ["movsha-darbenai", "Brother · family-confirmed"],
          ["zelik-darbenai", "Brother · family-confirmed"],
        ],
      ],
      ["ginda-sholom", [["sholom-levi", "Father · family-confirmed"]]],
      [
        "wife-third58",
        [
          ["third-faivish", "Husband · family-confirmed"],
          ["faivus-elka", "Son"],
          ["sora-elka", "Daughter"],
        ],
      ],
      ["faivus-elka", [["wife-third58", "Mother"]]],
      ["sora-elka", [["wife-third58", "Mother"]]],
      [
        "third-faivish",
        [
          ["faivish-mark", "Father · family-confirmed"],
          ["wife-third58", "Wife · family-confirmed"],
          ["faivus-elka", "Son · family-confirmed"],
          ["sora-elka", "Daughter · family-confirmed"],
        ],
      ],
      [
        "jakub-markus",
        [
          ["brajna-darbenai", "Wife · family-confirmed"],
          ["chaja-jakub", "Daughter · family-confirmed"],
          ["jossel-irszowicz", "Stepson · family-confirmed"],
          ["mowsza-jankiel", "Son"],
        ],
      ],
      [
        "ber-izakowicz",
        [
          ["judel-darbenai", "Brother-in-law · family-confirmed"],
          ["chanka-ber", "Wife · family-confirmed"],
          ["chaim-ber", "Son · family-confirmed"],
          ["gitte-ber", "Daughter · family-confirmed"],
        ],
      ],
      ["mowsza-jankiel", [["bluma-dorbiany", "Wife · family-confirmed"]]],
      [
        "chaja-kretinga",
        [
          ["markus-kretinga", "Husband · family-confirmed"],
          ["izak-kretinga", "Father · family-confirmed"],
          ["abram-izak", "Brother · family-confirmed"],
        ],
      ],
      [
        "izak-kretinga",
        [
          ["michal-izak", "Father · family-confirmed"],
          ["freida-izak", "Wife · family-confirmed"],
          ["abram-izak", "Son · family-confirmed"],
          ["chaja-kretinga", "Daughter · family-confirmed"],
        ],
      ],
      [
        "abram-izak",
        [
          ["izak-kretinga", "Father · family-confirmed"],
          ["chaja-kretinga", "Sister · family-confirmed"],
          ["zlatka-abram", "Wife · family-confirmed"],
          ["gitel-abram", "Wife · family-confirmed"],
          ["faibish-abram", "Son · family-confirmed"],
        ],
      ],
      [
        "faibish-abram",
        [
          ["abram-izak", "Father · family-confirmed"],
          ["geina-faibish", "Wife · family-confirmed"],
        ],
      ],
      ["geina-faibish", [["faibish-abram", "Husband · family-confirmed"]]],
      ["gitel-abram", [["abram-izak", "Husband · family-confirmed"]]],
      ["wife-faivish", [["faivish-mark", "Husband · family-confirmed"]]],
      [
        "girsh-faivish",
        [
          ["bliuma-girsh58", "Wife · family-confirmed"],
          ["boy-girsh58", "Son · name tentative"],
        ],
      ],
      ["bliuma-girsh58", [["girsh-faivish", "Husband · family-confirmed"]]],
      [
        "berel-faivish",
        [
          ["wife-berel58", "Wife · family-confirmed"],
          ["older-berel", "Daughter · name tentative"],
          ["vigder-berel", "Probable son · family-accepted"],
        ],
      ],
      [
        "vigder-berel",
        [
          ["berel-faivish", "Probable father · family-accepted"],
          ["malka-turk", "Probable wife"],
          ["rachel-jacobs-israel", "Probable daughter · family-accepted"],
        ],
      ],
      [
        "rachel-jacobs-israel",
        [
          ["sarah-jacobs-smith", "Sister · family-confirmed"],
          ["malka-turk", "Mother · provisional"],
          ["alexander-israel", "Son"],
          ["samuel-lawrence-israel", "Son · family-confirmed"],
          ["nathan-israel", "Son · family-confirmed"],
          ["philip-harold-israel", "Son · family-confirmed"],
          ["louis-israel", "Son · family-confirmed"],
          ["theresa-israel", "Daughter · family-confirmed"],
        ],
      ],
      [
        "malka-turk",
        [
          ["rachmiel-turk", "Father · surname provisional"],
          ["chaya-shora-seda", "Mother · family-accepted, provisional"],
        ],
      ],
      [
        "sarah-jacobs-smith",
        [
          ["rachel-jacobs-israel", "Sister · family-confirmed"],
          ["nathan-h-jacobs", "Brother · family-confirmed"],
          ["barney-jacobs", "Brother · family-confirmed"],
          ["norman-jacobs", "Brother · family-confirmed"],
        ],
      ],
      ["nathan-h-jacobs", [["sarah-jacobs-smith", "Sister · family-confirmed"]]],
      ["barney-jacobs", [["sarah-jacobs-smith", "Sister · family-confirmed"]]],
      ["norman-jacobs", [["sarah-jacobs-smith", "Sister · family-confirmed"]]],
      ["reyza-nachman", [["sora-reiza", "Daughter · family-confirmed"]]],
      ["sora-dobrin", [["motka-dobrin-younger", "Son · family-confirmed"]]],
      [
        "shaya-dobrin",
        [
          ["motka-dobrin-younger", "Son · family-confirmed"],
          ["basia-dobrin-elder", "Sister · family-confirmed"],
          ["gilel-dobrin", "Brother · family-confirmed"],
        ],
      ],
      [
        "motka-dobrin-younger",
        [
          ["shaya-dobrin", "Father · family-confirmed"],
          ["sora-dobrin", "Mother · family-confirmed"],
        ],
      ],
      ["basia-dobrin-elder", [["shaya-dobrin", "Brother · family-confirmed"]]],
      ["gilel-dobrin", [["shaya-dobrin", "Brother · family-confirmed"]]],
      ["irene-scheinberg", [["solomon-scheinberg", "Former husband · family-confirmed"]]],
      [
        "max-israel",
        [
          ["abram-sroliovich", "Father · family-accepted, provisional"],
          ["samuel-lawrence-israel", "Son · family-confirmed"],
          ["nathan-israel", "Son · family-confirmed"],
          ["philip-harold-israel", "Son · family-confirmed"],
          ["louis-israel", "Son · family-confirmed"],
          ["theresa-israel", "Daughter · family-confirmed"],
        ],
      ],
      [
        "samuel-lawrence-israel",
        [
          ["doris-cohen", "Sister · family-confirmed"],
          ["rachel-jacobs-israel", "Mother · family-confirmed"],
          ["max-israel", "Father · family-confirmed"],
        ],
      ],
      [
        "alexander-israel",
        [
          ["ralph-norris-israel", "Son · family-confirmed"],
          ["harriet-gesas", "Wife · accepted by family standard"],
          ["alan-vernon-iselin", "Son · family-confirmed"],
          ["marjorie-israel", "Daughter · family-confirmed"],
        ],
      ],
      [
        "harriet-gesas",
        [
          ["ralph-norris-israel", "Son · family-confirmed"],
          ["alexander-israel", "Husband · accepted by family standard"],
          ["alan-vernon-iselin", "Son · family-confirmed"],
          ["marjorie-israel", "Daughter · family-confirmed"],
        ],
      ],
      ["solomon-scheinberg", [["irene-scheinberg", "Former wife · family-confirmed"]]],
      [
        "doris-cohen",
        [
          ["samuel-lawrence-israel", "Brother · family-confirmed"],
          ["israel-albert-cohen", "Husband · family-confirmed"],
          ["victor-a-cohen", "Son · family-confirmed"],
        ],
      ],
      [
        "alan-vernon-iselin",
        [
          ["barbara-hellman", "Wife · family-confirmed"],
          ["alexander-israel", "Father · family-confirmed"],
          ["harriet-gesas", "Mother · family-confirmed"],
        ],
      ],
      [
        "louis-israel",
        [
          ["rachel-jacobs-israel", "Mother · family-confirmed"],
          ["max-israel", "Father · family-confirmed"],
        ],
      ],
      [
        "theresa-israel",
        [
          ["rachel-jacobs-israel", "Mother · family-confirmed"],
          ["max-israel", "Father · family-confirmed"],
        ],
      ],
      ["israel-albert-cohen", [["doris-cohen", "Wife · family-confirmed"]]],
      ["victor-a-cohen", [["doris-cohen", "Mother · family-confirmed"]]],
      [
        "marjorie-israel",
        [
          ["alexander-israel", "Father · family-confirmed"],
          ["harriet-gesas", "Mother · family-confirmed"],
        ],
      ],
      ["barbara-hellman", [["alan-vernon-iselin", "Husband · family-confirmed"]]],
      [
        "ralph-norris-israel",
        [
          ["alexander-israel", "Father · family-confirmed"],
          ["harriet-gesas", "Mother · family-confirmed"],
        ],
      ],
      [
        "nathan-israel",
        [
          ["rachel-jacobs-israel", "Mother · family-confirmed"],
          ["max-israel", "Father · family-confirmed"],
        ],
      ],
      [
        "philip-harold-israel",
        [
          ["rachel-jacobs-israel", "Mother · family-confirmed"],
          ["max-israel", "Father · family-confirmed"],
        ],
      ],
      ["61", [["beyla-aronovich", "Possible same person · provisional"]]],
      ["beyla-aronovich", [["berko-aronovich", "Father"]]],
      ["berko-aronovich", [["tsalko-aronovich", "Father · surname inferred"]]],
      [
        "rachmiel-turk",
        [
          ["girsh-turk", "Father · provisional"],
          ["chaya-shora-seda", "Wife in Seda · provisional"],
        ],
      ],
      [
        "ilya-volozh",
        [
          ["berko-volozh-kyiv", "Son · family-confirmed"],
          ["iosel-volozh-kyiv", "Son · family-confirmed"],
        ],
      ],
      ["berko-volozh-kyiv", [["ilya-volozh", "Father · family-confirmed"]]],
      ["iosel-volozh-kyiv", [["ilya-volozh", "Father · family-confirmed"]]],
      ["chaim-sholom", [["sholom-levi", "Son · family-confirmed"]]],
      [
        "hirsz-dawidowicz",
        [
          ["feige-hirsz", "Wife · family-confirmed"],
          ["natan-hirsz4", "Son"],
          ["dawid-hirsz4", "Son"],
          ["gitle-hirsz4", "Daughter"],
          ["fruma-hirsz4", "Daughter"],
        ],
      ],
      ["feige-hirsz", [["hirsz-dawidowicz", "Husband · family-confirmed"]]],
      ["wife-berel58", [["berel-faivish", "Husband · family-confirmed"]]],
      [
        "jankiel-dawidowicz",
        [
          ["freida-jankiel", "Wife · family-confirmed"],
          ["izral-jankiel", "Son"],
        ],
      ],
      ["izral-jankiel", [["jankiel-dawidowicz", "Father"]]],
      ["freida-jankiel", [["jankiel-dawidowicz", "Husband · family-confirmed"]]],
      ["michal-izak", [["izak-kretinga", "Son · family-confirmed"]]],
      ["freida-izak", [["izak-kretinga", "Husband · family-confirmed"]]],
      ["zlatka-abram", [["abram-izak", "Husband · family-confirmed"]]],
      [
        "brajna-darbenai",
        [
          ["jakub-markus", "Husband · family-confirmed"],
          ["jossel-irszowicz", "Son · family-confirmed"],
        ],
      ],
      [
        "jossel-irszowicz",
        [
          ["brajna-darbenai", "Mother · family-confirmed"],
          ["hirsz-jossel", "Father · family-confirmed"],
          ["jakub-markus", "Stepfather · family-confirmed"],
        ],
      ],
      ["hirsz-jossel", [["jossel-irszowicz", "Son · family-confirmed"]]],
      ["wigdor-darbenai", [["rywka-darbenai", "Wife · family-confirmed"]]],
      ["rywka-darbenai", [["wigdor-darbenai", "Husband · family-confirmed"]]],
      [
        "sholom-levi",
        [
          ["zelik-darbenai", "Father-in-law · family-confirmed"],
          ["chaim-sholom", "Father · family-confirmed"],
          ["rokha-darbenai", "Wife"],
          ["ginda-sholom", "Daughter · family-confirmed"],
        ],
      ],
      [
        "rokha-darbenai",
        [
          ["zelik-darbenai", "Father · family-confirmed"],
          ["sholom-levi", "Husband"],
        ],
      ],
    ]) {
      if (source !== "mark-darbenai") {
        await goto("#person:" + source);
        await button("Family", "#panel");
      }
      for (const [target, role] of pairs) {
        const row = loc("#panel .row").filter({ has: page.getByText(data.people[target].name, { exact: true }) });
        assert((await row.innerText()).includes(role));
        console.log(width, data.people[source].name, await row.innerText());
      }
      if (["mark-darbenai", "judel-darbenai"].includes(source)) await page.screenshot({ path: "/tmp/engels-" + source + "-" + width + ".png" });
    }
    await button("Close", "#panel");
    await button("Search");
    await loc("#q").fill("Markovich");
    await loc("#results .row b")
      .filter({ hasText: /^Mark$/ })
      .click();
    assert.match(await loc("#panel .profile small").textContent(), /Father of Movsha · family-confirmed/);
    console.log(width, "Bookmark and search Markovich · Mark, family-confirmed");
    await goto("#person:jacobsohn-father");
    await button("Family", "#panel");
    for (const [id, label] of [
      ["keersusky-mother", "Wife · family-confirmed"],
      ["movsha-darbenai", "Father · family-confirmed"],
      ["iankel-darbenai", "Brother"],
      ["faivush-darbenai", "Brother"],
    ]) {
      const row = loc("#panel .row").filter({ hasText: data.people[id].name });
      await row.waitFor();
      assert((await row.innerText()).includes(label));
      console.log(width, "Nokhum", await row.innerText());
    }
    for (const id of [
      "palanga-marek",
      "kretinga-elder",
      "dorbiany-elders",
      "dorbiany-roll",
      "laukzeme-jacobs",
      "darbenai-1825",
      "gindas",
      "nokhum-daughters",
      "iudel-children",
      "girsh-sons",
      "seven-yakobs",
      "markus-debt",
      "mark-family",
      "judel-household",
      "kretinga-plots",
      "movsha-bliuma",
      "judel-three-lists",
      "dorbiany-1756",
      "dorbiany-1800",
      "ziman-71",
      "dorbiany-map",
      "dorbiany-markus",
      "mark-households",
      "darbenai-deadline",
      "darbenai-neighbors",
      "darbenai-ages",
      "zelman-five",
      "zelik-yakub",
      "markus-zelik",
      "marko-poll",
      "izak-1784",
      "abram-1816",
      "kretinga-wives",
      "markus-1859",
      "marek-1798",
      "majewski-1794",
      "jakub-plunge",
      "plunge-widow",
      "plunge-1721",
      "jankiel-izakowicz",
      "plunge-64",
      "nota-household",
      "pesse-pesia",
      "yakub-name",
      "grandfather-names",
      "third-name-test",
      "mark-jakubowicz",
      "two-natans",
      "markus-timing",
      "mark-and-marek",
      "marek-funds",
      "jankiel-freida",
      "izral-1784",
      "sholom-elder",
      "hirsz-feige",
      "vigder-fisherman",
      "elia-darbenai",
      "seda-candles",
      "bangor-goldstein",
      "hyman-boston-witness",
      "paterson-officers",
      "iselin-order",
      "vilnius-beyla-1858",
      "gita-passport-list",
      "plunge-elder-1700",
      "fannie-straight",
      "harris-households",
      "pauline-cohen",
      "saint-john-boys",
      "girsh-fruma",
      "darbenai-1816-count",
      "darbenai-1764",
      "darbenai-fire",
      "ayzik-trader",
      "morris-kassel",
      "olga-wedding",
      "pauline-wedding",
      "jacobson-dinner",
      "nokes-name",
      "darbenai-stones",
      "urdang-guests",
      "lena-engagement",
      "samuel-druggist",
      "moushe-nokes",
      "dorbyan-1923",
      "jacobs-paterson-1892",
      "merkine-widow",
      "ludza-beinish",
      "shemaria-1905",
      "darbenai-two-households",
      "darbenai-recount",
      "sertupe-yakob",
      "darbenai-45",
      "yakub-nephew",
      "kretinga-addition",
      "darbenai-electors",
      "jacobson-museum",
      "jacob-seats",
    ]) {
      await goto("#record:" + id);
      const record = data.records.find((r) => r.id === id);
      await loc("article h2").filter({ hasText: record.title }).waitFor();
      assert.equal(await loc("article a").first().getAttribute("href"), record.url);
    }
    await goto("#person:34");
    await click("#panel .sibling-link");
    const sora = loc("#panel .row").filter({ hasText: "Sora Grinberg Dobrin" });
    assert.match(await sora.textContent(), /Sister · family-confirmed/);
    await sora.click();
    await loc("#panel h1").filter({ hasText: "Sora Grinberg Dobrin" }).waitFor();
    await button("Show Wulf in tree", "#panel");
    await loc('.sector.chosen[data-id="34"]').waitFor();
    await goto("#person:8");
    await button("Show in tree", "#panel");
    const before = await transform();
    await click('[data-branch="8"]');
    for (const id of ["louise-schenitz", "walter", "gilbert", "elinore"]) {
      assert.equal(await branchRow(id).locator("b").textContent(), data.people[id].name);
    }
    assert.equal(await branchRow("louise-schenitz").getAttribute("data-proposed"), "true");
    await button("Close branches");
    assert.equal(await transform(), before);
    await click('.sector[data-id="8"]');
    await button("Family", "#panel");
    await loc("#panel .row").filter({ hasText: "Louise Schenitz" }).click();
    await loc("#panel h1").filter({ hasText: "Louise Schenitz" }).waitFor();
    await button("Family", "#panel");
    const anna = loc("#panel .row").filter({ hasText: "Anna Schenitz" });
    assert.match(await anna.textContent(), /Mother/);
    assert.match(await loc("#panel .row").filter({ hasText: "Leon Engels" }).textContent(), /Probable father/);
    await anna.click();
    await loc("#panel h1").filter({ hasText: "Anna Schenitz" }).waitFor();
    console.log(width, "Emile's four siblings and Louise's parents verified");
    await goto();
    await loc(".sector").first().waitFor();
    const branch = loc('.sector[data-id="sh-uncle"]');
    const members = [...new Set(data.sharhorod.flat().map(({ id }) => id))].toSorted();
    async function verifyBranch(style, candidate) {
      await branch.waitFor();
      assert.equal(await count(".sh-frame, .sh-branch, .sh-zoom, .sh-hypothesis"), 0);
      assert.equal(await count('.sector.uncertain[data-id^="sh-"]'), 5);
      assert.equal(await count("#root [data-id]:not(.sector)"), 0);
      assert.equal(await count('.sector[data-id="sh-moysha"]'), 2);
      await button("Chart style");
      await button("Zoom to Sharhorod · provisional");
      const shape = style === "fan" ? "path" : "rect";
      const color = await loc('.sector[data-id="48"] ' + shape)
        .first()
        .getAttribute("fill");
      for (const key of ["sh-uncle", "sh-nephew"]) {
        const candidateNode = loc('.sector[data-id="' + key + '"]');
        assert.match(await candidateNode.textContent(), /Frank\? · provisional/);
        assert.equal(await candidateNode.locator(shape).first().getAttribute("fill"), color);
      }
      const nodes = await loc('#root [data-id^="sh-"]').evaluateAll((els) =>
        els.map((e) => {
          const rect = e.getBoundingClientRect();
          return {
            id: e.dataset.id,
            label: [...e.querySelectorAll("text")].map((s) => s.textContent).join(" "),
            visible: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight && rect.width > 0,
          };
        }),
      );
      assert.deepEqual([...new Set(nodes.map((n) => n.id))].toSorted(), members);
      assert(nodes.every((n) => n.visible && n.label.includes(data.people[n.id].name.split(" ")[0])));
      assert(
        await loc('.sector[data-id="48"]').evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
        }),
      );
      console.log(
        width,
        style,
        "Provisional",
        nodes.map((n) => n.label),
      );
      await click('.sector[data-id="' + candidate + '"]');
      await loc("#panel h1").waitFor();
      assert.equal(await loc("#panel h1").textContent(), data.people[candidate].name);
      assert.equal(await loc(".sector.chosen").getAttribute("data-id"), candidate);
      await button("Close", "#panel");
      await button("Fit tree");
    }
    async function verifyAdelson(style) {
      await button("Chart style");
      await button("Zoom to Adelson · provisional");
      for (const id of ["116", "117", "232", "234"]) {
        const shape = loc('.sector[data-id="' + id + '"]');
        const box = await shape.boundingBox();
        assert(box && box.x >= 0 && box.x + box.width <= width && box.y > 64 && box.y + box.height < page.viewportSize().height - 130);
        if (id === "232" || id === "234") {
          assert.deepEqual(await shape.locator("text").allTextContents(), [data.people[id].name, "Provisional"]);
          assert(await shape.locator(".sub").isVisible());
          assert.doesNotMatch(await shape.getAttribute("class"), /uncertain/);
        }
      }
      console.log(width, style, "Faivish · Provisional and Leiba · Provisional visible with Abraham Adelson and Hodis[?]");
      await button("Fit tree");
    }
    await verifyAdelson("fan");
    await verifyBranch("fan", "sh-nephew");
    await button("Generations");
    await button("7 generations");
    assert.equal(await count('.sector[data-id^="sh-"]'), 2);
    await button("Generations");
    await button("8 generations");
    assert.equal(await count('.sector[data-id^="sh-"]'), 4);
    await button("Generations");
    await button("6 generations");
    assert.equal(await branch.count(), 0);
    await button("Generations");
    await button("9 generations");
    assert.equal((await jakub.count()) + (await seynia.count()), 0);
    await button("Generations");
    await page
      .getByText(/12 generations including provisional links/)
      .first()
      .waitFor();
    await button("10 generations");
    await jakub.waitFor();
    await seynia.waitFor();
    assert.equal(await isaac.count(), 0);
    await button("Generations");
    await button("11 generations");
    await isaac.waitFor();
    const pawel = loc('.sector:not(.uncertain)[data-id="pawel-plunge"]');
    assert.equal(await pawel.count(), 0);
    await button("Generations");
    await button("12 generations");
    await pawel.waitFor();
    await branch.waitFor();
    await button("Generations");
    await button("Hide proposed links");
    assert.equal(await branch.count(), 0);
    assert.equal(await count(".sh-zoom"), 0);
    await loc(".legend").waitFor();
    assert.equal(await isaac.count(), 1);
    assert.equal((await jakub.count()) + (await seynia.count()), 2);
    assert.equal(await count(".sector.uncertain"), 0);
    assert.equal(await count(".sector"), 113);
    assert.equal(data.people["pawel-plunge"].slot, 2048);
    assert.deepEqual(await pawel.locator("text").allTextContents(), ["Paweł · Provisional"]);
    assert.match(data.people["pawel-plunge"].kin["isaac-provisional"], /Son · family-accepted, provisional/);
    assert.equal(data.people["esther-ida-danzig"].slot, 39);
    for (const [id, name, qualification] of [
      ["18", "Harry Kitchenoff", "Family-confirmed"],
      ["19", "Bessie Danzig", "Family-confirmed"],
      ["34", "Wulf Grinberg", "Family-confirmed"],
      ["36", "Zalman", "Given name only"],
      ["38", "Getzel Danzig", "Family-confirmed"],
      ["esther-ida-danzig", "Esther Bluch?", "Family-confirmed"],
      ["42", "Tsodyk Garbar", "Family-confirmed"],
      ["sora-reiza", "Sora Reiza", "Provisional"],
      ["iosel-sora", "Iosel", "Provisional"],
      ["reyza-nachman", "Reyza", "Family-confirmed"],
      ["nachman-reyza", "Nachman", "Provisional"],
      ["shevel-iosel", "Shevel", "Provisional"],
      ["minka-shevel", "Minka", "Provisional"],
      ["judel-shevel", "Judel", "Provisional"],
      ["gierszon-minka", "Gierszon", "Provisional"],
      ["hirsz-gierszon", "Hirsz", "Provisional"],
      ["itka", "Itka", "Provisional"],
      ["itka-leib", "Leib", "Provisional"],
      ["mera-zejlman", "Mera Zejlman", "Provisional"],
      ["eliash-zalmen", "Eliash Zalmen", "Provisional"],
      ["leyb-father-eliash", "Leyb", "Provisional"],
      ["isaac-provisional", "Isaac", "Family-confirmed"],
      ["46", "Nehemiah", "Provisional ID"],
      ["63", "Hannah Goldberg", "Family mother"],
      ["68", "Beinish Elia Grinberg", "Family-confirmed"],
      ["136", "Mordechai", "Given name only"],
      ["119", "Lottie", "Probable mother"],
      ["124", "Kiwa Szklar", "Probable"],
      ["125", "Tauba Ryfka", "Probable"],
      ["126", "Abram Icek Goldberg", "Family-confirmed"],
      ["127", "Gitla Goldberg", "Family-confirmed"],
      ["249", "Fejga z Berków", "Probable mother"],
    ]) {
      const sector = loc('.sector[data-id="' + id + '"]');
      const text = await sector.textContent();
      assert(text.includes(name) && text.includes(qualification), text);
      assert.doesNotMatch(text, /Khemko|Bruk/);
    }
    for (const id of [
      "33",
      "44",
      "88",
      "248",
      "47",
      "80",
      "92",
      "94",
      "122",
      "123",
      "232",
      "234",
      "250",
      "251",
      "252",
      "253",
      "254",
      "255",
      "498",
      "502",
      "506",
      "510",
    ]) {
      const parent = data.people[id];
      const childId = String(Math.floor(Number(id) / 2));
      const sector = loc('.sector[data-id="' + id + '"]');
      const text = await sector.textContent();
      assert(text.includes(parent.short) && text.includes("Provisional"), text);
      assert.match(parent.kin[childId], /family-accepted, provisional/);
      assert.match(data.people[childId].kin[id], /family-accepted, provisional/);
    }
    assert.equal(data.people["68"].kin["gita-ludza"], "Likely wife · family-accepted, provisional");
    assert.equal(data.people["gita-ludza"].kin["34"], undefined);
    for (const id of ["37", "93", "137", "238", "239"]) {
      assert.equal(await count('.sector[data-id="' + id + '"]'), 0);
    }
    for (const key of ["32", "jacobsohn-father", "keersusky-mother", "movsha-darbenai", "mark-darbenai", "52", "54", "71", "117", "118", "142"]) {
      const label = await loc('.sector[data-id="' + key + '"]').textContent();
      assert(label.includes(data.people[key].short.split(" ")[0]));
      console.log("Supported", key, label);
    }
    const comparisonTitle = "Sharhorod tree · provisional";
    await button("Chart style");
    assert.equal(await count("#popup button:has-text('Sharhorod')"), 0);
    assert.equal(await count("#popup button:has-text('Adelson')"), 0);
    await button("Fan chart");
    await button("Show unconfirmed links");
    await button("Chart style");
    await button(comparisonTitle);
    await loc("#panel .comparison").waitFor();
    assert.equal(await count('.sector.chosen[data-id="sh-moysha"]'), 2);
    const group = data.people["sh-moysha"].comparison;
    const labels = await loc(".comparison button b").allInnerTexts();
    assert.deepEqual(
      labels,
      group.map(([id]) => data.people[id].name),
    );
    assert(await loc(".comparison").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    assert.match(await loc(".comparison p").innerText(), /No record connects/);
    console.log(width, comparisonTitle, labels);
    await click(".comparison button:has-text('Froim Stolyar (nephew)')");
    await loc("#panel .compare-link").waitFor();
    assert.equal(await loc("#panel h1").innerText(), data.people["sh-nephew"].name);
    assert.match(await loc("#panel .profile small").textContent(), /Provisional/);
    await button("Family", "#panel");
    assert.match(await loc("#panel").innerText(), /Duvid Stolyar/);
    await button("Close", "#panel");
    await button("Chart style");
    await button("Pedigree");
    // A single parent can have a horizontal link with zero bounding-box height.
    await loc(".branch-link:visible").first().waitFor();
    assert.equal(await count(".branch-link"), (await count(".sector")) - 1);
    const elder = loc('.sector:not(.uncertain)[data-id="movsha-darbenai"]');
    await elder.waitFor();
    assert.deepEqual(await elder.locator("text").allTextContents(), ["Movsha Yakub", "Family-confirmed"]);
    await solid(loc('.branch-link:not(.proposed)[data-parent="mark-darbenai"]'));
    for (const [node, id] of [
      [jakub, "jakub-plunge-father"],
      [seynia, "seynia-plunge"],
      [isaac, "isaac-provisional"],
    ]) {
      await solid(loc('.branch-link:not(.proposed)[data-parent="' + id + '"]'));
      assert.deepEqual(await node.locator("text").allTextContents(), [data.people[id].name, "Family-confirmed"]);
    }
    await verifyAdelson("pedigree");
    await verifyBranch("pedigree", "sh-uncle");
    assert.equal(await count(".sector"), ids.length + 5);
    await button("Chart style");
    await button("Fan chart");
    await loc(".fan-anchor").first().waitFor();
    await button("Zoom in");
    await button("Fit tree");
    await click('.sector[data-id="1"] circle');
    await loc("#panel h1").waitFor();
    assert.equal(await loc("#panel h1").textContent(), data.people[1].name);
    await button("Close", "#panel");
    await click('.sector[data-id="2"]');
    await loc("#panel").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await loc("#panel .panel-title").waitFor();
    await loc("#panel").evaluate((el) => (el.scrollTop = 0));
    await loc("#panel .panel-title").waitFor({ state: "hidden" });
    await button("Close", "#panel");
    await click('.sector[data-id="1"] circle');
    await button("Family", "#panel");
    await click("#panel .row");
    await button("Back", "#panel");
    await button("Close", "#panel");
    await button("Search");
    await loc("#q").fill("Moses Jacobs");
    await click("#results button");
    await loc("#panel h1").waitFor();
    console.log("search", await loc("#panel h1").textContent());
    await button("Show in tree");
    await loc(".chosen").first().waitFor();
    await button("Artifacts", "nav");
    await loc(".artifact").first().waitFor();
    assert.equal(await count(".artifact"), data.records.length);
    await button("Filters");
    await click('#popup button:has-text("Photographs")');
    await button("Filters");
    await click('#popup button:has-text("Stahler")');
    assert.equal(await loc(".filters span").textContent(), "Photographs · Stahler");
    await button("Index");
    assert.equal(await count("footer #controls:visible"), 0);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (url) => {
            window.copiedURL = url;
          },
        },
      });
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    await button("Share this view");
    const copied = new URL(await page.evaluate(() => window.copiedURL));
    assert.equal(copied.hash, "#view:Artifacts");
    assert.equal(copied.searchParams.get("media"), "photographs");
    assert.equal(copied.searchParams.get("mode"), "Index");
    assert.equal(copied.searchParams.get("branch"), "Stahler");
    const n = await count(".index .row");
    assert(n > 1 && n < data.records.length);
    await click(".index .row");
    await loc(".viewer").waitFor();
    assert.match(await loc(".vtools small").textContent(), new RegExp("/ " + n + "$"));
    await button("Toggle details", ".viewer");
    assert(await loc(".viewer article").isHidden());
    assert(await loc('.viewer [aria-label="Share artifact"]').isVisible());
    await button("Toggle details", ".viewer");
    assert(await loc(".viewer article").isVisible());
    await button("Zoom in", ".viewer");
    assert.equal(await loc("#vpct").textContent(), "140%");
    await page.keyboard.press("ArrowRight");
    await loc(".vtools small").filter({ hasText: "0002" }).waitFor();
    await button("Close", ".viewer");
    await button("Timeline", "nav");
    await button("All events");
    assert.equal(await count('.moment h2:has-text("Sharhorod · provisional")'), 5);
    await click('.moment:has-text("Two entries point back to seven")');
    assert.match(await loc(".viewer h2").textContent(), /Hersh in household 739/);
    await button("Close", ".viewer");
    await button("Places", "nav");
    await loc(".fm-area canvas").waitFor();
    await loc(".fm-area button").first().waitFor();
    await button("Summary", "nav");
    await click('.essay details:has(button[data-action="person:sh-moysha"]) > summary');
    await click('.essay button[data-action="person:sh-moysha"]');
    await loc("#panel .comparison").waitFor();
    await button("Close", "#panel");
    await button("Chapters");
    await click("#popup button:nth-child(2)");
    await click('.essay button[data-action^="record:"]');
    await button("Close", ".viewer");
    await button("Family Tree");
    await button("Rosalind’s manuscripts");
    await loc(".reading h1").waitFor();
    await button("Close", ".reading");
    await button("Search");
    await loc("#q").fill("Froim Stolyar");
    await loc("#results button").first().waitFor();
    const results = await loc("#results").innerText();
    assert(results.includes("Froim Stolyar (uncle)") && results.includes("Froim Stolyar (nephew)"));
    await goto("#person:48");
    await button(comparisonTitle, "#panel");
    await loc(".comparison").waitFor();
    await goto("#person:sh-moysha");
    await loc(".comparison").waitFor();
    await goto("#record:sh-1835");
    await loc(".viewer h2").waitFor();
    assert.match(await loc(".viewer h2").innerText(), /Provisional · Duvid’s brother Froim/);
    await goto("#place:sharhorod");
    await loc("#panel h1").waitFor();
    assert.match(await loc("#panel h1").textContent(), /Sharhorod/);
    assert.match(await loc("#panel .meta").first().innerText(), /11 people · 12 records · 12 images/);
    await goto("#person:5");
    await loc("#panel h1").waitFor();
    assert.equal(await loc("#panel h1").textContent(), data.people[5].name);
    await click(".profile button .portrait");
    await loc(".viewer h2").waitFor();
    assert.equal(await loc(".viewer .light img").getAttribute("src"), data.people[5].img);
    assert.equal(await loc(".viewer article a").first().getAttribute("href"), data.records.find((r) => r.id === "portrait-5").url);
    await button("Close", ".viewer");
    await goto("#person:11");
    await loc(".profile").getByText("Probable portrait").waitFor();
    await button("Close", "#panel");
    await button("Family Tree");
    await button("Portraits");
    assert.equal(
      await loc(".gallery .artifact > span:last-child")
        .first()
        .evaluate((label) => getComputedStyle(label).opacity),
      "1",
    );
    const portraits = data.records.filter((r) => r.id.startsWith("portrait-"));
    assert.deepEqual(
      await loc(".gallery .artifact img").evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src"))),
      portraits.map((r) => r.thumb),
    );
    for (const [id, p] of Object.entries(data.people)) {
      if (p.img) assert.equal(portraits.find((r) => r.id === "portrait-" + id)?.img, p.img);
    }
    await goto("#record:" + data.records[4].id);
    await loc(".viewer h2").waitFor();
    assert.equal(await loc(".viewer h2").textContent(), data.records[4].title);
    await goto("#place:lon");
    await loc("#panel h1").waitFor();
    assert.equal(await loc("#panel h1").textContent(), data.places.lon[0]);
    await goto("#fan:48");
    await branch.waitFor();
    assert(await branch.evaluate((el) => el.getBoundingClientRect().height >= 105));
    await click('.sector[data-id="sh-moysha"]');
    await button("Show in tree", "#panel");
    await loc('.sector.chosen[data-id="sh-moysha"]').first().waitFor();
    assert.equal(await count('.sector.chosen[data-id="sh-moysha"]'), 2);
    await goto("#fan:29");
    await loc('.sector[data-id="29"]').waitFor();
    if (!process.argv[2]) {
      const newer = "abcd1234abcd";
      await page.route("**/version.json?*", (route) => route.fulfill({ json: { build: newer } }));
      await goto("#person:32");
      await page.waitForURL((url) => url.searchParams.get("v") === newer && url.hash === "#person:32");
      await loc("#refresh-edition").waitFor();
      assert.equal(await loc("#panel h1").innerText(), "Moses Jacobs");
      console.log(width, "stale HTML upgraded once with profile preserved");
    }
    console.log(width, "all views and deep links passed");
    await page.close();
  }
  assert.deepEqual([...new Set(problems)], []);
} finally {
  await browser.close();
}
