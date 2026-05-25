import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { OverpassResponse } from "../types";
import { normalizeOverpassResponse } from "../overpass";

describe("Overpass normalization", () => {
  it("normalizes way houses with stable IDs, geometry, centroid, address, and labels", () => {
    const response: OverpassResponse = {
      elements: [
        {
          type: "way",
          id: 12345,
          center: { lat: 45.5128, lon: -122.6795 },
          geometry: [
            { lat: 45.5127, lon: -122.6796 },
            { lat: 45.5127, lon: -122.6794 },
            { lat: 45.5129, lon: -122.6794 },
            { lat: 45.5129, lon: -122.6796 },
            { lat: 45.5127, lon: -122.6796 },
          ],
          tags: {
            building: "detached",
            "addr:housenumber": "1313",
            "addr:street": "Mockingbird Lane",
          },
        },
      ],
    };

    const houses = normalizeOverpassResponse(response);

    assert.equal(houses.length, 1);
    const house = houses[0];
    assert.ok(house);
    assert.deepEqual(house, {
      id: "osm:way:12345",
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
        osmId: 12345,
        tags: {
          building: "detached",
          "addr:housenumber": "1313",
          "addr:street": "Mockingbird Lane",
        },
      },
    });
  });

  it("normalizes relation houses from member geometry and tags", () => {
    const response: OverpassResponse = {
      elements: [
        {
          type: "relation",
          id: 67890,
          tags: {
            building: "house",
            name: "The Spider House",
            "addr:housenumber": "10",
            "addr:street": "Pumpkin Court",
            "addr:city": "Portland",
          },
          members: [
            {
              type: "way",
              ref: 1,
              role: "outer",
              geometry: [
                { lat: 45.1, lon: -122.1 },
                { lat: 45.1, lon: -122.0 },
                { lat: 45.2, lon: -122.0 },
                { lat: 45.2, lon: -122.1 },
              ],
            },
          ],
        },
      ],
    };

    const houses = normalizeOverpassResponse(response);

    assert.equal(houses.length, 1);
    const house = houses[0];
    assert.ok(house);
    assert.equal(house.id, "osm:relation:67890");
    assert.equal(house.label, "The Spider House");
    assert.equal(house.address, "10 Pumpkin Court, Portland");
    assert.deepEqual(house.coordinate, { latitude: 45.15, longitude: -122.05 });
    assert.deepEqual(house.footprint, {
      type: "Polygon",
      coordinates: [
        { latitude: 45.1, longitude: -122.1 },
        { latitude: 45.1, longitude: -122.0 },
        { latitude: 45.2, longitude: -122.0 },
        { latitude: 45.2, longitude: -122.1 },
      ],
    });
    assert.deepEqual(house.source, {
      provider: "openstreetmap",
      osmType: "relation",
      osmId: 67890,
      tags: {
        building: "house",
        name: "The Spider House",
        "addr:housenumber": "10",
        "addr:street": "Pumpkin Court",
        "addr:city": "Portland",
      },
    });
  });

  it("filters invalid elements and applies result limits without synthetic fallback", () => {
    const response: OverpassResponse = {
      elements: [
        {
          type: "node",
          id: 1,
          lat: 45,
          lon: -122,
          tags: { building: "house" },
        },
        {
          type: "way",
          id: 2,
          center: { lat: 45, lon: -122 },
          tags: { amenity: "school" },
        },
        {
          type: "way",
          id: 3,
          tags: { building: "house" },
        },
        {
          type: "way",
          id: 4,
          center: { lat: 45.4, lon: -122.4 },
          tags: { building: "residential", "addr:housenumber": "4", "addr:street": "Valid Way" },
        },
        {
          type: "relation",
          id: 5,
          center: { lat: 45.5, lon: -122.5 },
          tags: { building: "house", "addr:housenumber": "5", "addr:street": "Valid Way" },
        },
      ],
    };

    const houses = normalizeOverpassResponse(response, 1);

    assert.equal(houses.length, 1);
    const house = houses[0];
    assert.ok(house);
    assert.equal(house.id, "osm:way:4");
    assert.equal(house.label, "4 Valid Way");
    assert.deepEqual(normalizeOverpassResponse({ elements: [] }), []);
  });
});
