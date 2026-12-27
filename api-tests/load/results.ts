// What a scripted-player run measured: a CSV row per sample as it is taken, and a summary judged
// against the 10-phone test's thresholds (LANcade-beacon#4).
import fs from 'node:fs';

/** What a CSV row records. */
export type Measure = 'move' | 'page' | 'video' | 'pass' | 'error';

/** A CSV row. Only the measure is always set. */
export interface Row {
  measure: Measure;
  /** The pass through the games, in the Game Master's process. */
  pass?: number;
  /** The game being played or loaded. */
  game?: string;
  /** The player whose page saw the move, or loaded the page or video. */
  player?: string;
  /** How long it took, in milliseconds. */
  ms?: number;
  /** Who made the move, the path loaded, or the error. */
  detail?: string;
}

/** The measures with thresholds, and what LANcade-beacon#4 allows each. */
const LIMITS = {
  move: { label: 'Moves reaching another player', p95: 250, max: 1000 },
  page: { label: 'Full page loads', p95: undefined, max: 5000 },
  video: { label: 'Video starts (first 256 KB)', p95: undefined, max: 2000 },
};

/** A measure with thresholds. */
type Timed = keyof typeof LIMITS;

/** The CSV's columns, in order. */
const COLUMNS = ['time', 'pass', 'game', 'measure', 'player', 'ms', 'detail'] as const;

/**
 * A run's results: each row goes to the CSV as it comes, and the samples are kept for the summary.
 */
export class Results {
  private readonly csv: fs.WriteStream;
  private readonly samples: Record<Timed, number[]> = { move: [], page: [], video: [] };
  private readonly skipped = new Map<Timed, string>();
  private errors = 0;

  /**
   * Start the CSV.
   * @param csvPath Where to write it.
   * @param judged The measures this process takes: only the Game Master's makes moves.
   */
  constructor(readonly csvPath: string, private readonly judged: Timed[]) {
    this.csv = fs.createWriteStream(csvPath);
    this.csv.write(`${COLUMNS.join(',')}\n`);
  }

  /**
   * Write a row, and keep its sample or count its error.
   * @param row The row.
   */
  add(row: Row): void {
    if (row.measure === 'error') this.errors++;
    else if (row.measure in LIMITS && row.ms !== undefined) this.samples[row.measure as Timed].push(row.ms);
    const cells = { ...row, time: new Date().toISOString(), ms: row.ms?.toFixed(1), detail: csvText(row.detail ?? '') };
    this.csv.write(`${COLUMNS.map((column) => cells[column] ?? '').join(',')}\n`);
  }

  /**
   * Write an error's row, and count it.
   * @param error The error, or what went wrong.
   * @param where The pass, game and player it happened in, where there are any.
   */
  addError(error: unknown, where: Pick<Row, 'pass' | 'game' | 'player'> = {}): void {
    this.add({ measure: 'error', ...where, detail: withCauses(error) });
  }

  /**
   * Note that a measure wasn't taken, and why: its summary line says so, and passes, if it has no samples.
   * @param measure The measure.
   * @param why Why.
   */
  skip(measure: Timed, why: string): void {
    this.skipped.set(measure, why);
  }

  /**
   * Finish the CSV and write the summary beside it.
   * @param summaryPath Where to write the summary.
   * @returns The summary.
   */
  async close(summaryPath: string): Promise<string> {
    await new Promise<void>((resolve, reject) => this.csv.end((error?: Error | null) => (error ? reject(error) : resolve())));
    const lines = this.judged.map((measure) => {
      const why = this.skipped.get(measure);
      const samples = this.samples[measure];
      return why && samples.length === 0 ? { text: `${LIMITS[measure].label}: skipped: ${why}`, passed: true } : judge(measure, samples);
    });
    lines.push({ text: `Errors: ${this.errors}`, passed: this.errors === 0 });
    const summary = [...lines.map(({ text }) => text), `Verdict: ${lines.every(({ passed }) => passed) ? 'pass' : 'fail'}`, '']
      .join('\n');
    fs.writeFileSync(summaryPath, summary);
    return summary;
  }
}

/**
 * Judge a measure's samples against its thresholds.
 * @param measure The measure.
 * @param samples Its samples, in milliseconds.
 * @returns The summary's line, and whether it passes. A measure with no samples fails.
 */
function judge(measure: Timed, samples: number[]): { text: string; passed: boolean } {
  const { label, p95: p95Limit, max: maxLimit } = LIMITS[measure];
  if (samples.length === 0) return { text: `${label}: none: fail`, passed: false };
  const sorted = [...samples].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
  const max = sorted[sorted.length - 1];
  const passed = (p95Limit === undefined || p95 <= p95Limit) && max <= maxLimit;
  const p95Text = `95th percentile ${p95.toFixed(1)} ms${p95Limit === undefined ? '' : ` (at most ${p95Limit})`}`;
  return { text: `${label}: ${samples.length}, ${p95Text}, maximum ${max.toFixed(1)} ms (at most ${maxLimit}): ${passed ? 'pass' : 'fail'}`, passed };
}

/**
 * An error as text, with what caused it in brackets, as a failed `fetch` keeps the socket's own
 * error, such as `read ECONNRESET`, in its cause.
 * @param error The error, or what went wrong.
 * @returns Its text.
 */
function withCauses(error: unknown): string {
  const { cause } = error instanceof Error ? error : {};
  return cause === undefined ? String(error) : `${String(error)} (${withCauses(cause)})`;
}

/**
 * A CSV cell's text: on one line, and quoted if it holds a comma or a quote.
 * @param text The text.
 * @returns The cell.
 */
function csvText(text: string): string {
  const line = text.replace(/\s+/g, ' ');
  return /[",]/.test(line) ? `"${line.replaceAll('"', '""')}"` : line;
}
