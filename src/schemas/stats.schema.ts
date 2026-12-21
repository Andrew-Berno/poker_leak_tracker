import * as z from 'zod';
import { PositionSchema } from './hand.schema';

// The rates are null when there are no hands to average over, not 0.
export const StatSchema = z.object({
  hands: z.number().int().nonnegative(),
  vpip: z.number().nullable(),
  pfr: z.number().nullable(),
  bbPer100: z.number().nullable(),
});

export type Stat = z.infer<typeof StatSchema>;

export const PositionStatSchema = StatSchema.extend({
  position: PositionSchema,
});

export type PositionStat = z.infer<typeof PositionStatSchema>;

export const StatsSchema = z.object({
  overall: StatSchema,
  byPosition: z.array(PositionStatSchema),
});

export type Stats = z.infer<typeof StatsSchema>;
