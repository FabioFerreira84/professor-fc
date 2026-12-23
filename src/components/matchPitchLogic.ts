import type {
  Formation,
  LateGameOrder,
  MatchEvent,
  PlayStyle,
  Position,
} from '../engine/types';
import { FORMATION_SLOTS } from '../engine/types';

export interface PitchSlot {
  index: number;
  position: Position;
  /** Coordenada normalizada no campo [0..1] (0 = gol esquerdo, 1 = gol direito) */
  baseX: number;
  /** Coordenada normalizada vertical [0..1] (0 = topo, 1 = fundo) */
  baseY: number;
  /** Número da camisa exibido na bolinha (1..11) */
  shirtNumber: number;
}

export interface KitColors {
  fill: string;
  stroke: string;
  text: string;
  gkFill: string;
  gkText: string;
}

export interface BallTarget {
  x: number;
  y: number;
  ownerSide: 'home' | 'away';
  ownerSlotIndex: number;
  isShot: boolean;
  isGoal: boolean;
}

/**
 * Gera exatamente 11 posições normalizadas [0..1] para qualquer uma das 9 formações.
 * `side === 'home'` ataca da esquerda (x=0) para a direita (x=1).
 * `side === 'away'` ataca da direita (x=1) para a esquerda (x=0).
 */
export function buildFormationSlots(
  formation: Formation,
  side: 'home' | 'away'
): PitchSlot[] {
  const counts = FORMATION_SLOTS[formation];
  const slots: PitchSlot[] = [];

  // Linhas no campo para o mandante (atacando para a direita)
  const xByPos: Record<Position, number> = {
    GOL: 0.065,
    DEF: 0.21,
    MEI: 0.41,
    ATA: 0.62,
  };

  // Ajuste fino para formações com 5 defensores ou 1 atacante
  if (counts.DEF >= 5) xByPos.DEF = 0.19;
  if (counts.MEI >= 5) xByPos.MEI = 0.40;
  if (counts.ATA >= 4) xByPos.ATA = 0.64;

  const spreadY = (count: number): number[] => {
    if (count <= 1) return [0.5];
    if (count === 2) return [0.34, 0.66];
    if (count === 3) return [0.22, 0.5, 0.78];
    if (count === 4) return [0.15, 0.38, 0.62, 0.85];
    if (count === 5) return [0.12, 0.31, 0.5, 0.69, 0.88];
    // 6 jogadores (ex: 3-6-1)
    return [0.11, 0.265, 0.42, 0.58, 0.735, 0.89];
  };

  let idx = 0;
  const order: Position[] = ['GOL', 'DEF', 'MEI', 'ATA'];

  // Números clássicos de camisa (1..11)
  const shirtNumbers = [1, 2, 3, 4, 6, 5, 8, 10, 7, 9, 11];

  for (const pos of order) {
    const count = counts[pos];
    const ys = spreadY(count);
    for (let i = 0; i < count; i++) {
      let x = xByPos[pos];
      const y = ys[i];

      // Leve curvatura tática (laterais um pouco mais avançados, centroavante mais na frente)
      if (pos === 'DEF' && count >= 4 && (i === 0 || i === count - 1)) {
        x += 0.035;
      } else if (pos === 'MEI' && count >= 4 && (i === 0 || i === count - 1)) {
        x += 0.03;
      } else if (pos === 'ATA' && count === 3 && i === 1) {
        x += 0.04;
      }

      const finalX = side === 'home' ? x : 1 - x;
      const finalY = side === 'home' ? y : 1 - y;

      slots.push({
        index: idx,
        position: pos,
        baseX: clamp(finalX, 0.04, 0.96),
        baseY: clamp(finalY, 0.08, 0.92),
        shirtNumber: shirtNumbers[idx] ?? idx + 1,
      });
      idx++;
    }
  }

  return slots;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [Number.isNaN(r) ? 128 : r, Number.isNaN(g) ? 128 : g, Number.isNaN(b) ? 128 : b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [Number.isNaN(r) ? 128 : r, Number.isNaN(g) ? 128 : g, Number.isNaN(b) ? 128 : b];
  }
  return [128, 128, 128];
}

export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

export function contrastTextColor(hexBg: string): string {
  const [r, g, b] = parseHexRgb(hexBg);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0b120e' : '#ffffff';
}

/**
 * Resolve uniformes com contraste garantido entre Mandante, Visitante e o gramado verde.
 */
export function resolveMatchKits(
  homePrimary: string,
  homeSecondary: string,
  awayPrimary: string,
  awaySecondary: string
): { home: KitColors; away: KitColors } {
  const pitchGreen = '#1b4d2e';

  // Se o mandante for muito parecido com o gramado, garante borda clara
  const homeFill = homePrimary;
  const homeStroke =
    colorDistance(homeFill, pitchGreen) < 95
      ? '#f8fafc'
      : colorDistance(homeSecondary, homeFill) < 60
      ? '#f8fafc'
      : homeSecondary;

  // Se o visitante colidir com a cor primária do mandante, troca para uniforme 2
  let awayFill = awayPrimary;
  let awayStroke = awaySecondary;

  if (colorDistance(awayFill, homeFill) < 110) {
    if (colorDistance(awaySecondary, homeFill) >= 110) {
      awayFill = awaySecondary;
      awayStroke = awayPrimary;
    } else {
      // Fallback clássico: camisa branca ou preta com borda do clube
      const homeIsLight = contrastTextColor(homeFill) === '#0b120e';
      awayFill = homeIsLight ? '#18222c' : '#f8fafc';
      awayStroke = awayPrimary;
    }
  }

  if (colorDistance(awayFill, pitchGreen) < 95) {
    awayStroke = '#f8fafc';
  } else if (colorDistance(awayStroke, awayFill) < 60) {
    awayStroke = contrastTextColor(awayFill);
  }

  return {
    home: {
      fill: homeFill,
      stroke: homeStroke,
      text: contrastTextColor(homeFill),
      gkFill: '#f5c542',
      gkText: '#0b120e',
    },
    away: {
      fill: awayFill,
      stroke: awayStroke,
      text: contrastTextColor(awayFill),
      gkFill: '#38bdf8',
      gkText: '#0b120e',
    },
  };
}

/**
 * Calcula deslocamento horizontal extra da linha tática conforme estilo e ordem dos 75'.
 */
export function getTacticalShift(
  playStyle: PlayStyle,
  lateOrder?: LateGameOrder
): number {
  let shift = 0;
  if (playStyle === 'OFENSIVO') shift += 0.065;
  else if (playStyle === 'RETRANCA') shift -= 0.065;
  else if (playStyle === 'CONTRA_ATAQUE') shift -= 0.025;

  if (lateOrder === 'ABAFA') shift += 0.08;
  else if (lateOrder === 'FECHAR') shift -= 0.085;

  return shift;
}

/**
 * Pseudo-RNG determinístico simples (0..1) a partir de semente numérica.
 */
export function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Calcula o alvo da bola e do portador com base no minuto, posse, seed e evento atual.
 */
export function computeBallTarget(params: {
  minute: number;
  phaseTimeSec: number;
  homePossession: number;
  seed: number;
  homeClubId: string;
  activeEvent: MatchEvent | null;
  eventProgress: number; // 0..1 enquanto o evento está sendo coreografado
}): BallTarget {
  const {
    minute,
    phaseTimeSec,
    homePossession,
    seed,
    homeClubId,
    activeEvent,
    eventProgress,
  } = params;

  // Coreografia especial para GOL: avanço -> chute -> rede
  if (activeEvent && activeEvent.type === 'GOAL') {
    const isHomeGoal = activeEvent.clubId === homeClubId;
    const targetGoalX = isHomeGoal ? 0.985 : 0.015;
    const startX = isHomeGoal ? 0.66 : 0.34;
    const shootX = isHomeGoal ? 0.84 : 0.16;
    const sideBias = (hash01(seed + activeEvent.minute * 17) - 0.5) * 0.24;
    const goalY = 0.5 + sideBias * 0.45; // dentro da baliza

    if (eventProgress < 0.35) {
      // Construção / assistência até a entrada da área
      const t = eventProgress / 0.35;
      return {
        x: startX + (shootX - startX) * t,
        y: 0.5 + sideBias * (1 - t * 0.4),
        ownerSide: isHomeGoal ? 'home' : 'away',
        ownerSlotIndex: 9, // atacante principal
        isShot: false,
        isGoal: false,
      };
    }

    // Chute forte até o fundo da rede
    const t = clamp((eventProgress - 0.35) / 0.32, 0, 1);
    const eased = 1 - (1 - t) * (1 - t);
    return {
      x: shootX + (targetGoalX - shootX) * eased,
      y: 0.5 + sideBias * 0.6 + (goalY - (0.5 + sideBias * 0.6)) * eased,
      ownerSide: isHomeGoal ? 'home' : 'away',
      ownerSlotIndex: 9,
      isShot: true,
      isGoal: t >= 0.85,
    };
  }

  // Jogo corrido: muda de "jogada" a cada ~1.1s reais ou mudança de minuto
  const beat = Math.floor(phaseTimeSec * 0.9 + minute * 0.35);
  const rPoss = hash01(seed + beat * 31.7);
  const rZone = hash01(seed + beat * 53.3 + 7);
  const rY = hash01(seed + beat * 89.1 + 19);
  const rSlot = hash01(seed + beat * 113.9 + 3);

  const homeHasBall = rPoss * 100 < clamp(homePossession, 25, 75);

  // Zona X varia conforme quem tem a posse (bola circula do meio para o ataque)
  const rawDepth = 0.34 + rZone * 0.50; // 0.34..0.84 no sentido do ataque
  const ballX = homeHasBall ? rawDepth : 1 - rawDepth;
  const ballY = 0.14 + rY * 0.72;

  // Escolhe um jogador de linha compatível com a profundidade da bola
  let slotIdx: number;
  if (rawDepth < 0.45) {
    slotIdx = 1 + Math.floor(rSlot * 4); // DEF
  } else if (rawDepth < 0.68) {
    slotIdx = 5 + Math.floor(rSlot * 3); // MEI
  } else {
    slotIdx = 8 + Math.floor(rSlot * 3); // ATA
  }

  return {
    x: clamp(ballX, 0.06, 0.94),
    y: clamp(ballY, 0.10, 0.90),
    ownerSide: homeHasBall ? 'home' : 'away',
    ownerSlotIndex: clamp(slotIdx, 1, 10),
    isShot: false,
    isGoal: false,
  };
}
