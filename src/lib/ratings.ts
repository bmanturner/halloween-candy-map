import type {
  Rating,
  RatingAggregate,
  RatingDistribution,
  RatingScore,
} from "../types";

export type DisplayNameValidationResult =
  | { ok: true; displayName: string; raterKey: string }
  | { ok: false; error: string };

export type ScoreValidationResult =
  | { ok: true; score: RatingScore }
  | { ok: false; error: string };

export type CommentValidationResult =
  | { ok: true; comment?: string }
  | { ok: false; error: string };

const DISPLAY_NAME_MAX_LENGTH = 40;
const COMMENT_MAX_LENGTH = 500;
const COLLAPSED_WHITESPACE = /\s+/gu;
const DISPLAY_NAME_ALLOWED = /^[\p{L}\p{N} .,'’_-]+$/u;
const NORMALIZED_KEY_DISALLOWED = /[^\p{L}\p{N} .,'_-]+/gu;

export function normalizeDisplayName(input: string): string {
  return input
    .normalize("NFKC")
    .trim()
    .replace(COLLAPSED_WHITESPACE, " ")
    .replaceAll("’", "'")
    .toLowerCase()
    .replace(NORMALIZED_KEY_DISALLOWED, "");
}

export function validateDisplayName(input: unknown): DisplayNameValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "Display name is required." };
  }

  const displayName = input.normalize("NFKC").trim().replace(COLLAPSED_WHITESPACE, " ");
  if (displayName.length === 0) {
    return { ok: false, error: "Display name is required." };
  }

  if (displayName.length > DISPLAY_NAME_MAX_LENGTH) {
    return { ok: false, error: "Display name must be 40 characters or fewer." };
  }

  if (!DISPLAY_NAME_ALLOWED.test(displayName)) {
    return {
      ok: false,
      error: "Display name may only contain letters, numbers, spaces, and basic punctuation.",
    };
  }

  const raterKey = normalizeDisplayName(displayName);
  if (raterKey.length === 0) {
    return { ok: false, error: "Display name is required." };
  }

  return { ok: true, displayName, raterKey };
}

export function validateScore(input: unknown): ScoreValidationResult {
  if (
    typeof input !== "number" ||
    !Number.isInteger(input) ||
    input < 1 ||
    input > 5
  ) {
    return { ok: false, error: "Score must be an integer from 1 through 5." };
  }

  return { ok: true, score: input as RatingScore };
}

export function validateComment(input: unknown): CommentValidationResult {
  if (input === undefined || input === null) {
    return { ok: true };
  }

  if (typeof input !== "string") {
    return { ok: false, error: "Comment must be a string." };
  }

  const comment = input.trim();
  if (comment.length === 0) {
    return { ok: true };
  }

  if (comment.length > COMMENT_MAX_LENGTH) {
    return { ok: false, error: "Comment must be 500 characters or fewer." };
  }

  return { ok: true, comment };
}

export function createEmptyDistribution(): RatingDistribution {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

export function calculateAggregate(ratings: readonly Rating[]): RatingAggregate {
  const distribution = createEmptyDistribution();
  let total = 0;

  for (const rating of ratings) {
    distribution[rating.score] += 1;
    total += rating.score;
  }

  const count = ratings.length;
  return {
    average: count === 0 ? 0 : total / count,
    count,
    distribution,
  };
}

export function ratingsForName(
  ratings: readonly Rating[],
  raterKey: string,
): Rating[] {
  return ratings.filter((rating) => rating.raterKey === raterKey);
}
