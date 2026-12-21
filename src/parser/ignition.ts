import {
  HandSchema,
  type Action,
  type Hand,
  type Position,
  type Street,
} from '../schemas/hand.schema';

const HAND_HEADER = 'Ignition Hand #';

export const splitHands = (raw: string): string[] =>
  raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/^(?=Ignition Hand #)/m)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.startsWith(HAND_HEADER));

const MONEY = /^\$(\d+)(?:\.(\d{1,2}))?$/;

export const parseMoney = (text: string): number => {
  const match = MONEY.exec(text.trim());
  if (!match) {
    throw new Error(`Invalid money amount: "${text}"`);
  }

  const [, dollars = '', cents = ''] = match;
  return Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
};

// Parse hand

const HAND_ID = /^Ignition Hand #(\d+) /;
const SEAT = /^Seat \d+: (.+?)( \[ME\])? \((\$[\d.]+) in chips\)$/;
const PLAYER_LINE = /^(.+?)(?: \[ME\])? : (.+)$/;
const BIG_BLIND = /^.+ : Big blind (\$\S+)$/m;
const HERO_CARDS = /^.+ \[ME\] : Card dealt to a spot \[(\S+) (\S+)\]$/m;
const BOARD = /^Board \[([^\]]*)\]$/m;

const HOLE_CARDS = '*** HOLE CARDS ***';
const SUMMARY = '*** SUMMARY ***';
const STREET_MARKERS: ReadonlyArray<readonly [string, Street]> = [
  ['*** FLOP ***', 'flop'],
  ['*** TURN ***', 'turn'],
  ['*** RIVER ***', 'river'],
];

// Lines with no player prefix: people joining, leaving, and topping up.
const TABLE_EVENT =
  /^(?:Seat (?:stand|sit down|re-join)|Table (?:enter|leave) user|Table deposit \$[\d.]+)$/;

// Player lines that are not betting decisions.
const IGNORED_PLAYER_EVENTS: readonly RegExp[] = [
  /^Card dealt to a spot \[/,
  /^Does not show \[/,
  /^Showdown \[/,
  /^Mucks \[/,
  /^Table deposit \$/,
  /^Table leave user$/,
  /^Seat (?:sit out|re-join|stand)$/,
];

// Non-blind seats, named by counting back from the button. Counting from the
// button (not from UTG) keeps names right at short-handed tables.
const POSITIONS_FROM_BUTTON: readonly Position[] = [
  'button',
  'cutoff',
  'hijack',
  'underTheGun',
];

// "addedCents" is what the player puts in with this action; "toCents" is their
// total for the street after a raise.
type Move =
  | { kind: 'ignore' }
  | { kind: 'fold' }
  | { kind: 'check' }
  | { kind: 'call' | 'bet'; addedCents: number }
  | { kind: 'raise'; addedCents: number; toCents: number; isAllIn: boolean }
  // "All-in $x" can be a bet, a call or a raise: that depends on the bets
  // already in, so the main loop decides.
  | { kind: 'allIn'; addedCents: number }
  // Chips coming back: a pot won, or the part of a bet nobody called.
  | { kind: 'won'; cents: number }
  | { kind: 'returned'; cents: number };

// Blinds and posted chips before the cards are dealt. They count toward what
// each player has in for preflop, so an all-in can be compared with the bet.
const POST = /^(?:Small Blind|Big blind|Posts chip) (\$\S+)$/;

const parseMove = (text: string): Move | undefined => {
  if (IGNORED_PLAYER_EVENTS.some((pattern) => pattern.test(text))) {
    return { kind: 'ignore' };
  }
  if (/^Folds(?: \(timeout\))?$/.test(text)) return { kind: 'fold' };
  if (/^Checks(?: \(timeout\))?$/.test(text)) return { kind: 'check' };

  const callOrBet = /^(Calls|Bets) (\$\S+)$/.exec(text);
  if (callOrBet) {
    const [, verb, amount = ''] = callOrBet;
    return {
      kind: verb === 'Calls' ? 'call' : 'bet',
      addedCents: parseMoney(amount),
    };
  }

  const raise = /^(Raises|All-in\(raise\)) (\$\S+) to (\$\S+)$/.exec(text);
  if (raise) {
    const [, verb, added = '', total = ''] = raise;
    return {
      kind: 'raise',
      addedCents: parseMoney(added),
      toCents: parseMoney(total),
      isAllIn: verb !== 'Raises',
    };
  }

  const allIn = /^All-in (\$\S+)$/.exec(text);
  if (allIn) {
    const [, amount = ''] = allIn;
    return { kind: 'allIn', addedCents: parseMoney(amount) };
  }

  // One line per pot won, so a player can have several with side pots.
  const won = /^Hand result(?:-Side pot)? (\$\S+)$/.exec(text);
  if (won) {
    const [, amount = ''] = won;
    return { kind: 'won', cents: parseMoney(amount) };
  }

  const returned = /^Return uncalled portion of bet (\$\S+)$/.exec(text);
  if (returned) {
    const [, amount = ''] = returned;
    return { kind: 'returned', cents: parseMoney(amount) };
  }

  return undefined;
};

// Position names rely on Ignition's seat labels being in preflop action order:
// UTG, UTG+1, UTG+2, ..., then Dealer. Seat numbers are not used. If Ignition
// ever labels seats differently, the positions computed here will be wrong.
const preflopOrder = (label: string): number => {
  if (label === 'Dealer') return Number.POSITIVE_INFINITY;
  const match = /^UTG(?:\+(\d))?$/.exec(label);
  if (!match) {
    throw new Error(`Unknown seat label: "${label}"`);
  }
  return Number(match[1] ?? 0);
};

const mapPositions = (labels: readonly string[]): Map<string, Position> => {
  const positions = new Map<string, Position>();
  const others: string[] = [];

  for (const label of labels) {
    if (label === 'Small Blind') positions.set(label, 'smallBlind');
    else if (label === 'Big Blind') positions.set(label, 'bigBlind');
    else others.push(label);
  }

  if (others.length > POSITIONS_FROM_BUTTON.length) {
    throw new Error(`Too many seats for 6-max: ${labels.join(', ')}`);
  }

  // Latest to act preflop first, so the first one gets "button". With a dead
  // button (no "Dealer" seat), the last seat before the blinds plays as button.
  others
    .sort((a, b) => preflopOrder(b) - preflopOrder(a))
    .forEach((label, i) => {
      const position = POSITIONS_FROM_BUTTON[i];
      if (position) positions.set(label, position);
    });

  return positions;
};

export const parseHand = (block: string): Hand => {
  const handId = HAND_ID.exec(block)?.[1];
  if (!handId) {
    throw new Error('Missing "Ignition Hand #" header');
  }
  const error = (message: string) => new Error(`Hand #${handId}: ${message}`);

  const lines = block.split('\n').map((line) => line.trim());

  const seats = lines.flatMap((line) => {
    const match = SEAT.exec(line);
    return match
      ? [
          {
            label: match[1] ?? '',
            isHero: match[2] !== undefined,
            stack: match[3] ?? '',
          },
        ]
      : [];
  });
  const labels = seats.map((seat) => seat.label);
  if (new Set(labels).size !== labels.length) {
    throw error(`Duplicate seat labels: ${labels.join(', ')}`);
  }
  const positions = mapPositions(labels);
  const positionOf = (label: string): Position => {
    const position = positions.get(label);
    if (!position) throw error(`No seat for "${label}"`);
    return position;
  };

  const heroes = seats.filter((seat) => seat.isHero);
  const [hero] = heroes;
  if (!hero || heroes.length !== 1) {
    throw error(`Expected exactly one [ME] seat, found ${heroes.length}`);
  }

  const bigBlind = BIG_BLIND.exec(block)?.[1];
  if (!bigBlind) throw error('Missing big blind post');

  const heroCards = HERO_CARDS.exec(block);
  if (!heroCards) throw error('Missing hero hole cards');

  const board = (BOARD.exec(block)?.[1] ?? '').split(/\s+/).filter(Boolean);

  const start = lines.indexOf(HOLE_CARDS);
  const end = lines.indexOf(SUMMARY);
  if (start === -1 || end === -1 || end < start) {
    throw error('Missing HOLE CARDS or SUMMARY section');
  }

  // Chips each player has in on the current street, and the bet to match.
  const committed = new Map<string, number>();
  for (const line of lines.slice(0, start)) {
    const player = PLAYER_LINE.exec(line);
    const post = POST.exec(player?.[2] ?? '');
    if (player && post) {
      const label = player[1] ?? '';
      committed.set(
        label,
        (committed.get(label) ?? 0) + parseMoney(post[1] ?? ''),
      );
    }
  }
  let currentBet = Math.max(0, ...committed.values());

  // The hero's money for the net result. Each street's chips are added when
  // the street ends, because a raise replaces (not adds to) what was in.
  let heroInvested = 0;
  let heroCollected = 0;
  const endStreet = () => {
    heroInvested += committed.get(hero.label) ?? 0;
    committed.clear();
    currentBet = 0;
  };

  const actions: Action[] = [];
  let street: Street = 'preflop';

  for (const line of lines.slice(start + 1, end)) {
    if (line === '') continue;

    const marker = STREET_MARKERS.find(([prefix]) => line.startsWith(prefix));
    if (marker) {
      street = marker[1];
      endStreet();
      continue;
    }

    if (TABLE_EVENT.test(line)) continue;

    const player = PLAYER_LINE.exec(line);
    const move = player ? parseMove(player[2] ?? '') : undefined;
    if (!player || !move) {
      throw error(`Unrecognized line: "${line}"`);
    }
    if (move.kind === 'ignore') continue;

    const label = player[1] ?? '';
    const position = positionOf(label);

    // Only the hero's money is tracked; other players' results are skipped.
    if (move.kind === 'won' || move.kind === 'returned') {
      if (label === hero.label) {
        if (move.kind === 'won') heroCollected += move.cents;
        else heroInvested -= move.cents;
      }
      continue;
    }

    if (move.kind === 'fold' || move.kind === 'check') {
      actions.push({ street, position, type: move.kind });
      continue;
    }

    const before = committed.get(label) ?? 0;
    const total = before + move.addedCents;

    // Stored amounts: a raise stores its "to" total; a call or bet stores the
    // chips added.
    switch (move.kind) {
      case 'call':
      case 'bet':
        actions.push({
          street,
          position,
          type: move.kind,
          amountCents: move.addedCents,
          isAllIn: false,
        });
        break;
      case 'raise':
        // Checks our chip tracking against Ignition's own "to" total.
        if (total !== move.toCents) {
          throw error(
            `Raise total ${move.toCents} does not match ${before} in + ${move.addedCents} added: "${line}"`,
          );
        }
        actions.push({
          street,
          position,
          type: 'raise',
          amountCents: move.toCents,
          isAllIn: move.isAllIn,
        });
        break;
      case 'allIn':
        // More than the bet to match makes it a bet (no bet yet) or a raise.
        // Otherwise it's a call, possibly for less than the full amount.
        if (total <= currentBet) {
          actions.push({
            street,
            position,
            type: 'call',
            amountCents: move.addedCents,
            isAllIn: true,
          });
        } else if (currentBet === 0) {
          actions.push({
            street,
            position,
            type: 'bet',
            amountCents: move.addedCents,
            isAllIn: true,
          });
        } else {
          actions.push({
            street,
            position,
            type: 'raise',
            amountCents: total,
            isAllIn: true,
          });
        }
        break;
    }

    committed.set(label, total);
    currentBet = Math.max(currentBet, total);
  }
  endStreet();

  return HandSchema.parse({
    handId,
    bigBlindCents: parseMoney(bigBlind),
    heroPosition: positionOf(hero.label),
    heroCards: [heroCards[1], heroCards[2]],
    board,
    heroStackCents: parseMoney(hero.stack),
    heroNetCents: heroCollected - heroInvested,
    actions,
  });
};
