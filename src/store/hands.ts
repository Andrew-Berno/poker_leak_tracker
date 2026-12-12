import type { Hand } from '../schemas/hand.schema';
import { db } from '../db/client';
import { handActions, hands } from '../db/schema';

type AddHandResult = { hand: Hand; created: boolean };

const memoryHands: Hand[] = [];

export const addHand = async (hand: Hand): Promise<AddHandResult> => {
  return db.transaction(async (tx) => {
    const inserted = await tx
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

    if (inserted.length === 0) {
      return { hand, created: false };
    }

    if (hand.actions.length > 0) {
      await tx.insert(handActions).values(
        hand.actions.map((action, i) => ({
          handId: hand.handId,
          sequence: i,
          street: action.street,
          position: action.position,
          type: action.type,
          amountCents: 'amountCents' in action ? action.amountCents : null,
        })),
      );
    }

    return { hand, created: true };
  });
};

export const listHands = (): Hand[] => [...memoryHands];
