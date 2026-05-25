import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { prepareDisplayNameForStorage } from "./session";

describe("session display-name preparation", () => {
  it("trims display names and collapses internal whitespace before storage", () => {
    assert.deepEqual(prepareDisplayNameForStorage("  Sam\t  O’Neil  "), {
      ok: true,
      displayName: "Sam O’Neil",
      raterKey: "sam o'neil",
    });
  });

  it("preserves valid punctuation used by the shared display-name validator", () => {
    assert.deepEqual(prepareDisplayNameForStorage("A.J. Smith-Jones"), {
      ok: true,
      displayName: "A.J. Smith-Jones",
      raterKey: "a.j. smith-jones",
    });
  });

  it("normalizes rater keys without changing stored display punctuation", () => {
    assert.deepEqual(prepareDisplayNameForStorage("Jean_Luc O’Neil"), {
      ok: true,
      displayName: "Jean_Luc O’Neil",
      raterKey: "jean_luc o'neil",
    });
  });

  it("rejects invalid display names with stable error shapes", () => {
    assert.deepEqual(prepareDisplayNameForStorage("   "), {
      ok: false,
      error: "Display name is required.",
    });
    assert.deepEqual(prepareDisplayNameForStorage(undefined), {
      ok: false,
      error: "Display name is required.",
    });
    assert.deepEqual(prepareDisplayNameForStorage(null), {
      ok: false,
      error: "Display name is required.",
    });
    assert.deepEqual(prepareDisplayNameForStorage({ name: "Sam" }), {
      ok: false,
      error: "Display name is required.",
    });
    assert.deepEqual(prepareDisplayNameForStorage("a".repeat(41)), {
      ok: false,
      error: "Display name must be 40 characters or fewer.",
    });
    assert.deepEqual(prepareDisplayNameForStorage("Sam 🎃"), {
      ok: false,
      error: "Display name may only contain letters, numbers, spaces, and basic punctuation.",
    });
  });
});
