import { it, expect, beforeEach } from 'bun:test';
import { db } from '../src/db/client';
import { hands } from '../src/db/schema';
import app from '../src/index';

const session = await Bun.file(
  `${import.meta.dir}/../fixtures/ignition/session-2026-11-15.txt`,
).text();

beforeEach(async () => {
  await db.delete(hands);
});

const postImport = (body: string) =>
  app.request('/imports', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body,
  });

const listHandCount = async (): Promise<number> => {
  const body: unknown = await (await app.request('/hands')).json();
  if (!Array.isArray(body)) throw new Error('GET /hands did not return an array');
  return body.length;
};

it('imports every hand in the session file', async () => {
  const res = await postImport(session);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    total: 62,
    imported: 62,
    duplicates: 0,
    failed: [],
  });
  expect(await listHandCount()).toBe(62);
});

it('counts every hand as a duplicate when the file is imported again', async () => {
  await postImport(session);
  const res = await postImport(session);

  expect(await res.json()).toEqual({
    total: 62,
    imported: 0,
    duplicates: 62,
    failed: [],
  });
  expect(await listHandCount()).toBe(62);
});

it('imports the other hands when one hand is broken', async () => {
  const broken = session.replace(
    'UTG : Folds\nUTG+1 : Folds\nSmall Blind : Folds\nBig Blind [ME] : Does not show [5h 2h]',
    'UTG : Straddles $0.20\nUTG+1 : Folds\nSmall Blind : Folds\nBig Blind [ME] : Does not show [5h 2h]',
  );
  expect(broken).not.toBe(session);

  const res = await postImport(broken);

  expect(await res.json()).toEqual({
    total: 62,
    imported: 61,
    duplicates: 0,
    failed: [
      {
        handId: '4931553318',
        error: 'Hand #4931553318: Unrecognized line: "UTG : Straddles $0.20"',
      },
    ],
  });
  expect(await listHandCount()).toBe(61);
});

it('returns an empty result for a file with no hands', async () => {
  const res = await postImport('nothing to see here');

  expect(await res.json()).toEqual({
    total: 0,
    imported: 0,
    duplicates: 0,
    failed: [],
  });
});

it('rejects a file over 5 MB with 413', async () => {
  const res = await postImport('x'.repeat(5 * 1024 * 1024 + 1));

  expect(res.status).toBe(413);
  expect(await listHandCount()).toBe(0);
});
