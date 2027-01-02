/**
 * Native Playwright `expect(actual, messageOrOptions?)` returns matchers for `actual`.
 * Pass a message or `{ message }` to customize diagnostics. Hard assertions throw
 * or reject on mismatch; await asynchronous matchers.
 */
export { expect } from '@playwright/test';

export { ApiClient, type ApiResult } from './client/api-client.js';
export { test, type ReqShockOptions } from './fixtures.js';
