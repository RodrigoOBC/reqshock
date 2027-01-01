import { strictEqual } from 'node:assert';
import { expect as nativeExpect } from '@playwright/test';
import { expect } from 'reqshock';

strictEqual(expect, nativeExpect);
expect({ status: 200 }).toEqual({ status: 200 });
