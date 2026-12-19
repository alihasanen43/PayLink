import { Logger, LoggerService } from '@nestjs/common';

/**
 * Keeps expected WARN/ERROR lines (timeouts, duplicate callbacks, unavailable
 * wallet, retried jobs) out of the terminal while the suite passes.
 *
 * - Production code is untouched: it still calls logger.warn / logger.error.
 * - Logs are buffered per test. If a test FAILS, its buffered logs are printed
 *   so real problems are never hidden.
 * - Set TEST_LOGS=1 to stream every log line live while debugging.
 * - Tests that spy on Logger (jest.spyOn(Logger.prototype, 'warn')) still work.
 */
type Level = 'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal';

const STREAM_LIVE = process.env.TEST_LOGS === '1';
let buffer: string[] = [];

function format(level: Level, message: unknown, params: unknown[]): string {
  const context =
    params.length > 0 && typeof params[params.length - 1] === 'string'
      ? `[${params[params.length - 1] as string}] `
      : '';
  const text =
    typeof message === 'string' ? message : JSON.stringify(message, null, 2);
  return `${level.toUpperCase().padEnd(7)} ${context}${text}`;
}

function record(level: Level, message: unknown, params: unknown[]): void {
  const line = format(level, message, params);
  if (STREAM_LIVE) {
    process.stderr.write(`${line}\n`);
    return;
  }
  buffer.push(line);
}

const capturingLogger: LoggerService = {
  log: (message: unknown, ...params: unknown[]) => record('log', message, params),
  error: (message: unknown, ...params: unknown[]) => record('error', message, params),
  warn: (message: unknown, ...params: unknown[]) => record('warn', message, params),
  debug: (message: unknown, ...params: unknown[]) => record('debug', message, params),
  verbose: (message: unknown, ...params: unknown[]) => record('verbose', message, params),
  fatal: (message: unknown, ...params: unknown[]) => record('fatal', message, params),
};

Logger.overrideLogger(capturingLogger);

afterEach(() => {
  const failed = (globalThis as { __PAYLINK_TEST_FAILED__?: boolean })
    .__PAYLINK_TEST_FAILED__;
  if (failed && buffer.length > 0) {
    process.stderr.write(
      `\n--- Application logs captured during failed test: ${expect.getState().currentTestName} ---\n${buffer.join('\n')}\n--- end of captured logs ---\n`,
    );
  }
  buffer = [];
});