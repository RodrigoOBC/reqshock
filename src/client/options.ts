import { validateHeaderName, validateHeaderValue } from 'node:http';

const reserved = new Set(['host', 'authorization', 'proxy-authorization', 'cookie']);
const allowed = new Set(['headers', 'params', 'routeTemplate', 'json', 'timeout']);

/** Only scalar records or URLSearchParams may contribute query data. */
export function validateParams(params: unknown) {
  if (params === undefined || params instanceof URLSearchParams) return;
  if (!params || typeof params !== 'object' || Array.isArray(params)
      || Object.values(params).some(value => !['string', 'number', 'boolean'].includes(typeof value))) {
    throw new TypeError('Invalid API parameters');
  }
}

/** Reject extra options instead of forwarding arbitrary Playwright transport settings. */
export function validateOptions(method: string, options: { json?: unknown; routeTemplate?: string }) {
  if (!options || typeof options !== 'object' || Object.keys(options).some(key => !allowed.has(key))
      || (method === 'GET' && options.json !== undefined)
      || (options.routeTemplate !== undefined && typeof options.routeTemplate !== 'string')) {
    throw new TypeError('Invalid API options');
  }
}

/** Serialize even scalar values as JSON bytes without exposing serialization errors. */
export function jsonBytes(value: unknown): Buffer {
  try {
    return Buffer.from(JSON.stringify(value));
  } catch {
    throw new TypeError('Invalid JSON body');
  }
}

/** Validate and send the same snapshot, never inherited or subsequently mutated headers. */
export function requestHeaders(headers: Record<string, string> = {}): Record<string, string> {
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    throw new TypeError('Invalid API header');
  }
  const entries = Object.entries(headers);
  for (const [name, value] of entries) {
    if (reserved.has(name.toLowerCase()) || typeof value !== 'string') {
      throw new TypeError('Invalid API header');
    }
    try {
      validateHeaderName(name);
      validateHeaderValue(name, value);
    } catch {
      throw new TypeError('Invalid API header');
    }
  }
  return Object.fromEntries(entries);
}
