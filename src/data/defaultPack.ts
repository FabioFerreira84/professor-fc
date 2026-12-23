import type {
  AttackFocus,
  AutoPickMode,
  Club,
  ClubFacilities,
  DataPack,
  Formation,
  GrowthCurve,
  InjuryProne,
  Player,
  PlayerAttributes,
  PlayStyle,
  Position,
  PreferredFoot,
  PressingLevel,
  Trait,
} from '../engine/types';
import { FORMATION_SLOTS } from '../engine/types';
import { evaluateSynergies } from '../engine/synergy';
import { createRng } from '../engine/rng';

export const DEFAULT_DATA_PACK: DataPack = {
  id: 'liga-raiz-br-v3',
  name: 'Liga Raiz Nacional (Séries A & B)',
  version: '3.0.0',
  clubs: [
    // ===== SÉRIE A (16 Clubes) =====
    // Pote 1 (Potências)
    { id: 'guanabara-ac', name: 'Atlético Guanabara', shortName: 'GUA', division: 1, primaryColor: '#c8102e', secondaryColor: '#111111', accentColor: '#ffffff', crestPattern: 'stripes-h', tier: 1, fanbase: 94 },
    { id: 'bandeirantes-ec', name: 'EC Bandeirantes', shortName: 'BAN', division: 1, primaryColor: '#006437', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 1, fanbase: 90 },
    { id: 'ouro-preto-fc', name: 'Ouro Preto FC', shortName: 'OPR', division: 1, primaryColor: '#141414', secondaryColor: '#ffffff', accentColor: '#eab308', crestPattern: 'stripes-v', tier: 1, fanbase: 85 },
    { id: 'metropolitano-sc', name: 'SC Metropolitano', shortName: 'MET', division: 1, primaryColor: '#ffffff', secondaryColor: '#c8102e', accentColor: '#111111', crestPattern: 'tricolor', tier: 1, fanbase: 87 },
    // Pote 2 (Tradicionais)
    { id: 'pampa-unido', name: 'Pampa Unido FC', shortName: 'PAM', division: 1, primaryColor: '#c8102e', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 2, fanbase: 80 },
    { id: 'litoral-norte', name: 'Litoral Norte AC', shortName: 'LNO', division: 1, primaryColor: '#0d80bf', secondaryColor: '#111111', accentColor: '#ffffff', crestPattern: 'tricolor', tier: 2, fanbase: 78 },
    { id: 'serra-verde-ec', name: 'Serra Verde EC', shortName: 'SVR', division: 1, primaryColor: '#141414', secondaryColor: '#ffffff', crestPattern: 'star', tier: 2, fanbase: 76 },
    { id: 'planalto-fc', name: 'Planalto Central FC', shortName: 'PLA', division: 1, primaryColor: '#0047ab', secondaryColor: '#ffffff', crestPattern: 'star', tier: 2, fanbase: 79 },
    // Pote 3 (Clubes de Massa / Raiz)
    { id: 'uniao-operaria', name: 'União Operária FC', shortName: 'UOP', division: 1, primaryColor: '#18181b', secondaryColor: '#ffffff', accentColor: '#dc2626', crestPattern: 'diamond', tier: 3, fanbase: 84 },
    { id: 'real-jardim', name: 'Real Jardim SC', shortName: 'RJD', division: 1, primaryColor: '#8b1e2f', secondaryColor: '#146c43', accentColor: '#ffffff', crestPattern: 'halves', tier: 3, fanbase: 72 },
    { id: 'jangada-ec', name: 'Jangada do Norte EC', shortName: 'JAN', division: 1, primaryColor: '#0052a5', secondaryColor: '#d91e2a', accentColor: '#ffffff', crestPattern: 'tricolor', tier: 3, fanbase: 74 },
    { id: 'sol-nascente', name: 'Sol Nascente FC', shortName: 'SOL', division: 1, primaryColor: '#0066b3', secondaryColor: '#e31b23', accentColor: '#ffffff', crestPattern: 'circle', tier: 3, fanbase: 71 },
    // Pote 4 (Zebras / Interior Raiz)
    { id: 'araucaria-fc', name: 'Araucária FC', shortName: 'ARA', division: 1, primaryColor: '#b91c1c', secondaryColor: '#111111', crestPattern: 'sash', tier: 4, fanbase: 64 },
    { id: 'marola-ac', name: 'Atlético Marola', shortName: 'MAR', division: 1, primaryColor: '#ffffff', secondaryColor: '#111111', accentColor: '#eab308', crestPattern: 'sash', tier: 4, fanbase: 62 },
    { id: 'ferroviaria-vale', name: 'Ferroviária do Vale', shortName: 'FVL', division: 1, primaryColor: '#14532d', secondaryColor: '#ffffff', accentColor: '#f5c542', crestPattern: 'stripes-v', tier: 4, fanbase: 54 },
    { id: 'pedra-azul', name: 'Pedra Azul EC', shortName: 'PAZ', division: 1, primaryColor: '#0f766e', secondaryColor: '#ffffff', crestPattern: 'diamond', tier: 4, fanbase: 48 },

    // ===== SÉRIE B (16 Clubes Originais) =====
    { id: 'recife-norte', name: 'Recife Norte SC', shortName: 'RNS', division: 2, primaryColor: '#b91c1c', secondaryColor: '#18181b', accentColor: '#facc15', crestPattern: 'stripes-h', tier: 3, fanbase: 68 },
    { id: 'cerrado-ec', name: 'Cerrado Esporte Clube', shortName: 'CER', division: 2, primaryColor: '#15803d', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 3, fanbase: 62 },
    { id: 'ilha-azul', name: 'Ilha Azul FC', shortName: 'ILA', division: 2, primaryColor: '#1d4ed8', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 3, fanbase: 58 },
    { id: 'pinhais-ac', name: 'Atlético dos Pinhais', shortName: 'PIN', division: 2, primaryColor: '#065f46', secondaryColor: '#ffffff', crestPattern: 'circle', tier: 3, fanbase: 64 },
    { id: 'ponte-nova', name: 'Ponte Nova FC', shortName: 'PNV', division: 2, primaryColor: '#ffffff', secondaryColor: '#18181b', crestPattern: 'sash', tier: 3, fanbase: 56 },
    { id: 'sertao-unido', name: 'Sertão Unido EC', shortName: 'SER', division: 2, primaryColor: '#ea580c', secondaryColor: '#111111', crestPattern: 'halves', tier: 4, fanbase: 52 },
    { id: 'beira-mar', name: 'Beira-Mar Atlético', shortName: 'BMA', division: 2, primaryColor: '#0284c7', secondaryColor: '#facc15', accentColor: '#ffffff', crestPattern: 'tricolor', tier: 4, fanbase: 50 },
    { id: 'vila-operaria', name: 'Vila Nova do Sul', shortName: 'VNS', division: 2, primaryColor: '#991b1b', secondaryColor: '#ffffff', crestPattern: 'star', tier: 4, fanbase: 55 },
    { id: 'amazonas-verde', name: 'Rio Negro EC', shortName: 'RNE', division: 2, primaryColor: '#14532d', secondaryColor: '#f5c542', crestPattern: 'diamond', tier: 4, fanbase: 54 },
    { id: 'pantanal-fc', name: 'Pantanal Dourado FC', shortName: 'PAN', division: 2, primaryColor: '#ca8a04', secondaryColor: '#14532d', accentColor: '#ffffff', crestPattern: 'halves', tier: 4, fanbase: 48 },
    { id: 'campina-real', name: 'Campina Real AC', shortName: 'CAM', division: 2, primaryColor: '#7f1d1d', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 47 },
    { id: 'vale-do-aco', name: 'Vale do Aço FC', shortName: 'VAC', division: 2, primaryColor: '#334155', secondaryColor: '#f8fafc', accentColor: '#38bdf8', crestPattern: 'diamond', tier: 4, fanbase: 49 },
    { id: 'costa-branca', name: 'Costa Branca SC', shortName: 'CBR', division: 2, primaryColor: '#0f766e', secondaryColor: '#f8fafc', crestPattern: 'sash', tier: 4, fanbase: 44 },
    { id: 'estacao-central', name: 'Estação Central FC', shortName: 'EST', division: 2, primaryColor: '#4c1d95', secondaryColor: '#ffffff', crestPattern: 'star', tier: 4, fanbase: 43 },
    { id: 'serra-gaucha', name: 'Juventude da Serra', shortName: 'JDS', division: 2, primaryColor: '#166534', secondaryColor: '#ffffff', crestPattern: 'stripes-v', tier: 4, fanbase: 46 },
    { id: 'porto-seguro-ec', name: 'Porto Seguro EC', shortName: 'PSE', division: 2, primaryColor: '#1e3a8a', secondaryColor: '#ef4444', accentColor: '#ffffff', crestPattern: 'tricolor', tier: 4, fanbase: 42 },
  ],
};

const FIRST_NAMES = [
  'Lucas', 'Gabriel', 'Matheus', 'Pedro', 'Rafael', 'Bruno', 'Felipe', 'Gustavo',
  'Thiago', 'Diego', 'Rodrigo', 'Vitor', 'Caio', 'Igor', 'Danilo', 'Murilo',
  'Luan', 'Kaio', 'Breno', 'André', 'Leandro', 'Renan', 'Henrique', 'Vinícius',
  'Cauã', 'João', 'Enzo', 'Yuri', 'Sandro', 'Fábio', 'Júnior', 'Neto',
];

const LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida',
  'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins', 'Rocha',
  'Ribeiro', 'Alves', 'Monteiro', 'Mendes', 'Barros', 'Freitas', 'Barbosa', 'Teixeira',
  'Moreira', 'Cardoso', 'Nunes', 'Moura', 'Batista', 'Ferreira', 'Azevedo', 'Cunha',
];

const POSITION_TRAITS: Record<Position, Trait[]> = {
  GOL: ['PAREDAO', 'DECISIVO', 'XERIFE'],
  DEF: ['XERIFE', 'VOLANTE_CAO', 'MOTORZINHO', 'GARCOM', 'DECISIVO'],
  MEI: ['MAESTRO', 'MOTORZINHO', 'VOLANTE_CAO', 'GARCOM', 'VELOCISTA', 'DECISIVO'],
  ATA: ['VELOCISTA', 'PIVO', 'ARTILHEIRO', 'DECISIVO'],
};

const TIER_RATING_RANGE: Record<1 | 2 | 3 | 4, [number, number]> = {
  1: [74, 84],
  2: [69, 79],
  3: [64, 74],
  4: [59, 69],
};

const TIER_BUDGET: Record<1 | 2 | 3 | 4, number> = {
  1: 12_000_000,
  2: 7_500_000,
  3: 4_500_000,
  4: 2_200_000,
};

export function calculatePlayerValue(rating: number, age: number, potential: number): number {
  const base = Math.pow(Math.max(1, rating - 45), 2.35) * 420;
  const ageFactor = age <= 22 ? 1.35 : age <= 27 ? 1.1 : age <= 31 ? 0.82 : 0.45;
  const potFactor = 1 + Math.max(0, potential - rating) * 0.025;
  return Math.round((base * ageFactor * potFactor) / 10_000) * 10_000;
}

export function calculatePlayerWage(rating: number): number {
  const raw = Math.pow(Math.max(1, rating - 45), 2.1) * 28;
  // Inflação salarial para superestrelas (87+): evita super-elencos baratos no late-game
  const starMult = rating >= 91 ? 1.55 : rating >= 88 ? 1.32 : rating >= 86 ? 1.15 : 1.0;
  return Math.max(5_000, Math.round((raw * starMult) / 1_000) * 1_000);
}

export function generateGrowthIv(
  rng: ReturnType<typeof createRng>,
  academyLevel = 1,
  isWonderkid = false
): number {
  if (isWonderkid) return rng.int(24, 31);
  const floor = Math.min(14, (academyLevel - 1) * 3);
  const roll = Math.round((rng.int(floor, 31) + rng.int(floor, 31)) / 2);
  return Math.max(0, Math.min(31, roll));
}

export function rollGrowthCurve(rng: ReturnType<typeof createRng>): GrowthCurve {
  const r = rng.next();
  if (r < 0.3) return 'EXPLOSIVO';
  if (r < 0.78) return 'CONSTANTE';
  return 'TARDIO';
}

export interface ScoutedPotentialInfo {
  minPotential: number;
  maxPotential: number;
  exact: boolean;
  label: string;
  ivStars: 1 | 2 | 3 | 4 | 5;
  ivTierLabel: string;
  ivExact?: number;
  curveLabel?: string;
}

const CURVE_LABELS: Record<GrowthCurve, string> = {
  EXPLOSIVO: 'Explosivo (17–21a)',
  CONSTANTE: 'Constante (18–24a)',
  TARDIO: 'Tardio (21–26a)',
};

/**
 * Calcula a leitura do Olheiro para Potencial e IV (Taxa de Evolução 0..31).
 * Olheiro Nv 1 tem margem ampla (±8); Nv 5 revela o potencial e o IV exatos.
 */
export function getScoutedPotentialInfo(
  player: Player,
  scoutingLevel: number,
  isOwnClub = false
): ScoutedPotentialInfo {
  const lv = Math.max(1, Math.min(5, scoutingLevel));
  const p = ensurePlayerDetails(player);
  const iv = p.growthIv ?? 15;
  const ivStars: 1 | 2 | 3 | 4 | 5 =
    iv >= 27 ? 5 : iv >= 22 ? 4 : iv >= 15 ? 3 : iv >= 8 ? 2 : 1;
  const ivTierLabel =
    ivStars === 5
      ? 'Fenômeno'
      : ivStars === 4
      ? 'Joia Rara'
      : ivStars === 3
      ? 'Talento'
      : ivStars === 2
      ? 'Promissor'
      : 'Comum';

  // Para o próprio clube: Olheiro Nv 5 vê exato; níveis menores veem faixa progressivamente mais estreita
  const margin = isOwnClub
    ? lv >= 5
      ? 0
      : lv === 4
      ? 2
      : lv === 3
      ? 4
      : lv === 2
      ? 6
      : 8
    : lv >= 5
    ? 0
    : lv === 4
    ? 3
    : lv === 3
    ? 5
    : lv === 2
    ? 7
    : 10;

  if (margin === 0) {
    return {
      minPotential: p.potential,
      maxPotential: p.potential,
      exact: true,
      label: `${p.potential}`,
      ivStars,
      ivTierLabel,
      ivExact: iv,
      curveLabel: p.growthCurve ? CURVE_LABELS[p.growthCurve] : undefined,
    };
  }

  // Offset determinístico por ID para a faixa não "vazar" o ponto médio exato
  const rng = createRng(`scout-err-${p.id}-${lv}`);
  const shift = rng.int(-Math.floor(margin / 2), Math.floor(margin / 2));
  const center = p.potential + shift;
  const minPotential = Math.max(p.rating, Math.min(99, center - margin));
  const maxPotential = Math.max(minPotential, Math.min(99, center + margin));

  return {
    minPotential,
    maxPotential,
    exact: false,
    label: minPotential === maxPotential ? `${minPotential}` : `${minPotential}–${maxPotential}`,
    ivStars,
    ivTierLabel,
    ivExact: lv >= 4 && isOwnClub ? iv : undefined,
    curveLabel: lv >= 3 || isOwnClub ? (p.growthCurve ? CURVE_LABELS[p.growthCurve] : undefined) : undefined,
  };
}

export function getSetPieceScore(player: Player): number {
  const fin = player.attributes?.fin ?? player.rating;
  const cri = player.attributes?.cri ?? player.rating;
  let score = fin * 0.48 + cri * 0.52;
  if (player.trait === 'MAESTRO' || player.trait === 'ARTILHEIRO') score += 6;
  else if (player.trait === 'DECISIVO' || player.trait === 'GARCOM') score += 4;
  if (player.position === 'GOL') score -= 25;
  return Math.max(30, Math.min(99, Math.round(score)));
}

export function pickBestStarters(
  roster: Player[],
  formation: Formation,
  mode: AutoPickMode = 'FORCA'
): string[] {
  const slots = FORMATION_SLOTS[formation];
  const available = roster.filter((p) => p.suspendedRounds === 0 && p.injuredRounds === 0);
  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  const scorePlayer = (p: Player) => {
    if (mode === 'FISICO') {
      return p.stamina * 0.85 + p.rating * 0.45;
    }
    if (mode === 'BASE') {
      const youthBonus = p.age <= 21 ? 35 : p.age <= 23 ? 14 : 0;
      return youthBonus + p.potential * 0.55 + p.rating * 0.45;
    }
    return p.rating * (0.72 + (p.stamina / 100) * 0.28);
  };

  const fillPosition = (pos: Position, count: number) => {
    const candidates = available
      .filter((p) => p.position === pos && !chosenIds.has(p.id))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));

    for (let i = 0; i < Math.min(count, candidates.length); i++) {
      chosen.push(candidates[i]);
      chosenIds.add(candidates[i].id);
    }
  };

  fillPosition('GOL', slots.GOL);
  fillPosition('DEF', slots.DEF);
  fillPosition('MEI', slots.MEI);
  fillPosition('ATA', slots.ATA);

  // Fallback se houver muitas lesões/suspensões em uma posição
  if (chosen.length < 11) {
    const rest = available
      .filter((p) => !chosenIds.has(p.id))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));
    for (const p of rest) {
      if (chosen.length >= 11) break;
      chosen.push(p);
      chosenIds.add(p.id);
    }
  }

  // Fallback extremo se elenco estiver muito desfalcado
  if (chosen.length < 11) {
    const restAll = roster
      .filter((p) => !chosenIds.has(p.id))
      .sort((a, b) => b.rating - a.rating);
    for (const p of restAll) {
      if (chosen.length >= 11) break;
      chosen.push(p);
      chosenIds.add(p.id);
    }
  }

  // Modo Entrosamento: busca trocas de mesma posição no banco que destravam mais combos de arquétipos
  if (mode === 'ENTROSAMENTO' && chosen.length === 11) {
    const evalLineup = (lineup: Player[]) => {
      const synCount = evaluateSynergies(lineup).length;
      const ratingSum = lineup.reduce((acc, p) => acc + p.rating, 0);
      return synCount * 14 + ratingSum * 0.4;
    };

    let bestLineup = [...chosen];
    let bestScore = evalLineup(bestLineup);

    for (let pass = 0; pass < 3; pass++) {
      let improved = false;
      const currentIds = new Set(bestLineup.map((p) => p.id));
      const benchPool = available.filter((p) => !currentIds.has(p.id));

      for (let i = 0; i < bestLineup.length; i++) {
        const starter = bestLineup[i];
        const samePosBench = benchPool.filter((b) => b.position === starter.position);
        for (const cand of samePosBench) {
          const trial = [...bestLineup];
          trial[i] = cand;
          const score = evalLineup(trial);
          if (score > bestScore + 0.01) {
            bestScore = score;
            bestLineup = trial;
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
      if (!improved) break;
    }
    return bestLineup.map((p) => p.id);
  }

  return chosen.map((p) => p.id);
}

export function rollInjuryProne(rng: ReturnType<typeof createRng>): InjuryProne {
  const roll = rng.next();
  if (roll < 0.22) return 'FERRO';
  if (roll < 0.80) return 'NORMAL';
  return 'VIDRO';
}

export function rollPreferredFoot(rng: ReturnType<typeof createRng>): PreferredFoot {
  const roll = rng.next();
  if (roll < 0.68) return 'DIREITO';
  if (roll < 0.92) return 'ESQUERDO';
  return 'AMBIDESTRO';
}

function clampAttr(v: number): number {
  return Math.max(30, Math.min(99, Math.round(v)));
}

/**
 * Gera 4 atributos reais com assimetria Moneyball (especialistas podem ter
 * um atributo muito acima do overall, criando pechinchas reais).
 */
export function generatePlayerAttributes(
  position: Position,
  rating: number,
  trait: Trait,
  rng: ReturnType<typeof createRng>
): PlayerAttributes {
  const jitter = () => rng.int(-6, 7);
  let fin = rating;
  let cri = rating;
  let mar = rating;
  let fis = rating;

  if (position === 'GOL') {
    mar = rating + rng.int(1, 6);
    fis = rating + rng.int(-5, 4);
    cri = rating - rng.int(8, 18);
    fin = 35 + rng.int(0, 12);
  } else if (position === 'DEF') {
    mar = rating + rng.int(2, 8);
    fis = rating + jitter();
    cri = rating - rng.int(4, 14);
    fin = rating - rng.int(14, 24);
  } else if (position === 'MEI') {
    cri = rating + rng.int(2, 8);
    fis = rating + jitter();
    fin = rating + rng.int(-6, 6);
    mar = rating + rng.int(-8, 6);
  } else {
    // ATA
    fin = rating + rng.int(3, 10);
    fis = rating + rng.int(-3, 8);
    cri = rating + rng.int(-10, 4);
    mar = rating - rng.int(18, 28);
  }

  // Bônus de especialidade por arquétipo (cria verdadeiros especialistas!)
  if (trait === 'ARTILHEIRO' || trait === 'PIVO') fin += rng.int(4, 8);
  if (trait === 'MAESTRO' || trait === 'GARCOM') cri += rng.int(4, 8);
  if (trait === 'XERIFE' || trait === 'VOLANTE_CAO' || trait === 'PAREDAO') mar += rng.int(4, 8);
  if (trait === 'VELOCISTA' || trait === 'MOTORZINHO') fis += rng.int(5, 9);

  return {
    fin: clampAttr(fin),
    cri: clampAttr(cri),
    mar: clampAttr(mar),
    fis: clampAttr(fis),
  };
}

export function ensurePlayerDetails(player: Player): Player {
  if (
    player.attributes &&
    player.preferredFoot &&
    player.contractYears !== undefined &&
    player.growthIv !== undefined &&
    player.growthCurve !== undefined
  ) {
    return player;
  }
  const rng = createRng(player.id);
  const gap = Math.max(0, player.potential - player.rating);
  const inferredIv =
    player.growthIv ??
    Math.max(0, Math.min(31, Math.round(gap * 1.45 + rng.int(2, 12))));
  return {
    ...player,
    attributes:
      player.attributes ??
      generatePlayerAttributes(player.position, player.rating, player.trait, rng),
    preferredFoot: player.preferredFoot ?? rollPreferredFoot(rng),
    contractYears: player.contractYears ?? rng.int(1, 4),
    injuryProne: player.injuryProne ?? rollInjuryProne(rng),
    growthIv: inferredIv,
    growthCurve: player.growthCurve ?? rollGrowthCurve(rng),
    clubMatches: player.clubMatches ?? player.matchesPlayed ?? 0,
    clubTitles: player.clubTitles ?? 0,
  };
}

export function generateYouthIntake(
  clubId: string,
  season: number,
  academyLevel: number,
  seed: number
): Player[] {
  const rng = createRng(seed);
  const positions: Position[] = ['GOL', 'DEF', 'MEI', 'ATA'];
  const count = 3;
  const youth: Player[] = [];

  for (let i = 0; i < count; i++) {
    const pos = rng.pick(positions);
    const baseMin = 52 + academyLevel * 3;
    const baseMax = 61 + academyLevel * 3;
    const rating = Math.min(76, rng.int(baseMin, baseMax));
    const age = rng.int(17, 19);
    const isWonderkid = academyLevel >= 4 && rng.chance(academyLevel === 5 ? 0.35 : 0.18);
    const growthIv = generateGrowthIv(rng, academyLevel, isWonderkid);
    const growthCurve = rollGrowthCurve(rng);
    const ivBonus = Math.round(growthIv / 4); // até +7 no teto para IV 28..31
    const potential = isWonderkid
      ? Math.min(97, rng.int(88, 95) + (growthIv >= 28 ? 2 : 0))
      : Math.min(94, rating + rng.int(6 + academyLevel * 2, 12 + academyLevel * 2) + ivBonus);
    const trait = rng.pick(POSITION_TRAITS[pos]);

    youth.push({
      id: `${clubId}-y${season}-${i + 1}-${rng.int(100, 999)}`,
      name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
      position: pos,
      rating,
      age,
      potential,
      growthIv,
      growthCurve,
      trait,
      stamina: 100,
      morale: 82,
      wage: Math.max(3_000, Math.round(calculatePlayerWage(rating) * 0.65 / 1_000) * 1_000),
      value: calculatePlayerValue(rating, age, potential),
      goals: 0,
      assists: 0,
      yellowCards: 0,
      suspendedRounds: 0,
      injuredRounds: 0,
      injuryProne: rollInjuryProne(rng),
      attributes: generatePlayerAttributes(pos, rating, trait, rng),
      preferredFoot: rollPreferredFoot(rng),
      contractYears: 3,
    });
  }

  return youth;
}

export function generateFreeAgents(seed: number, season: number): Player[] {
  const rng = createRng(seed + season * 613 + 77);
  const positions: Position[] = ['GOL', 'DEF', 'DEF', 'DEF', 'MEI', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA', 'ATA', 'DEF'];

  return positions.map((pos, idx) => {
    // Mistura veteranos experientes (30-34), jogadores de rotação (24-29) e jovens dispensados (19-22)
    const bucket = idx % 3;
    const age = bucket === 0 ? rng.int(30, 34) : bucket === 1 ? rng.int(24, 29) : rng.int(19, 22);
    const rating =
      bucket === 0 ? rng.int(71, 79) : bucket === 1 ? rng.int(65, 73) : rng.int(60, 68);
    const potential =
      bucket === 2 ? Math.min(89, rating + rng.int(10, 19)) : Math.max(rating, rating + rng.int(0, 3));
    const trait = rng.pick(POSITION_TRAITS[pos]);

    return {
      id: `fa-s${season}-${idx + 1}-${rng.int(100, 999)}`,
      name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
      position: pos,
      rating,
      age,
      potential,
      trait,
      stamina: rng.int(84, 98),
      morale: rng.int(68, 84),
      wage: calculatePlayerWage(rating),
      value: calculatePlayerValue(rating, age, potential),
      goals: 0,
      assists: 0,
      yellowCards: 0,
      suspendedRounds: 0,
      injuredRounds: 0,
      injuryProne: rollInjuryProne(rng),
      retiringAfterSeason: false,
      attributes: generatePlayerAttributes(pos, rating, trait, rng),
      preferredFoot: rollPreferredFoot(rng),
      contractYears: 0,
    };
  });
}

export function buildClubsFromPack(pack: DataPack, seed: number): Club[] {
  const rng = createRng(seed);
  const formations: Formation[] = [
    '4-4-2',
    '4-3-3',
    '3-5-2',
    '4-5-1',
    '5-3-2',
    '3-4-3',
    '4-2-4',
    '5-4-1',
    '3-6-1',
  ];
  const styles: PlayStyle[] = ['EQUILIBRADO', 'OFENSIVO', 'CONTRA_ATAQUE', 'RETRANCA'];
  const pressings: PressingLevel[] = ['BAIXA', 'MEDIA', 'ALTA'];
  const focuses: AttackFocus[] = ['EQUILIBRADO', 'PONTAS', 'CENTRO'];

  const rosterBlueprint: Position[] = [
    'GOL', 'GOL',
    'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF',
    'MEI', 'MEI', 'MEI', 'MEI', 'MEI', 'MEI',
    'ATA', 'ATA', 'ATA', 'ATA',
  ];

  return pack.clubs.map((spec, clubIdx) => {
    const [rawMinR, rawMaxR] = TIER_RATING_RANGE[spec.tier];
    // Clubes da Série B começam ~5 pontos abaixo da Série A
    const divOffset = spec.division === 2 ? -5 : 0;
    const minR = Math.max(52, rawMinR + divOffset);
    const maxR = Math.max(60, rawMaxR + divOffset);
    const formation = rng.pick(formations);
    const playStyle = rng.pick(styles);
    const pressing = rng.pick(pressings);
    const attackFocus = rng.pick(focuses);

    const roster: Player[] = rosterBlueprint.map((pos, idx) => {
      const isStarterSlot = idx < 13;
      const ratingBase = isStarterSlot
        ? rng.int(minR, maxR)
        : rng.int(Math.max(52, minR - 6), maxR - 3);
      const age = rng.int(18, 34);
      const potential = Math.min(
        96,
        ratingBase + (age <= 22 ? rng.int(4, 13) : age <= 26 ? rng.int(1, 5) : 0)
      );
      const trait = rng.pick(POSITION_TRAITS[pos]);

      return {
        id: `${spec.id}-p${idx + 1}`,
        name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
        position: pos,
        rating: ratingBase,
        age,
        potential,
        trait,
        stamina: rng.int(88, 100),
        morale: rng.int(65, 85),
        wage: calculatePlayerWage(ratingBase),
        value: calculatePlayerValue(ratingBase, age, potential),
        goals: 0,
        assists: 0,
        yellowCards: 0,
        suspendedRounds: 0,
        injuredRounds: 0,
        injuryProne: rollInjuryProne(rng),
        retiringAfterSeason: age >= 35,
        attributes: generatePlayerAttributes(pos, ratingBase, trait, rng),
        preferredFoot: rollPreferredFoot(rng),
        contractYears: rng.int(1, 4),
      };
    });

    const starterIds = pickBestStarters(roster, formation);
    const baseFacLevel = spec.division === 2 ? 1 : spec.tier === 1 ? 3 : spec.tier === 2 ? 2 : 1;
    const facilities: ClubFacilities = {
      academy: baseFacLevel,
      medical: baseFacLevel,
      scouting: baseFacLevel,
      coaching: baseFacLevel,
    };
    const youthAcademy = generateYouthIntake(spec.id, 1, facilities.academy, seed + clubIdx * 71 + 9);
    const baseBudget = spec.division === 2 ? Math.round(TIER_BUDGET[spec.tier] * 0.45) : TIER_BUDGET[spec.tier];

    return {
      id: spec.id,
      name: spec.name,
      shortName: spec.shortName,
      division: spec.division,
      primaryColor: spec.primaryColor,
      secondaryColor: spec.secondaryColor,
      accentColor: spec.accentColor,
      crestPattern: spec.crestPattern,
      fanbase: spec.fanbase,
      reputation: Math.max(
        32,
        (spec.division === 2 ? 68 : 100) - (spec.tier - 1) * 12 - (clubIdx % 3)
      ),
      budget: baseBudget,
      formation,
      playStyle,
      pressing,
      attackFocus,
      facilities,
      youthAcademy,
      members: Math.round(spec.fanbase * spec.fanbase * 3.8),
      ticketPricing: 'JUSTO',
      sponsor: null,
      lastFinance: null,
      starterIds,
      roster,
    };
  });
}
