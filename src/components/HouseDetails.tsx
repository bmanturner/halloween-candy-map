import { useState } from "react";
import { StyleSheet } from "react-native";
import { validateComment } from "../lib/ratings";
import type { HouseDetailResponse, Rating, RatingAggregate, RatingDistribution, RatingScore } from "../types";
import { CandyRating } from "./CandyRating";
import { Badge, BadgeText } from "./ui/badge";
import { Box } from "./ui/box";
import { Button, ButtonText } from "./ui/button";
import { Card } from "./ui/card";
import { Heading } from "./ui/heading";
import { Spinner } from "./ui/spinner";
import { HStack } from "./ui/hstack";
import { Textarea, TextareaInput } from "./ui/textarea";
import { Text } from "./ui/text";
import { VStack } from "./ui/vstack";
const { ScrollView } = require("react-native-css/components/ScrollView") as {
  ScrollView: typeof import("react-native").ScrollView;
};


export type HouseDetailsProps = {
  detail: HouseDetailResponse | null;
  loading?: boolean;
  error?: string;
  displayName: string;
  submitting?: boolean;
  onSubmitRating: (input: { score: RatingScore; comment?: string }) => Promise<void> | void;
  onClose: () => void;
  onRetry?: () => void;
};

type FormErrors = {
  score?: string;
  comment?: string;
};

const DISTRIBUTION_SCORES = [5, 4, 3, 2, 1] as const satisfies readonly RatingScore[];

const styles = StyleSheet.create({
  detailScroll: {
    flexShrink: 1,
  },
  detailScrollContent: {
    paddingBottom: 4,
  },
  distributionFill: {
    height: "100%",
  },
  distributionTrack: {
    flex: 1,
    height: 8,
    overflow: "hidden",
  },
});

function formatAverage(aggregate: RatingAggregate): string {
  return aggregate.count === 0 ? "—" : aggregate.average.toFixed(1);
}

function ratingStatusLabel(aggregate: RatingAggregate): string {
  if (aggregate.count === 0) {
    return "Needs first rating";
  }

  if (aggregate.average >= 4) {
    return "Great candy stop";
  }

  if (aggregate.average >= 3) {
    return "Mixed reviews";
  }

  return "Low rated";
}

function distributionCount(distribution: RatingDistribution, score: RatingScore): number {
  return distribution[score];
}

function distributionPercent(aggregate: RatingAggregate, score: RatingScore): `${number}%` {
  if (aggregate.count === 0) {
    return "0%";
  }

  return `${(distributionCount(aggregate.distribution, score) / aggregate.count) * 100}%`;
}

function ratingDateLabel(createdAt: string): string {
  const timestamp = Date.parse(createdAt);
  if (Number.isNaN(timestamp)) {
    return createdAt;
  }

  return new Date(timestamp).toLocaleDateString();
}

function RatingList({ emptyLabel, ratings }: { emptyLabel: string; ratings: readonly Rating[] }) {
  if (ratings.length === 0) {
    return <Text className="text-ghost-500">{emptyLabel}</Text>;
  }

  return (
    <VStack space="sm">
      {ratings.map((rating) => (
        <Box className="rounded-2xl border border-witch-300 bg-night-800 p-3" key={rating.id}>
          <VStack space="sm">
            <HStack className="items-center justify-between" space="sm">
              <Text className="font-semibold text-bone-50">{rating.raterName}</Text>
              <Text className="text-pumpkin-300">{rating.score} / 5</Text>
            </HStack>
            {rating.comment ? <Text className="text-bone-50">{rating.comment}</Text> : null}
            <Text className="text-ghost-500" size="sm">
              {ratingDateLabel(rating.createdAt)}
            </Text>
          </VStack>
        </Box>
      ))}
    </VStack>
  );
}

function RatingDistributionRow({ aggregate, score }: { aggregate: RatingAggregate; score: RatingScore }) {
  const count = distributionCount(aggregate.distribution, score);

  return (
    <HStack className="items-center" space="sm">
      <Text className="w-16 text-bone-50">{score} candy</Text>
      <Box className="rounded-full bg-night-800" style={styles.distributionTrack}>
        <Box
          className="rounded-full bg-candy-mint"
          style={[styles.distributionFill, { width: distributionPercent(aggregate, score) }]}
        />
      </Box>
      <Text className="w-8 text-right text-ghost-500">{count}</Text>
    </HStack>
  );
}

export function HouseDetails({
  detail,
  loading = false,
  error,
  displayName,
  submitting = false,
  onSubmitRating,
  onClose,
  onRetry,
}: HouseDetailsProps) {
  const [score, setScore] = useState<RatingScore | null>(null);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});

  async function handleSubmit() {
    const nextErrors: FormErrors = {};
    if (score === null) {
      nextErrors.score = "Choose a candy rating before submitting.";
    }

    const commentResult = validateComment(comment);
    if (!commentResult.ok) {
      nextErrors.comment = commentResult.error;
    }

    if (nextErrors.score || nextErrors.comment) {
      setErrors(nextErrors);
      return;
    }

    const input: { score: RatingScore; comment?: string } = { score: score as RatingScore };
    if (commentResult.ok && commentResult.comment !== undefined) {
      input.comment = commentResult.comment;
    }

    setErrors({});
    await onSubmitRating(input);
    setScore(null);
    setComment("");
  }

  const disabled = loading || submitting;
  const comments = detail?.ratings.filter((rating) => rating.comment && rating.comment.trim().length > 0) ?? [];

  return (
    <Card
      accessibilityLabel="House details"
      className="max-h-full rounded-3xl border border-witch-300 bg-night-900 p-4 shadow-lg"
    >
      <VStack space="md">
        <Box className="self-center h-1.5 w-12 rounded-full bg-witch-300" />

        <HStack className="items-start justify-between" space="md">
          <VStack className="flex-1" space="xs">
            <Text className="font-semibold uppercase tracking-[2px] text-pumpkin-300" size="sm">
              Candy stop
            </Text>
            <Heading className="text-bone-50" size="xl">
              {detail?.house.label ?? "House details"}
            </Heading>
          </VStack>
          <Button
            accessibilityLabel="Close house details"
            className="min-h-9 rounded-2xl bg-transparent px-3 active:bg-pumpkin-500"
            onPress={onClose}
            size="sm"
            variant="ghost"
          >
            <ButtonText className="font-semibold text-bone-50">Close</ButtonText>
          </Button>
        </HStack>

        {loading ? (
          <HStack className="items-center rounded-2xl border border-witch-300 bg-night-800 p-3" space="sm">
            <Spinner className="text-pumpkin-500" />
            <Text className="text-ghost-500">Checking the latest ratings…</Text>
          </HStack>
        ) : null}

        {error ? (
          <VStack className="rounded-2xl border border-candy-apple bg-night-800 p-3" space="sm">
            <Text accessibilityRole="alert" className="font-semibold text-candy-apple">
              {error}
            </Text>
            <Text className="text-ghost-500" size="sm">
              Your rating is safe to try again when the map is back online.
            </Text>
            {onRetry ? (
              <Button
                accessibilityLabel="Retry loading house ratings"
                className="min-h-9 rounded-2xl border border-pumpkin-300 bg-transparent px-3 active:bg-pumpkin-500"
                isDisabled={loading}
                onPress={onRetry}
                size="sm"
                variant="outline"
              >
                <ButtonText className="font-semibold text-bone-50">Try again</ButtonText>
              </Button>
            ) : null}
          </VStack>
        ) : null}

        {detail ? (
          <ScrollView
            contentContainerStyle={styles.detailScrollContent}
            showsVerticalScrollIndicator={false}
            style={styles.detailScroll}
          >
            <VStack space="lg">
              <VStack space="sm">
                <Text className="text-ghost-500">{detail.house.address ?? "Address unavailable"}</Text>
                <HStack className="items-stretch" space="sm">
                  <Box className="flex-1 rounded-2xl border border-candy-mint bg-candy-mint p-3">
                    <Text className="font-semibold uppercase tracking-wide text-night-950" size="sm">
                      Average
                    </Text>
                    <Heading className="text-night-950" size="2xl">
                      {formatAverage(detail.aggregate)}
                    </Heading>
                    <Text className="font-semibold text-night-950" size="sm">
                      {detail.aggregate.count === 0 ? "Awaiting ratings" : "out of 5 candy"}
                    </Text>
                  </Box>
                  <Box className="flex-1 rounded-2xl border border-witch-300 bg-night-800 p-3">
                    <Text className="font-semibold uppercase tracking-wide text-ghost-500" size="sm">
                      Neighbors
                    </Text>
                    <Heading className="text-bone-50" size="2xl">
                      {detail.aggregate.count}
                    </Heading>
                    <Text className="text-ghost-500" size="sm">
                      {detail.aggregate.count === 1 ? "rating shared" : "ratings shared"}
                    </Text>
                  </Box>
                </HStack>
                <Badge className="self-start rounded-full border border-candy-mint bg-night-950 px-3 py-1">
                  <BadgeText className="font-semibold text-candy-mint normal-case">
                    {ratingStatusLabel(detail.aggregate)}
                  </BadgeText>
                </Badge>
              </VStack>

              <Card className="rounded-3xl border border-witch-300 bg-night-950 p-4">
                <VStack space="sm">
                  <VStack space="xs">
                    <Heading className="text-bone-50" size="lg">
                      Rating mix
                    </Heading>
                    <Text className="text-ghost-500" size="sm">
                      See how neighbors scored this candy stop.
                    </Text>
                  </VStack>
                  <VStack space="sm">
                    {DISTRIBUTION_SCORES.map((distributionScore) => (
                      <RatingDistributionRow
                        aggregate={detail.aggregate}
                        key={distributionScore}
                        score={distributionScore}
                      />
                    ))}
                  </VStack>
                </VStack>
              </Card>

              <Card className="rounded-3xl border border-witch-300 bg-night-950 p-4">
                <VStack space="sm">
                  <Heading className="text-bone-50" size="lg">
                    Notes from neighbors
                  </Heading>
                  <RatingList emptyLabel="No one has left a note yet." ratings={comments} />
                </VStack>
              </Card>

              <Card className="rounded-3xl border border-witch-300 bg-night-950 p-4">
                <VStack space="sm">
                  <Heading className="text-bone-50" size="lg">
                    Your ratings as {displayName}
                  </Heading>
                  <RatingList emptyLabel="You have not rated this candy stop yet." ratings={detail.myRatings} />
                </VStack>
              </Card>

              <Card className="rounded-3xl border border-pumpkin-300 bg-night-950 p-4">
                <VStack space="sm">
                  <VStack space="xs">
                    <Heading className="text-bone-50" size="lg">
                      Leave a rating
                    </Heading>
                    <Text className="text-ghost-500" size="sm">
                      Help the next family choose a great stop.
                    </Text>
                  </VStack>
                  <CandyRating disabled={disabled} onChange={setScore} value={score} />
                  {errors.score ? (
                    <Text accessibilityRole="alert" className="text-candy-apple">
                      {errors.score}
                    </Text>
                  ) : null}
                  <Textarea
                    className="min-h-28 rounded-2xl border-witch-300 bg-night-800 py-3"
                    isDisabled={disabled}
                  >
                    <TextareaInput
                      accessibilityLabel="Optional rating comment"
                      editable={!disabled}
                      maxLength={500}
                      onChangeText={(nextComment) => {
                        setComment(nextComment);
                        if (errors.comment) {
                          setErrors((current) => {
                            const { comment: _comment, ...rest } = current;
                            return rest;
                          });
                        }
                      }}
                      placeholder="Optional note, like allergy-friendly or long line"
                      placeholderTextColor="#a8a29e"
                      value={comment}
                    />
                  </Textarea>
                  {errors.comment ? (
                    <Text accessibilityRole="alert" className="text-candy-apple">
                      {errors.comment}
                    </Text>
                  ) : null}
                  <Button
                    accessibilityLabel="Submit candy rating"
                    className="min-h-11 rounded-2xl bg-pumpkin-500 px-4 active:bg-pumpkin-600"
                    isDisabled={disabled}
                    onPress={handleSubmit}
                  >
                    <ButtonText className="font-semibold text-bone-50">
                      {submitting ? "Submitting…" : "Submit rating"}
                    </ButtonText>
                  </Button>
                </VStack>
              </Card>
            </VStack>
          </ScrollView>
        ) : null}
      </VStack>
    </Card>
  );
}