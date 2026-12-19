import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guard: the suite must never contain skipped, todo or focused tests.
 * Fails with file:line for every offender.
 */
const OFFENDERS = [
  /\b(?:describe|it|test)\.(?:skip|todo|only)\b/,
  /(?<![.\w])(?:xdescribe|xit|xtest|fdescribe|fit)\s*\(/,
];

function specFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return specFiles(full);
    return /\.spec\.ts$/.test(entry.name) ? [full] : [];
  });
}

describe('test suite hygiene', () => {
  it('contains no skipped, todo or focused tests', () => {
    const found: string[] = [];
    for (const file of specFiles(__dirname)) {
      if (file === __filename) continue;
      readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .forEach((line, index) => {
          if (OFFENDERS.some((pattern) => pattern.test(line))) {
            found.push(`${file}:${index + 1}: ${line.trim()}`);
          }
        });
    }
    expect(found).toEqual([]);
  });
});