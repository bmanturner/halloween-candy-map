import AsyncStorage from "@react-native-async-storage/async-storage";

import { validateDisplayName, type DisplayNameValidationResult } from "./ratings";

const DISPLAY_NAME_STORAGE_KEY = "halloween-candy-map.displayName";

export function prepareDisplayNameForStorage(input: unknown): DisplayNameValidationResult {
  return validateDisplayName(input);
}

export async function loadDisplayName(): Promise<string | null> {
  const stored = await AsyncStorage.getItem(DISPLAY_NAME_STORAGE_KEY);
  if (stored === null) {
    return null;
  }

  const result = prepareDisplayNameForStorage(stored);
  if (!result.ok) {
    await AsyncStorage.removeItem(DISPLAY_NAME_STORAGE_KEY);
    return null;
  }

  if (result.displayName !== stored) {
    await AsyncStorage.setItem(DISPLAY_NAME_STORAGE_KEY, result.displayName);
  }

  return result.displayName;
}

export async function saveDisplayName(input: string): Promise<string> {
  const result = prepareDisplayNameForStorage(input);
  if (!result.ok) {
    throw new Error(result.error);
  }

  await AsyncStorage.setItem(DISPLAY_NAME_STORAGE_KEY, result.displayName);
  return result.displayName;
}

export async function clearDisplayName(): Promise<void> {
  await AsyncStorage.removeItem(DISPLAY_NAME_STORAGE_KEY);
}
