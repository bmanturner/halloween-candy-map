import { useState } from "react";

import { validateDisplayName } from "../lib/ratings";
import { Box } from "./ui/box";
import { HStack } from "./ui/hstack";
import { Button, ButtonText } from "./ui/button";
import { Card } from "./ui/card";
import { Heading } from "./ui/heading";
import { Input, InputField } from "./ui/input";
import { Text } from "./ui/text";
import { VStack } from "./ui/vstack";

export type NameEntryProps = {
  initialName?: string;
  loading?: boolean;
  onSubmit: (displayName: string) => Promise<void> | void;
};

export function NameEntry({ initialName = "", loading = false, onSubmit }: NameEntryProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    const result = validateDisplayName(name);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setError(null);
    await onSubmit(result.displayName);
  }

  return (
    <Card
      accessibilityLabel="Choose display name"
      className="rounded-3xl border border-witch-300 bg-night-900 p-5 shadow-lg"
    >
      <VStack space="lg">
        <VStack space="sm">
          <Text className="font-semibold uppercase tracking-[2px] text-pumpkin-300" size="sm">
            Start with a name
          </Text>
          <Heading className="text-bone-50" size="xl">
            What should neighbors call you?
          </Heading>
          <Text className="text-ghost-500">
            This name only appears beside candy ratings you leave in this app. Use a first name, family nickname,
            or anything your group recognizes.
          </Text>
        </VStack>

        <HStack className="rounded-2xl border border-witch-300 bg-night-800 p-3" space="sm">
          <Box className="mt-1 h-2.5 w-2.5 rounded-full bg-pumpkin-500" />
          <VStack className="flex-1" space="xs">
            <Text className="font-semibold text-bone-50">Simple family flow</Text>
            <Text className="text-ghost-500" size="sm">
              Choose a display name, allow location, tap a house, then rate the candy stop from 1 to 5.
            </Text>
          </VStack>
        </HStack>

        <VStack space="sm">
          <Text className="font-semibold text-bone-50" size="sm">
            Display name
          </Text>
          <Input className="min-h-11 rounded-2xl border-witch-300 bg-night-800">
            <InputField
              accessibilityLabel="Display name"
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
              maxLength={40}
              onChangeText={(nextName) => {
                setName(nextName);
                if (error !== null) {
                  setError(null);
                }
              }}
              onSubmitEditing={handleSubmit}
              placeholder="e.g. The Rivera family"
              placeholderTextColor="#a8a29e"
              returnKeyType="done"
              value={name}
            />
          </Input>
          <Text className="text-ghost-500" size="sm">
            You can change it later from the map header.
          </Text>
          {error ? (
            <Text accessibilityRole="alert" className="text-candy-apple">
              {error}
            </Text>
          ) : null}
        </VStack>

        <Button
          className="min-h-11 rounded-2xl bg-pumpkin-500 px-4 active:bg-pumpkin-600"
          isDisabled={loading}
          onPress={handleSubmit}
        >
          <ButtonText className="font-semibold text-bone-50">{loading ? "Saving…" : "Find candy stops"}</ButtonText>
        </Button>
      </VStack>
    </Card>
  );
}