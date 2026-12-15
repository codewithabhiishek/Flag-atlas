import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES } from "../src/data/countries.js";
import { BUILDABLE } from "../src/data/buildableFlags.js";
import { REGIONS } from "../src/data/regions.js";
import { ID_TO_CODE, NAME_TO_CODE } from "../src/data/geoMap.js";

test("COUNTRIES has unique codes, unique names, and valid regions", () => {
  const codes = new Set(COUNTRIES.map((c) => c.code));
  const names = new Set(COUNTRIES.map((c) => c.name));
  const regionNames = new Set(REGIONS.map((r) => r.name || r.id || r));

  assert.equal(codes.size, COUNTRIES.length);
  assert.equal(names.size, COUNTRIES.length);
  for (const c of COUNTRIES) {
    assert.match(c.code, /^[a-z]{2}$/);
    assert.ok(regionNames.has(c.region), `Invalid region ${c.region} for ${c.code}`);
  }
});

test("BUILDABLE flags reference valid country codes with unique entries", () => {
  const codes = new Set(COUNTRIES.map((c) => c.code));
  const seen = new Set();
  for (const b of BUILDABLE) {
    assert.ok(codes.has(b.code), `Unknown buildable flag code: ${b.code}`);
    assert.ok(!seen.has(b.code), `Duplicate buildable flag code: ${b.code}`);
    seen.add(b.code);
    assert.ok(Array.isArray(b.stripes) && b.stripes.length > 0, `Empty stripes for ${b.code}`);
  }
});

test("geoMap covers every country in COUNTRIES", () => {
  const mapped = new Set([...Object.values(ID_TO_CODE), ...Object.values(NAME_TO_CODE)]);
  for (const c of COUNTRIES) {
    assert.ok(mapped.has(c.code), `Country ${c.code} missing from geoMap`);
  }
});
