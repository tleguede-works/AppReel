/** Exit codes, documented in docs/conception.md §7. */
export const ExitCode = {
  Ok: 0,
  Unexpected: 1,
  Usage: 2,
  StepFailed: 3,
  MissingTool: 4,
  Interrupted: 130,
} as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** An expected failure: a message for humans, a hint saying how to fix it, and an exit code. */
export class AppError extends Error {
  constructor(
    readonly code: ExitCode,
    message: string,
    readonly hint?: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || (error as { isCanceled?: boolean }).isCanceled === true);
}
