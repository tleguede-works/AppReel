import { createColors } from "picocolors";

export type OutputOptions = { quiet?: boolean; verbose?: boolean; debug?: boolean; json?: boolean; color?: boolean };

/**
 * All terminal output goes through here: results on stdout, messages on stderr.
 * Colour only when stderr is a terminal and nothing asks for plain text (NO_COLOR, TERM=dumb, --no-color).
 */
export class Output {
  readonly c: ReturnType<typeof createColors>;
  private readonly startedAt = Date.now();

  constructor(readonly opts: OutputOptions = {}) {
    const env = process.env;
    const colorOk =
      opts.color !== false && Boolean(process.stderr.isTTY) && !env.NO_COLOR && env.TERM !== "dumb";
    this.c = createColors(env.FORCE_COLOR ? true : colorOk);
  }

  /** A step of the work: shown unless --quiet. */
  step(message: string): void {
    if (!this.opts.quiet) this.err(`${this.c.dim(this.elapsed())} ${message}`);
  }

  /** Detail: shown with --verbose. */
  detail(message: string): void {
    if (this.opts.verbose || this.opts.debug) this.err(`${this.c.dim(this.elapsed())} ${this.c.dim(message)}`);
  }

  warn(message: string): void {
    this.err(`${this.c.yellow("Attention :")} ${message}`);
  }

  error(message: string, hint?: string): void {
    this.err(`${this.c.red("Erreur :")} ${message}`);
    if (hint) this.err(hint);
  }

  /** The result the user asked for, on stdout. */
  result(lines: string | string[]): void {
    process.stdout.write(`${([] as string[]).concat(lines).join("\n")}\n`);
  }

  json(value: unknown): void {
    process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  }

  private err(line: string): void {
    process.stderr.write(`${line}\n`);
  }

  private elapsed(): string {
    const s = Math.floor((Date.now() - this.startedAt) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
}
