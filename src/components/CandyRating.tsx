import type { RatingScore } from "../types";
import { Button, ButtonText } from "./ui/button";
import { HStack } from "./ui/hstack";
import { Text } from "./ui/text";
import { VStack } from "./ui/vstack";

export type CandyRatingProps = {
  value: RatingScore | null;
  onChange: (score: RatingScore) => void;
  disabled?: boolean;
};

const SCORES = [1, 2, 3, 4, 5] as const satisfies readonly RatingScore[];

function scoreLabel(score: RatingScore): string {
  switch (score) {
    case 1:
      return "Skip next time";
    case 2:
      return "Small treat";
    case 3:
      return "Good enough";
    case 4:
      return "Great stop";
    case 5:
      return "Best on the block";
  }
}

function helperText(value: RatingScore | null): string {
  return value === null
    ? "Use 1 for a low-rated stop and 5 for a favorite."
    : `${value} selected: ${scoreLabel(value)}.`;
}

export function CandyRating({ value, onChange, disabled = false }: CandyRatingProps) {
  return (
    <VStack space="xs">
      <HStack accessibilityLabel="Candy rating" accessibilityRole="radiogroup" className="items-center" space="sm">
        {SCORES.map((score) => {
          const selected = value === score;
          const label = scoreLabel(score);

          return (
            <Button
              accessibilityHint="Selects this candy score for the house"
              accessibilityLabel={`${score} out of 5 candy rating, ${label}`}
              accessibilityRole="radio"
              accessibilityState={{ disabled, selected }}
              className={
                selected
                  ? "h-12 w-12 rounded-full border-2 border-candy-corn bg-pumpkin-500 p-0"
                  : "h-12 w-12 rounded-full border border-witch-300 bg-night-800 p-0 active:bg-pumpkin-500"
              }
              isDisabled={disabled}
              key={score}
              onPress={() => onChange(score)}
              role="radio"
            >
              <ButtonText className={selected ? "font-bold text-bone-50" : "font-bold text-ghost-500"}>
                {score}
              </ButtonText>
            </Button>
          );
        })}
      </HStack>
      <Text className="text-ghost-500" size="sm">
        {helperText(value)}
      </Text>
    </VStack>
  );
}