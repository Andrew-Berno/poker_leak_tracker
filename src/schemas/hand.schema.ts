import * as z from "zod";

export const StreetSchema = z.enum([
  "preflop",
  "flop",
  "turn",
  "river",
]);

export type Street = z.infer<typeof StreetSchema>;

export const PositionSchema = z.enum([
  "underTheGun",
  "hijack",
  "cutoff",
  "button",
  "smallBlind",
  "bigBlind",
]);

export type Position = z.infer<typeof PositionSchema>;

export const ActionTypeSchema = z.enum([
  "fold",
  "check",
  "call",
  "bet",
  "raise",
]);

export type ActionType = z.infer<typeof ActionTypeSchema>;

const ActionBaseSchema = z.object({
  street: StreetSchema,
  position: PositionSchema,
}).strict();

export const ActionSchema = z.discriminatedUnion("type", [
  ActionBaseSchema.extend({
    type: ActionTypeSchema.extract(["fold", "check"]),
  }),
  ActionBaseSchema.extend({
    type: ActionTypeSchema.extract(["call", "bet", "raise"]),
    amountCents: z.number().int().positive(),
  }),
]);

export type Action = z.infer<typeof ActionSchema>;

export const CardSchema = z.string().regex(/^[AKQJT2-9][shdc]$/);

export const HandSchema = z.object({
  handId: z.string().min(1),
  bigBlindCents: z.number().int().positive(),
  heroPosition: PositionSchema,
  heroCards: z.tuple([CardSchema, CardSchema]),
  board: z.array(CardSchema).refine(
    (cards) => [0, 3, 4, 5].includes(cards.length),
    "Board must have 0, 3, 4, or 5 cards",
  ),
  actions: z.array(ActionSchema),
});

export type Hand = z.infer<typeof HandSchema>;