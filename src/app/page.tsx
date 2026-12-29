import { readFileSync } from "node:fs";

import { FamilyApp } from "@/components/family-app";
import { build } from "@/page-content/edition";

export default function Page() {
  // Development serves pages directly. Static releases embed this JSON after export.
  return (
    <>
      {process.env.NODE_ENV === "development" && (
        <script
          id="archive"
          type="application/json"
          dangerouslySetInnerHTML={{ __html: readFileSync("archive.json", "utf8").replaceAll("<", "\\u003c") }}
        />
      )}
      <FamilyApp build={build} />
    </>
  );
}
