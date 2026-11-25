import type {
  GameSnapshot,
  GameSnapshotOption,
  GameSnapshotPuzzleItem,
  GameSnapshotQuestion,
} from '@/types/game-snapshot';

/** 32-bit FNV-1a hash of a string, used to seed the PRNG. */
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: small, fast, deterministic PRNG. */
function prng(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Deterministic Fisher–Yates shuffle: the same seed always yields the same
 * order, so the host screen and every player see the same layout and the
 * server can rebuild it on any instance.
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const random = prng(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const byPosition = <T extends { position: number }>(a: T, b: T) =>
  a.position - b.position;

/** Question ids in play order. */
export function buildQuestionOrder(
  snapshot: GameSnapshot,
  seed: string,
): string[] {
  const ids = [...snapshot.questions].sort(byPosition).map((q) => q.id);
  return snapshot.settings.shuffleQuestions
    ? seededShuffle(ids, `${seed}:questions`)
    : ids;
}

/** Choice options in display order. صح / خطأ keep their authored order. */
export function displayOptions(
  question: GameSnapshotQuestion & { options: GameSnapshotOption[] },
  shuffleOptions: boolean,
  seed: string,
): GameSnapshotOption[] {
  const sorted = [...question.options].sort(byPosition);
  if (!shuffleOptions || question.type === 'true_false') return sorted;
  return seededShuffle(sorted, `${seed}:options:${question.id}`);
}

/** Puzzle items, always shuffled and never shown already solved. */
export function displayPuzzleItems(
  items: GameSnapshotPuzzleItem[],
  questionId: string,
  seed: string,
): GameSnapshotPuzzleItem[] {
  const solution = [...items].sort(byPosition);
  const shuffled = seededShuffle(solution, `${seed}:puzzle:${questionId}`);
  const solved = shuffled.every((item, i) => item.id === solution[i].id);
  return solved ? [...shuffled.slice(1), shuffled[0]] : shuffled;
}
