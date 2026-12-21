import { it, expect, beforeEach } from 'bun:test';
import { db } from '../src/db/client';
import { hands } from '../src/db/schema';
import app from '../src/index';
import { parseHand, splitHands } from '../src/parser/ignition';
import { StatsSchema, type Stats } from '../src/schemas/stats.schema';
import { addHand } from '../src/store/hands';

const session = await Bun.file(
  `${import.meta.dir}/../fixtures/ignition/session-2026-11-15.txt`,
).text();

beforeEach(async () => {
  await db.delete(hands);
});

const getStats = async (): Promise<Stats> => {
  const res = await app.request('/stats');
  expect(res.status).toBe(200);
  return StatsSchema.parse(await res.json());
};

const importSession = async () => {
  for (const block of splitHands(session)) {
    await addHand(parseHand(block));
  }
};

it('returns the overall stats for the session', async () => {
  await importSession();
  expect((await getStats()).overall).toEqual({
    hands: 62,
    vpip: 37.1,
    pfr: 27.4,
    bbPer100: -18.87,
  });
});

it('returns stats by position in table order', async () => {
  await importSession();
  expect((await getStats()).byPosition).toEqual([
    { position: 'underTheGun', hands: 6, vpip: 16.7, pfr: 16.7, bbPer100: -46.67 },
    { position: 'hijack', hands: 7, vpip: 28.6, pfr: 28.6, bbPer100: -18.57 },
    { position: 'cutoff', hands: 12, vpip: 33.3, pfr: 25, bbPer100: -145.83 },
    { position: 'button', hands: 13, vpip: 61.5, pfr: 30.8, bbPer100: 34.62 },
    { position: 'smallBlind', hands: 12, vpip: 25, pfr: 25, bbPer100: 80.83 },
    { position: 'bigBlind', hands: 12, vpip: 41.7, pfr: 33.3, bbPer100: -35.83 },
  ]);
});

it('has position hand counts that add up to the overall count', async () => {
  await importSession();
  const { overall, byPosition } = await getStats();
  const sum = byPosition.reduce((total, stat) => total + stat.hands, 0);
  expect(sum).toBe(overall.hands);
});

it('counts a walk as a hand but not as VPIP', async () => {
  // Everyone folds to the hero in the big blind; the hero never acts.
  await addHand({
    handId: 'walk',
    bigBlindCents: 10,
    heroPosition: 'bigBlind',
    heroCards: ['7c', '2d'],
    board: [],
    actions: [
      { street: 'preflop', position: 'button', type: 'fold' },
      { street: 'preflop', position: 'smallBlind', type: 'fold' },
    ],
    heroStackCents: 1000,
    heroNetCents: 5,
  });

  expect(await getStats()).toEqual({
    overall: { hands: 1, vpip: 0, pfr: 0, bbPer100: 50 },
    byPosition: [
      { position: 'bigBlind', hands: 1, vpip: 0, pfr: 0, bbPer100: 50 },
    ],
  });
});

it('returns zero hands and null rates for an empty database', async () => {
  expect(await getStats()).toEqual({
    overall: { hands: 0, vpip: null, pfr: null, bbPer100: null },
    byPosition: [],
  });
});
