import type { Club, ClubFacilities, GameState, SponsorDeal, TicketPricing } from './types';

export type FacilityKey = keyof ClubFacilities;

export const FACILITY_META: Record<
  FacilityKey,
  { name: string; role: string; effectPerLevel: string }
> = {
  academy: {
    name: 'Categorias de Base (Sub-19)',
    role: 'Formação de Promessas',
    effectPerLevel: 'Eleva força inicial dos garotos e destrava joias (Pot. 88+) no Nv 4–5.',
  },
  medical: {
    name: 'Departamento Médico',
    role: 'Fisioterapia & Prevenção',
    effectPerLevel: 'Reduz risco de lesões em campo e encurta rodadas fora no DM.',
  },
  scouting: {
    name: 'Rede de Olheiros (Scout)',
    role: 'Análise de Mercado & IV',
    effectPerLevel: 'Afina a precisão de Potencial e IV da Base; Nv 3 revela Ferro/Vidro + Base Rival; Nv 4–5 dá -5%/-10% nas compras.',
  },
  coaching: {
    name: 'Comissão Técnica',
    role: 'Preparação & Evolução',
    effectPerLevel: 'Acelera evolução de jovens (17–23) e melhora recuperação física entre rodadas.',
  },
  stadium: {
    name: 'Estádio & Arquibancada',
    role: 'Bilheteria & Caldeirão',
    effectPerLevel: 'Amplia capacidade (15k → 68k), multiplica bilheteria e reforça o mando de campo.',
  },
};

export const STADIUM_CAPACITY: Record<number, number> = {
  1: 15_000,
  2: 25_000,
  3: 38_000,
  4: 52_000,
  5: 68_000,
};

export function getFacilityLevelSummary(key: FacilityKey, level: number): string {
  const lv = Math.max(1, Math.min(5, level));
  switch (key) {
    case 'stadium': {
      const cap = ((STADIUM_CAPACITY[lv] ?? 15_000) / 1_000).toFixed(0);
      const ticketBonus = (lv - 1) * 22;
      const homeBonus = ((lv - 1) * 0.45).toFixed(2).replace(/\.00$/, '');
      const cauldron = lv >= 4 ? ' · Caldeirão ativo' : '';
      return `${cap}k lug. · +${ticketBonus}% bilheteria · +${homeBonus} mando${cauldron}`;
    }
    case 'academy': {
      const notes: Record<number, string> = {
        1: 'Peneira básica (3 jovens/ano)',
        2: 'Jovens +2 FOR inicial na virada',
        3: 'Jovens +4 FOR · maior teto de potencial',
        4: 'Destrava joias Pot. 88+ na base',
        5: 'Fábrica de craques (máx. FOR e Pot. 90+)',
      };
      return notes[lv];
    }
    case 'medical': {
      const injuryRed = (lv - 1) * 14;
      const recovery = lv >= 4 ? 'recuperação acelerada (+2x)' : lv >= 2 ? 'recuperação mais rápida' : 'padrão';
      return `-${injuryRed}% risco de lesão · DM ${recovery}`;
    }
    case 'scouting': {
      const notes: Record<number, string> = {
        1: 'Relatório básico (faixa ampla de Potencial ±8)',
        2: 'Faixa ±6 de Potencial · revela potencial no Mercado',
        3: 'Faixa ±4 · curva de evolução + Ferro/Vidro + Base Rival',
        4: 'Faixa ±2 + revela IV exato na Base + 5% desconto',
        5: 'Precisão máxima (Potencial e IV exatos) + 10% desconto',
      };
      return notes[lv];
    }
    case 'coaching': {
      const stamBonus = (lv - 1) * 3;
      const highTier = lv >= 4 ? ' · -25% desgaste Pressão Alta/2ºT' : '';
      return `+${stamBonus}% recuperação/rodada · evolução jovem Nv ${lv}${highTier}`;
    }
  }
}

export function getFacilityUpgradeCost(currentLevel: number): number | null {
  const costs: Record<number, number> = {
    1: 1_200_000,
    2: 2_500_000,
    3: 4_500_000,
    4: 7_500_000,
  };
  return costs[currentLevel] ?? null;
}

export function upgradeClubFacility(state: GameState, key: FacilityKey): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const currentFacilities: ClubFacilities = userClub.facilities ?? {
    academy: 1,
    medical: 1,
    scouting: 1,
    coaching: 1,
    stadium: 1,
  };
  const currentLevel = currentFacilities[key] ?? 1;
  const cost = getFacilityUpgradeCost(currentLevel);

  if (cost === null || currentLevel >= 5) {
    throw new Error('Este departamento já atingiu o nível máximo (Nv 5).');
  }
  if (userClub.budget < cost) {
    throw new Error('Caixa insuficiente para este investimento.');
  }

  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            budget: c.budget - cost,
            facilities: {
              ...currentFacilities,
              [key]: currentLevel + 1,
            },
          }
        : c
    ),
  };
}

export function promoteYouthPlayer(state: GameState, youthPlayerId: string): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const academy = userClub.youthAcademy ?? [];
  const prospect = academy.find((p) => p.id === youthPlayerId);
  if (!prospect) {
    throw new Error('Jovem não encontrado na base.');
  }
  if (userClub.roster.length >= 24) {
    throw new Error('Elenco profissional lotado (máx. 24 jogadores). Venda alguém antes.');
  }

  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            roster: [...c.roster, prospect],
            youthAcademy: academy.filter((p) => p.id !== youthPlayerId),
          }
        : c
    ),
  };
}

export function getSponsorOffersForClub(club: Club): SponsorDeal[] {
  const divMult = club.division === 2 ? 0.5 : 1.0;
  const scale = Math.max(0.35, (club.reputation / 80) * divMult);
  const round10k = (v: number) => Math.max(20_000, Math.round(v / 10_000) * 10_000);

  return [
    {
      id: `sp-seguro-${club.id}`,
      brandName: 'Banco Horizonte',
      type: 'SEGURO',
      fixedPerRound: round10k(150_000 * scale),
      winBonus: 0,
      u21GoalBonus: 0,
      description: 'Receita fixa garantida toda rodada, sem depender de resultados.',
    },
    {
      id: `sp-perf-${club.id}`,
      brandName: 'ArenaBet Esportes',
      type: 'PERFORMANCE',
      fixedPerRound: round10k(80_000 * scale),
      winBonus: round10k(160_000 * scale),
      u21GoalBonus: 0,
      description: 'Fixo menor, mas paga bônus pesado por cada vitória.',
    },
    {
      id: `sp-jovem-${club.id}`,
      brandName: 'NovaPay Fintech',
      type: 'VITRINE_JOVEM',
      fixedPerRound: round10k(110_000 * scale),
      winBonus: round10k(40_000 * scale),
      u21GoalBonus: round10k(90_000 * scale),
      description: 'Valoriza a base: bônus gordo a cada gol marcado por jogador Sub-21.',
    },
  ];
}

export function selectSponsorDeal(state: GameState, sponsorId: string): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const offer = getSponsorOffersForClub(userClub).find((s) => s.id === sponsorId);
  if (!offer) throw new Error('Proposta de patrocínio inválida.');

  return {
    ...state,
    clubs: state.clubs.map((c) => (c.id === userClub.id ? { ...c, sponsor: offer } : c)),
  };
}

export function setClubTicketPricing(state: GameState, pricing: TicketPricing): GameState {
  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === state.userClubId ? { ...c, ticketPricing: pricing } : c
    ),
  };
}

/**
 * Renova o contrato de um jogador no último ano (+3 anos, +12% salário)
 * evitando que ele saia de graça na virada da temporada.
 */
export function renewPlayerContract(state: GameState, playerId: string): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const player = userClub.roster.find((p) => p.id === playerId);
  if (!player) throw new Error('Jogador não encontrado no elenco.');
  if ((player.contractYears ?? 2) > 1) {
    throw new Error('Este jogador ainda tem contrato longo.');
  }
  if (player.loanedFromClubId) {
    throw new Error('Não é possível renovar contrato de jogador emprestado.');
  }
  if (player.rating >= 78 && player.morale < 45) {
    throw new Error(
      `${player.name} está insatisfeito (moral ${player.morale}) e recusou renovar no momento.`
    );
  }

  const raiseMult = player.rating >= 84 ? 1.28 : 1.12;
  const newWage = Math.round((player.wage * raiseMult) / 1_000) * 1_000;
  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            roster: c.roster.map((p) =>
              p.id === playerId
                ? { ...p, contractYears: 3, wage: newWage, morale: Math.min(100, p.morale + 6) }
                : p
            ),
          }
        : c
    ),
  };
}

/** Alterna o status "Inegociável" de um jogador do usuário (silencia ofertas da IA) */
export function togglePlayerNotForSale(state: GameState, playerId: string): GameState {
  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === state.userClubId
        ? {
            ...c,
            roster: c.roster.map((p) =>
              p.id === playerId ? { ...p, notForSale: !p.notForSale } : p
            ),
          }
        : c
    ),
  };
}

/**
 * Define (ou remove) um mentor veterano (30+ anos) para um jovem (<=21 anos) da mesma posição.
 * Na virada de temporada, o jovem tem alta chance de herdar a Trait do mentor + bônus de evolução.
 */
export function assignPlayerMentor(
  state: GameState,
  menteeId: string,
  mentorId: string | null
): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const mentee = userClub.roster.find((p) => p.id === menteeId);
  if (!mentee) throw new Error('Jovem não encontrado no elenco.');
  if (mentee.age > 21) {
    throw new Error('Apenas jogadores Sub-21 podem receber mentoria.');
  }

  if (mentorId !== null) {
    const mentor = userClub.roster.find((p) => p.id === mentorId);
    if (!mentor) throw new Error('Mentor não encontrado no elenco.');
    if (mentor.age < 30) {
      throw new Error('O mentor precisa ter 30 anos ou mais.');
    }
    if (mentor.position !== mentee.position) {
      throw new Error('Mentor e jovem precisam atuar na mesma posição.');
    }
  }

  return {
    ...state,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            roster: c.roster.map((p) =>
              p.id === menteeId ? { ...p, mentorId: mentorId ?? undefined } : p
            ),
          }
        : c
    ),
  };
}
