import { parseHand, splitHands } from '../parser/ignition';
import type { Hand } from '../schemas/hand.schema';
import type { ImportResult } from '../schemas/import.schema';
import { addHand } from '../store/hands';
import { markDone, markFailed, markRunning } from '../store/importJobs';

// Read from the raw block so a failure can name its hand even when parseHand
// throws before it gets that far.
const handIdOf = (block: string): string | null =>
  /^Ignition Hand #(\d+)/.exec(block)?.[1] ?? null;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type ParseOutcome = { ok: true; hand: Hand } | { ok: false; error: string };

// parseHand is pure: it only reads the block, so anything it throws is a
// problem with that hand's text (an unknown line, a bad amount, a failed
// HandSchema check). That is the only error caught per hand.
const tryParseHand = (block: string): ParseOutcome => {
  try {
    return { ok: true, hand: parseHand(block) };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
};

export const importHands = async (raw: string): Promise<ImportResult> => {
  const blocks = splitHands(raw);
  const result: ImportResult = {
    total: blocks.length,
    imported: 0,
    duplicates: 0,
    failed: [],
  };

  for (const block of blocks) {
    const parsed = tryParseHand(block);
    if (!parsed.ok) {
      result.failed.push({ handId: handIdOf(block), error: parsed.error });
      continue;
    }

    // Not caught: a database error is not the hand's fault, so it stops the
    // import and runImportJob marks the job failed. Hands saved before it
    // stay saved.
    const { created } = await addHand(parsed.hand);
    if (created) result.imported += 1;
    else result.duplicates += 1;
  }

  return result;
};

// Runs in the background: the route starts it with `void` and nobody awaits
// it, so it must never throw. A rejected promise here would be unhandled.
export const runImportJob = async (
  jobId: string,
  text: string,
): Promise<void> => {
  try {
    await markRunning(jobId);
    const result = await importHands(text);
    await markDone(jobId, result);
  } catch (error) {
    try {
      await markFailed(jobId, messageOf(error));
    } catch (markError) {
      // The job row may now stay "running"; logging is all that is left.
      console.error(
        `Import job ${jobId} failed and could not be marked failed`,
        { error, markError },
      );
    }
  }
};
