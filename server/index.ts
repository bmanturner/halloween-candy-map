import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

import {
  validateComment,
  validateDisplayName,
  validateScore,
} from "../src/lib/ratings";
import type {
  ApiErrorResponse,
  House,
  HouseDetailResponse,
  HouseId,
  NeighborhoodResponse,
  NormalizedOverpassHouse,
  RatingPostRequest,
  RatingPostResponse,
} from "./types";
import { fetchOverpassHouses, parseOverpassQuery } from "./overpass";
import { createRatingsStore } from "./store";

type NeighborhoodProviderInput = {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  lat: number;
  lon: number;
  radius: number;
};

type HouseProvider = (
  input: NeighborhoodProviderInput,
  options?: { endpoint?: string },
) => Promise<readonly (House | NormalizedOverpassHouse)[]>;

export type CreateServerOptions = {
  dataFilePath?: string;
  port?: number;
  houseProvider?: HouseProvider;
  overpassEndpoint?: string;
};

type JsonValue = ApiErrorResponse | NeighborhoodResponse | HouseDetailResponse | RatingPostResponse;

type ServerContext = {
  provider: HouseProvider;
  store: ReturnType<typeof createRatingsStore>;
  overpassEndpoint?: string;
};

type HouseRouteMatch =
  | { ok: true; houseId: HouseId; action: "detail" | "ratings" }
  | { ok: false; reason: "invalid-house-id" | "not-found" };

const MAX_BODY_BYTES = 64 * 1024;
const LOCAL_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;
const HOUSE_ID_PATTERN = /^osm:(way|relation):(0|[1-9]\d*)$/u;

export function createServer(options: CreateServerOptions = {}): Server {
  const store = createRatingsStore(options.dataFilePath);
  const provider = options.houseProvider ?? defaultHouseProvider;

  const server = createHttpServer(async (request, response) => {
    const context: ServerContext = options.overpassEndpoint === undefined
      ? { provider, store }
      : { provider, store, overpassEndpoint: options.overpassEndpoint };

    try {
      await handleRequest(request, response, context);
    } catch (error) {
      writeError(response, 500, "INTERNAL_ERROR", "The server could not complete the request.");
      console.error(error);
    }
  });

  if (options.port !== undefined) {
    server.listen(options.port);
  }

  return server;
}

async function defaultHouseProvider(
  input: NeighborhoodProviderInput,
  options?: { endpoint?: string },
): Promise<readonly House[]> {
  const fetchOptions = options?.endpoint === undefined
    ? input
    : { ...input, endpoint: options.endpoint };
  return fetchOverpassHouses(fetchOptions);
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  context: ServerContext,
): Promise<void> {
  if (request.method === "OPTIONS") {
    writeJson(response, 204, undefined);
    return;
  }

  const method = request.method ?? "";
  if (method !== "GET" && method !== "POST") {
    writeError(response, 405, "METHOD_NOT_ALLOWED", "Unsupported HTTP method.");
    return;
  }

  const url = parseRequestUrl(request);
  if (url === undefined) {
    writeError(response, 400, "BAD_URL", "Request URL is invalid.");
    return;
  }

  if (method === "GET" && url.pathname === "/api/neighborhood") {
    await handleNeighborhood(url, response, context);
    return;
  }

  const houseMatch = matchHouseRoute(url.pathname);
  if (houseMatch.ok) {
    if (method === "GET" && houseMatch.action === "detail") {
      await handleHouseDetail(houseMatch.houseId, url, response, context.store);
      return;
    }

    if (method === "POST" && houseMatch.action === "ratings") {
      await handleRatingPost(houseMatch.houseId, request, response, context.store);
      return;
    }

    writeError(response, 405, "METHOD_NOT_ALLOWED", "Unsupported HTTP method for this route.");
    return;
  }

  if (houseMatch.reason === "invalid-house-id") {
    writeError(response, 400, "INVALID_HOUSE_ID", "House ID must use osm:way:<id> or osm:relation:<id>.");
    return;
  }

  writeError(response, 404, "NOT_FOUND", "Route not found.");
}

async function handleNeighborhood(
  url: URL,
  response: ServerResponse,
  context: ServerContext,
): Promise<void> {
  const name = validateDisplayName(url.searchParams.get("name"));
  if (!name.ok) {
    writeError(response, 400, "INVALID_DISPLAY_NAME", name.error);
    return;
  }

  let query: NeighborhoodProviderInput;
  try {
    const parsed = parseOverpassQuery({
      lat: url.searchParams.get("lat") ?? undefined,
      lon: url.searchParams.get("lon") ?? undefined,
      radius: url.searchParams.get("radius") ?? undefined,
    });
    query = {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      radiusMeters: parsed.radiusMeters,
      lat: parsed.latitude,
      lon: parsed.longitude,
      radius: parsed.radiusMeters,
    };
  } catch (error) {
    writeError(response, 400, "INVALID_NEIGHBORHOOD_QUERY", getErrorMessage(error));
    return;
  }

  let normalizedHouses: readonly (House | NormalizedOverpassHouse)[];
  try {
    const providerOptions = context.overpassEndpoint === undefined ? undefined : { endpoint: context.overpassEndpoint };
    normalizedHouses = await context.provider(query, providerOptions);
  } catch (error) {
    writeError(response, 502, "HOUSE_PROVIDER_ERROR", getErrorMessage(error));
    return;
  }

  const houses = normalizedHouses.map(toHouse);
  try {
    await context.store.rememberHouses(houses);
    const summaries = await context.store.listSummaries(houses, name.raterKey);
    writeJson(response, 200, {
      center: { latitude: query.latitude, longitude: query.longitude },
      radiusMeters: query.radiusMeters,
      houses: summaries,
    });
  } catch (error) {
    writeError(response, 500, "STORE_ERROR", getErrorMessage(error));
  }
}

async function handleHouseDetail(
  houseId: HouseId,
  url: URL,
  response: ServerResponse,
  store: ReturnType<typeof createRatingsStore>,
): Promise<void> {
  const name = validateDisplayName(url.searchParams.get("name"));
  if (!name.ok) {
    writeError(response, 400, "INVALID_DISPLAY_NAME", name.error);
    return;
  }

  try {
    const detail = await store.getDetail(houseId, name.raterKey);
    if (detail === undefined) {
      writeError(response, 404, "HOUSE_NOT_FOUND", "House is not known. Fetch the neighborhood first.");
      return;
    }

    writeJson(response, 200, detail);
  } catch (error) {
    writeError(response, 500, "STORE_ERROR", getErrorMessage(error));
  }
}

async function handleRatingPost(
  houseId: HouseId,
  request: IncomingMessage,
  response: ServerResponse,
  store: ReturnType<typeof createRatingsStore>,
): Promise<void> {
  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      writeError(response, 413, "REQUEST_BODY_TOO_LARGE", "Request body must be 64KB or smaller.");
      return;
    }

    writeError(response, 400, "MALFORMED_JSON", getErrorMessage(error));
    return;
  }

  if (!isRecord(body)) {
    writeError(response, 400, "INVALID_RATING", "Rating request body must be a JSON object.");
    return;
  }

  const ratingRequest = body as Partial<RatingPostRequest>;
  const name = validateDisplayName(ratingRequest.raterName);
  if (!name.ok) {
    writeError(response, 400, "INVALID_DISPLAY_NAME", name.error);
    return;
  }

  const score = validateScore(ratingRequest.score);
  if (!score.ok) {
    writeError(response, 400, "INVALID_SCORE", score.error);
    return;
  }

  const comment = validateComment(ratingRequest.comment);
  if (!comment.ok) {
    writeError(response, 400, "INVALID_COMMENT", comment.error);
    return;
  }

  try {
    const existing = await store.getDetail(houseId, name.raterKey);
    if (existing === undefined) {
      writeError(response, 404, "HOUSE_NOT_FOUND", "House is not known. Fetch the neighborhood first.");
      return;
    }

    const detail = await store.addRating(
      existing.house,
      score.score,
      comment.comment,
      name.displayName,
      name.raterKey,
    );
    const rating = detail.ratings[detail.ratings.length - 1];
    if (rating === undefined) {
      writeError(response, 500, "STORE_ERROR", "Rating was not persisted.");
      return;
    }

    const result: RatingPostResponse = {
      ...detail,
      rating,
    };
    writeJson(response, 201, result);
  } catch (error) {
    writeError(response, 500, "STORE_ERROR", getErrorMessage(error));
  }
}

function parseRequestUrl(request: IncomingMessage): URL | undefined {
  if (request.url === undefined) {
    return undefined;
  }

  try {
    return new URL(request.url, "http://localhost");
  } catch {
    return undefined;
  }
}

function matchHouseRoute(pathname: string): HouseRouteMatch {
  if (!pathname.startsWith("/api/houses/")) {
    return { ok: false, reason: "not-found" };
  }

  const parts = pathname.split("/");
  if (parts.length !== 4 && parts.length !== 5) {
    return { ok: false, reason: "not-found" };
  }
  if (parts[0] !== "" || parts[1] !== "api" || parts[2] !== "houses") {
    return { ok: false, reason: "not-found" };
  }

  let decodedHouseId: string;
  try {
    decodedHouseId = decodeURIComponent(parts[3] ?? "");
  } catch {
    return { ok: false, reason: "invalid-house-id" };
  }

  const houseId = validateHouseId(decodedHouseId);
  if (houseId === undefined) {
    return { ok: false, reason: "invalid-house-id" };
  }

  if (parts.length === 4) {
    return { ok: true, houseId, action: "detail" };
  }

  return parts[4] === "ratings"
    ? { ok: true, houseId, action: "ratings" }
    : { ok: false, reason: "not-found" };
}

function validateHouseId(value: string): HouseId | undefined {
  return HOUSE_ID_PATTERN.test(value) ? (value as HouseId) : undefined;
}

function toHouse(value: House | NormalizedOverpassHouse): House {
  return "house" in value ? value.house : value;
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request) {
    const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += buffer.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new BodyTooLargeError();
    }
    chunks.push(buffer);
  }

  if (size === 0) {
    throw new Error("Request body must be valid JSON.");
  }

  try {
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
  } catch {
    throw new Error("Request body must be valid JSON.");
  }
}

class BodyTooLargeError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : "Unexpected error.";
}

function writeError(
  response: ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const payload: ApiErrorResponse = details === undefined
    ? { error: { code, message } }
    : { error: { code, message, details } };
  writeJson(response, statusCode, payload);
}

function writeJson(response: ServerResponse, statusCode: number, payload: JsonValue | undefined): void {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json");
  for (const [header, value] of Object.entries(LOCAL_CORS_HEADERS)) {
    response.setHeader(header, value);
  }

  if (payload === undefined) {
    response.end();
    return;
  }

  response.end(JSON.stringify(payload));
}

if (isDirectRun()) {
  const port = readPort(process.env.PORT) ?? 3000;
  const overpassEndpoint = process.env.OVERPASS_ENDPOINT;
  const dataFilePath = process.env.RATINGS_DATA_FILE;
  const server = createServer({
    port,
    ...(overpassEndpoint === undefined ? {} : { overpassEndpoint }),
    ...(dataFilePath === undefined ? {} : { dataFilePath }),
  });

  server.on("listening", () => {
    const address = server.address();
    const boundPort = typeof address === "object" && address !== null ? address.port : port;
    console.log(`Halloween Candy Map API listening on http://localhost:${boundPort}`);
  });
}

function readPort(value: string | undefined): number | undefined {
  if (value === undefined || value.trim().length === 0) {
    return undefined;
  }

  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : undefined;
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replaceAll("\\", "/");
  return entry !== undefined && (entry.endsWith("/server/index.ts") || entry.endsWith("/server/index.js"));
}
