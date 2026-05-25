import "./global.css";

import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";

import { HouseDetails } from "./src/components/HouseDetails";
import { NameEntry } from "./src/components/NameEntry";
import { NeighborhoodMap } from "./src/components/NeighborhoodMap";
import { Box } from "./src/components/ui/box";
import { Button, ButtonText } from "./src/components/ui/button";
import { Card } from "./src/components/ui/card";
import { GluestackUIProvider } from "./src/components/ui/gluestack-ui-provider";
import { Heading } from "./src/components/ui/heading";
import { HStack } from "./src/components/ui/hstack";
import { Spinner } from "./src/components/ui/spinner";
import { Text } from "./src/components/ui/text";
import { VStack } from "./src/components/ui/vstack";
import { fetchHouseDetail, fetchNeighborhood, postRating } from "./src/lib/api";
import { requestCurrentLocation, type CurrentLocationResult } from "./src/lib/location";
import { clearDisplayName, loadDisplayName, saveDisplayName } from "./src/lib/session";
import type {
  Coordinate,
  HouseDetailResponse,
  HouseId,
  HouseRatingSummary,
  NeighborhoodResponse,
  RatingPostResponse,
  RatingScore,
} from "./src/types";

const NEIGHBORHOOD_RADIUS_METERS = 250;

type AsyncStatus = "idle" | "loading" | "ready" | "error";
type LocationError = Extract<CurrentLocationResult, { ok: false }>;

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
}

function locationActionText(reason: LocationError["reason"]): string {
  switch (reason) {
    case "permission-denied":
      return "Turn on location for Expo Go in Settings so we can show the nearby blocks.";
    case "unavailable":
      return "Turn on device location services, then try again.";
    case "error":
      return "Check that this device can share its location, then try again.";
  }
}

function detailFromRatingResponse(response: RatingPostResponse): HouseDetailResponse {
  return {
    house: response.house,
    aggregate: response.aggregate,
    ratings: response.ratings,
    myRatings: response.myRatings,
  };
}

function AppContent() {
  const [sessionStatus, setSessionStatus] = useState<AsyncStatus>("loading");
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [nameSaving, setNameSaving] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);

  const [locationStatus, setLocationStatus] = useState<AsyncStatus>("idle");
  const [locationError, setLocationError] = useState<LocationError | null>(null);
  const [coordinate, setCoordinate] = useState<Coordinate | null>(null);

  const [neighborhoodStatus, setNeighborhoodStatus] = useState<AsyncStatus>("idle");
  const [neighborhoodError, setNeighborhoodError] = useState<string | null>(null);
  const [neighborhood, setNeighborhood] = useState<NeighborhoodResponse | null>(null);

  const [selectedHouseId, setSelectedHouseId] = useState<HouseId | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<HouseDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  const flowVersion = useRef(0);
  const detailRequestId = useRef(0);

  const resetLocationNeighborhoodAndDetail = useCallback(() => {
    flowVersion.current += 1;
    detailRequestId.current += 1;
    setLocationStatus("idle");
    setLocationError(null);
    setCoordinate(null);
    setNeighborhoodStatus("idle");
    setNeighborhoodError(null);
    setNeighborhood(null);
    setSelectedHouseId(null);
    setSelectedDetail(null);
    setDetailLoading(false);
    setDetailError(null);
    setRatingSubmitting(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      setSessionStatus("loading");
      setSessionError(null);

      try {
        const savedName = await loadDisplayName();
        if (!active) {
          return;
        }

        setDisplayName(savedName);
        setSessionStatus("ready");
      } catch (error) {
        if (!active) {
          return;
        }

        setSessionError(errorMessage(error, "Could not load your display name."));
        setDisplayName(null);
        setSessionStatus("error");
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, []);

  const handleNameSubmit = useCallback(
    async (input: string) => {
      setNameSaving(true);
      setSessionError(null);

      try {
        const savedName = await saveDisplayName(input);
        resetLocationNeighborhoodAndDetail();
        setDisplayName(savedName);
        setSessionStatus("ready");
      } catch (error) {
        setSessionError(errorMessage(error, "Could not save that display name."));
      } finally {
        setNameSaving(false);
      }
    },
    [resetLocationNeighborhoodAndDetail],
  );

  const handleClearName = useCallback(async () => {
    setNameSaving(true);
    setSessionError(null);

    try {
      await clearDisplayName();
      resetLocationNeighborhoodAndDetail();
      setDisplayName(null);
      setSessionStatus("ready");
    } catch (error) {
      setSessionError(errorMessage(error, "Could not clear your display name."));
    } finally {
      setNameSaving(false);
    }
  }, [resetLocationNeighborhoodAndDetail]);

  const requestLocation = useCallback(async () => {
    if (displayName == null) {
      return;
    }

    const requestVersion = flowVersion.current;
    setLocationStatus("loading");
    setLocationError(null);
    setCoordinate(null);
    setNeighborhoodStatus("idle");
    setNeighborhoodError(null);
    setNeighborhood(null);
    setSelectedHouseId(null);
    setSelectedDetail(null);
    setDetailError(null);

    const result = await requestCurrentLocation();
    if (flowVersion.current !== requestVersion) {
      return;
    }

    if (result.ok) {
      setCoordinate(result.coordinate);
      setLocationStatus("ready");
      return;
    }

    setLocationError(result);
    setLocationStatus("error");
  }, [displayName]);

  useEffect(() => {
    if (sessionStatus !== "ready" || displayName == null || coordinate != null || locationStatus !== "idle") {
      return;
    }

    void requestLocation();
  }, [coordinate, displayName, locationStatus, requestLocation, sessionStatus]);

  const refreshNeighborhood = useCallback(
    async (options?: { keepExisting?: boolean }) => {
      if (coordinate == null || displayName == null) {
        return null;
      }

      const requestVersion = flowVersion.current;
      setNeighborhoodStatus("loading");
      setNeighborhoodError(null);

      if (!options?.keepExisting) {
        setNeighborhood(null);
      }

      try {
        const response = await fetchNeighborhood({
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          radiusMeters: NEIGHBORHOOD_RADIUS_METERS,
          displayName,
        });
        if (flowVersion.current !== requestVersion) {
          return null;
        }

        setNeighborhood(response);
        setNeighborhoodStatus("ready");
        return response;
      } catch (error) {
        if (flowVersion.current !== requestVersion) {
          return null;
        }

        setNeighborhoodError(errorMessage(error, "Could not load nearby houses."));
        setNeighborhoodStatus("error");
        return null;
      }
    },
    [coordinate, displayName],
  );

  useEffect(() => {
    if (coordinate == null || displayName == null || neighborhoodStatus !== "idle") {
      return;
    }

    void refreshNeighborhood();
  }, [coordinate, displayName, neighborhoodStatus, refreshNeighborhood]);

  const loadHouseDetail = useCallback(
    async (houseId: HouseId) => {
      if (displayName == null) {
        return;
      }

      const requestId = detailRequestId.current + 1;
      detailRequestId.current = requestId;
      setDetailLoading(true);
      setDetailError(null);

      try {
        const response = await fetchHouseDetail(houseId, displayName);
        if (detailRequestId.current === requestId) {
          setSelectedDetail(response);
        }
      } catch (error) {
        if (detailRequestId.current === requestId) {
          setDetailError(errorMessage(error, "Could not load ratings for that house."));
        }
      } finally {
        if (detailRequestId.current === requestId) {
          setDetailLoading(false);
        }
      }
    },
    [displayName],
  );

  const handleSelectHouse = useCallback(
    (summary: HouseRatingSummary) => {
      const houseId = summary.house.id;
      setSelectedHouseId(houseId);
      setSelectedDetail({
        house: summary.house,
        aggregate: summary.aggregate,
        ratings: [],
        myRatings: summary.myRatings,
      });
      void loadHouseDetail(houseId);
    },
    [loadHouseDetail],
  );

  const handleRetryDetail = useCallback(() => {
    if (selectedHouseId != null) {
      void loadHouseDetail(selectedHouseId);
    }
  }, [loadHouseDetail, selectedHouseId]);

  const handleCloseDetail = useCallback(() => {
    detailRequestId.current += 1;
    setSelectedHouseId(null);
    setSelectedDetail(null);
    setDetailLoading(false);
    setDetailError(null);
    setRatingSubmitting(false);
  }, []);

  const handleSubmitRating = useCallback(
    async (input: { score: RatingScore; comment?: string }) => {
      if (selectedHouseId == null || displayName == null) {
        return;
      }

      const requestId = detailRequestId.current + 1;
      const requestVersion = flowVersion.current;
      detailRequestId.current = requestId;
      setRatingSubmitting(true);
      setDetailError(null);

      try {
        const ratingInput = input.comment === undefined
          ? { score: input.score, raterName: displayName }
          : { score: input.score, comment: input.comment, raterName: displayName };
        const response = await postRating(selectedHouseId, ratingInput);
        const nextDetail = detailFromRatingResponse(response);
        if (detailRequestId.current !== requestId || flowVersion.current !== requestVersion) {
          return;
        }

        setSelectedDetail(nextDetail);
        setNeighborhood((current) => {
          if (current == null) {
            return current;
          }

          return {
            ...current,
            houses: current.houses.map((summary) =>
              summary.house.id === response.house.id
                ? {
                    house: response.house,
                    aggregate: response.aggregate,
                    myRatings: response.myRatings,
                  }
                : summary,
            ),
          };
        });

        await refreshNeighborhood({ keepExisting: true });
      } catch (error) {
        if (detailRequestId.current === requestId && flowVersion.current === requestVersion) {
          setDetailError(errorMessage(error, "Could not submit your rating."));
        }
      } finally {
        if (detailRequestId.current === requestId && flowVersion.current === requestVersion) {
          setRatingSubmitting(false);
        }
      }
    },
    [displayName, refreshNeighborhood, selectedHouseId],
  );

  if (sessionStatus === "loading") {
    return (
      <Box className="flex-1 items-center justify-center bg-background px-6">
        <StatusBar style="light" />
        <Card className="w-full max-w-md rounded-3xl border border-witch-300 bg-night-900 p-6 shadow-lg">
          <VStack className="items-center" space="md">
            <Spinner className="text-pumpkin-500" />
            <VStack className="items-center" space="xs">
              <Heading size="xl" className="text-center text-bone-50">
                Warming up the map
              </Heading>
              <Text className="text-center text-ghost-500">
                We are getting your candy route ready.
              </Text>
            </VStack>
          </VStack>
        </Card>
      </Box>
    );
  }

  if (displayName == null || sessionStatus === "error") {
    return (
      <Box className="flex-1 justify-center bg-background px-6">
        <StatusBar style="light" />
        <VStack space="lg">
          <VStack space="sm">
            <Text className="font-semibold uppercase tracking-[2px] text-pumpkin-300" size="sm">
              Family candy scouting
            </Text>
            <Heading size="2xl" className="text-foreground">Halloween Candy Map</Heading>
            <Text className="text-muted-foreground">
              Pick a display name, find nearby houses, then share which stops are worth the walk.
            </Text>
          </VStack>
          {sessionError != null ? (
            <Text accessibilityRole="alert" className="text-destructive">{sessionError}</Text>
          ) : null}
          <NameEntry loading={nameSaving} onSubmit={handleNameSubmit} />
        </VStack>
      </Box>
    );
  }

  const locationProblem = locationStatus === "error" && locationError != null;
  const mapReady = coordinate != null;
  const houses = neighborhood?.houses ?? [];

  return (
    <Box className="flex-1 bg-background">
      <StatusBar style="light" />
      <Box className="border-b border-border bg-background px-4 pb-3 pt-14">
        <VStack space="sm">
          <HStack className="items-start justify-between" space="sm">
            <VStack className="flex-1" space="xs">
              <Text className="font-semibold uppercase tracking-[2px] text-pumpkin-300" size="sm">
                Halloween Candy Map
              </Text>
              <Heading size="xl" className="text-foreground">Neighborhood candy stops</Heading>
              <Text className="text-muted-foreground">Rating as {displayName}</Text>
            </VStack>
            <Button accessibilityLabel="Change display name" isDisabled={nameSaving} size="sm" variant="outline" onPress={handleClearName}>
              <ButtonText>Change name</ButtonText>
            </Button>
          </HStack>
          <HStack className="items-center" space="sm">
            <Box className="rounded-full border border-witch-300 bg-night-900 px-3 py-1">
              <Text className="font-semibold text-bone-50" size="sm">
                {houses.length === 1 ? "1 nearby house" : `${houses.length} nearby houses`}
              </Text>
            </Box>
            <Box className="rounded-full border border-pumpkin-300 bg-pumpkin-950 px-3 py-1">
              <Text className="font-semibold text-pumpkin-100" size="sm">
                {neighborhoodStatus === "loading" ? "Refreshing map" : "Tap a house to rate"}
              </Text>
            </Box>
          </HStack>
          {sessionError != null ? (
            <Text accessibilityRole="alert" className="text-destructive">{sessionError}</Text>
          ) : null}
        </VStack>
      </Box>

      {locationStatus === "loading" ? (
        <Box className="flex-1 items-center justify-center px-6">
          <Spinner className="text-pumpkin-500" />
          <Text className="mt-4 text-center text-muted-foreground">
            Finding your neighborhood so we can show nearby candy stops…
          </Text>
        </Box>
      ) : null}

      {locationProblem ? (
        <Box className="flex-1 justify-center px-6">
          <Card>
            <VStack space="lg">
              <VStack space="sm">
                <Heading size="lg" className="text-foreground">Location needed</Heading>
                <Text className="text-muted-foreground">
                  We need your location to show houses near your family.
                </Text>
                <Text size="sm" className="text-muted-foreground">
                  {locationError.message}
                </Text>
                <Text size="sm" className="text-muted-foreground">
                  {locationActionText(locationError.reason)}
                </Text>
              </VStack>
              <Button accessibilityLabel="Try location again" onPress={() => void requestLocation()}>
                <ButtonText>Try location again</ButtonText>
              </Button>
            </VStack>
          </Card>
        </Box>
      ) : null}

      {mapReady ? (
        <Box className="flex-1">
          <NeighborhoodMap
            center={coordinate}
            houses={houses}
            loading={neighborhoodStatus === "idle" || neighborhoodStatus === "loading"}
            onRefresh={() => void refreshNeighborhood({ keepExisting: true })}
            onSelectHouse={handleSelectHouse}
            {...(neighborhoodError == null ? {} : { error: neighborhoodError })}
            {...(selectedHouseId == null ? {} : { selectedHouseId })}
          />
        </Box>
      ) : null}

      {selectedHouseId != null ? (
        <Box className="absolute inset-x-0 bottom-0 max-h-[85%] p-4">
          <HouseDetails
            detail={selectedDetail}
            displayName={displayName}
            loading={detailLoading}
            submitting={ratingSubmitting}
            onClose={handleCloseDetail}
            onRetry={handleRetryDetail}
            onSubmitRating={handleSubmitRating}
            {...(detailError == null ? {} : { error: detailError })}
          />
        </Box>
      ) : null}
    </Box>
  );
}

export default function App() {
  return (
    <GluestackUIProvider mode="dark">
      <AppContent />
    </GluestackUIProvider>
  );
}
