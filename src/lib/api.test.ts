import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { ApiClientError, buildApiUrl, getApiBaseUrl } from "./api";

const originalApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

afterEach(() => {
  if (originalApiBaseUrl === undefined) {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
  } else {
    process.env.EXPO_PUBLIC_API_BASE_URL = originalApiBaseUrl;
  }
});

describe("API helper configuration", () => {
  it("rejects a missing base URL with native Expo guidance and no web fallback", () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;

    assert.throws(
      () => getApiBaseUrl(),
      (error) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /Missing EXPO_PUBLIC_API_BASE_URL/);
        assert.match(error.message, /iOS simulator/);
        assert.match(error.message, /Android emulator/);
        assert.match(error.message, /physical device/);
        assert.match(error.message, /Restart Expo Go/);
        assert.doesNotMatch(error.message, /localhost:3000/);
        assert.doesNotMatch(error.message, /window\.location/);
        assert.doesNotMatch(error.message, /web fallback/i);
        return true;
      },
    );
  });

  it("trims the configured base URL and removes trailing slashes", () => {
    assert.equal(getApiBaseUrl("  http://192.168.1.25:3000///  "), "http://192.168.1.25:3000");
  });

  it("builds URLs with exactly one path separator after the base", () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = " http://192.168.1.25:3000/// ";

    assert.equal(
      buildApiUrl("/api/neighborhood"),
      "http://192.168.1.25:3000/api/neighborhood",
    );
  });

  it("encodes query parameters and omits undefined values", () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = "http://192.168.1.25:3000";

    const url = buildApiUrl("api/neighborhood", {
      lat: 40.7128,
      lon: -74.006,
      radius: 250,
      name: "Sam O'Neil & Kids",
      empty: "",
      omitted: undefined,
    });

    assert.equal(
      url,
      "http://192.168.1.25:3000/api/neighborhood?lat=40.7128&lon=-74.006&radius=250&name=Sam+O%27Neil+%26+Kids&empty=",
    );
  });

  it("constructs API errors with status, code, details, and Error semantics", () => {
    const details = { field: "displayName" };
    const error = new ApiClientError(422, "invalid_request", "Display name is required", details);

    assert.ok(error instanceof Error);
    assert.equal(error.name, "ApiClientError");
    assert.equal(error.message, "Display name is required");
    assert.equal(error.status, 422);
    assert.equal(error.code, "invalid_request");
    assert.equal(error.details, details);
  });
});
