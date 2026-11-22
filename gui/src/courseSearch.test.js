import { test } from "node:test";
import assert from "node:assert/strict";
import { searchCourses, getInstructors, moreMatches, MAX_SUGGESTIONS, MORE_STEP } from "./courseSearch.js";
import { readFileSync } from "node:fs";

const sec = (instructor) => ({ sections: { lectures: [{ instructor }] } });
const catalog = {
  "CSCI 104": { description: "Data structures and algorithms", ...sec("Mark Redekopp") },
  "CSCI 201": { description: "Principles of software development", ...sec("TBD") },
  "MATH 225": { description: "Linear algebra", ...sec("Ana Lopez") },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`WRIT ${100 + i}`, { description: "Writing", ...sec("TBD") }])),
};

test("matches code (ignoring spaces and dashes), description and instructor", () => {
  assert.deepEqual(searchCourses(catalog, "csci-104").shown, ["CSCI 104"]);
  assert.deepEqual(searchCourses(catalog, "csci104").shown, ["CSCI 104"]);
  assert.deepEqual(searchCourses(catalog, "linear alg").shown, ["MATH 225"]);
  assert.deepEqual(searchCourses(catalog, "redekopp").shown, ["CSCI 104"]);
});

test("an empty or blank query says nothing", () => {
  for (const q of ["", "   "]) assert.deepEqual(searchCourses(catalog, q), { shown: [], more: 0, notFound: false, allAdded: false });
  assert.equal(searchCourses(null, "csci").notFound, false);
});

test("a query that matches nothing is notFound", () => {
  const r = searchCourses(catalog, "zzzz 999");
  assert.deepEqual(r.shown, []);
  assert.equal(r.notFound, true);
  assert.equal(r.allAdded, false);
});

test("truncated results report how many more there are", () => {
  const r = searchCourses(catalog, "writ");
  assert.equal(r.shown.length, 8);
  assert.equal(r.more, 4);
  assert.equal(r.notFound, false);
  assert.equal(searchCourses(catalog, "writ", [], 20).more, 0);
});

test("already-added courses are hidden and don't count as 'more'", () => {
  const added = ["WRIT 100", "WRIT 101"];
  const r = searchCourses(catalog, "writ", added);
  assert.ok(!r.shown.some((c) => added.includes(c)));
  assert.equal(r.more, 2); // 10 left, 8 shown
});

test("if every match is already added, it isn't 'not found'", () => {
  const r = searchCourses(catalog, "linear", ["MATH 225"]);
  assert.deepEqual(r, { shown: [], more: 0, notFound: false, allAdded: true });
});

test("getInstructors skips TBD and dedupes", () => {
  assert.deepEqual(getInstructors({ sections: { a: [{ instructor: "X" }, { instructor: "X" }], b: [{ instructor: "TBD" }] } }), ["X"]);
  assert.deepEqual(getInstructors(undefined), []);
});

// "… and 1156 more matches. Keep typing" left no way to see them but typing.
// The line now has a button that shows the next batch.
test("more matches can be shown, a batch at a time", () => {
  assert.equal(moreMatches(0), null);
  assert.equal(moreMatches(1156), `Show ${MORE_STEP} more`);
  assert.equal(moreMatches(4), "Show 4 more");
  const first = searchCourses(catalog, "writ");
  const next = searchCourses(catalog, "writ", [], MAX_SUGGESTIONS + MORE_STEP);
  assert.deepEqual(next.shown.slice(0, first.shown.length), first.shown); // the first batch stays put
  assert.equal(next.shown.length, 12);
  assert.equal(next.more, 0);
});

test("the dropdown wires the button up, starts over on a new search, and scrolls", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.match(app, /searchCourses\(catalog, query, expanded, searchLimit\)/);
  assert.match(app, /onClick=\{\(\) => setSearchLimit\(\(n\) => n \+ MORE_STEP\)\}/);
  assert.match(app, /onChange=\{\(e\) => \{ setQuery\(e\.target\.value\); setSearchLimit\(MAX_SUGGESTIONS\); \}\}/);
  assert.match(app, /maxHeight: 440, overflowY: "auto"/);
});

// "… and 1116 more matches. Keep typing to narrow it down." is gone; the
// button is the whole line.
test("the dropdown's last line is just the button", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /more matches|Keep typing to narrow it down/);
  assert.match(app, />\s*\{more\}\s*<\/button>/);
});

// Searching "IR" listed ACMD, ACCT, ... courses whose descriptions contain
// "their" or "required", and no IR course in the first 8.
test("a subject search lists that subject's courses first", () => {
  const real = JSON.parse(readFileSync(new URL("../public/catalog.json", import.meta.url), "utf8"));
  const ir = searchCourses(real, "IR");
  assert.deepEqual(ir.shown, ["IR 101", "IR 210", "IR 211", "IR 213", "IR 303", "IR 304", "IR 305", "IR 306"]);
  const all = searchCourses(real, "ir", [], 100000).shown;
  const irCount = Object.keys(real).filter((c) => c.startsWith("IR ")).length;
  assert.ok(all.slice(0, irCount).every((c) => c.startsWith("IR ")), "every IR course before anything else");
  assert.ok(all.indexOf("IRAN 150") < all.indexOf("POIR 534"), "code starts with it, then contains it");
  assert.ok(searchCourses(real, "csci").shown.every((c) => c.startsWith("CSCI ")));
  assert.equal(searchCourses(real, "csci 104").shown[0], "CSCI 104");
  assert.equal(searchCourses(real, "ira").shown[0], "IRAN 150");
});

test("code matches beat description matches, then instructor matches", () => {
  const cat = {
    "ACCT 100": { description: "Their first course", ...sec("TBD") },
    "POIR 500": { description: "Politics", ...sec("TBD") },
    "IR 300": { description: "Relations", ...sec("TBD") },
    "IR 30": { description: "Relations", ...sec("TBD") },
    "ZOO 1": { description: "Animals", ...sec("Irma Diaz") },
  };
  assert.deepEqual(searchCourses(cat, "ir").shown, ["IR 30", "IR 300", "POIR 500", "ACCT 100", "ZOO 1"]);
});
