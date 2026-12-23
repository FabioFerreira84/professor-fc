import type { Club, GameState, Player, Position } from './types';
import { getMarketListings, type OpportunityTag } from './transferMarket';
import { getScoutedPotentialInfo } from '../data/defaultPack';

export interface StaffBriefingItem {
  id: string;
  role: 'AUXILIAR' | 'OLHEIRO' | 'BASE' | 'ANALISE';
  tone: 'warn' | 'good' | 'info';
  text: string;
  inspectTarget?: {
    player: Player;
    clubName: string;
    isOwnClub: boolean;
    opportunityTag?: OpportunityTag;
    discountPct?: number;
  };
  goToTab?: 'club' | 'market';
}

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

function findWeakestPosition(club: Club): { pos: Position; avgRating: number } {
  const starterSet = new Set(club.starterIds);
  const starters = club.roster.filter((p) => starterSet.has(p.id));
  const positions: Position[] = ['GOL', 'DEF', 'MEI', 'ATA'];
  let worst: { pos: Position; avgRating: number } = { pos: 'ATA', avgRating: 99 };

  for (const pos of positions) {
    const group = starters.filter((p) => p.position === pos);
    const avg = group.length > 0 ? group.reduce((s, p) => s + p.rating, 0) / group.length : 50;
    if (avg < worst.avgRating) {
      worst = { pos, avgRating: avg };
    }
  }
  return worst;
}

/**
 * Gera até 4 recomendações acionáveis da Comissão Técnica (Auxiliar, Olheiro e Base)
 * para o painel do Vestiário.
 */
export function buildStaffBriefing(game: GameState): StaffBriefingItem[] {
  const club = game.clubs.find((c) => c.id === game.userClubId);
  if (!club) return [];

  const items: StaffBriefingItem[] = [];
  const starterSet = new Set(club.starterIds);
  const starters = club.roster.filter((p) => starterSet.has(p.id));
  const bench = club.roster.filter(
    (p) => !starterSet.has(p.id) && p.suspendedRounds === 0 && p.injuredRounds === 0
  );

  // 1. Auxiliar: titular desgastado com reserva inteiro pronto
  const tiredStarter = [...starters]
    .filter((p) => p.stamina < 68)
    .sort((a, b) => a.stamina - b.stamina)[0];
  if (tiredStarter) {
    const freshSub = [...bench]
      .filter((b) => b.position === tiredStarter.position && b.stamina >= 82)
      .sort((a, b) => b.rating - a.rating)[0];
    if (freshSub) {
      items.push({
        id: `tired-${tiredStarter.id}`,
        role: 'AUXILIAR',
        tone: 'warn',
        text: `${tiredStarter.name} (${tiredStarter.position}) está no limite físico (${tiredStarter.stamina}%). ${freshSub.name} (FOR ${freshSub.rating} · ${freshSub.stamina}%) está inteiro pra entrar.`,
        inspectTarget: { player: freshSub, clubName: club.name, isOwnClub: true },
      });
    }
  }

  // 2. Auxiliar: jogador EM CHAMAS ou reserva treinando muito bem
  const hotPlayer = [...starters, ...bench].find((p) => (p.hotStreak ?? 0) >= 2);
  if (hotPlayer) {
    items.push({
      id: `hot-${hotPlayer.id}`,
      role: 'AUXILIAR',
      tone: 'good',
      text: `${hotPlayer.name} (${hotPlayer.position}) está EM CHAMAS (${hotPlayer.hotStreak} jogos seguidos decidindo) — ganha +2 em campo!`,
      inspectTarget: { player: hotPlayer, clubName: club.name, isOwnClub: true },
    });
  } else {
    const sharpBench = [...bench]
      .filter((b) => b.stamina >= 92 && b.age <= 24)
      .sort((a, b) => b.rating - a.rating)[0];
    if (sharpBench) {
      const weakestStarterSamePos = [...starters]
        .filter((s) => s.position === sharpBench.position)
        .sort((a, b) => a.rating - b.rating)[0];
      if (weakestStarterSamePos && sharpBench.rating >= weakestStarterSamePos.rating - 2) {
        items.push({
          id: `sharp-${sharpBench.id}`,
          role: 'AUXILIAR',
          tone: 'info',
          text: `${sharpBench.name} (${sharpBench.age}a · FOR ${sharpBench.rating}) está voando nos treinos e pede passagem na vaga de ${weakestStarterSamePos.name}.`,
          inspectTarget: { player: sharpBench, clubName: club.name, isOwnClub: true },
        });
      }
    }
  }

  // 3. Base Sub-19: joia pedindo promoção (respeita névoa do Olheiro + estrelas de IV)
  const topYouth = [...(club.youthAcademy ?? [])]
    .filter((y) => y.potential >= 84 || (y.growthIv ?? 0) >= 22)
    .sort((a, b) => (b.growthIv ?? 15) + b.potential - ((a.growthIv ?? 15) + a.potential))[0];
  if (topYouth) {
    const scout = getScoutedPotentialInfo(topYouth, club.facilities?.scouting ?? 1, true);
    items.push({
      id: `youth-${topYouth.id}`,
      role: 'BASE',
      tone: 'good',
      text: `${topYouth.name} (${topYouth.position} · ${topYouth.age}a · Pot. ${scout.label} · ${scout.ivTierLabel}) sobra na Peneira Sub-19 e merece chance no profissional.`,
      goToTab: 'club',
    });
  }

  // 4. Análise Estrutural do Elenco (falhas de construção: idade, reposição ou desequilíbrio de setores)
  const veteranStarters = starters.filter((p) => p.age >= 32);
  const gkCount = club.roster.filter((p) => p.position === 'GOL').length;
  const defCount = club.roster.filter((p) => p.position === 'DEF').length;
  const ataCount = club.roster.filter((p) => p.position === 'ATA').length;

  if (gkCount <= 1 || defCount < 4 || ataCount < 2) {
    const missing =
      gkCount <= 1
        ? 'apenas 1 goleiro no elenco (risco alto se machucar/suspender)'
        : defCount < 4
        ? `apenas ${defCount} defensores no plantel inteiro`
        : `apenas ${ataCount} atacante(s) de ofício no elenco`;
    items.push({
      id: `depth-gap-${club.id}`,
      role: 'ANALISE',
      tone: 'warn',
      text: `Falha de reposição: você tem ${missing}. Busque cobertura no Mercado ou Sem Contrato.`,
      goToTab: 'market',
    });
  } else if (veteranStarters.length >= 3) {
    items.push({
      id: `aging-core-${club.id}`,
      role: 'ANALISE',
      tone: 'warn',
      text: `Elenco envelhecido: ${veteranStarters.length} titulares têm 32+ anos e podem cair de força na virada. Planeje renovação Sub-21.`,
      goToTab: 'market',
    });
  } else {
    // Verifica desequilíbrio forte entre setores titulares
    const avgBy = (pos: Position) => {
      const g = starters.filter((p) => p.position === pos);
      return g.length > 0 ? Math.round(g.reduce((s, p) => s + p.rating, 0) / g.length) : 50;
    };
    const secAvgs: Array<{ pos: Position; avg: number }> = (
      [
        { pos: 'DEF' as Position, avg: avgBy('DEF') },
        { pos: 'MEI' as Position, avg: avgBy('MEI') },
        { pos: 'ATA' as Position, avg: avgBy('ATA') },
      ]
    ).sort((a, b) => b.avg - a.avg);
    if (secAvgs[0].avg - secAvgs[2].avg >= 5) {
      items.push({
        id: `imbalance-${secAvgs[2].pos}`,
        role: 'ANALISE',
        tone: 'info',
        text: `Desequilíbrio no 11 titular: ${secAvgs[0].pos} (${secAvgs[0].avg}) está bem acima de ${secAvgs[2].pos} (${secAvgs[2].avg}). Reforce ${secAvgs[2].pos} para subir de patamar.`,
        goToTab: 'market',
      });
    }
  }

  // 5. Olheiro: indicação real do mercado para o setor mais carente que cabe no caixa
  const weakest = findWeakestPosition(club);
  const listings = getMarketListings(game);
  const recommendation = listings
    .filter(
      (l) =>
        l.player.position === weakest.pos &&
        l.askingPrice <= club.budget &&
        l.player.rating >= Math.round(weakest.avgRating)
    )
    .sort((a, b) => {
      const aScore = a.player.rating + (a.discountPct > 0 ? 3 : 0);
      const bScore = b.player.rating + (b.discountPct > 0 ? 3 : 0);
      return bScore - aScore;
    })[0];

  if (recommendation) {
    const tagTxt = recommendation.discountPct > 0 ? ` (-${recommendation.discountPct}%)` : '';
    items.push({
      id: `scout-${recommendation.player.id}`,
      role: 'OLHEIRO',
      tone: 'info',
      text: `Setor ${weakest.pos} carente: ${recommendation.player.name} (${recommendation.clubShortName} · FOR ${recommendation.player.rating}) sai por ${fmtMoney(recommendation.askingPrice)}${tagTxt} e cabe no caixa!`,
      inspectTarget: {
        player: recommendation.player,
        clubName: recommendation.clubName,
        isOwnClub: false,
        opportunityTag: recommendation.opportunityTag,
        discountPct: recommendation.discountPct,
      },
    });
  }

  return items.slice(0, 5);
}
