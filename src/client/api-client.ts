import type { APIRequestContext, APIResponse } from '@playwright/test';
import { absoluteTarget, trustedOrigin } from './destination.js';
import { jsonBytes, requestHeaders, validateOptions, validateParams } from './options.js';

/** Read-only metadata and body access for a completed HTTP request, including non-2xx responses. */
export interface ApiResult {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly routeTemplate?: string;
  readonly status: number;
  /** Monotonic milliseconds spent awaiting Playwright, including response buffering. */
  readonly durationMs: number;
  /** Native response. Finish reading before disposing it or the caller's context. */
  readonly response: APIResponse;
  /** Parse JSON as unknown. Invalid or unavailable bodies reject without exposing response text. */
  readonly json: () => Promise<unknown>;
}

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

interface Options {
  /** Request budget in milliseconds. Defaults to 30,000; must be finite and positive. */
  timeout?: number;
  /** Per-request headers excluding Host, Authorization, Proxy-Authorization and Cookie. */
  headers?: Record<string, string>;
  /** Supply URLSearchParams to preserve repeated keys. */
  params?: Record<string, string | number | boolean> | URLSearchParams;
  /** Caller-provided metadata only, never used to construct the request URL. */
  routeTemplate?: string;
}

interface BodyOptions extends Options {
  /** A JSON value, not pre-serialized text. Omit for no body. */
  json?: Json;
}

/**
 * HTTP client for one trusted origin. The caller owns and disposes the Playwright context.
 * Each method returns an ApiResult for every HTTP status without redirects or transport retries.
 * Invalid inputs reject with TypeError. Transport failures reject with a sanitized Error.
 */
export class ApiClient {
  readonly #context: APIRequestContext;
  readonly #origin: string;

  /**
   * Supply a context whose credentials, routing and TLS settings are suitable for `baseURL`.
   * Throws TypeError if the base is not an HTTP(S) origin.
   */
  constructor(context: APIRequestContext, options: { baseURL: string }) {
    this.#context = context;
    this.#origin = trustedOrigin(options?.baseURL);
  }

  /** Retrieve a root-relative path without asserting the response status. */
  get(path: string, options?: Options & { json?: never }): Promise<ApiResult> {
    return this.#send('GET', path, options);
  }

  /** POST to a root-relative path with an optional JSON body. */
  post(path: string, options?: BodyOptions): Promise<ApiResult> {
    return this.#send('POST', path, options);
  }

  /** PUT to a root-relative path with an optional JSON body. */
  put(path: string, options?: BodyOptions): Promise<ApiResult> {
    return this.#send('PUT', path, options);
  }

  /** PATCH a root-relative path with an optional JSON body. */
  patch(path: string, options?: BodyOptions): Promise<ApiResult> {
    return this.#send('PATCH', path, options);
  }

  /** DELETE a root-relative path with an optional JSON body. */
  delete(path: string, options?: BodyOptions): Promise<ApiResult> {
    return this.#send('DELETE', path, options);
  }

  async #send(method: ApiResult['method'], path: string, options: BodyOptions = {}): Promise<ApiResult> {
    const url = absoluteTarget(this.#origin, path);
    validateOptions(method, options);
    const { timeout = 30_000, routeTemplate, params } = options;
    validateParams(params);
    if (!Number.isFinite(timeout) || timeout <= 0) throw new TypeError('Invalid API timeout');
    const headers = requestHeaders(options.headers);
    let data: Buffer | undefined;
    if (options.json !== undefined) {
      // Bytes avoid Playwright treating a JSON string value as already serialized.
      data = jsonBytes(options.json);
      if (!Object.keys(headers).some(name => name.toLowerCase() === 'content-type')) {
        headers['content-type'] = 'application/json';
      }
    }
    let response: APIResponse;
    const start = performance.now();
    try {
      response = await this.#context.fetch(url, {
        method,
        headers,
        params,
        data,
        timeout,
        maxRetries: 0,
        maxRedirects: 0,
        failOnStatusCode: false,
      });
    } catch {
      // Native diagnostics may contain URLs and credentials, even in a nested cause.
      throw new Error('API transport failed');
    }
    return Object.freeze({
      method,
      durationMs: performance.now() - start,
      routeTemplate,
      status: response.status(),
      response,
      async json(): Promise<unknown> {
        try {
          return await response.json();
        } catch {
          throw new Error('API JSON read failed');
        }
      },
    });
  }
}
