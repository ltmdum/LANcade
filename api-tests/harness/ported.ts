import fs from 'node:fs';
import path from 'node:path';

/**
 * The API-suite files to run: every file against Node, and only the files on the
 * ported list against the server `LANCADE_SERVER` names.
 * @param serverCommand `LANCADE_SERVER`, if set.
 * @param portedList The ported list: one file per line, relative to the suite's folder, sorted.
 * @param suiteDir The suite's folder.
 * @returns The files, or a pattern matching every file.
 */
export function testFiles(serverCommand: string | undefined, portedList: string, suiteDir: string): string[] {
  if (!serverCommand) return ['**/*.test.ts'];
  const files = portedList.split('\n').filter(Boolean);
  const wrong = files.find((file, i) => (i > 0 && file <= files[i - 1]) || !fs.existsSync(path.join(suiteDir, file)));
  if (wrong) throw new Error(`ported.txt must list existing files once each, sorted: ${wrong}`);
  return files;
}
