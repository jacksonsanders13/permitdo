import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { codeVersions, formFields, pickRow, resultRows, revisionNumber, statusOf } from "./fbc-parse";

// Saved from floridabuilding.org on 2026-11-29: a search for FL27077.
const results = readFileSync(join(__dirname, "__fixtures__", "fbc-results.html"), "utf8");

const searchForm = `<form>
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc&#39;def" />
<input type="hidden" name="__VIEWSTATEGENERATOR" value="1234ABCD" />
<input id="rbGenOutPut_0" type="radio" name="rbGenOutPut" value="1" checked="checked" />
<input id="rbGenOutPut_1" type="radio" name="rbGenOutPut" value="0" />
<input name="txtAppNum:txtTextbox" type="text" id="txtAppNum_txtTextbox" />
<input id="chkExpireDate" type="checkbox" name="chkExpireDate" />
<input type="submit" name="btnGo" value="Go" />
<select name="lstCodeVersion:drpCustomDropdown" id="x">
  <option value="2020">2020</option><option value="2026">Pre-2026</option><option selected="selected" value="2023">2023</option>
</select>
<select name="lstAppStatus:drpCustomDropdown"><option value="-2">ALL</option><option value="1">Approved</option></select>
</form>`;

describe("search form", () => {
  it("posts what a browser would", () => {
    expect(formFields(searchForm)).toEqual({
      __VIEWSTATE: "abc'def",
      __VIEWSTATEGENERATOR: "1234ABCD",
      rbGenOutPut: "1",
      "txtAppNum:txtTextbox": "",
      "lstCodeVersion:drpCustomDropdown": "2023",
      "lstAppStatus:drpCustomDropdown": "-2",
    });
  });
  it("lists code versions", () => expect(codeVersions(searchForm)).toEqual(["2020", "2026", "2023"]));
});

describe("results grid", () => {
  it("reads the saved FL27077 search", () => {
    expect(resultRows(results)).toEqual([{ application: "FL27077-R2", revisionNo: 2, manufacturer: "GlassCraft Door Corporation", rawStatus: "Approved" }]);
  });
  it("no grid means no rows", () => expect(resultRows("<html>nothing</html>")).toEqual([]));
});

describe("picking the row", () => {
  const rows = [
    { application: "FL100-R1", revisionNo: 1, manufacturer: "A", rawStatus: "Revoked" },
    { application: "FL100-R3", revisionNo: 3, manufacturer: "A", rawStatus: "Approved" },
    { application: "FL1000", revisionNo: 0, manufacturer: "B", rawStatus: "Approved" },
  ];
  it("no revision: latest", () => expect(pickRow(rows, "100", "").row?.application).toBe("FL100-R3"));
  it("exact revision", () => expect(pickRow(rows, "100", "R1").status).toBe("revoked"));
  it("revision written as a number", () => expect(pickRow(rows, "100", "3").status).toBe("approved"));
  it("unlisted revision is not guessed", () => {
    const r = pickRow(rows, "100", "R2");
    expect(r.status).toBe("other");
    expect(r.shown).toContain("not listed");
  });
  it("FL100 doesn't match FL1000", () => expect(pickRow(rows.slice(2), "100", "").status).toBe("not_found"));
});

describe("status words", () => {
  it.each([
    ["Approved", "approved"],
    ["Approved*", "approved"],
    ["Revoked", "revoked"],
    ["Suspended", "suspended"],
    ["Denied", "denied"],
    ["Pending Validation", "pending"],
    ["Validated", "pending"],
    ["Withdrawn", "other"],
  ])("%s → %s", (raw, want) => expect(statusOf(raw)).toBe(want));
  it("revision numbers", () => {
    expect(revisionNumber("R2")).toBe(2);
    expect(revisionNumber(" r12 ")).toBe(12);
    expect(revisionNumber("")).toBeNull();
    expect(revisionNumber("A")).toBeNull();
  });
});
