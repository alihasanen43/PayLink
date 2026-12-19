const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CONTAINER_NAME = `paylink-test-postgres-${process.pid}`;
const POSTGRES_IMAGE = process.env.PAYLINK_TEST_POSTGRES_IMAGE || 'postgres:16-alpine';
let containerCreated = false;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: options.stdio || 'inherit',
    env: options.env || process.env,
    windowsHide: true,
  });

  if (result.error) {
    throw new Error(`${command} could not be started: ${result.error.message}`);
  }
  if (options.capture) return result;
  return result.status ?? 1;
}

function dockerAvailable() {
  try {
    return run('docker', ['info', '--format', '{{.ServerVersion}}'], { stdio: 'ignore' }) === 0;
  } catch {
    return false;
  }
}

function startPostgres() {
  if (!dockerAvailable()) {
    throw new Error(
      [
        'TEST_DATABASE_URL is not set and Docker is not available.',
        'The Payment Processing PostgreSQL integration suites are mandatory and will not be skipped.',
        'Start PostgreSQL 16 and set TEST_DATABASE_URL, or install/start Docker Desktop and rerun npm test.',
      ].join('\n'),
    );
  }

  // Captured so Docker's container-id line does not clutter the test output.
  const started = run('docker', [
    'run', '-d', '--name', CONTAINER_NAME,
    '-e', 'POSTGRES_USER=postgres',
    '-e', 'POSTGRES_PASSWORD=postgres',
    '-e', 'POSTGRES_DB=paylink_test',
    '-p', '127.0.0.1::5432',
    POSTGRES_IMAGE,
  ], { capture: true, stdio: 'pipe' });
  if (started.status !== 0) {
    throw new Error(`Could not start the temporary PostgreSQL container (${POSTGRES_IMAGE}): ${started.stderr}`);
  }
  containerCreated = true;

  const portResult = run('docker', ['port', CONTAINER_NAME, '5432/tcp'], { capture: true, stdio: 'pipe' });
  if (portResult.status !== 0) throw new Error(`Could not discover the temporary PostgreSQL port: ${portResult.stderr}`);
  const mapping = String(portResult.stdout).trim().split(/\r?\n/)[0];
  const port = mapping.slice(mapping.lastIndexOf(':') + 1);
  if (!/^\d+$/.test(port)) throw new Error(`Unexpected Docker port mapping: ${mapping}`);

  const readyDeadline = Date.now() + 60_000;
  while (Date.now() < readyDeadline) {
    const ready = run('docker', [
      'exec', CONTAINER_NAME, 'pg_isready', '-U', 'postgres', '-d', 'paylink_test',
    ], { stdio: 'ignore' });
    if (ready === 0) {
      return `postgres://postgres:postgres@127.0.0.1:${port}/paylink_test`;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  throw new Error('PostgreSQL did not become ready within 60 seconds.');
}

function stopPostgres() {
  if (containerCreated) {
    run('docker', ['rm', '-f', CONTAINER_NAME], { stdio: 'ignore' });
    containerCreated = false;
  }
}

function main() {
  let exitCode = 1;
  const env = { ...process.env };
  try {
    if (!env.TEST_DATABASE_URL) {
      env.TEST_DATABASE_URL = startPostgres();
      process.stdout.write('Using temporary PostgreSQL 16 for integration tests.\n');
    } else {
      process.stdout.write('Using TEST_DATABASE_URL for PostgreSQL integration tests.\n');
    }

    const jestPath = path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
    const args = process.argv.slice(2);
    if (!args.includes('--runInBand')) args.push('--runInBand');
    exitCode = run(process.execPath, [jestPath, ...args], { env });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    exitCode = 1;
  } finally {
    if (containerCreated) stopPostgres();
  }
  process.exitCode = exitCode;
}

main();