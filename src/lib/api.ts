import type {
  ApiErrorResponse,
  HouseDetailResponse,
  HouseId,
  NeighborhoodResponse,
  RatingPostRequest,
  RatingPostResponse,
} from "../types";

type QueryParams = Record<string, string | number | undefined>;

type FetchNeighborhoodInput = {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  displayName: string;
};

type PostRatingInput = Pick<RatingPostRequest, "score" | "comment" | "raterName">;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    Object.setPrototypeOf(this, ApiClientError.prototype);
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function getApiBaseUrl(envValue: string | undefined = process.env.EXPO_PUBLIC_API_BASE_URL): string {
  const value = envValue?.trim();
  if (value === undefined || value.length === 0) {
    throw new Error(
      "Missing EXPO_PUBLIC_API_BASE_URL. Set it to your local backend origin before starting Expo: "
      + "iOS simulator can usually use http://127.0.0.1:<port>, Android emulator needs http://10.0.2.2:<port>, "
      + "and a physical device needs http://<your-computer-LAN-IP>:<port>. Restart Expo Go after changing the value.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(
      "Invalid EXPO_PUBLIC_API_BASE_URL. Use a full HTTP origin such as http://127.0.0.1:3000, "
      + "http://10.0.2.2:3000, or http://<your-computer-LAN-IP>:3000.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must start with http:// or https:// for the native app.");
  }

  parsed.pathname = parsed.pathname.replace(/\/+$/u, "");
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/$/u, "");
}

export function buildApiUrl(path: string, params?: QueryParams): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(normalizedPath, `${getApiBaseUrl()}/`);

  if (params !== undefined) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

export async function fetchNeighborhood({
  latitude,
  longitude,
  radiusMeters,
  displayName,
}: FetchNeighborhoodInput): Promise<NeighborhoodResponse> {
  return fetchJson<NeighborhoodResponse>(
    buildApiUrl("/api/neighborhood", {
      lat: latitude,
      lon: longitude,
      radius: radiusMeters,
      name: displayName,
    }),
  );
}

export async function fetchHouseDetail(
  houseId: HouseId,
  displayName: string,
): Promise<HouseDetailResponse> {
  return fetchJson<HouseDetailResponse>(
    buildApiUrl(`/api/houses/${encodeURIComponent(houseId)}`, { name: displayName }),
  );
}

export async function postRating(
  houseId: HouseId,
  { score, comment, raterName }: PostRatingInput,
): Promise<RatingPostResponse> {
  const body: RatingPostRequest = comment === undefined
    ? { score, raterName }
    : { score, comment, raterName };

  return fetchJson<RatingPostResponse>(
    buildApiUrl(`/api/houses/${encodeURIComponent(houseId)}/ratings`),
    {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
}

async function fetchJson<T>(
  url: string,
  init?: Omit<RequestInit, "headers"> & { headers?: Record<string, string> },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "accept": "application/json",
        ...init?.headers,
      },
    });
  } catch (error) {
    throw new ApiClientError(0, "NETWORK_ERROR", getErrorMessage(error));
  }

  const payload = await readJsonResponse(response);
  if (!response.ok) {
    const apiError = parseApiError(payload);
    throw new ApiClientError(
      response.status,
      apiError.code,
      apiError.message,
      apiError.details,
    );
  }

  return payload as T;
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    if (response.ok) {
      throw new ApiClientError(response.status, "INVALID_JSON", "Backend returned invalid JSON.");
    }
    return undefined;
  }
}

function parseApiError(payload: unknown): ApiErrorResponse["error"] {
  if (isRecord(payload) && isRecord(payload.error)) {
    const { code, message, details } = payload.error;
    if (typeof code === "string" && typeof message === "string") {
      return details === undefined ? { code, message } : { code, message, details };
    }
  }

  return { code: "HTTP_ERROR", message: "Backend request failed." };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : "Network request failed.";
}
