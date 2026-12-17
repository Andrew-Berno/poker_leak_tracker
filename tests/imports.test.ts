import { it, expect, beforeAll, beforeEach, setDefaultTimeout } from 'bun:test';
import * as z from 'zod';
import { db } from '../src/db/client';
import { hands, importJobs } from '../src/db/schema';
import app from '../src/index';
import {
  ImportFailureSchema,
  ImportJobStatusSchema,
} from '../src/schemas/import.schema';

// pollJob can wait up to 5 s, which is also bun's default per-test limit.
setDefaultTimeout(15_000);

const session = await Bun.file(
  `${import.meta.dir}/../fixtures/ignition/session-2026-11-15.txt`,
).text();

beforeAll(async () => {
  await db.delete(importJobs);
});

beforeEach(async () => {
  await db.delete(hands);
});

// What GET /imports/:id returns, checked instead of trusting `any` JSON.
const JobResponseSchema = z.object({
  id: z.uuid(),
  status: ImportJobStatusSchema,
  total: z.number().nullable(),
  imported: z.number().nullable(),
  duplicates: z.number().nullable(),
  failures: z.array(ImportFailureSchema).nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});

type JobResponse = z.infer<typeof JobResponseSchema>;

const PostResponseSchema = z.object({ jobId: z.uuid() });

const postImport = (body: string) =>
  app.request('/imports', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body,
  });

const startImport = async (body: string): Promise<string> => {
  const res = await postImport(body);
  expect(res.status).toBe(202);
  return PostResponseSchema.parse(await res.json()).jobId;
};

const POLL_INTERVAL_MS = 50;
const POLL_TIMEOUT_MS = 5_000;

const pollJob = async (jobId: string): Promise<JobResponse> => {
  const deadline = Date.now() + POLL_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const res = await app.request(`/imports/${jobId}`);
    expect(res.status).toBe(200);
    const job = JobResponseSchema.parse(await res.json());
    if (job.status === 'done' || job.status === 'failed') return job;
    await Bun.sleep(POLL_INTERVAL_MS);
  }

  throw new Error(`Import job ${jobId} did not finish within ${POLL_TIMEOUT_MS} ms`);
};

const importAndWait = async (body: string): Promise<JobResponse> =>
  pollJob(await startImport(body));

const listHandCount = async (): Promise<number> => {
  const body: unknown = await (await app.request('/hands')).json();
  if (!Array.isArray(body)) throw new Error('GET /hands did not return an array');
  return body.length;
};

it('returns 202 with a job id', async () => {
  const res = await postImport(session);

  expect(res.status).toBe(202);
  const { jobId } = PostResponseSchema.parse(await res.json());

  // Let the job finish so it can't run into the next test's cleanup.
  await pollJob(jobId);
});

it('imports every hand in the session file', async () => {
  const job = await importAndWait(session);

  expect(job).toMatchObject({
    status: 'done',
    total: 62,
    imported: 62,
    duplicates: 0,
    failures: [],
    error: null,
  });
  expect(job.finishedAt).not.toBeNull();
  expect(await listHandCount()).toBe(62);
});

it('counts every hand as a duplicate when the file is imported again', async () => {
  await importAndWait(session);
  const job = await importAndWait(session);

  expect(job).toMatchObject({
    status: 'done',
    total: 62,
    imported: 0,
    duplicates: 62,
    failures: [],
  });
  expect(await listHandCount()).toBe(62);
});

it('imports the other hands when one hand is broken', async () => {
  const broken = session.replace(
    'UTG : Folds\nUTG+1 : Folds\nSmall Blind : Folds\nBig Blind [ME] : Does not show [5h 2h]',
    'UTG : Straddles $0.20\nUTG+1 : Folds\nSmall Blind : Folds\nBig Blind [ME] : Does not show [5h 2h]',
  );
  expect(broken).not.toBe(session);

  const job = await importAndWait(broken);

  expect(job).toMatchObject({
    status: 'done',
    total: 62,
    imported: 61,
    duplicates: 0,
    failures: [
      {
        handId: '4931553318',
        error: 'Hand #4931553318: Unrecognized line: "UTG : Straddles $0.20"',
      },
    ],
  });
  expect(await listHandCount()).toBe(61);
});

it('reports a hand with a misspelled action as the one failure', async () => {
  const broken = session.replace(
    'Big Blind [ME] : Folds\nUTG : Calls $0.84',
    'Big Blind [ME] : Flops\nUTG : Calls $0.84',
  );
  expect(broken).not.toBe(session);

  const job = await importAndWait(broken);

  expect(job).toMatchObject({
    status: 'done',
    total: 62,
    imported: 61,
    duplicates: 0,
    failures: [
      {
        handId: '4931553564',
        error: 'Hand #4931553564: Unrecognized line: "Big Blind [ME] : Flops"',
      },
    ],
  });
});

it('finishes with total 0 for an empty body', async () => {
  const job = await importAndWait('');

  expect(job).toMatchObject({
    status: 'done',
    total: 0,
    imported: 0,
    duplicates: 0,
    failures: [],
  });
});

it('finishes with total 0 for a file with no hands', async () => {
  const job = await importAndWait('nothing to see here');

  expect(job).toMatchObject({ status: 'done', total: 0, failures: [] });
});

it('rejects a file over 5 MB with 413 and creates no job', async () => {
  const before = (await db.select().from(importJobs)).length;

  const res = await postImport('x'.repeat(5 * 1024 * 1024 + 1));

  expect(res.status).toBe(413);
  expect((await db.select().from(importJobs)).length).toBe(before);
  expect(await listHandCount()).toBe(0);
});

it('returns 404 for a job that does not exist', async () => {
  const res = await app.request(`/imports/${crypto.randomUUID()}`);
  expect(res.status).toBe(404);
});

it('returns 400 for an id that is not a uuid', async () => {
  const res = await app.request('/imports/not-a-uuid');
  expect(res.status).toBe(400);
});
