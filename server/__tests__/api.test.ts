import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import type { House, NeighborhoodResponse, RatingPostResponse } from "../../src/types";
import { createServer } from "../index";
import type { NormalizedOverpassHouse } from "../types";

const sampleHouse: House = {
  id: "osm:way:1001",
  label: "1313 Mockingbird Lane",
  address: "1313 Mockingbird Lane",
  coordinate: { latitude: 45.5128, longitude: -122.6795 },
  footprint: {
    type: "Polygon",
    coordinates: [
      { latitude: 45.5127, longitude: -122.6796 },
      { latitude: 45.5127, longitude: -122.6794 },
      { latitude: 45.5129, longitude: -122.6794 },
      { latitude: 45.5129, longitude: -122.6796 },
      { latitude: 45.5127, longitude: -122.6796 },
    ],
  },
  source: {
    provider: "openstreetmap",
    osmType: "way",
    osmId: 1001,
    tags: {
      building: "house",
      "addr:housenumber": "1313",
      "addr:street": "Mockingbird Lane",
    },
  },
};

const sampleNormalizedHouse: NormalizedOverpassHouse = {
  house: sampleHouse,
  osmType: "way",
  osmId: 1001,
};

let tempDir: string;
let activeServers: Server[] = [];

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "halloween-candy-map-api-"));
  activeServers = [];
});

afterEach(async () => {
  await Promise.all(activeServers.map((server) => closeServer(server)));
  await rm(tempDir, { recursive: true, force: true });
});

describe("HTTP API", () => {
  it("returns not found for house detail before a house is known", async () => {
    const client = await startTestServer([]);

    const response = await client.get("/api/houses/osm:way:404?name=Sam");

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error?.code, "string");
    assert.equal(typeof body.error?.message, "string");
  });

  it("returns neighborhood DTOs from a provider-backed OpenStreetMap house", async () => {
    const client = await startTestServer([sampleNormalizedHouse]);

    const response = await client.get(
      "/api/neighborhood?lat=45.5128&lon=-122.6795&radius=250&name=Sam",
    );

    assert.equal(response.status, 200);
    const body = (await response.json()) as NeighborhoodResponse;
    assert.deepEqual(body.center, { latitude: 45.5128, longitude: -122.6795 });
    assert.equal(body.radiusMeters, 250);
    assert.equal(body.houses.length, 1);
    assert.deepEqual(body.houses[0], {
      house: sampleHouse,
      aggregate: {
        average: 0,
        count: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      },
      myRatings: [],
    });
  });

  it("scopes myRatings by normalized display name while keeping aggregate across raters", async () => {
    const client = await startTestServer([sampleNormalizedHouse]);
    await assertKnownHouse(client);

    const samPost = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 5,
      comment: " Full-size bars ",
      raterName: "  Sam  O’Neil ",
    });
    assert.equal(samPost.status, 201);

    const alexPost = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 2,
      comment: "Only raisins",
      raterName: "Alex",
    });
    assert.equal(alexPost.status, 201);

    const samDetail = await client.get("/api/houses/osm:way:1001?name=SAM%20O%27Neil");
    assert.equal(samDetail.status, 200);
    const samBody = await samDetail.json();
    assert.equal(samBody.aggregate.count, 2);
    assert.equal(samBody.aggregate.average, 3.5);
    assert.deepEqual(samBody.aggregate.distribution, { 1: 0, 2: 1, 3: 0, 4: 0, 5: 1 });
    assert.equal(samBody.ratings.length, 2);
    assert.equal(samBody.myRatings.length, 1);
    assert.equal(samBody.myRatings[0].score, 5);
    assert.equal(samBody.myRatings[0].comment, "Full-size bars");
    assert.equal(samBody.myRatings[0].raterKey, "sam o'neil");

    const alexDetail = await client.get("/api/houses/osm:way:1001?name=Alex");
    assert.equal(alexDetail.status, 200);
    const alexBody = await alexDetail.json();
    assert.equal(alexBody.aggregate.count, 2);
    assert.equal(alexBody.myRatings.length, 1);
    assert.equal(alexBody.myRatings[0].score, 2);
    assert.equal(alexBody.myRatings[0].raterKey, "alex");
  });

  it("POST rating updates aggregate, distribution, comments, and current-name myRatings", async () => {
    const client = await startTestServer([sampleNormalizedHouse]);
    await assertKnownHouse(client);

    const first = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 4,
      comment: "  Good selection  ",
      raterName: "Sam",
    });
    assert.equal(first.status, 201);

    const second = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 5,
      raterName: "Sam",
    });
    assert.equal(second.status, 201);
    const body = (await second.json()) as RatingPostResponse;

    assert.equal(body.house.id, "osm:way:1001");
    assert.equal(body.rating.score, 5);
    assert.equal(body.rating.raterName, "Sam");
    assert.equal(body.rating.raterKey, "sam");
    assert.equal(body.rating.comment, undefined);
    assert.equal(body.aggregate.count, 2);
    assert.equal(body.aggregate.average, 4.5);
    assert.deepEqual(body.aggregate.distribution, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
    assert.deepEqual(
      body.ratings.map((rating) => rating.comment),
      ["Good selection", undefined],
    );
    assert.deepEqual(
      body.myRatings.map((rating) => rating.score),
      [4, 5],
    );
  });

  it("rejects invalid display names, scores, comments, and malformed bodies", async () => {
    const client = await startTestServer([sampleNormalizedHouse]);
    await assertKnownHouse(client);

    const invalidName = await client.get("/api/neighborhood?lat=45&lon=-122&radius=250&name=Sam%20%F0%9F%8E%83");
    await assertValidationError(invalidName);

    const invalidScore = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 6,
      raterName: "Sam",
    });
    await assertValidationError(invalidScore);

    const invalidComment = await client.post("/api/houses/osm:way:1001/ratings", {
      score: 4,
      comment: "a".repeat(501),
      raterName: "Sam",
    });
    await assertValidationError(invalidComment);

    const missingBody = await fetch(`${client.baseUrl}/api/houses/osm:way:1001/ratings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
    });
    await assertValidationError(missingBody);

    const malformedBody = await fetch(`${client.baseUrl}/api/houses/osm:way:1001/ratings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    await assertValidationError(malformedBody);
  });
});

const startTestServer = async (houses: NormalizedOverpassHouse[]) => {
  const dataFilePath = join(tempDir, "ratings.json");
  const server = createServer({
    dataFilePath,
    houseProvider: async () => houses,
  });
  activeServers.push(server);

  if (!server.listening) {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
  }

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    get: (path: string) => fetch(`${baseUrl}${path}`),
    post: (path: string, body: unknown) =>
      fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
  };
};

const assertKnownHouse = async (client: Awaited<ReturnType<typeof startTestServer>>) => {
  const response = await client.get(
    "/api/neighborhood?lat=45.5128&lon=-122.6795&radius=250&name=Sam",
  );
  assert.equal(response.status, 200);
};

const assertValidationError = async (response: Response) => {
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(typeof body.error?.code, "string");
  assert.equal(typeof body.error?.message, "string");
};

const closeServer = (server: Server) =>
  new Promise<void>((resolve, reject) => {
    if (!server.listening) {
      resolve();
      return;
    }

    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
