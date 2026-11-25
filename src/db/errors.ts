/** Finds the Postgres error (code + constraint) behind a Drizzle error. */
export function pgError(
  error: unknown,
): { code: string; constraint: string | null } | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === 'object' && current !== null) {
      const record = current as Record<string, unknown>;
      if (
        typeof record.code === 'string' &&
        /^[0-9A-Z]{5}$/.test(record.code)
      ) {
        const constraint = record.constraint_name ?? record.constraint;
        return {
          code: record.code,
          constraint: typeof constraint === 'string' ? constraint : null,
        };
      }
      current = record.cause;
    } else {
      break;
    }
  }
  return null;
}

export const UNIQUE_VIOLATION = '23505';
