import { Marker, Polygon } from "react-native-maps";

import type { HouseRatingSummary } from "../types";

export type HouseMarkerProps = {
  summary: HouseRatingSummary;
  selected?: boolean;
  onPress: (summary: HouseRatingSummary) => void;
};

const SELECTED_FILL_COLOR = "rgba(249, 115, 22, 0.32)";
const UNRATED_FILL_COLOR = "rgba(124, 58, 237, 0.2)";
const GOOD_FILL_COLOR = "rgba(34, 197, 94, 0.28)";
const OK_FILL_COLOR = "rgba(250, 204, 21, 0.24)";
const POOR_FILL_COLOR = "rgba(239, 68, 68, 0.24)";
const SELECTED_STROKE_COLOR = "#f97316";
const UNRATED_STROKE_COLOR = "#7c3aed";
const GOOD_STROKE_COLOR = "#22c55e";
const OK_STROKE_COLOR = "#facc15";
const POOR_STROKE_COLOR = "#ef4444";
const SELECTED_PIN_COLOR = "#f97316";
const UNRATED_PIN_COLOR = "#7c3aed";
const GOOD_PIN_COLOR = "#22c55e";
const OK_PIN_COLOR = "#facc15";
const POOR_PIN_COLOR = "#ef4444";
const GOOD_RATING_THRESHOLD = 4;
const OK_RATING_THRESHOLD = 3;

function ratingDescription(summary: HouseRatingSummary): string {
  const { average, count } = summary.aggregate;

  if (count === 0) {
    return "No ratings yet";
  }

  const ratingLabel = count === 1 ? "rating" : "ratings";
  return `${average.toFixed(1)} average from ${count} ${ratingLabel}`;
}

function fillColor(summary: HouseRatingSummary, selected: boolean): string {
  if (selected) {
    return SELECTED_FILL_COLOR;
  }

  if (summary.aggregate.count === 0) {
    return UNRATED_FILL_COLOR;
  }

  if (summary.aggregate.average >= GOOD_RATING_THRESHOLD) {
    return GOOD_FILL_COLOR;
  }

  return summary.aggregate.average >= OK_RATING_THRESHOLD ? OK_FILL_COLOR : POOR_FILL_COLOR;
}

function strokeColor(summary: HouseRatingSummary, selected: boolean): string {
  if (selected) {
    return SELECTED_STROKE_COLOR;
  }

  if (summary.aggregate.count === 0) {
    return UNRATED_STROKE_COLOR;
  }

  if (summary.aggregate.average >= GOOD_RATING_THRESHOLD) {
    return GOOD_STROKE_COLOR;
  }

  return summary.aggregate.average >= OK_RATING_THRESHOLD ? OK_STROKE_COLOR : POOR_STROKE_COLOR;
}

function pinColor(summary: HouseRatingSummary, selected: boolean): string {
  if (selected) {
    return SELECTED_PIN_COLOR;
  }

  if (summary.aggregate.count === 0) {
    return UNRATED_PIN_COLOR;
  }

  if (summary.aggregate.average >= GOOD_RATING_THRESHOLD) {
    return GOOD_PIN_COLOR;
  }

  return summary.aggregate.average >= OK_RATING_THRESHOLD ? OK_PIN_COLOR : POOR_PIN_COLOR;
}

function markerTitle(summary: HouseRatingSummary): string {
  const label = summary.house.label.trim();
  return label.length > 0 ? label : "Candy stop";
}

export function HouseMarker({ summary, selected = false, onPress }: HouseMarkerProps) {
  const { house } = summary;
  const footprint = house.footprint;
  const hasPolygonFootprint = footprint?.type === "Polygon" && footprint.coordinates.length >= 3;
  const handlePress = () => onPress(summary);

  return (
    <>
      {hasPolygonFootprint ? (
        <Polygon
          coordinates={footprint.coordinates}
          fillColor={fillColor(summary, selected)}
          strokeColor={strokeColor(summary, selected)}
          strokeWidth={selected ? 3 : 2}
          tappable
          onPress={handlePress}
        />
      ) : null}
      <Marker
        coordinate={house.coordinate}
        description={ratingDescription(summary)}
        identifier={house.id}
        pinColor={pinColor(summary, selected)}
        title={markerTitle(summary)}
        tracksViewChanges={false}
        onPress={handlePress}
      />
    </>
  );
}
