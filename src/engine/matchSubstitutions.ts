import type { Club, LiveMatchSession, MatchEvent } from './types';

/**
 * Aplica substituição seguindo regras oficiais FIFA/IFAB:
 * - Limite de 5 substituições por jogo
 * - Jogador expulso não pode ser substituído
 * - Jogador que já saiu não pode retornar na mesma partida
 * - Registra a troca na súmula oficial
 */
export function applyMatchSubstitution(
  session: LiveMatchSession,
  club: Club,
  outPlayerId: string,
  inPlayerId: string,
  minute: number
): { club: Club; session: LiveMatchSession } {
  if (session.subsUsed >= session.maxSubs) {
    throw new Error(`Limite de ${session.maxSubs} substituições atingido.`);
  }
  if (!club.starterIds.includes(outPlayerId)) {
    throw new Error('Jogador selecionado para sair não está em campo.');
  }
  if (session.sentOffIds.includes(outPlayerId)) {
    throw new Error('Jogador expulso não pode ser substituído.');
  }
  if (club.starterIds.includes(inPlayerId)) {
    throw new Error('Jogador selecionado para entrar já está em campo.');
  }
  if (session.subbedOutIds.includes(inPlayerId)) {
    throw new Error('Jogador substituído não pode retornar na mesma partida.');
  }

  const outPlayer = club.roster.find((p) => p.id === outPlayerId);
  const inPlayer = club.roster.find((p) => p.id === inPlayerId);
  if (!outPlayer || !inPlayer) {
    throw new Error('Jogador não encontrado no elenco.');
  }
  if (inPlayer.suspendedRounds > 0 || inPlayer.injuredRounds > 0) {
    throw new Error('Jogador indisponível para entrar em campo.');
  }

  const nextClub: Club = {
    ...club,
    starterIds: club.starterIds.map((id) => (id === outPlayerId ? inPlayerId : id)),
  };

  const subEvent: MatchEvent = {
    minute,
    type: 'SUB',
    clubId: club.id,
    playerId: inPlayer.id,
    playerName: inPlayer.name,
    detail: `Entra ${inPlayer.name}, sai ${outPlayer.name}`,
  };

  const nextSession: LiveMatchSession = {
    ...session,
    subsUsed: session.subsUsed + 1,
    subbedOutIds: [...session.subbedOutIds, outPlayerId],
    events: [...session.events, subEvent].sort((a, b) => a.minute - b.minute),
  };

  return { club: nextClub, session: nextSession };
}

/**
 * Auxiliar Técnico: faz substituições automáticas durante o 2º tempo
 * priorizando titulares amarelados ou desgastados, respeitando 100% as 5 trocas FIFA.
 */
export function runAssistantAutoSubs(
  session: LiveMatchSession,
  club: Club,
  minute: number,
  maxChangesThisCall = 2
): { club: Club; session: LiveMatchSession } {
  if (!club.autoSubs || session.subsUsed >= session.maxSubs) {
    return { club, session };
  }

  let curClub = club;
  let curSession = session;
  let made = 0;

  const yellowIds = new Set(
    curSession.events
      .filter((e) => e.type === 'YELLOW' && e.clubId === club.id)
      .map((e) => e.playerId)
  );

  while (made < maxChangesThisCall && curSession.subsUsed < curSession.maxSubs) {
    const starterSet = new Set(curClub.starterIds);
    const sentOffSet = new Set(curSession.sentOffIds);
    const subbedOutSet = new Set(curSession.subbedOutIds);

    const candidatesOut = curClub.roster
      .filter((p) => starterSet.has(p.id) && !sentOffSet.has(p.id) && p.position !== 'GOL')
      .map((p) => ({
        player: p,
        urgency: (yellowIds.has(p.id) ? 35 : 0) + Math.max(0, 82 - p.stamina),
        reason: yellowIds.has(p.id) ? 'amarelado' : 'cansado',
      }))
      .filter((c) => c.urgency >= 10)
      .sort((a, b) => b.urgency - a.urgency);

    let swapped = false;
    for (const cand of candidatesOut) {
      const bench = curClub.roster
        .filter(
          (b) =>
            !starterSet.has(b.id) &&
            !subbedOutSet.has(b.id) &&
            b.suspendedRounds === 0 &&
            b.injuredRounds === 0 &&
            b.position === cand.player.position &&
            b.stamina >= Math.min(72, cand.player.stamina + 8)
        )
        .sort((a, b) => b.rating + b.stamina * 0.25 - (a.rating + a.stamina * 0.25));

      if (bench.length > 0) {
        const subIn = bench[0];
        const applied = applyMatchSubstitution(curSession, curClub, cand.player.id, subIn.id, minute);
        const lastEvents = applied.session.events.map((ev) =>
          ev.type === 'SUB' &&
          ev.playerId === subIn.id &&
          ev.minute === minute &&
          !ev.detail.startsWith('[Auxiliar]')
            ? { ...ev, detail: `[Auxiliar] Entra ${subIn.name}, sai ${cand.player.name} (${cand.reason})` }
            : ev
        );
        curClub = applied.club;
        curSession = { ...applied.session, events: lastEvents };
        made++;
        swapped = true;
        break;
      }
    }
    if (!swapped) break;
  }

  return { club: curClub, session: curSession };
}
