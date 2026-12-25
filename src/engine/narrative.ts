import type { GameState, SeasonTransitionReport } from './types';
import { computeStandings } from './seasonEngine';

/**
 * Gera uma narrativa curta e compartilhável (2-3 frases em PT-BR)
 * baseada apenas em estatísticas reais da campanha.
 */
export function buildSeasonNarrative(
  game: GameState,
  report?: SeasonTransitionReport | null
): string {
  const season = report?.seasonCompleted ?? game.season;
  const careerEntry = [...(game.managerCareer ?? [])]
    .reverse()
    .find((entry) => entry.season === season);

  const userClub =
    game.clubs.find((c) => c.id === (careerEntry?.clubId ?? game.userClubId)) ??
    game.clubs.find((c) => c.id === game.userClubId);

  const clubName = careerEntry?.clubName ?? userClub?.name ?? 'Seu Clube';
  const division = careerEntry?.division ?? userClub?.division ?? 1;
  const divLabel = division === 1 ? 'Série A' : 'Série B';

  const hasPlayedFixtures = game.fixtures.some((f) => f.played && f.division === division);
  const standings = hasPlayedFixtures
    ? computeStandings(game.clubs, game.fixtures, division)
    : [];
  const row = userClub ? standings.find((r) => r.clubId === userClub.id) : undefined;
  const rank =
    careerEntry?.finalRank ?? (row ? standings.findIndex((r) => r.clubId === row.clubId) + 1 : 0);
  const points = careerEntry?.points ?? row?.points ?? 0;

  // Frase 1: campanha principal
  let firstSentence = `Na temporada ${season}, o ${clubName} encerrou a ${divLabel}`;
  if (rank > 0) {
    firstSentence += ` em ${rank}º lugar com ${points} pontos.`;
  } else {
    firstSentence += ` com ${points} pontos.`;
  }

  // Frase 2: ataque/defesa e artilheiro/títulos
  const highlights: string[] = [];

  if (standings.length >= 2 && row) {
    const bestAttack = [...standings].sort((a, b) => b.goalsFor - a.goalsFor)[0];
    const worstAttack = [...standings].sort((a, b) => a.goalsFor - b.goalsFor)[0];
    const bestDefense = [...standings].sort((a, b) => a.goalsAgainst - b.goalsAgainst)[0];
    const worstDefense = [...standings].sort((a, b) => b.goalsAgainst - a.goalsAgainst)[0];

    if (bestAttack.clubId === row.clubId) {
      highlights.push(`o melhor ataque da divisão (${row.goalsFor} gols)`);
    } else if (worstAttack.clubId === row.clubId) {
      highlights.push(`o pior ataque (${row.goalsFor} gols)`);
    }
    if (bestDefense.clubId === row.clubId) {
      highlights.push(`a melhor defesa (${row.goalsAgainst} gols sofridos)`);
    } else if (worstDefense.clubId === row.clubId) {
      highlights.push(`a defesa mais vazada (${row.goalsAgainst} gols sofridos)`);
    }
  }

  const topScorerFromRoster = userClub
    ? [...userClub.roster].sort((a, b) => b.goals - a.goals)[0]
    : undefined;
  if (topScorerFromRoster && topScorerFromRoster.goals > 0) {
    highlights.push(`${topScorerFromRoster.name} comandou o ataque (${topScorerFromRoster.goals} gols)`);
  } else if (report?.awards?.goldenBoot && report.awards.goldenBoot.clubId === userClub?.id) {
    highlights.push(
      `${report.awards.goldenBoot.playerName} levou a Chuteira de Ouro (${report.awards.goldenBoot.valueLabel})`
    );
  }

  const trophies: string[] = [];
  if (careerEntry?.wonLeague || (rank === 1 && game.seasonFinished)) trophies.push(divLabel);
  if (careerEntry?.wonCup || game.cup?.championClubId === userClub?.id) trophies.push('Copa Nacional');
  if (careerEntry?.wonContinental || game.continentalCup?.championClubId === userClub?.id) {
    trophies.push('Continental');
  }
  if (trophies.length > 0) {
    highlights.unshift(`título de ${trophies.join(' + ')}`);
  }

  const sentences = [firstSentence];
  if (highlights.length > 0) {
    const body = highlights.slice(0, 2).join(' e ');
    sentences.push(`Destaque para ${body}.`);
  }

  // Frase 3: resultado do cenário (se houver)
  const outcome = report?.scenarioOutcome;
  if (outcome) {
    sentences.push(
      outcome.succeeded
        ? `No cenário "${outcome.title}", objetivo batido: ${outcome.summary}`
        : `No cenário "${outcome.title}", não deu: ${outcome.summary}`
    );
  }

  return sentences.join(' ');
}
