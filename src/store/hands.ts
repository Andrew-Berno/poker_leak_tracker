import { asc } from 'drizzle-orm';
import {
  ActionSchema,
  HandSchema,
  type Action,
  type Hand,
} from '../schemas/hand.schema';
import { db } from '../db/client';
import { handActions, hands } from '../db/schema';

type AddHandResult = { hand: Hand; created: boolean };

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
        heroStackCents: hand.heroStackCents,
        heroNetCents: hand.heroNetCents,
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
          isAllIn: 'isAllIn' in action ? action.isAllIn : false,
        })),
      );
    }

    return { hand, created: true };
  });
};

export const listHands = async (): Promise<Hand[]> => {
  const [handRows, actionRows] = await Promise.all([
    db.select().from(hands),
    db
      .select()
      .from(handActions)
      .orderBy(asc(handActions.handId), asc(handActions.sequence)),
  ]);

  const actionsByHand = new Map<string, Action[]>();
  for (const row of actionRows) {
    const action = ActionSchema.parse({
      street: row.street,
      position: row.position,
      type: row.type,
      ...(row.amountCents !== null
        ? { amountCents: row.amountCents, isAllIn: row.isAllIn }
        : {}),
    });

    const list = actionsByHand.get(row.handId);
    if (list) {
      list.push(action);
    } else {
      actionsByHand.set(row.handId, [action]);
    }
  }

  return handRows.map((row) =>
    HandSchema.parse({
      handId: row.handId,
      bigBlindCents: row.bigBlindCents,
      heroPosition: row.heroPosition,
      heroCards: row.heroCards,
      board: row.board,
      heroStackCents: row.heroStackCents,
      heroNetCents: row.heroNetCents,
      actions: actionsByHand.get(row.handId) ?? [],
    }),
  );
};
