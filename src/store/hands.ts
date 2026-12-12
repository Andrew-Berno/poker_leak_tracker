import type { Hand } from '../schemas/hand.schema';
import { db } from '../db/client';
import { hands } from '../db/schema';

type AddHandResult = { hand: Hand; created: boolean };

const memoryHands: Hand[] = [];

export const addHand = async (hand: Hand): Promise<AddHandResult> => {
  const inserted = await db
    .insert(hands)
    .values({
      handId: hand.handId,
      bigBlindCents: hand.bigBlindCents,
      heroPosition: hand.heroPosition,
      heroCards: hand.heroCards,
      board: hand.board,
    })
    .onConflictDoNothing()
    .returning({ handId: hands.handId });

  return { hand, created: inserted.length === 1 };
};

export const listHands = (): Hand[] => [...memoryHands];
