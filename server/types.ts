import type {
  Coordinate,
  House,
  HouseId,
  Rating,
  RatingAggregate,
} from "../src/types";

export type {
  ApiErrorResponse,
  Coordinate,
  House,
  HouseDetailResponse,
  HouseFootprint,
  HouseFootprintPoint,
  HouseFootprintPolygon,
  HouseId,
  HouseRatingSummary,
  HouseSourceMetadata,
  NeighborhoodResponse,
  Rating,
  RatingAggregate,
  RatingDistribution,
  RatingPostRequest,
  RatingPostResponse,
  RatingScore,
} from "../src/types";

export type PersistedRatingsFile = {
  version: 1;
  houses: Record<string, PersistedHouseRatings>;
  updatedAt?: string;
};

export type PersistedHouseRatings = {
  house?: House;
  ratings: Rating[];
};

export type ParsedHttpMethod = "GET" | "POST" | "OPTIONS" | "UNKNOWN";

export type ParsedHttpRequest = {
  method: ParsedHttpMethod;
  pathname: string;
  searchParams: URLSearchParams;
  houseId?: HouseId;
  displayName?: string;
  body?: unknown;
};

export type NeighborhoodQuery = {
  center: Coordinate;
  radiusMeters: number;
  displayName: string;
};

export type HouseRequestContext = {
  houseId: HouseId;
  displayName: string;
  raterKey: string;
};

export type StoredHouseDetail = {
  house: House;
  aggregate: RatingAggregate;
  ratings: Rating[];
  myRatings: Rating[];
};

export type OverpassElementType = "node" | "way" | "relation";

export type OverpassCoordinate = {
  lat: number;
  lon: number;
};

export type OverpassElement = {
  type: OverpassElementType;
  id: number;
  lat?: number;
  lon?: number;
  center?: OverpassCoordinate;
  geometry?: OverpassCoordinate[];
  tags?: Record<string, string>;
  members?: OverpassMember[];
};

export type OverpassMember = {
  type: OverpassElementType;
  ref: number;
  role: string;
  geometry?: OverpassCoordinate[];
};

export type OverpassResponse = {
  elements: OverpassElement[];
};

export type NormalizedOverpassHouse = {
  house: House;
  osmType: "way" | "relation";
  osmId: number;
};
