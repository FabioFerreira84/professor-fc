import type { Club, MatchEvent, Player, PlayStyle } from './types';

export const PLAY_STYLE_LABELS: Record<PlayStyle, string> = {
  EQUILIBRADO: 'Equilibrado',
  OFENSIVO: 'Ofensivo',
  CONTRA_ATAQUE: 'Contra-Ataque',
  RETRANCA: 'Retranca',
};

export const COUNTER_STYLE_BY_OPP: Partial<Record<PlayStyle, PlayStyle>> = {
  OFENSIVO: 'CONTRA_ATAQUE',
  CONTRA_ATAQUE: 'RETRANCA',
  RETRANCA: 'OFENSIVO',
};

function findBenchReplacement(
  userClub: Club,
  starter: Player,
  excludedIds: Set<string>
): Player | null {
  const starterSet = new Set(userClub.starterIds);
  const candidates = userClub.roster
    .filter(
      (p) =>
        p.position === starter.position &&
        !starterSet.has(p.id) &&
        !excludedIds.has(p.id) &&
        p.injuredRounds === 0 &&
        p.suspendedRounds === 0
    )
    .sort((a, b) => b.stamina * 0.5 + b.rating - (a.stamina * 0.5 + a.rating));
  return candidates[0] ?? null;
}

export function buildHalftimeTipsWithMatchup(
  params: {
    userClub: Club;
    oppClub: Club;
    userPoss: number;
    userGoals: number;
    oppGoals: number;
    events: MatchEvent[];
    sentOffIds: Set<string>;
  },
  getStyleMatchupBonus: (a: PlayStyle, b: PlayStyle) => { bonus: number; reason?: string }
): string[] {
  const { userClub, oppClub, userPoss, userGoals, oppGoals, events, sentOffIds } = params;
  const tips: string[] = [];
  const pressing = userClub.pressing ?? 'MEDIA';
  const focus = userClub.attackFocus ?? 'EQUILIBRADO';
  const starterSet = new Set(userClub.starterIds);
  const activeStarters = userClub.roster.filter(
    (p) => starterSet.has(p.id) && !sentOffIds.has(p.id)
  );
  const flaggedPlayerIds = new Set<string>(sentOffIds);

  const userInjuredFirstHalf = events.filter(
    (e) => e.type === 'INJURY' && e.clubId === userClub.id
  );
  for (const inj of userInjuredFirstHalf) {
    flaggedPlayerIds.add(inj.playerId);
    tips.push(
      `ALERTA DM: ${inj.playerName} se lesionou no 1º tempo — substitua agora ou jogará no sacrifício (-25% rendimento)!`
    );
  }

  let tacticalTipAdded = false;

  const oppMatchup = getStyleMatchupBonus(oppClub.playStyle, userClub.playStyle);
  if (oppMatchup.reason) {
    const counter = COUNTER_STYLE_BY_OPP[oppClub.playStyle];
    const counterHint =
      counter && counter !== userClub.playStyle
        ? ` Considere mudar para ${PLAY_STYLE_LABELS[counter]}.`
        : '';
    tips.push(
      `Alerta tático: ${oppClub.shortName} (${PLAY_STYLE_LABELS[oppClub.playStyle]}) está encaixando contra seu ${PLAY_STYLE_LABELS[userClub.playStyle]}.${counterHint}`
    );
    tacticalTipAdded = true;
  } else if (userGoals < oppGoals) {
    if (userClub.playStyle !== 'OFENSIVO') {
      tips.push(
        `Atrás no placar: mudar para Ofensivo aumenta seu volume para buscar a virada.`
      );
      tacticalTipAdded = true;
    } else if (pressing !== 'ALTA') {
      tips.push(
        `Atrás no placar: você já está Ofensivo — subir a Pressão para Alta ajuda a recuperar a bola lá na frente.`
      );
      tacticalTipAdded = true;
    }
  } else if (userGoals > oppGoals) {
    if (userClub.playStyle !== 'CONTRA_ATAQUE' && userClub.playStyle !== 'RETRANCA') {
      tips.push(
        `Vantagem no placar: segurar em Contra-Ataque ou Retranca protege o resultado.`
      );
      tacticalTipAdded = true;
    }
  }

  if (!tacticalTipAdded) {
    if (userPoss < 45) {
      const suggestions: string[] = [];
      if (pressing !== 'ALTA') suggestions.push('Pressão Alta');
      if (focus !== 'CENTRO') suggestions.push('Foco pelo Centro');
      if (suggestions.length > 0) {
        tips.push(
          `Você perdeu o meio-campo no 1º tempo (${userPoss}% posse). Tente ${suggestions.join(' ou ')}.`
        );
        tacticalTipAdded = true;
      }
    } else if (userPoss > 55 && userGoals <= oppGoals && userClub.playStyle !== 'OFENSIVO') {
      tips.push(
        `Você domina a posse (${userPoss}%), mas ainda não abriu vantagem. Mudar para Ofensivo pode acelerar o gol.`
      );
      tacticalTipAdded = true;
    }
  }

  const yellowCardIds = new Set(
    events
      .filter((e) => e.type === 'YELLOW' && e.clubId === userClub.id)
      .map((e) => e.playerId)
  );

  const cardedStarter = activeStarters.find(
    (p) =>
      p.position !== 'GOL' &&
      yellowCardIds.has(p.id) &&
      !flaggedPlayerIds.has(p.id) &&
      (pressing === 'ALTA' || userGoals >= oppGoals)
  );
  if (cardedStarter) {
    const sub = findBenchReplacement(userClub, cardedStarter, flaggedPlayerIds);
    if (sub) {
      flaggedPlayerIds.add(cardedStarter.id);
      const riskReason =
        pressing === 'ALTA'
          ? 'amarelado sob Pressão Alta (risco de expulsão)'
          : 'amarelado e vale evitar risco desnecessário';
      tips.push(
        `Substituição sugerida: ${cardedStarter.name} está ${riskReason}. Considere colocar ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego).`
      );
    }
  }

  if (!tacticalTipAdded || tips.length < 2) {
    const tiredCandidates = activeStarters
      .filter(
        (p) =>
          p.position !== 'GOL' &&
          !flaggedPlayerIds.has(p.id) &&
          p.stamina < 78
      )
      .sort((a, b) => a.stamina - b.stamina);

    for (const tired of tiredCandidates) {
      const sub = findBenchReplacement(userClub, tired, flaggedPlayerIds);
      if (sub && sub.stamina >= tired.stamina + 8) {
        flaggedPlayerIds.add(tired.id);
        tips.push(
          `Substituição sugerida: ${tired.name} (${tired.stamina}% fôlego) está caindo de ritmo — ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego) entra descansado.`
        );
        break;
      }
    }
  }

  if (!tacticalTipAdded && userGoals <= oppGoals && tips.length === 0) {
    const impactCandidates = activeStarters
      .filter(
        (p) =>
          (p.position === 'ATA' || p.position === 'MEI') &&
          !flaggedPlayerIds.has(p.id)
      )
      .sort((a, b) => a.stamina - b.stamina || a.rating - b.rating);

    for (const starter of impactCandidates) {
      const sub = findBenchReplacement(userClub, starter, flaggedPlayerIds);
      if (sub && sub.rating >= starter.rating - 4 && sub.stamina > starter.stamina) {
        tips.push(
          `Tática ajustada (${PLAY_STYLE_LABELS[userClub.playStyle]} · Pressão ${pressing}). Para mudar o jogo, vale renovar com ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego) no lugar de ${starter.name}.`
        );
        break;
      }
    }
  }

  if (tips.length === 0) {
    const posture = `${PLAY_STYLE_LABELS[userClub.playStyle]} · Pressão ${pressing}`;
    if (userGoals > oppGoals) {
      tips.push(`Plano funcionando (${posture}) e placar favorável. Mantenha o ritmo e gerencie o fôlego.`);
    } else if (userPoss > 55) {
      tips.push(`Leitura tática certa (${posture}) com domínio de posse (${userPoss}%). Mantenha a pressão.`);
    } else {
      tips.push(`Leitura tática certa no momento (${posture}). Sem ajuste urgente — observe o desgaste no 2º tempo.`);
    }
  }

  return tips;
}
