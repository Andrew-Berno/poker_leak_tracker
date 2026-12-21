import * as z from 'zod';

export const STREETS = ['preflop', 'flop', 'turn', 'river'] as const;

export const StreetSchema = z.enum(STREETS);

export type Street = z.infer<typeof StreetSchema>;

export const POSITIONS = [
  'underTheGun',
  'hijack',
  'cutoff',
  'button',
  'smallBlind',
  'bigBlind',
] as const;

export const PositionSchema = z.enum(POSITIONS);

export type Position = z.infer<typeof PositionSchema>;

export const ACTION_TYPES = ['fold', 'check', 'call', 'bet', 'raise'] as const;

export const ActionTypeSchema = z.enum(ACTION_TYPES);

export type ActionType = z.infer<typeof ActionTypeSchema>;

const ActionBaseSchema = z
  .object({
    street: StreetSchema,
    position: PositionSchema,
  })
  .strict();

export const ActionSchema = z.discriminatedUnion('type', [
  ActionBaseSchema.extend({
    type: ActionTypeSchema.extract(['fold', 'check']),
  }),
  ActionBaseSchema.extend({
    type: ActionTypeSchema.extract(['call', 'bet', 'raise']),
    amountCents: z.number().int().positive(),
    isAllIn: z.boolean().default(false),
  }),
]);

export type Action = z.infer<typeof ActionSchema>;

export const CardSchema = z.string().regex(/^[AKQJT2-9][shdc]$/);

export const HandSchema = z
  .object({
    handId: z.string().min(1),
    bigBlindCents: z.number().int().positive(),
    heroPosition: PositionSchema,
    heroCards: z.tuple([CardSchema, CardSchema]),
    board: z
      .array(CardSchema)
      .refine(
        (cards) => [0, 3, 4, 5].includes(cards.length),
        'Board must have 0, 3, 4, or 5 cards',
      ),
    actions: z.array(ActionSchema),
    // The hero's chips when the hand starts, and what they won (+) or lost (-).
    heroStackCents: z.number().int().positive(),
    heroNetCents: z.number().int(),
  })
  .refine((hand) => hand.heroNetCents >= -hand.heroStackCents, {
    message: 'heroNetCents cannot be a bigger loss than heroStackCents',
    path: ['heroNetCents'],
  });

export type Hand = z.infer<typeof HandSchema>;
