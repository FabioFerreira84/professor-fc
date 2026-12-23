import type { Club, Division, Fixture } from './types';
import { createRng } from './rng';

/**
 * Gera tabela completa de turno e returno (round-robin / método do círculo) para uma divisão.
 */
export function generateDoubleRoundRobin(
  clubs: Club[],
  seed: number,
  division: Division = 1
): Fixture[] {
  if (clubs.length < 2 || clubs.length % 2 !== 0) {
    throw new Error('A divisão precisa de um número par de clubes (mínimo 2).');
  }

  const rng = createRng(seed + division * 997);
  const ids = clubs.map((c) => c.id);

  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  const n = ids.length;
  const half = n / 2;
  const firstHalfRounds = n - 1;
  const fixtures: Fixture[] = [];

  const rotating = ids.slice(1);
  const fixed = ids[0];

  for (let roundIdx = 0; roundIdx < firstHalfRounds; roundIdx++) {
    const roundNumber = roundIdx + 1;
    const roundTeams = [fixed, ...rotating];

    for (let i = 0; i < half; i++) {
      const t1 = roundTeams[i];
      const t2 = roundTeams[n - 1 - i];

      const swapHome = (roundIdx + i) % 2 === 1;
      const homeClubId = swapHome ? t2 : t1;
      const awayClubId = swapHome ? t1 : t2;

      fixtures.push({
        id: `d${division}-r${roundNumber}-m${i + 1}`,
        round: roundNumber,
        division,
        homeClubId,
        awayClubId,
        played: false,
      });
    }

    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const secondHalf: Fixture[] = fixtures.map((f, idx) => {
    const returnRound = f.round + firstHalfRounds;
    return {
      id: `d${division}-r${returnRound}-m${(idx % half) + 1}`,
      round: returnRound,
      division,
      homeClubId: f.awayClubId,
      awayClubId: f.homeClubId,
      played: false,
    };
  });

  return [...fixtures, ...secondHalf];
}

export function generateAllDivisionsSchedule(clubs: Club[], seed: number): Fixture[] {
  const div1 = clubs.filter((c) => c.division === 1);
  const div2 = clubs.filter((c) => c.division === 2);

  const fixtures1 = div1.length >= 2 ? generateDoubleRoundRobin(div1, seed, 1) : [];
  const fixtures2 = div2.length >= 2 ? generateDoubleRoundRobin(div2, seed + 503, 2) : [];

  return [...fixtures1, ...fixtures2];
}
