import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Rating } from "../types";
import {
  calculateAggregate,
  createEmptyDistribution,
  normalizeDisplayName,
  ratingsForName,
  validateComment,
  validateDisplayName,
  validateScore,
} from "./ratings";

const baseRating = (overrides: Partial<Rating>): Rating => {
  const rating: Rating = {
    id: overrides.id ?? "rating-1",
    houseId: overrides.houseId ?? "osm:way:100",
    score: overrides.score ?? 3,
    raterName: overrides.raterName ?? "Guest",
    raterKey: overrides.raterKey ?? "guest",
    createdAt: overrides.createdAt ?? "2026-05-24T00:00:00.000Z",
  };

  if (overrides.comment !== undefined) {
    rating.comment = overrides.comment;
  }

  return rating;
};

describe("rating helpers", () => {
  it("creates an empty distribution with every score bucket", () => {
    assert.deepEqual(createEmptyDistribution(), { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  it("calculates aggregate average, count, and distribution", () => {
    const ratings: Rating[] = [
      baseRating({ id: "a", score: 5 }),
      baseRating({ id: "b", score: 4 }),
      baseRating({ id: "c", score: 1 }),
      baseRating({ id: "d", score: 5 }),
    ];

    assert.deepEqual(calculateAggregate(ratings), {
      average: 3.75,
      count: 4,
      distribution: { 1: 1, 2: 0, 3: 0, 4: 1, 5: 2 },
    });
  });

  it("returns an empty aggregate for no ratings", () => {
    assert.deepEqual(calculateAggregate([]), {
      average: 0,
      count: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
  });

  it("does not mutate ratings while aggregating or filtering", () => {
    const ratings: Rating[] = [
      baseRating({ id: "a", score: 2, raterKey: "sam" }),
      baseRating({ id: "b", score: 5, raterKey: "alex" }),
    ];
    const before = structuredClone(ratings);

    calculateAggregate(ratings);
    const filtered = ratingsForName(ratings, "sam");

    assert.deepEqual(ratings, before);
    assert.notEqual(filtered, ratings);
    assert.deepEqual(filtered, [ratings[0]]);
  });

  it("accepts only integer scores from one through five", () => {
    assert.deepEqual(validateScore(1), { ok: true, score: 1 });
    assert.deepEqual(validateScore(5), { ok: true, score: 5 });

    for (const invalidScore of [0, 6, 3.5, Number.NaN, "5", null]) {
      assert.equal(validateScore(invalidScore).ok, false);
    }
  });

  it("normalizes display names to stable scoped keys", () => {
    assert.equal(normalizeDisplayName("  SAM\tO’Neil  "), "sam o'neil");
    assert.equal(normalizeDisplayName("Kid<script>"), "kidscript");

    assert.deepEqual(validateDisplayName("  Sam   O’Neil  "), {
      ok: true,
      displayName: "Sam O’Neil",
      raterKey: "sam o'neil",
    });
  });

  it("rejects invalid display names", () => {
    assert.equal(validateDisplayName("   ").ok, false);
    assert.equal(validateDisplayName("a".repeat(41)).ok, false);
    assert.equal(validateDisplayName("Sam 🎃").ok, false);
    assert.equal(validateDisplayName({ name: "Sam" }).ok, false);
  });

  it("filters ratings by normalized display-name key", () => {
    const ratings: Rating[] = [
      baseRating({ id: "a", raterName: "Sam", raterKey: "sam", score: 5 }),
      baseRating({ id: "b", raterName: "SAM", raterKey: "sam", score: 4 }),
      baseRating({ id: "c", raterName: "Alex", raterKey: "alex", score: 1 }),
    ];

    assert.deepEqual(ratingsForName(ratings, "sam"), [ratings[0], ratings[1]]);
  });

  it("accepts missing and empty comments as undefined and trims text", () => {
    assert.deepEqual(validateComment(undefined), { ok: true });
    assert.deepEqual(validateComment(null), { ok: true });
    assert.deepEqual(validateComment("   "), { ok: true });
    assert.deepEqual(validateComment("  Great candy!  "), {
      ok: true,
      comment: "Great candy!",
    });
  });

  it("rejects invalid comments", () => {
    assert.equal(validateComment(123).ok, false);
    assert.equal(validateComment("a".repeat(501)).ok, false);
  });
});
