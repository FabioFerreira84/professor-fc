import type { ClubDilemma, GameState } from './types';
import { createRng } from './rng';
import { generateYouthIntake } from '../data/defaultPack';

interface DilemmaTemplate {
  code: string;
  category: ClubDilemma['category'];
  title: string;
  description: string;
  optionA: { label: string; effectHint: string };
  optionB: { label: string; effectHint: string };
}

const DILEMMA_TEMPLATES: DilemmaTemplate[] = [
  {
    code: 'COMERCIAL_AMISTOSO',
    category: 'DIRETORIA',
    title: 'Convite para ação comercial no meio da semana',
    description:
      'Um patrocinador regional ofereceu R$ 350k para o elenco participar de um evento promocional antes da próxima rodada.',
    optionA: { label: 'Aceitar o cachê', effectHint: '+R$ 350k em caixa · -5 físico no elenco' },
    optionB: { label: 'Recusar e descansar', effectHint: '+5 físico no elenco · foco total' },
  },
  {
    code: 'COBRANCA_TORCIDA',
    category: 'TORCIDA',
    title: 'Organizada apareceu no portão do CT',
    description:
      'Representantes da arquibancada pediram mais raça no próximo jogo e cobraram postura firme do vestiário.',
    optionA: { label: 'Blindar o elenco', effectHint: '+6 moral do grupo · -250 sócios' },
    optionB: { label: 'Cobrar junto com a torcida', effectHint: '+350 sócios · -4 moral do grupo' },
  },
  {
    code: 'PROMESSA_VARZEA',
    category: 'OLHEIRO',
    title: 'Olheiro achou garoto na várzea',
    description:
      'Um observador indicou um jovem de 17 anos se destacando no torneio local. O clube formador pede R$ 150k para liberar.',
    optionA: { label: 'Investir R$ 150k', effectHint: '+1 promessa Sub-19 na base' },
    optionB: { label: 'Segurar o caixa', effectHint: 'Sem custo · mantém orçamento' },
  },
  {
    code: 'FOLGA_ELENCO',
    category: 'VESTIARIO',
    title: 'Lideranças pedem treino leve',
    description:
      'Os capitães relataram pernas pesadas da sequência de jogos e sugeriram um dia livre de regeneração.',
    optionA: { label: 'Conceder folga', effectHint: '+10 físico no elenco · -2 moral' },
    optionB: { label: 'Manter treino forte', effectHint: '+5 moral coletiva · -4 físico' },
  },
  {
    code: 'BICHO_EXTRA',
    category: 'DIRETORIA',
    title: 'Bicho extra no vestiário?',
    description:
      'A diretoria perguntou se você quer liberar R$ 180k do caixa como premiação motivacional para inflamar o grupo.',
    optionA: { label: 'Liberar R$ 180k de bicho', effectHint: '+8 moral do elenco · -R$ 180k' },
    optionB: { label: 'Manter política salarial', effectHint: 'Caixa preservado · +150 sócios' },
  },
  {
    code: 'COLETIVA_QUENTE',
    category: 'VESTIARIO',
    title: 'Coletiva antes do confronto',
    description:
      'A imprensa provocou perguntando se o time tem elenco para brigar lá em cima nesta temporada.',
    optionA: { label: 'Bancar o grupo ao vivo', effectHint: '+5 moral · +200 sócios' },
    optionB: { label: 'Discurso pés no chão', effectHint: '+4 físico · +2 moral' },
  },
];

/**
 * Gera um dilema de 1 clique a cada 4 rodadas (R3, R7, R11, R15, R19, R23, R27)
 * para manter o vestiário vivo sem virar spam de popups.
 */
export function maybeGenerateDilemma(state: GameState): ClubDilemma | null {
  if (state.seasonFinished) return null;
  if (state.currentRound < 3 || (state.currentRound - 3) % 4 !== 0) return null;

  const rng = createRng(state.seed + state.season * 997 + state.currentRound * 53);
  const tpl = rng.pick(DILEMMA_TEMPLATES);

  return {
    id: `${tpl.code}-s${state.season}-r${state.currentRound}`,
    round: state.currentRound,
    category: tpl.category,
    title: tpl.title,
    description: tpl.description,
    options: [
      { id: 'A', label: tpl.optionA.label, effectHint: tpl.optionA.effectHint },
      { id: 'B', label: tpl.optionB.label, effectHint: tpl.optionB.effectHint },
    ],
  };
}

export function resolveClubDilemma(
  state: GameState,
  optionId: 'A' | 'B'
): { state: GameState; feedback: string } {
  const dilemma = state.activeDilemma;
  if (!dilemma) {
    return { state, feedback: '' };
  }

  const code = dilemma.id.split('-s')[0];
  let feedback = 'Decisão registrada no vestiário.';

  const updatedClubs = state.clubs.map((club) => {
    if (club.id !== state.userClubId) return club;

    let budget = club.budget;
    let members = club.members ?? 12_000;
    let youthAcademy = club.youthAcademy ?? [];
    let staminaDelta = 0;
    let moraleDelta = 0;

    if (code === 'COMERCIAL_AMISTOSO') {
      if (optionId === 'A') {
        budget += 350_000;
        staminaDelta = -5;
        feedback = 'Ação comercial fechada: +R$ 350k no caixa (-5 físico no elenco).';
      } else {
        staminaDelta = 5;
        feedback = 'Foco no campo: elenco recuperou +5 de físico.';
      }
    } else if (code === 'COBRANCA_TORCIDA') {
      if (optionId === 'A') {
        moraleDelta = 6;
        members = Math.max(2_000, members - 250);
        feedback = 'Você blindou o vestiário: +6 moral no grupo (-250 sócios).';
      } else {
        moraleDelta = -4;
        members += 350;
        feedback = 'Arquibancada fechada com você: +350 sócios (-4 moral no grupo).';
      }
    } else if (code === 'PROMESSA_VARZEA') {
      if (optionId === 'A' && budget >= 150_000) {
        budget -= 150_000;
        const acLv = Math.min(5, (club.facilities?.academy ?? 1) + 1);
        const [newGem] = generateYouthIntake(
          club.id,
          state.season,
          acLv,
          state.seed + state.currentRound * 409
        );
        youthAcademy = [...youthAcademy, newGem];
        feedback = `${newGem.name} (${newGem.position}, Pot. ${newGem.potential}) chegou na Base Sub-19!`;
      } else if (optionId === 'A') {
        feedback = 'Caixa insuficiente (precisa de R$ 150k) — olheiro agradeceu o retorno.';
      } else {
        feedback = 'Orçamento preservado. O olheiro seguiu monitorando outros nomes.';
      }
    } else if (code === 'FOLGA_ELENCO') {
      if (optionId === 'A') {
        staminaDelta = 10;
        moraleDelta = -2;
        feedback = 'Dia de regeneração aprovado: +10 físico no elenco (-2 moral).';
      } else {
        moraleDelta = 5;
        staminaDelta = -4;
        feedback = 'Treino fechado puxado: +5 moral coletiva (-4 físico).';
      }
    } else if (code === 'BICHO_EXTRA') {
      if (optionId === 'A' && budget >= 180_000) {
        budget -= 180_000;
        moraleDelta = 8;
        feedback = 'Bicho liberado! Moral do elenco subiu +8.';
      } else if (optionId === 'A') {
        feedback = 'Caixa insuficiente para o bicho extra agora.';
      } else {
        members += 150;
        feedback = 'Gestão responsável elogiada pela torcida (+150 sócios).';
      }
    } else if (code === 'COLETIVA_QUENTE') {
      if (optionId === 'A') {
        moraleDelta = 5;
        members += 200;
        feedback = 'Coletiva repercutiu bem: +5 moral e +200 sócios!';
      } else {
        staminaDelta = 4;
        moraleDelta = 2;
        feedback = 'Discurso sereno manteve o elenco concentrado (+4 físico, +2 moral).';
      }
    }

    const roster = club.roster.map((p) => ({
      ...p,
      stamina: Math.max(40, Math.min(100, p.stamina + staminaDelta)),
      morale: Math.max(25, Math.min(100, p.morale + moraleDelta)),
    }));

    return {
      ...club,
      budget,
      members,
      youthAcademy,
      roster,
    };
  });

  return {
    state: {
      ...state,
      clubs: updatedClubs,
      activeDilemma: null,
    },
    feedback,
  };
}
