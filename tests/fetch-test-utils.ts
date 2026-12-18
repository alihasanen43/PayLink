/** Helpers for unit tests that exercise adapters without calling real biller servers. */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  });
}

/** Returns a copy of the current environment so a test suite can restore it after each test. */
export function copyEnvironment(): NodeJS.ProcessEnv {
  return { ...process.env };
}
