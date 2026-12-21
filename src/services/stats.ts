import { POSITIONS } from '../schemas/hand.schema';
import type { PositionStat, Stat, Stats } from '../schemas/stats.schema';
import { getStatRows, type StatRow } from '../store/stats';

const EMPTY_STAT: Stat = { hands: 0, vpip: null, pfr: null, bbPer100: null };

const toStat = (row: StatRow): Stat => ({
  hands: row.hands,
  vpip: row.vpip,
  pfr: row.pfr,
  bbPer100: row.bb_per_100,
});

export const getStats = async (): Promise<Stats> => {
  const rows = await getStatRows();

  // Postgres returns the overall row even with no hands (count 0, null
  // averages), but EMPTY_STAT covers it if that ever changes.
  const overallRow = rows.find((row) => row.hero_position === null);

  const byPosition = rows
    .flatMap((row): PositionStat[] =>
      row.hero_position === null
        ? []
        : [{ position: row.hero_position, ...toStat(row) }],
    )
    .sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position));

  return {
    overall: overallRow ? toStat(overallRow) : EMPTY_STAT,
    byPosition,
  };
};
