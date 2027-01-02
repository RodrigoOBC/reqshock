import type { APIRequest, TestInfo } from '@playwright/test';
import { test } from '../../src/index.js';

type Create = APIRequest['newContext'];

/** Observe or fault the public creation boundary for one test attempt at a time. */
export function interceptCreation(wrap: (create: Create, info: TestInfo) => Create) {
  let restore: (() => void) | undefined;
  test.beforeEach(async ({ playwright }, info) => {
    const request = playwright.request;
    const original = request.newContext;
    restore = () => { request.newContext = original; };
    request.newContext = wrap(original.bind(request), info);
  });
  test.afterEach(() => {
    restore?.();
    restore = undefined;
  });
}
