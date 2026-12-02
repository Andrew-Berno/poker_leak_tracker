import type { Hand } from '../schemas/hand.schema';

type AddHandResult = { hand: Hand; created: boolean };

const hands: Hand[] = [];

export const addHand = (hand: Hand): AddHandResult => {
  const existingHand = hands.find(
    (storedHand) => storedHand.handId === hand.handId,
  );

  if (existingHand) {
    return { hand: existingHand, created: false };
  }

  hands.push(hand);
  return { hand, created: true };
};

export const listHands = (): Hand[] => [...hands];
