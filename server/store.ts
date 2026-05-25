import { mkdir, readFile, rename, writeFile } from "fs/promises";
import * as path from "path";

import { calculateAggregate, ratingsForName } from "../src/lib/ratings";
import type {
  House,
  HouseId,
  HouseRatingSummary,
  PersistedHouseRatings,
  PersistedRatingsFile,
  Rating,
  RatingScore,
  StoredHouseDetail,
} from "./types";

const CURRENT_VERSION = 1;
const DEFAULT_RATINGS_FILE = path.join(process.cwd(), "server", "data", "ratings.json");
const INITIAL_DATA: PersistedRatingsFile = { version: CURRENT_VERSION, houses: {} };

type PersistedHouseEntry = PersistedHouseRatings & { ratings: Rating[] };

export class RatingsStore {
  private ratingSequence = 0;
  private writeSequence = 0;

  constructor(private readonly filePath = DEFAULT_RATINGS_FILE) {}

  async ensureDataFile(): Promise<void> {
    await this.readData();
  }

  async rememberHouse(house: House): Promise<void> {
    const data = await this.readData();
    const entry = this.getOrCreateEntry(data, house.id);
    entry.house = house;
    await this.writeData(data);
  }

  async rememberHouses(houses: readonly House[]): Promise<void> {
    if (houses.length === 0) {
      await this.ensureDataFile();
      return;
    }

    const data = await this.readData();
    for (const house of houses) {
      const entry = this.getOrCreateEntry(data, house.id);
      entry.house = house;
    }
    await this.writeData(data);
  }

  async listSummaries(
    houses: readonly House[],
    raterKey: string,
  ): Promise<HouseRatingSummary[]> {
    const data = await this.readData();
    const summaries: HouseRatingSummary[] = [];

    for (const house of houses) {
      const ratings = data.houses[house.id]?.ratings ?? [];
      summaries.push({
        house,
        aggregate: calculateAggregate(ratings),
        myRatings: ratingsForName(ratings, raterKey),
      });
    }

    return summaries;
  }

  async getDetail(
    houseId: HouseId,
    raterKey: string,
  ): Promise<StoredHouseDetail | undefined> {
    const data = await this.readData();
    const entry = data.houses[houseId];
    if (entry?.house === undefined) {
      return undefined;
    }

    return this.toDetail(entry.house, entry.ratings, raterKey);
  }

  async addRating(
    house: House,
    score: RatingScore,
    comment: string | undefined,
    displayName: string,
    raterKey: string,
  ): Promise<StoredHouseDetail> {
    const data = await this.readData();
    const entry = this.getOrCreateEntry(data, house.id);
    entry.house = house;

    const rating: Rating = {
      id: this.createRatingId(entry.ratings),
      houseId: house.id,
      score,
      raterName: displayName,
      raterKey,
      createdAt: new Date().toISOString(),
      ...(comment === undefined ? {} : { comment }),
    };

    entry.ratings.push(rating);
    await this.writeData(data);

    return this.toDetail(house, entry.ratings, raterKey);
  }

  private async readData(): Promise<PersistedRatingsFile> {
    try {
      const data = this.parseData(await readFile(this.filePath, "utf8"));
      this.ratingSequence = Math.max(this.ratingSequence, this.countRatings(data));
      return data;
    } catch (error) {
      if (isNodeError(error) && error.code === "ENOENT") {
        const data = this.cloneInitialData();
        await this.writeData(data, false);
        return data;
      }
      throw error;
    }
  }

  private async writeData(data: PersistedRatingsFile, updateTimestamp = true): Promise<void> {
    const directory = path.dirname(this.filePath);
    await mkdir(directory, { recursive: true });

    const updatedData: PersistedRatingsFile = updateTimestamp
      ? {
          ...data,
          version: CURRENT_VERSION,
          updatedAt: new Date().toISOString(),
        }
      : {
          version: CURRENT_VERSION,
          houses: data.houses,
        };
    this.writeSequence += 1;
    const temporaryPath = path.join(
      directory,
      `.${path.basename(this.filePath)}.${process.pid}.${Date.now()}.${this.writeSequence}.tmp`,
    );

    await writeFile(temporaryPath, `${JSON.stringify(updatedData, null, 2)}\n`, "utf8");
    await rename(temporaryPath, this.filePath);
  }

  private parseData(contents: string): PersistedRatingsFile {
    const parsed: unknown = JSON.parse(contents);
    if (!isPersistedRatingsFile(parsed)) {
      throw new Error(`Invalid ratings store file at ${this.filePath}.`);
    }
    return parsed;
  }

  private getOrCreateEntry(
    data: PersistedRatingsFile,
    houseId: HouseId,
  ): PersistedHouseEntry {
    const existing = data.houses[houseId];
    if (existing !== undefined) {
      return existing;
    }

    const created: PersistedHouseEntry = { ratings: [] };
    data.houses[houseId] = created;
    return created;
  }

  private toDetail(house: House, ratings: readonly Rating[], raterKey: string): StoredHouseDetail {
    return {
      house,
      aggregate: calculateAggregate(ratings),
      ratings: [...ratings],
      myRatings: ratingsForName(ratings, raterKey),
    };
  }

  private createRatingId(existingRatings: readonly Rating[]): string {
    let ratingId: string;
    do {
      this.ratingSequence += 1;
      ratingId = `rating:${Date.now().toString(36)}:${this.ratingSequence.toString(36)}`;
    } while (existingRatings.some((rating) => rating.id === ratingId));

    return ratingId;
  }

  private countRatings(data: PersistedRatingsFile): number {
    let count = 0;
    for (const entry of Object.values(data.houses)) {
      count += entry.ratings.length;
    }
    return count;
  }

  private cloneInitialData(): PersistedRatingsFile {
    return { version: INITIAL_DATA.version, houses: {} };
  }
}

export function createRatingsStore(filePath?: string): RatingsStore {
  return new RatingsStore(filePath);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function isPersistedRatingsFile(value: unknown): value is PersistedRatingsFile {
  if (!isRecord(value) || value.version !== CURRENT_VERSION || !isRecord(value.houses)) {
    return false;
  }

  for (const entry of Object.values(value.houses)) {
    if (!isPersistedHouseRatings(entry)) {
      return false;
    }
  }

  return value.updatedAt === undefined || typeof value.updatedAt === "string";
}

function isPersistedHouseRatings(value: unknown): value is PersistedHouseRatings {
  return isRecord(value) && Array.isArray(value.ratings);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
