export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type HouseId = `osm:way:${number}` | `osm:relation:${number}`;

export type HouseFootprintPoint = {
  type: "Point";
  coordinate: Coordinate;
};

export type HouseFootprintPolygon = {
  type: "Polygon";
  coordinates: Coordinate[];
};

export type HouseFootprint = HouseFootprintPoint | HouseFootprintPolygon;

export type HouseSourceMetadata = {
  provider: "openstreetmap";
  osmType: "way" | "relation";
  osmId: number;
  tags?: Record<string, string>;
};

export type House = {
  id: HouseId;
  label: string;
  address?: string;
  coordinate: Coordinate;
  footprint?: HouseFootprint;
  source?: HouseSourceMetadata;
};

export type RatingScore = 1 | 2 | 3 | 4 | 5;

export type Rating = {
  id: string;
  houseId: HouseId;
  score: RatingScore;
  comment?: string;
  raterName: string;
  raterKey: string;
  createdAt: string;
};

export type RatingDistribution = {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
};

export type RatingAggregate = {
  average: number;
  count: number;
  distribution: RatingDistribution;
};

export type HouseRatingSummary = {
  house: House;
  aggregate: RatingAggregate;
  myRatings: Rating[];
};

export type NeighborhoodResponse = {
  center: Coordinate;
  radiusMeters: number;
  houses: HouseRatingSummary[];
};

export type HouseDetailResponse = {
  house: House;
  aggregate: RatingAggregate;
  ratings: Rating[];
  myRatings: Rating[];
};

export type RatingPostRequest = {
  score: RatingScore;
  comment?: string;
  raterName: string;
};

export type RatingPostResponse = {
  house: House;
  rating: Rating;
  aggregate: RatingAggregate;
  ratings: Rating[];
  myRatings: Rating[];
};

export type ApiErrorResponse = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};
