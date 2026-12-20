import { describe, it, expect } from 'bun:test';
import { parseHand, parseMoney, splitHands } from '../src/parser/ignition';
import { HandSchema } from '../src/schemas/hand.schema';

const session = await Bun.file(
  `${import.meta.dir}/../fixtures/ignition/session-2026-11-15.txt`,
).text();

const sessionHand = (handId: string): string => {
  const block = splitHands(session).find((hand) =>
    hand.startsWith(`Ignition Hand #${handId} `),
  );
  if (!block) throw new Error(`Hand #${handId} is not in the fixture`);
  return block;
};

const HAND_A = [
  'Ignition Hand #1 TBL#9 HOLDEM No Limit - 2026-11-15 18:26:12',
  'Seat 1: UTG ($10 in chips)',
].join('\n');

const HAND_B = [
  'Ignition Hand #2 TBL#9 HOLDEM No Limit - 2026-11-15 18:26:23',
  'Seat 1: Dealer ($10 in chips)',
].join('\n');

describe('splitHands', () => {
  it('splits the session fixture into 62 hands', () => {
    expect(splitHands(session)).toHaveLength(62);
  });

  it('keeps each hand from its header to its last summary line', () => {
    const hands = splitHands(session);

    expect(hands[0]?.split('\n')[0]).toBe(
      'Ignition Hand #4931553318 TBL#38185564 HOLDEM No Limit - 2026-11-15 18:26:12',
    );
    expect(hands.at(-1)?.split('\n').at(-1)).toBe(
      'Seat+6: Dealer Folded before the FLOP',
    );
  });

  it('trims the blank lines between hands', () => {
    expect(splitHands(`${HAND_A}\n\n\n${HAND_B}\n\n`)).toEqual([
      HAND_A,
      HAND_B,
    ]);
  });

  it('does not depend on blank lines between hands', () => {
    expect(splitHands(`${HAND_A}\n${HAND_B}`)).toEqual([HAND_A, HAND_B]);
  });

  it('normalizes CRLF line endings', () => {
    const crlf = `${HAND_A}\n\n${HAND_B}`.replace(/\n/g, '\r\n');
    expect(splitHands(crlf)).toEqual([HAND_A, HAND_B]);
  });

  it('strips a leading byte-order mark', () => {
    expect(splitHands(`﻿${HAND_A}`)).toEqual([HAND_A]);
  });

  it('ignores text before the first hand', () => {
    expect(splitHands(`some junk\n\n${HAND_A}`)).toEqual([HAND_A]);
  });

  it('does not split on the header text mid-line', () => {
    const hand = `${HAND_A}\nChat: see Ignition Hand #1`;
    expect(splitHands(hand)).toEqual([hand]);
  });

  it('returns an empty array when there are no hands', () => {
    expect(splitHands('')).toEqual([]);
    expect(splitHands('no hands here')).toEqual([]);
  });
});

describe('parseMoney', () => {
  it.each([
    ['$0.22', 22],
    ['$0.05', 5],
    ['$1', 100],
    ['$10', 1000],
    ['$1.10', 110],
    ['$0.1', 10],
    ['$33.65', 3365],
    ['$0.29', 29],
    ['$1.05', 105],
    ['$0', 0],
  ])('parses %s as %d cents', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it('ignores surrounding whitespace', () => {
    expect(parseMoney('  $1.25 ')).toBe(125);
  });

  it.each([
    '',
    'abc',
    '$',
    '0.22',
    '$1.234',
    '$-1',
    '$1,000',
    '$1.',
    '$.50',
    'USD 1',
  ])('rejects %p', (text) => {
    expect(() => parseMoney(text)).toThrow('Invalid money amount');
  });
});

describe('parseHand', () => {
  it('parses every hand in the session fixture', () => {
    for (const block of splitHands(session)) {
      expect(() => parseHand(block)).not.toThrow();
    }
  });

  it('parses a hand that goes to the river', () => {
    expect(parseHand(sessionHand('4931557647'))).toEqual({
      handId: '4931557647',
      bigBlindCents: 10,
      heroPosition: 'button',
      heroCards: ['Kc', 'Ah'],
      board: ['2d', '5s', '4h', '6d', '7s'],
      actions: [
        { street: 'preflop', position: 'underTheGun', type: 'fold' },
        { street: 'preflop', position: 'hijack', type: 'fold' },
        { street: 'preflop', position: 'cutoff', type: 'raise', amountCents: 24, isAllIn: false },
        { street: 'preflop', position: 'button', type: 'raise', amountCents: 60, isAllIn: false },
        { street: 'preflop', position: 'smallBlind', type: 'fold' },
        { street: 'preflop', position: 'bigBlind', type: 'fold' },
        { street: 'preflop', position: 'cutoff', type: 'raise', amountCents: 190, isAllIn: false },
        { street: 'preflop', position: 'button', type: 'call', amountCents: 130, isAllIn: false },
        { street: 'flop', position: 'cutoff', type: 'bet', amountCents: 94, isAllIn: false },
        { street: 'flop', position: 'button', type: 'call', amountCents: 94, isAllIn: false },
        { street: 'turn', position: 'cutoff', type: 'check' },
        { street: 'turn', position: 'button', type: 'check' },
        { street: 'river', position: 'cutoff', type: 'bet', amountCents: 716, isAllIn: true },
        { street: 'river', position: 'button', type: 'fold' },
      ],
      // Raised to $0.60, called up to $1.90, called $0.94 on the flop, folded.
      heroStackCents: 1482,
      heroNetCents: -284,
    });
  });

  it('reads "All-in" as a bet when no one has bet yet', () => {
    const river = parseHand(sessionHand('4931557647')).actions.filter(
      (action) => action.street === 'river',
    );
    expect(river[0]).toMatchObject({ type: 'bet', isAllIn: true });
  });

  it('reads "All-in" as a call when facing a bet, and "All-in(raise)" as a raise', () => {
    const flop = parseHand(sessionHand('4931560728')).actions.filter(
      (action) => action.street === 'flop',
    );
    expect(flop).toEqual([
      { street: 'flop', position: 'smallBlind', type: 'bet', amountCents: 225, isAllIn: false },
      { street: 'flop', position: 'hijack', type: 'raise', amountCents: 1112, isAllIn: true },
      { street: 'flop', position: 'smallBlind', type: 'call', amountCents: 525, isAllIn: true },
    ]);
  });

  it('reads "All-in" for more than the bet as a raise to the new total', () => {
    const block = sessionHand('4931557647').replace(
      'Dealer [ME] : Calls $0.94',
      'Dealer [ME] : All-in $5',
    );
    const flop = parseHand(block).actions.filter((a) => a.street === 'flop');
    expect(flop[1]).toEqual({
      street: 'flop',
      position: 'button',
      type: 'raise',
      amountCents: 500,
      isAllIn: true,
    });
  });

  it('reads a preflop "All-in" over the big blind as a raise', () => {
    const block = sessionHand('4931553318').replace('UTG : Folds', 'UTG : All-in $2');
    expect(parseHand(block).actions[0]).toEqual({
      street: 'preflop',
      position: 'cutoff',
      type: 'raise',
      amountCents: 200,
      isAllIn: true,
    });
  });

  it('reads "All-in" for less than the bet as a call', () => {
    const block = sessionHand('4931553318').replace('UTG : Folds', 'UTG : All-in $0.05');
    expect(parseHand(block).actions[0]).toEqual({
      street: 'preflop',
      position: 'cutoff',
      type: 'call',
      amountCents: 5,
      isAllIn: true,
    });
  });

  it('counts posted chips toward the amount already in', () => {
    // UTG+2 posted $0.05, so going all-in for $0.05 more exactly matches the
    // $0.10 big blind (a call), and $0.06 more is a raise to $0.11.
    const call = sessionHand('4931560411').replace(
      'UTG+2 : Calls $0.05',
      'UTG+2 : All-in $0.05',
    );
    expect(parseHand(call).actions[2]).toMatchObject({ type: 'call', amountCents: 5 });

    const raise = sessionHand('4931560411').replace(
      'UTG+2 : Calls $0.05',
      'UTG+2 : All-in $0.06',
    );
    expect(parseHand(raise).actions[2]).toMatchObject({ type: 'raise', amountCents: 11 });
  });

  it('throws when a raise total does not add up', () => {
    const block = sessionHand('4931557647').replace(
      'UTG+2 : Raises $0.24 to $0.24',
      'UTG+2 : Raises $0.24 to $0.30',
    );
    expect(() => parseHand(block)).toThrow('Raise total 30 does not match');
  });

  it('gives an empty board for a hand that ends preflop', () => {
    expect(parseHand(sessionHand('4931553318')).board).toEqual([]);
  });

  it('names positions by counting back from the button at a 5-handed table', () => {
    // Seats: Dealer, Small Blind, Big Blind, UTG, UTG+1 [ME].
    expect(parseHand(sessionHand('4931555646')).heroPosition).toBe('cutoff');
  });

  it('treats the last seat before the blinds as the button when there is no dealer', () => {
    // "Set dealer [%SeatNo%]": seats UTG, UTG+1, Small Blind, Big Blind [ME].
    const { actions } = parseHand(sessionHand('4931553318'));
    expect(actions.map((action) => action.position)).toEqual([
      'cutoff',
      'button',
      'smallBlind',
    ]);
  });

  it('counts timeout folds as folds', () => {
    const river = parseHand(sessionHand('4931557647')).actions.at(-1);
    expect(river).toEqual({ street: 'river', position: 'button', type: 'fold' });
  });

  it('throws on a line it does not recognize, naming the hand', () => {
    const block = sessionHand('4931553318').replace(
      'UTG : Folds',
      'UTG : Straddles $0.20',
    );
    expect(() => parseHand(block)).toThrow(
      'Hand #4931553318: Unrecognized line: "UTG : Straddles $0.20"',
    );
  });

  it('throws when there is no [ME] seat', () => {
    const block = sessionHand('4931553318').replaceAll(' [ME]', '');
    expect(() => parseHand(block)).toThrow('Expected exactly one [ME] seat');
  });

  it('throws on a block without a hand header', () => {
    expect(() => parseHand('not a hand')).toThrow('Missing "Ignition Hand #" header');
  });
});

// Hero on the button raises, bets the flop, and the bet is not called.
const UNCALLED_BET_HAND = [
  'Ignition Hand #1 TBL#9 HOLDEM No Limit - 2026-11-15 18:26:12',
  'Seat 1: Dealer [ME] ($10 in chips)',
  'Seat 2: Small Blind ($10 in chips)',
  'Seat 3: Big Blind ($10 in chips)',
  'Small Blind : Small Blind $0.05',
  'Big Blind : Big blind $0.10',
  '*** HOLE CARDS ***',
  'Dealer [ME] : Card dealt to a spot [As Kd]',
  'Small Blind : Card dealt to a spot [7s 2d]',
  'Big Blind : Card dealt to a spot [8c 3h]',
  'Dealer [ME] : Raises $0.30 to $0.30',
  'Small Blind : Folds',
  'Big Blind : Calls $0.20',
  '*** FLOP *** [Qh Jc 2s]',
  'Big Blind : Checks',
  'Dealer [ME] : Bets $0.40',
  'Big Blind : Folds',
  'Dealer [ME] : Return uncalled portion of bet $0.40',
  'Dealer [ME] : Does not show [As Kd] (High Card)',
  'Dealer [ME] : Hand result $0.65',
  '*** SUMMARY ***',
  'Total Pot($0.65)',
  'Board [Qh Jc 2s]',
].join('\n');

describe('hero stack and net result', () => {
  const parsed = splitHands(session).map(parseHand);

  it('carries each stack plus net into the next hand\'s stack', () => {
    for (const [i, hand] of parsed.slice(0, -1).entries()) {
      const next = parsed[i + 1];
      expect({
        handId: hand.handId,
        nextStack: hand.heroStackCents + hand.heroNetCents,
      }).toEqual({ handId: hand.handId, nextStack: next?.heroStackCents ?? NaN });
    }
  });

  it('nets -117 cents over the session', () => {
    const total = parsed.reduce((sum, hand) => sum + hand.heroNetCents, 0);
    expect(total).toBe(-117);
  });

  it('nets the small blind when the hero wins the blinds as big blind', () => {
    const hand = parseHand(sessionHand('4931553318'));
    expect(hand.heroStackCents).toBe(1000);
    expect(hand.heroNetCents).toBe(5);
  });

  it('subtracts an uncalled bet that is returned to the hero', () => {
    // In: $0.30 preflop + $0.40 flop - $0.40 returned = $0.30. Won $0.65.
    expect(parseHand(UNCALLED_BET_HAND)).toMatchObject({
      heroPosition: 'button',
      heroStackCents: 1000,
      heroNetCents: 35,
    });
  });

  it('adds up every pot the hero wins', () => {
    const block = UNCALLED_BET_HAND.replace(
      'Dealer [ME] : Hand result $0.65',
      'Dealer [ME] : Hand result $0.50\nDealer [ME] : Hand result-Side pot $0.15',
    );
    expect(parseHand(block).heroNetCents).toBe(35);
  });

  it('ignores other players\' results and returned bets', () => {
    // UTG gets $0.12 back and wins $0.25; the hero only posted the small blind.
    const hand = parseHand(sessionHand('4931553345'));
    expect(hand.heroNetCents).toBe(-5);
  });

  it('still throws on an unknown hero line', () => {
    const block = UNCALLED_BET_HAND.replace(
      'Dealer [ME] : Hand result $0.65',
      'Dealer [ME] : Hand winnings $0.65',
    );
    expect(() => parseHand(block)).toThrow('Unrecognized line');
  });
});

describe('HandSchema net result', () => {
  const hand = parseHand(UNCALLED_BET_HAND);

  it('accepts losing the whole stack', () => {
    expect(HandSchema.safeParse({ ...hand, heroNetCents: -1000 }).success).toBe(true);
  });

  it('rejects a loss bigger than the stack', () => {
    const result = HandSchema.safeParse({ ...hand, heroNetCents: -1001 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['heroNetCents']);
  });

  it('rejects a stack that is not positive', () => {
    expect(HandSchema.safeParse({ ...hand, heroStackCents: 0 }).success).toBe(false);
  });
});
