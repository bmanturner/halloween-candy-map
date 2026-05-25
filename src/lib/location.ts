import * as Location from "expo-location";

import type { Coordinate } from "../types";

export type CurrentLocationResult =
  | { ok: true; coordinate: Coordinate }
  | { ok: false; reason: "permission-denied" | "unavailable" | "error"; message: string };

export async function requestCurrentLocation(): Promise<CurrentLocationResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return {
        ok: false,
        reason: "permission-denied",
        message: permission.canAskAgain
          ? "Location permission is required to find nearby houses."
          : "Location permission is disabled. Enable it in system settings to find nearby houses.",
      };
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        reason: "unavailable",
        message: "Location services are unavailable. Enable location services and try again.",
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    return {
      ok: true,
      coordinate: {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      },
    };
  } catch (error) {
    return {
      ok: false,
      reason: "error",
      message: error instanceof Error && error.message.length > 0
        ? error.message
        : "Unable to determine current location.",
    };
  }
}
