/** `code` is a translation key, so screens decide the wording and the language. */
export class AppError extends Error {
  readonly code: string;

  constructor(code: string, cause?: unknown) {
    super(code, { cause });
    this.name = 'AppError';
    this.code = code;
  }
}

/** Firebase errors also carry a `code`, so only an AppError's code is a translation key. */
export const errorKey = (error: unknown, fallbackKey: string) =>
  error instanceof AppError ? error.code : fallbackKey;

/** Whether the Firestore rules refused a read or a write. */
export const isPermissionDenied = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'permission-denied';
