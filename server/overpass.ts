import type {
  House,
  HouseFootprintPolygon,
  HouseId,
  OverpassCoordinate,
  OverpassElement,
  OverpassResponse,
} from "./types";

export const DEFAULT_RADIUS_METERS = 250;
export const MIN_RADIUS_METERS = 25;
export const MAX_RADIUS_METERS = 1_000;
export const DEFAULT_OVERPASS_LIMIT = 60;
export const DEFAULT_OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";
const OVERPASS_USER_AGENT = "halloween-candy-map";

const EXCLUDED_BUILDING_VALUES =
  "^(garage|garages|shed|roof|carport|greenhouse|barn|stable|storage_tank|service|transformer|kiosk)$";
const EXCLUDED_BUILDING_PATTERN = new RegExp(EXCLUDED_BUILDING_VALUES, "i");

type ParseableNumber = string | number | null | undefined;

export type ParsedOverpassQuery = {
  latitude: number;
  longitude: number;
  radiusMeters: number;
};

export type OverpassFetchOptions = ParsedOverpassQuery & {
  endpoint?: string;
  limit?: number;
  signal?: AbortSignal;
};
export const fetchHousesFromOverpass = fetchOverpassHouses;


export class OverpassInputError extends Error {
  readonly code = "INVALID_OVERPASS_QUERY";
  readonly statusCode = 400;
  readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message);
    this.name = "OverpassInputError";
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export class OverpassRequestError extends Error {
  readonly code = "OVERPASS_REQUEST_FAILED";
  readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = "OverpassRequestError";
  }
}

export function parseLatitude(value: ParseableNumber): number {
  return parseBoundedNumber(value, "lat", "Latitude", -90, 90, false);
}

export function parseLongitude(value: ParseableNumber): number {
  return parseBoundedNumber(value, "lon", "Longitude", -180, 180, false);
}

export function parseRadiusMeters(value: ParseableNumber): number {
  return parseBoundedNumber(
    value,
    "radius",
    "Radius",
    MIN_RADIUS_METERS,
    MAX_RADIUS_METERS,
    true,
  );
}

export function parseOverpassQuery(input: {
  lat?: ParseableNumber;
  lon?: ParseableNumber;
  radius?: ParseableNumber;
}): ParsedOverpassQuery {
  return {
    latitude: parseLatitude(input.lat),
    longitude: parseLongitude(input.lon),
    radiusMeters: parseRadiusMeters(input.radius),
  };
}

export function buildOverpassQuery(params: ParsedOverpassQuery, limit = DEFAULT_OVERPASS_LIMIT): string {
  const resultLimit = assertIntegerInRange(limit, "limit", "Limit", 1, 200);
  const lat = formatOverpassNumber(params.latitude);
  const lon = formatOverpassNumber(params.longitude);
  const radius = formatOverpassNumber(params.radiusMeters);

  return `[out:json][timeout:15];
(
  way(around:${radius},${lat},${lon})["building"]["building"!~"${EXCLUDED_BUILDING_VALUES}"];
  relation(around:${radius},${lat},${lon})["building"]["building"!~"${EXCLUDED_BUILDING_VALUES}"];
  way(around:${radius},${lat},${lon})["addr:housenumber"];
  relation(around:${radius},${lat},${lon})["addr:housenumber"];
);
out body geom ${resultLimit};`;
}

export async function fetchOverpassHouses(options: OverpassFetchOptions): Promise<House[]> {
  const endpoint = options.endpoint ?? process.env.OVERPASS_ENDPOINT ?? DEFAULT_OVERPASS_ENDPOINT;
  const limit = options.limit ?? DEFAULT_OVERPASS_LIMIT;
  const query = buildOverpassQuery(options, limit);
  const body = new URLSearchParams({ data: query });
  const init: RequestInit = {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "user-agent": OVERPASS_USER_AGENT,
    },
    body,
  };

  if (options.signal !== undefined) {
    init.signal = options.signal;
  }

  const response = await fetch(endpoint, init);

  if (!response.ok) {
    throw new OverpassRequestError(`Overpass request failed with HTTP ${response.status}`);
  }

  const json = (await response.json()) as unknown;
  return normalizeOverpassResponse(assertOverpassResponse(json), limit);
}

export function normalizeOverpassResponse(
  response: OverpassResponse,
  limit = DEFAULT_OVERPASS_LIMIT,
): House[] {
  const max = assertIntegerInRange(limit, "limit", "Limit", 1, 200);
  const houses: House[] = [];
  const seen = new Set<HouseId>();

  for (const element of response.elements) {
    if (houses.length >= max) {
      break;
    }

    if (element.type !== "way" && element.type !== "relation") {
      continue;
    }

    const house = normalizeOverpassElement(element);
    if (house === null || seen.has(house.id)) {
      continue;
    }

    seen.add(house.id);
    houses.push(house);
  }

  return houses;
}

function normalizeOverpassElement(element: OverpassElement): House | null {
  const osmType = element.type;
  if (osmType !== "way" && osmType !== "relation") {
    return null;
  }

  const tags = element.tags ?? {};
  if (!isPlausibleHouseElement(tags)) {
    return null;
  }

  const coordinate = getElementCoordinate(element);
  if (coordinate === null) {
    return null;
  }

  const id = `osm:${osmType}:${element.id}` as HouseId;
  const address = buildAddress(tags);
  const label = buildLabel(tags, address, element.id);
  const footprint = buildFootprint(element);
  const sourceTags = Object.keys(tags).length > 0 ? { ...tags } : undefined;

  const house: House = {
    id,
    label,
    coordinate,
    source: {
      provider: "openstreetmap",
      osmType,
      osmId: element.id,
    },
  };

  if (address !== undefined) {
    house.address = address;
  }

  if (footprint !== undefined) {
    house.footprint = footprint;
  }

  if (sourceTags !== undefined && house.source !== undefined) {
    house.source.tags = sourceTags;
  }

  return house;
}

function parseBoundedNumber(
  value: ParseableNumber,
  field: string,
  label: string,
  min: number,
  max: number,
  useDefault: boolean,
): number {
  if (value === null || value === undefined || value === "") {
    if (useDefault) {
      return DEFAULT_RADIUS_METERS;
    }
    throw new OverpassInputError(`${label} is required`, { field });
  }

  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new OverpassInputError(`${label} must be a finite number`, { field, value });
  }

  if (parsed < min || parsed > max) {
    throw new OverpassInputError(`${label} must be between ${min} and ${max}`, {
      field,
      value: parsed,
      min,
      max,
    });
  }

  return parsed;
}

function assertIntegerInRange(
  value: number,
  field: string,
  label: string,
  min: number,
  max: number,
): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new OverpassInputError(`${label} must be an integer between ${min} and ${max}`, {
      field,
      value,
      min,
      max,
    });
  }

  return value;
}

function formatOverpassNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(7)));
}

function assertOverpassResponse(value: unknown): OverpassResponse {
  if (!isObject(value) || !Array.isArray(value.elements)) {
    throw new OverpassRequestError("Overpass response did not contain an elements array");
  }

  return value as OverpassResponse;
}

function isPlausibleHouseElement(tags: Record<string, string>): boolean {
  if (normalizeText(tags["addr:housenumber"]) !== undefined) {
    return true;
  }

  const building = normalizeText(tags.building);
  return building !== undefined && !EXCLUDED_BUILDING_PATTERN.test(building);
}

function getElementCoordinate(element: OverpassElement) {
  if (isCoordinate(element.center)) {
    return toCoordinate(element.center);
  }

  const geometry = getElementGeometry(element);
  if (geometry.length > 0) {
    const centroid = centroidOf(geometry);
    if (centroid !== null) {
      return centroid;
    }
  }

  return null;
}

function buildFootprint(element: OverpassElement): HouseFootprintPolygon | undefined {
  const geometry = getElementGeometry(element);
  if (geometry.length < 3) {
    return undefined;
  }

  const coordinates = geometry.map(toCoordinate);
  if (coordinates.length < 3) {
    return undefined;
  }

  return {
    type: "Polygon",
    coordinates,
  };
}

function getElementGeometry(element: OverpassElement): OverpassCoordinate[] {
  if (element.geometry !== undefined) {
    const geometry = element.geometry.filter(isCoordinate);
    if (geometry.length > 0) {
      return geometry;
    }
  }

  if (element.members === undefined) {
    return [];
  }

  const geometry: OverpassCoordinate[] = [];
  for (const member of element.members) {
    if (member.geometry === undefined) {
      continue;
    }

    for (const point of member.geometry) {
      if (isCoordinate(point)) {
        geometry.push(point);
      }
    }
  }

  return geometry;
}

function centroidOf(points: OverpassCoordinate[]) {
  let latitudeTotal = 0;
  let longitudeTotal = 0;
  let count = 0;

  for (const point of points) {
    if (!isCoordinate(point)) {
      continue;
    }

    latitudeTotal += point.lat;
    longitudeTotal += point.lon;
    count += 1;
  }

  if (count === 0) {
    return null;
  }

  return {
    latitude: roundCoordinate(latitudeTotal / count),
    longitude: roundCoordinate(longitudeTotal / count),
  };
}

function isCoordinate(value: unknown): value is OverpassCoordinate {
  return (
    isObject(value) &&
    typeof value.lat === "number" &&
    Number.isFinite(value.lat) &&
    value.lat >= -90 &&
    value.lat <= 90 &&
    typeof value.lon === "number" &&
    Number.isFinite(value.lon) &&
    value.lon >= -180 &&
    value.lon <= 180
  );
}

function toCoordinate(point: OverpassCoordinate) {
  return {
    latitude: roundCoordinate(point.lat),
    longitude: roundCoordinate(point.lon),
  };
}

function roundCoordinate(value: number): number {
  return Number(value.toFixed(7));
}

function buildLabel(tags: Record<string, string>, address: string | undefined, osmId: number): string {
  const name = normalizeText(tags.name);
  if (name !== undefined) {
    return name;
  }

  const houseName = normalizeText(tags["addr:housename"]);
  if (houseName !== undefined) {
    return houseName;
  }

  if (address !== undefined) {
    return address;
  }

  const building = normalizeText(tags.building);
  if (building !== undefined && building !== "yes") {
    return titleCaseBuilding(building);
  }

  return `OpenStreetMap building ${osmId}`;
}

function buildAddress(tags: Record<string, string>): string | undefined {
  const houseNumber = normalizeText(tags["addr:housenumber"]);
  const street = normalizeText(tags["addr:street"]);
  const city = normalizeText(tags["addr:city"]);
  const unit = normalizeText(tags["addr:unit"]);

  const lineParts: string[] = [];
  if (houseNumber !== undefined && street !== undefined) {
    lineParts.push(`${houseNumber} ${street}`);
  } else if (street !== undefined) {
    lineParts.push(street);
  } else if (houseNumber !== undefined) {
    lineParts.push(houseNumber);
  }

  if (unit !== undefined) {
    lineParts.push(`Unit ${unit}`);
  }

  if (city !== undefined) {
    lineParts.push(city);
  }

  return lineParts.length === 0 ? undefined : lineParts.join(", ");
}

function normalizeText(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim();
  return normalized.length === 0 ? undefined : normalized;
}

function titleCaseBuilding(value: string): string {
  const withSpaces = value.replace(/[_-]+/g, " ");
  return `${withSpaces.charAt(0).toUpperCase()}${withSpaces.slice(1)}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
