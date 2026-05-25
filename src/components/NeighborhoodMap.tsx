import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import MapView, { type Region } from "react-native-maps";

import { HouseMarker } from "./HouseMarker";
import type { Coordinate, HouseRatingSummary } from "../types";
import { Box } from "./ui/box";
import { Button, ButtonText } from "./ui/button";
import { Card } from "./ui/card";
import { Heading } from "./ui/heading";
import { Spinner } from "./ui/spinner";
import { Text } from "./ui/text";
import { HStack } from "./ui/hstack";
import { VStack } from "./ui/vstack";

export type NeighborhoodMapProps = {
  center: Coordinate;
  houses: HouseRatingSummary[];
  selectedHouseId?: string;
  loading?: boolean;
  error?: string;
  onRefresh?: () => void;
  onSelectHouse: (summary: HouseRatingSummary) => void;
};

const NEIGHBORHOOD_LATITUDE_DELTA = 0.01;
const NEIGHBORHOOD_LONGITUDE_DELTA = 0.01;
const MIN_ZOOM_DELTA = 0.00125;
const MAX_ZOOM_DELTA = 0.08;
const ZOOM_FACTOR = 0.5;


function regionFromCenter(center: Coordinate): Region {
  return {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta: NEIGHBORHOOD_LATITUDE_DELTA,
    longitudeDelta: NEIGHBORHOOD_LONGITUDE_DELTA,
  };
}

function MapOverlay({
  error,
  loading,
  onRefresh,
  showEmpty,
}: {
  error?: string;
  loading: boolean;
  onRefresh?: () => void;
  showEmpty: boolean;
}) {
  if (error) {
    return (
      <Box className="absolute inset-x-4 top-14">
        <Card className="gap-3 rounded-3xl border border-witch-300 bg-night-900 p-4 shadow-lg">
          <Heading className="text-bone-50" size="lg">
            Map needs a refresh
          </Heading>
          <Text className="text-ghost-500">{error}</Text>
          <Text className="text-ghost-500" size="sm">
            Try again when your connection is steady.
          </Text>
          {onRefresh ? (
            <Button
              accessibilityLabel="Refresh nearby houses"
              className="min-h-11 rounded-2xl bg-pumpkin-500 px-4 active:bg-pumpkin-600"
              onPress={onRefresh}
            >
              <ButtonText className="font-semibold text-bone-50">Refresh map</ButtonText>
            </Button>
          ) : null}
        </Card>
      </Box>

    );
  }

  if (loading) {
    return (
      <Box className="absolute inset-x-4 top-14">
        <Card className="rounded-3xl border border-witch-300 bg-night-900 p-4 shadow-lg">
          <VStack className="items-center" space="sm">
            <Spinner className="text-pumpkin-500" />
            <Text className="text-center text-ghost-500">Finding nearby candy stops…</Text>
          </VStack>
        </Card>
      </Box>
    );
  }

  if (showEmpty) {
    return (
      <Box className="absolute inset-x-4 top-14">
        <Card className="gap-3 rounded-3xl border border-witch-300 bg-night-900 p-4 shadow-lg">
          <Heading className="text-bone-50" size="lg">
            No candy stops found here yet
          </Heading>
          <Text className="text-ghost-500">
            Move closer to a neighborhood block, then refresh to look for houses around you.
          </Text>
          {onRefresh ? (
            <Button
              accessibilityLabel="Refresh nearby houses"
              className="min-h-11 rounded-2xl bg-pumpkin-500 px-4 active:bg-pumpkin-600"
              onPress={onRefresh}
            >
              <ButtonText className="font-semibold text-bone-50">Refresh map</ButtonText>
            </Button>
          ) : null}
        </Card>
      </Box>

    );
  }

  return null;
}

function LegendDot({ tone }: { tone: "unrated" | "great" | "mixed" | "low" | "selected" }) {
  switch (tone) {
    case "unrated":
      return <Box className="h-3 w-3 rounded-full bg-witch-700" />;
    case "great":
      return <Box className="h-3 w-3 rounded-full bg-candy-mint" />;
    case "mixed":
      return <Box className="h-3 w-3 rounded-full bg-candy-corn" />;
    case "low":
      return <Box className="h-3 w-3 rounded-full bg-candy-apple" />;
    case "selected":
      return <Box className="h-3 w-3 rounded-full bg-pumpkin-500" />;
  }
}

function MapLegend() {
  return (
    <Card className="rounded-3xl border border-witch-300 bg-night-900/95 p-3 shadow-lg">
      <VStack space="xs">
        <Text className="font-semibold text-bone-50" size="sm">
          House colors
        </Text>
        <HStack className="items-center" space="sm">
          <LegendDot tone="unrated" />
          <Text className="text-ghost-500" size="sm">Unrated</Text>
        </HStack>
        <HStack className="items-center" space="sm">
          <LegendDot tone="great" />
          <Text className="text-ghost-500" size="sm">Great stop</Text>
        </HStack>
        <HStack className="items-center" space="sm">
          <LegendDot tone="mixed" />
          <Text className="text-ghost-500" size="sm">Mixed</Text>
        </HStack>
        <HStack className="items-center" space="sm">
          <LegendDot tone="low" />
          <Text className="text-ghost-500" size="sm">Low rated</Text>
        </HStack>
        <HStack className="items-center" space="sm">
          <LegendDot tone="selected" />
          <Text className="text-ghost-500" size="sm">Selected</Text>
        </HStack>
      </VStack>
    </Card>
  );
}

function TapHint() {
  return (
    <Card className="rounded-3xl border border-pumpkin-300 bg-night-900/95 px-4 py-3 shadow-lg">
      <Text className="text-center font-semibold text-bone-50">
        Tap a house to see ratings and add your candy score.
      </Text>
    </Card>
  );
}

export function NeighborhoodMap({
  center,
  error,
  houses,
  loading = false,
  onRefresh,
  onSelectHouse,
  selectedHouseId,
}: NeighborhoodMapProps) {
  const mapRef = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(() => regionFromCenter(center));
  const showEmpty = houses.length === 0;

  useEffect(() => {
    const nextRegion = regionFromCenter(center);
    setRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, 250);
  }, [center.latitude, center.longitude]);

  const animateToRegion = useCallback((nextRegion: Region) => {
    setRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, 180);
  }, []);

  const handleZoomIn = useCallback(() => {
    const nextLatitudeDelta = Math.max(region.latitudeDelta * ZOOM_FACTOR, MIN_ZOOM_DELTA);
    const nextLongitudeDelta = Math.max(region.longitudeDelta * ZOOM_FACTOR, MIN_ZOOM_DELTA);
    animateToRegion({
      ...region,
      latitudeDelta: nextLatitudeDelta,
      longitudeDelta: nextLongitudeDelta,
    });
  }, [animateToRegion, region]);

  const handleZoomOut = useCallback(() => {
    const nextLatitudeDelta = Math.min(region.latitudeDelta / ZOOM_FACTOR, MAX_ZOOM_DELTA);
    const nextLongitudeDelta = Math.min(region.longitudeDelta / ZOOM_FACTOR, MAX_ZOOM_DELTA);
    animateToRegion({
      ...region,
      latitudeDelta: nextLatitudeDelta,
      longitudeDelta: nextLongitudeDelta,
    });
  }, [animateToRegion, region]);

  const handleRecenter = useCallback(() => {
    animateToRegion(regionFromCenter(center));
  }, [animateToRegion, center]);

  return (
    <Box className="flex-1 overflow-hidden bg-night-950">
      <MapView
        ref={mapRef}
        initialRegion={region}
        loadingEnabled
        region={region}
        showsCompass
        showsMyLocationButton
        showsUserLocation
        style={StyleSheet.absoluteFill}
        userInterfaceStyle="dark"
        onRegionChangeComplete={setRegion}
      >
        {houses.map((summary) => (
          <HouseMarker
            key={summary.house.id}
            summary={summary}
            selected={summary.house.id === selectedHouseId}
            onPress={onSelectHouse}
          />
        ))}
      </MapView>
      <Box className="absolute right-4 top-32 gap-2">
        <Card className="overflow-hidden rounded-2xl border border-witch-300 bg-night-900/95 p-1 shadow-lg">
          <VStack space="xs">
            <Button
              accessibilityLabel="Zoom in on map"
              className="h-12 w-12 rounded-xl bg-pumpkin-500 active:bg-pumpkin-600"
              onPress={handleZoomIn}
              size="icon"
            >
              <ButtonText className="text-2xl font-bold leading-none text-bone-50">+</ButtonText>
            </Button>
            <Button
              accessibilityLabel="Zoom out on map"
              className="h-12 w-12 rounded-xl bg-night-800 active:bg-night-700"
              onPress={handleZoomOut}
              size="icon"
            >
              <ButtonText className="text-2xl font-bold leading-none text-bone-50">−</ButtonText>
            </Button>
          </VStack>
        </Card>
        <Button
          accessibilityLabel="Recenter map on your location"
          className="min-h-11 rounded-2xl border border-witch-300 bg-night-900/95 px-3 active:bg-night-800"
          onPress={handleRecenter}
          size="sm"
          variant="outline"
        >
          <ButtonText className="font-semibold text-bone-50">Center</ButtonText>
        </Button>
      </Box>
      {!loading && !error && !showEmpty ? (
        <Box className="absolute inset-x-4 top-4">
          <TapHint />
        </Box>
      ) : null}
      <Box className="absolute bottom-4 left-4 max-w-48">
        <MapLegend />
      </Box>
      <MapOverlay
        loading={loading}
        showEmpty={showEmpty}
        {...(error === undefined ? {} : { error })}
        {...(onRefresh === undefined ? {} : { onRefresh })}
      />
    </Box>
  );
}