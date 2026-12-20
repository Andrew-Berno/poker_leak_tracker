import { it, expect, beforeAll } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/client';
import { handActions, hands } from '../src/db/schema';
import app from '../src/index';
import { parseHand, splitHands } from '../src/parser/ignition';
import { HandSchema, type Hand } from '../src/schemas/hand.schema';
import hand from '../fixtures/hand.json';

const session = await Bun.file(
  `${import.meta.dir}/../fixtures/ignition/session-2026-11-15.txt`,
).text();

beforeAll(async () => {
  await db.delete(hands);
});

const postHand = (body: unknown) =>
  app.request('/hands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

it('creates a new hand', async () => {
  const res = await postHand(hand);
  expect(res.status).toBe(201);
});

it('returns 200 for a duplicate hand', async () => {
  const res = await postHand(hand);
  expect(res.status).toBe(200);
});

it('rejects an invalid body with 400', async () => {
  const res = await postHand({ ...hand, heroCards: ['As', 'zz'] });
  expect(res.status).toBe(400);
});

it('lists stored hands without duplicates', async () => {
  const res = await app.request('/hands');
  const body: unknown = await res.json();
  expect(body).toBeArrayOfSize(1);
});

const listHands = async (): Promise<Hand[]> => {
  const res = await app.request('/hands');
  expect(res.status).toBe(200);
  return HandSchema.array().parse(await res.json());
};

const findHand = async (handId: string): Promise<Hand | undefined> =>
  (await listHands()).find((stored) => stored.handId === handId);

const countActionRows = async (handId: string): Promise<number> =>
  (await db.select().from(handActions).where(eq(handActions.handId, handId)))
    .length;

const ignitionHand = (handId: string): Hand => {
  const block = splitHands(session).find((chunk) =>
    chunk.startsWith(`Ignition Hand #${handId} `),
  );
  if (!block) throw new Error(`Hand #${handId} is not in the fixture`);
  return parseHand(block);
};

it('returns the stored hand with its actions in order', async () => {
  expect(await findHand(hand.handId)).toEqual({
    ...hand,
    heroCards: ['As', 'Kd'],
    heroStackCents: 1000,
    heroNetCents: -25,
    actions: [
      { street: 'preflop', position: 'cutoff', type: 'raise', amountCents: 25, isAllIn: false },
      { street: 'preflop', position: 'button', type: 'call', amountCents: 25, isAllIn: false },
      { street: 'flop', position: 'cutoff', type: 'check' },
    ],
  });
});

it('rejects a net loss bigger than the stack with 400', async () => {
  const res = await postHand({
    ...hand,
    handId: 'lost-too-much',
    heroNetCents: -(hand.heroStackCents + 1),
  });
  expect(res.status).toBe(400);
  expect(await findHand('lost-too-much')).toBeUndefined();
});

it('rejects a hand without the hero stack and net with 400', async () => {
  const { heroStackCents, heroNetCents, ...withoutResult } = hand;
  const res = await postHand({ ...withoutResult, handId: 'no-result' });
  expect(res.status).toBe(400);
});

it('does not store the actions twice for a duplicate hand', async () => {
  expect(await countActionRows(hand.handId)).toBe(hand.actions.length);
});

it('stores and returns isAllIn', async () => {
  const allIn = {
    ...hand,
    handId: 'all-in-hand',
    actions: [
      { street: 'preflop', position: 'cutoff', type: 'raise', amountCents: 1000, isAllIn: true },
      { street: 'preflop', position: 'button', type: 'call', amountCents: 1000, isAllIn: true },
    ],
  };
  expect((await postHand(allIn)).status).toBe(201);

  const stored = await findHand('all-in-hand');
  expect(stored?.actions).toEqual(allIn.actions);
});

it('stores a hand with no actions', async () => {
  expect((await postHand({ ...hand, handId: 'no-actions', actions: [] })).status).toBe(201);
  expect((await findHand('no-actions'))?.actions).toEqual([]);
});

it('rejects isAllIn on a check with 400', async () => {
  const res = await postHand({
    ...hand,
    handId: 'all-in-check',
    actions: [{ street: 'flop', position: 'cutoff', type: 'check', isAllIn: true }],
  });
  expect(res.status).toBe(400);
  expect(await findHand('all-in-check')).toBeUndefined();
});

it('stores a parsed Ignition hand and returns it unchanged', async () => {
  // Goes to the river and ends with an all-in bet.
  const parsed = ignitionHand('4931557647');

  expect((await postHand(parsed)).status).toBe(201);
  expect(await findHand(parsed.handId)).toEqual(parsed);
});
