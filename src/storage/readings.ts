/**
 * The only module that touches persistent storage.
 *
 * Readings hold nothing personal or sensitive (card ids, orientation and a
 * timestamp), so plain AsyncStorage is appropriate. Everything read back is
 * validated before use: stored data is never trusted to have the right shape.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { MAX_CARDS } from '@/constants/theme';
import { getCard } from '@/data/deck';

export const READINGS_KEY = 'unspoken:readings:v1';

export type Reading = {
  /** Unique. */
  id: string;
  /** ISO 8601. */
  createdAt: string;
  /** In selection order, 1–12 items. */
  cards: { cardId: string; reversed: boolean }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns a clean copy of a stored reading, or null if it is not one. */
function parseReading(value: unknown): Reading | null {
  if (!isRecord(value)) return null;
  const { id, createdAt, cards } = value;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null;
  if (!Array.isArray(cards) || cards.length < 1 || cards.length > MAX_CARDS) return null;

  const clean: Reading['cards'] = [];
  for (const card of cards) {
    if (!isRecord(card)) return null;
    if (typeof card.cardId !== 'string' || getCard(card.cardId) === undefined) return null;
    if (typeof card.reversed !== 'boolean') return null;
    clean.push({ cardId: card.cardId, reversed: card.reversed });
  }
  return { id, createdAt, cards: clean };
}

/**
 * Missing value → empty. Invalid JSON or anything that is not an array →
 * empty. Entries that are not valid readings are dropped, as are duplicate ids.
 */
function parseStored(raw: string | null): Reading[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const seen = new Set<string>();
  const readings: Reading[] = [];
  for (const item of data) {
    const reading = parseReading(item);
    if (reading && !seen.has(reading.id)) {
      seen.add(reading.id);
      readings.push(reading);
    }
  }
  // Newest first, whatever order they were stored in.
  return readings.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

// Every operation runs after the previous one has settled, so a read-modify-
// write can never interleave with another (e.g. saving while deleting), and a
// load always sees writes that were started before it.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Reading[]> {
  return parseStored(await AsyncStorage.getItem(READINGS_KEY));
}

/** All saved readings, newest first. Rejects only if the device storage itself fails. */
export function loadReadings(): Promise<Reading[]> {
  return enqueue(readAll);
}

/** Saves a reading at the front of the list. Rejects if it could not be written. */
export function addReading(reading: Reading): Promise<void> {
  return enqueue(async () => {
    const existing = await readAll();
    const next = [reading, ...existing.filter((item) => item.id !== reading.id)];
    await AsyncStorage.setItem(READINGS_KEY, JSON.stringify(next));
  });
}

/** Removes a reading. Rejects if the change could not be written. */
export function deleteReading(id: string): Promise<void> {
  return enqueue(async () => {
    const existing = await readAll();
    const next = existing.filter((item) => item.id !== id);
    await AsyncStorage.setItem(READINGS_KEY, JSON.stringify(next));
  });
}

/** A new reading for the given cards, stamped with the current time. */
export function createReading(cards: Reading['cards']): Reading {
  const now = new Date();
  const random = Math.random().toString(36).slice(2, 10);
  return {
    id: `${now.getTime().toString(36)}-${random}`,
    createdAt: now.toISOString(),
    cards: cards.map(({ cardId, reversed }) => ({ cardId, reversed })),
  };
}
