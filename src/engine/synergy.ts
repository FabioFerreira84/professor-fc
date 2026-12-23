import type { Player, SynergyBonus } from './types';

export interface SynergyHint {
  id: string;
  name: string;
  missingText: string;
  rewardText: string;
}

export function evaluateSynergies(starters: Player[]): SynergyBonus[] {
  const bonuses: SynergyBonus[] = [];

  const countTrait = (trait: Player['trait'], pos?: Player['position']) =>
    starters.filter((p) => p.trait === trait && (!pos || p.position === pos)).length;

  const defCount = starters.filter((p) => p.position === 'DEF').length;
  const ataCount = starters.filter((p) => p.position === 'ATA').length;

  const hasParedao = countTrait('PAREDAO', 'GOL') >= 1;
  const xerifesDef = countTrait('XERIFE', 'DEF');
  const caes = countTrait('VOLANTE_CAO');
  const maestros = countTrait('MAESTRO');
  const garcons = countTrait('GARCOM');
  const velocistas = countTrait('VELOCISTA');
  const pivos = countTrait('PIVO', 'ATA');
  const artilheiros = countTrait('ARTILHEIRO', 'ATA');
  const motorzinhos = countTrait('MOTORZINHO');
  const decisivos = countTrait('DECISIVO');

  // 1. Último Recurso
  if (hasParedao) {
    bonuses.push({
      id: 'ultimo-recurso',
      name: 'Último Recurso',
      description: 'Goleiro Paredão fecha o gol (+4 DEF).',
      defBonus: 4,
      meiBonus: 0,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 2. Muralha Dupla
  if (xerifesDef >= 2) {
    bonuses.push({
      id: 'muralha-dupla',
      name: 'Muralha Dupla',
      description: '2+ Xerifes na defesa travam bolas aéreas (+5 DEF).',
      defBonus: 5,
      meiBonus: 0,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 3. Linha de Ferro (formação com 5 defensores + Xerife)
  if (defCount >= 5 && xerifesDef >= 1) {
    bonuses.push({
      id: 'linha-de-ferro',
      name: 'Linha de Ferro',
      description: '5 defensores liderados por Xerife (+6 DEF).',
      defBonus: 6,
      meiBonus: 0,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 4. Meio-Campo de Guerra
  if (caes >= 1 && motorzinhos >= 1) {
    bonuses.push({
      id: 'meio-de-guerra',
      name: 'Meio de Guerra',
      description: 'Cão de Guarda + Motorzinho engolem a intermediária (+4 DEF, +3 MEI).',
      defBonus: 4,
      meiBonus: 3,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 5. Regência Total
  if (maestros >= 2) {
    bonuses.push({
      id: 'regencia-total',
      name: 'Regência Total',
      description: '2+ Maestros monopolizam a posse de bola (+5 MEI).',
      defBonus: 0,
      meiBonus: 5,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 6. Conexão Relâmpago
  if (maestros >= 1 && velocistas >= 1) {
    bonuses.push({
      id: 'conexao-relampago',
      name: 'Conexão Relâmpago',
      description: 'Maestro + Velocista aceleram transições (+1 MEI, +5 ATA).',
      defBonus: 0,
      meiBonus: 1,
      ataBonus: 5,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 7. Jogo Apoiado
  if (maestros >= 1 && pivos >= 1) {
    bonuses.push({
      id: 'jogo-apoiado',
      name: 'Jogo Apoiado',
      description: 'Maestro + Pivô constroem tabelas na área (+2 MEI, +4 ATA).',
      defBonus: 0,
      meiBonus: 2,
      ataBonus: 4,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 8. Chuva de Cruzamentos
  if (garcons >= 1 && pivos >= 1) {
    bonuses.push({
      id: 'chuva-cruzamentos',
      name: 'Chuva de Cruzamentos',
      description: 'Garçom + Pivô transformam cruzamentos em gols (+5 ATA).',
      defBonus: 0,
      meiBonus: 0,
      ataBonus: 5,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 9. Faro de Gol
  if (garcons >= 1 && artilheiros >= 1) {
    bonuses.push({
      id: 'faro-de-gol',
      name: 'Faro de Gol',
      description: 'Garçom + Artilheiro criam chances limpas na pequena área (+5 ATA).',
      defBonus: 0,
      meiBonus: 0,
      ataBonus: 5,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 10. Tridente Letal (3+ atacantes com Velocista + Pivô/Artilheiro)
  if (ataCount >= 3 && velocistas >= 1 && (pivos >= 1 || artilheiros >= 1)) {
    bonuses.push({
      id: 'tridente-letal',
      name: 'Tridente Letal',
      description: '3+ atacantes com velocidade e presença de área (+6 ATA).',
      defBonus: 0,
      meiBonus: 0,
      ataBonus: 6,
      staminaMitigation: 0,
      lateGameBonus: 0,
    });
  }

  // 11. Pulmão de Aço
  if (motorzinhos >= 2) {
    bonuses.push({
      id: 'pulmao-de-aco',
      name: 'Pulmão de Aço',
      description: '2+ Motorzinhos reduzem queda física no 2º tempo (+2 MEI).',
      defBonus: 0,
      meiBonus: 2,
      ataBonus: 0,
      staminaMitigation: 0.45,
      lateGameBonus: 0,
    });
  }

  // 12. Estrela Fria
  if (decisivos >= 1) {
    bonuses.push({
      id: 'estrela-fria',
      name: 'Estrela Fria',
      description: 'Jogador Decisivo cresce após os 70 minutos (+3 final).',
      defBonus: 0,
      meiBonus: 0,
      ataBonus: 0,
      staminaMitigation: 0,
      lateGameBonus: 3,
    });
  }

  return bonuses;
}

/**
 * Mostra combinações que estão a apenas 1 peça de ativar (feedback de montagem estilo TFT/Balatro).
 */
export function evaluatePotentialSynergies(starters: Player[], bench: Player[]): SynergyHint[] {
  const activeIds = new Set(evaluateSynergies(starters).map((s) => s.id));
  const hints: SynergyHint[] = [];

  const hasStarter = (trait: Player['trait'], pos?: Player['position']) =>
    starters.some((p) => p.trait === trait && (!pos || p.position === pos));
  const hasBench = (trait: Player['trait'], pos?: Player['position']) =>
    bench.some((p) => p.trait === trait && (!pos || p.position === pos));

  const tryPairHint = (
    id: string,
    name: string,
    t1: Player['trait'],
    l1: string,
    t2: Player['trait'],
    l2: string,
    rewardText: string
  ) => {
    if (activeIds.has(id)) return;
    if (hasStarter(t1) && !hasStarter(t2)) {
      hints.push({
        id,
        name,
        missingText: hasBench(t2) ? `Você tem um ${l2} no banco!` : `Falta 1 ${l2} titular`,
        rewardText,
      });
    } else if (hasStarter(t2) && !hasStarter(t1)) {
      hints.push({
        id,
        name,
        missingText: hasBench(t1) ? `Você tem um ${l1} no banco!` : `Falta 1 ${l1} titular`,
        rewardText,
      });
    }
  };

  tryPairHint('conexao-relampago', 'Conexão Relâmpago', 'MAESTRO', 'Maestro', 'VELOCISTA', 'Velocista', '+1 MEI, +5 ATA');
  tryPairHint('meio-de-guerra', 'Meio de Guerra', 'VOLANTE_CAO', 'Cão de Guarda', 'MOTORZINHO', 'Motorzinho', '+4 DEF, +3 MEI');
  tryPairHint('chuva-cruzamentos', 'Chuva de Cruzamentos', 'GARCOM', 'Garçom', 'PIVO', 'Pivô', '+5 ATA');
  tryPairHint('faro-de-gol', 'Faro de Gol', 'GARCOM', 'Garçom', 'ARTILHEIRO', 'Artilheiro', '+5 ATA');
  tryPairHint('jogo-apoiado', 'Jogo Apoiado', 'MAESTRO', 'Maestro', 'PIVO', 'Pivô', '+2 MEI, +4 ATA');

  return hints.slice(0, 3);
}
