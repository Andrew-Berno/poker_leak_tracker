import {
  pgEnum,
  pgTable,
  text,
  integer,
  serial,
  unique,
  timestamp,
  boolean,
} from 'drizzle-orm/pg-core';
import { ACTION_TYPES, POSITIONS, STREETS } from '../schemas/hand.schema';

export const positionEnum = pgEnum('position', POSITIONS);
export const streetEnum = pgEnum('street', STREETS);
export const actionTypeEnum = pgEnum('action_type', ACTION_TYPES);

export const hands = pgTable('hands', {
  handId: text('hand_id').primaryKey(),
  bigBlindCents: integer('big_blind_cents').notNull(),
  heroPosition: positionEnum('hero_position').notNull(),
  heroCards: text('hero_cards').array().notNull(),
  board: text('board').array().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const handActions = pgTable(
  'hand_actions',
  {
    id: serial('id').primaryKey(),
    handId: text('hand_id')
      .notNull()
      .references(() => hands.handId, { onDelete: 'cascade' }),
    sequence: integer('sequence').notNull(),
    street: streetEnum('street').notNull(),
    position: positionEnum('position').notNull(),
    type: actionTypeEnum('type').notNull(),
    amountCents: integer('amount_cents'),
    isAllIn: boolean('is_all_in').notNull().default(false),
  },
  (table) => [unique('hand_sequence_unique').on(table.handId, table.sequence)],
);
