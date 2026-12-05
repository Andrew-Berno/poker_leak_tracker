import { it, expect } from 'bun:test';
import app from '../src/index';
import hand from '../fixtures/hand.json';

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
