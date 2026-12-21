import {
  pgEnum,
  pgTable,
  text,
  integer,
  serial,
  unique,
  timestamp,
  boolean,
  uuid,
  jsonb,
} from 'drizzle-orm/pg-core';
import { ACTION_TYPES, POSITIONS, STREETS } from '../schemas/hand.schema';
import {
  IMPORT_JOB_STATUSES,
  type ImportFailure,
} from '../schemas/import.schema';

export const positionEnum = pgEnum('position', POSITIONS);
export const streetEnum = pgEnum('street', STREETS);
export const actionTypeEnum = pgEnum('action_type', ACTION_TYPES);
export const importJobStatusEnum = pgEnum(
  'import_job_status',
  IMPORT_JOB_STATUSES,
);

export const hands = pgTable('hands', {
  handId: text('hand_id').primaryKey(),
  bigBlindCents: integer('big_blind_cents').notNull(),
  heroPosition: positionEnum('hero_position').notNull(),
  heroCards: text('hero_cards').array().notNull(),
  board: text('board').array().notNull().default([]),
  heroStackCents: integer('hero_stack_cents').notNull(),
  heroNetCents: integer('hero_net_cents').notNull(),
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

// The counts and failures stay null until the job finishes.
export const importJobs = pgTable('import_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  status: importJobStatusEnum('status').notNull().default('queued'),
  total: integer('total'),
  imported: integer('imported'),
  duplicates: integer('duplicates'),
  failures: jsonb('failures').$type<ImportFailure[]>(),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
});
