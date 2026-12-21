import { sql } from 'drizzle-orm';
import * as z from 'zod';
import { db } from '../db/client';
import { PositionSchema } from '../schemas/hand.schema';

// One row per position the hero played, plus the overall row from the empty
// grouping set. hero_position is NOT NULL in hands, so a null here can only
// mean the overall row.
const StatRowSchema = z.object({
  hero_position: PositionSchema.nullable(),
  hands: z.number().int().nonnegative(),
  vpip: z.number().nullable(),
  pfr: z.number().nullable(),
  bb_per_100: z.number().nullable(),
});

export type StatRow = z.infer<typeof StatRowSchema>;

// per_hand: one row per hand, with whether the hero voluntarily put money in
// (VPIP) or bet/raised (PFR) preflop. Blinds are not actions, so they don't
// count. The LEFT JOIN keeps hands where the hero had no preflop action (a
// walk); COALESCE turns their null bool_or into false.
export const getStatRows = async (): Promise<StatRow[]> => {
  const rows = await db.execute(sql`
    WITH per_hand AS (
      SELECT h.hand_id, h.hero_position,
             h.hero_net_cents::numeric / h.big_blind_cents AS net_bb,
             COALESCE(bool_or(a.type IN ('call','bet','raise')), false) AS vpip,
             COALESCE(bool_or(a.type IN ('bet','raise')), false) AS pfr
      FROM hands h
      LEFT JOIN hand_actions a
        ON a.hand_id = h.hand_id AND a.street = 'preflop' AND a.position = h.hero_position
      GROUP BY h.hand_id
    )
    SELECT hero_position, count(*)::int AS hands,
           round(100.0 * avg(vpip::int), 1)::float8 AS vpip,
           round(100.0 * avg(pfr::int), 1)::float8 AS pfr,
           round(100.0 * avg(net_bb), 2)::float8 AS bb_per_100
    FROM per_hand
    GROUP BY GROUPING SETS ((hero_position), ())
  `);

  return z.array(StatRowSchema).parse(rows);
};
