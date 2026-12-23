import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Tv } from 'lucide-react';
import type {
  Club,
  LateGameOrder,
  MatchEvent,
  MatchWeather,
} from '../engine/types';
import {
  buildFormationSlots,
  clamp,
  computeBallTarget,
  getTacticalShift,
  hash01,
  resolveMatchKits,
  type KitColors,
  type PitchSlot,
} from './matchPitchLogic';

export interface MatchPitch2DProps {
  homeClub: Club;
  awayClub: Club;
  userClubId: string;
  events: MatchEvent[];
  homePossession: number;
  displayMinute: number;
  isAnimating: boolean;
  simSpeed?: 1 | 2 | 4;
  phase?: 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'DECISION_75' | 'FINISHED';
  lateOrder?: LateGameOrder;
  weather?: MatchWeather;
  roundSeed?: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface ActiveHighlight {
  event: MatchEvent;
  startedAt: number;
  durationMs: number;
}

function eventKey(ev: MatchEvent): string {
  return `${ev.minute}-${ev.type}-${ev.clubId}-${ev.playerId}`;
}

export function MatchPitch2D({
  homeClub,
  awayClub,
  userClubId,
  events,
  homePossession,
  displayMinute,
  isAnimating,
  simSpeed = 1,
  phase,
  lateOrder,
  weather = 'SOL',
  roundSeed = 1,
}: MatchPitch2DProps) {
  const [collapsed, setCollapsed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Slots das formações dos dois times
  const homeSlots = useMemo(
    () => buildFormationSlots(homeClub.formation, 'home'),
    [homeClub.formation]
  );
  const awaySlots = useMemo(
    () => buildFormationSlots(awayClub.formation, 'away'),
    [awayClub.formation]
  );

  // Cores com contraste garantido entre mandante, visitante e gramado
  const kits = useMemo(
    () =>
      resolveMatchKits(
        homeClub.primaryColor,
        homeClub.secondaryColor,
        awayClub.primaryColor,
        awayClub.secondaryColor
      ),
    [
      homeClub.primaryColor,
      homeClub.secondaryColor,
      awayClub.primaryColor,
      awayClub.secondaryColor,
    ]
  );

  // Conta expulsões visíveis até o minuto atual
  const redCardsHome = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.type === 'RED' &&
          ev.clubId === homeClub.id &&
          (!isAnimating || ev.minute <= displayMinute)
      ).length,
    [events, homeClub.id, isAnimating, displayMinute]
  );

  const redCardsAway = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.type === 'RED' &&
          ev.clubId === awayClub.id &&
          (!isAnimating || ev.minute <= displayMinute)
      ).length,
    [events, awayClub.id, isAnimating, displayMinute]
  );

  // Estado mutável da animação (sem disparar re-renders do React a 60fps)
  const animStateRef = useRef<{
    homePos: Vec2[];
    awayPos: Vec2[];
    ball: Vec2;
    ballTrail: Vec2[];
    clockSec: number;
    lastFrameTs: number;
    seenEventKeys: Set<string>;
    queue: MatchEvent[];
    activeHighlight: ActiveHighlight | null;
    matchSignature: string;
  }>({
    homePos: homeSlots.map((s) => ({ x: s.baseX, y: s.baseY })),
    awayPos: awaySlots.map((s) => ({ x: s.baseX, y: s.baseY })),
    ball: { x: 0.5, y: 0.5 },
    ballTrail: [],
    clockSec: 0,
    lastFrameTs: 0,
    seenEventKeys: new Set<string>(),
    queue: [],
    activeHighlight: null,
    matchSignature: '',
  });

  // Referência de props mais recentes para o loop rAF
  const latestPropsRef = useRef({
    homeClub,
    awayClub,
    userClubId,
    homeSlots,
    awaySlots,
    kits,
    homePossession,
    displayMinute,
    isAnimating,
    simSpeed,
    phase,
    lateOrder,
    weather,
    roundSeed,
    redCardsHome,
    redCardsAway,
  });

  latestPropsRef.current = {
    homeClub,
    awayClub,
    userClubId,
    homeSlots,
    awaySlots,
    kits,
    homePossession,
    displayMinute,
    isAnimating,
    simSpeed,
    phase,
    lateOrder,
    weather,
    roundSeed,
    redCardsHome,
    redCardsAway,
  };

  // Reseta estado visual quando muda a partida
  const matchSignature = `${homeClub.id}-vs-${awayClub.id}-${roundSeed}`;
  useEffect(() => {
    const st = animStateRef.current;
    if (st.matchSignature !== matchSignature) {
      st.matchSignature = matchSignature;
      st.homePos = homeSlots.map((s) => ({ x: s.baseX, y: s.baseY }));
      st.awayPos = awaySlots.map((s) => ({ x: s.baseX, y: s.baseY }));
      st.ball = { x: 0.5, y: 0.5 };
      st.ballTrail = [];
      st.clockSec = 0;
      st.seenEventKeys = new Set<string>();
      st.queue = [];
      st.activeHighlight = null;

      // Se a partida já entrou finalizada (ex: usuário abriu pós-jogo), marca eventos como vistos
      if (!isAnimating) {
        for (const ev of events) {
          st.seenEventKeys.add(eventKey(ev));
        }
      }
    }
  }, [matchSignature, homeSlots, awaySlots, isAnimating, events]);

  // Enfileira novos eventos conforme displayMinute avança durante a partida ao vivo
  useEffect(() => {
    const st = animStateRef.current;
    if (!isAnimating) {
      // Ao pausar ou pular animação, limpa fila pendente
      st.queue = [];
      for (const ev of events) {
        if (ev.minute <= displayMinute) {
          st.seenEventKeys.add(eventKey(ev));
        }
      }
      return;
    }

    for (const ev of events) {
      if (ev.minute > displayMinute) continue;
      const key = eventKey(ev);
      if (st.seenEventKeys.has(key)) continue;
      st.seenEventKeys.add(key);

      // Prioriza gols e cartões vermelhos; outros eventos entram na fila se ela estiver curta
      if (ev.type === 'GOAL' || ev.type === 'RED') {
        st.queue.unshift(ev);
      } else if (st.queue.length < 3) {
        st.queue.push(ev);
      }
    }
  }, [events, displayMinute, isAnimating]);

  // Loop de desenho Canvas HiDPI (roda a 60fps apenas quando animando ou exibindo highlight)
  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 640;
    let height = 340;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      width = Math.round(rect.width);
      // Proporção de campo horizontal (aprox 1.95:1 no desktop, 1.65:1 no mobile)
      const aspect = width < 480 ? 1.62 : 1.98;
      height = Math.round(clamp(width / aspect, 190, 320));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();

    const drawFrame = (now: number) => {
      const props = latestPropsRef.current;
      const st = animStateRef.current;

      const dt = st.lastFrameTs > 0 ? Math.min((now - st.lastFrameTs) / 1000, 0.05) : 0.016;
      st.lastFrameTs = now;

      const speedFactor = props.simSpeed === 4 ? 1.8 : props.simSpeed === 2 ? 1.35 : 1;

      if (props.isAnimating) {
        st.clockSec += dt * speedFactor;
      }

      // Gerencia highlight ativo (gol / cartão / lesão / sub)
      if (st.activeHighlight) {
        const elapsed = now - st.activeHighlight.startedAt;
        if (elapsed >= st.activeHighlight.durationMs) {
          st.activeHighlight = null;
        }
      }

      if (!st.activeHighlight && st.queue.length > 0 && props.isAnimating) {
        const nextEv = st.queue.shift()!;
        const baseDur =
          nextEv.type === 'GOAL'
            ? 1450
            : nextEv.type === 'RED'
            ? 1100
            : 850;
        const durationMs = Math.round(
          baseDur / (props.simSpeed === 4 ? 1.9 : props.simSpeed === 2 ? 1.35 : 1)
        );
        st.activeHighlight = {
          event: nextEv,
          startedAt: now,
          durationMs,
        };
      }

      const highlightProgress = st.activeHighlight
        ? clamp(
            (now - st.activeHighlight.startedAt) / st.activeHighlight.durationMs,
            0,
            1
          )
        : 0;

      // Calcula alvo da bola
      const ballTarget = props.isAnimating
        ? computeBallTarget({
            minute: props.displayMinute,
            phaseTimeSec: st.clockSec,
            homePossession: props.homePossession,
            seed: props.roundSeed,
            homeClubId: props.homeClub.id,
            activeEvent: st.activeHighlight?.event ?? null,
            eventProgress: highlightProgress,
          })
        : {
            x: 0.5,
            y: 0.5,
            ownerSide: 'home' as const,
            ownerSlotIndex: 7,
            isShot: false,
            isGoal: false,
          };

      // Atualiza posição suave da bola
      const ballLerp = props.isAnimating
        ? ballTarget.isShot
          ? clamp(dt * 16, 0, 1)
          : clamp(dt * 7.5 * speedFactor, 0, 1)
        : clamp(dt * 8, 0, 1);

      st.ball.x += (ballTarget.x - st.ball.x) * ballLerp;
      st.ball.y += (ballTarget.y - st.ball.y) * ballLerp;

      if (props.isAnimating) {
        st.ballTrail.push({ x: st.ball.x, y: st.ball.y });
        const maxTrail = ballTarget.isShot ? 12 : 6;
        while (st.ballTrail.length > maxTrail) {
          st.ballTrail.shift();
        }
      } else {
        st.ballTrail = [];
      }

      // Deslocamento tático conforme estilo + ordem aos 75'
      const userIsHome = props.homeClub.id === props.userClubId;
      const homeShift = getTacticalShift(
        props.homeClub.playStyle,
        userIsHome ? props.lateOrder : undefined
      );
      const awayShift = getTacticalShift(
        props.awayClub.playStyle,
        !userIsHome ? props.lateOrder : undefined
      );

      // Atualiza posição dos 22 jogadores com suavização (lerp)
      const updateTeam = (
        positions: Vec2[],
        slots: PitchSlot[],
        side: 'home' | 'away',
        tacticalShift: number
      ) => {
        const dir = side === 'home' ? 1 : -1;
        const ballBiasX = (st.ball.x - 0.5) * 0.36;
        const ballBiasY = (st.ball.y - 0.5) * 0.24;

        for (let i = 0; i < slots.length; i++) {
          const slot = slots[i];
          if (!positions[i]) {
            positions[i] = { x: slot.baseX, y: slot.baseY };
          }

          let targetX = slot.baseX;
          let targetY = slot.baseY;

          if (props.isAnimating) {
            if (slot.position === 'GOL') {
              // Goleiro acompanha o Y da bola na pequena área
              targetX = slot.baseX + (st.ball.x - 0.5) * 0.03;
              targetY = clamp(0.5 + (st.ball.y - 0.5) * 0.26, 0.36, 0.64);
            } else if (
              ballTarget.ownerSide === side &&
              ballTarget.ownerSlotIndex === i &&
              !ballTarget.isShot
            ) {
              // Portador da bola conduz próximo à bola
              targetX = clamp(st.ball.x - dir * 0.014, 0.08, 0.92);
              targetY = clamp(st.ball.y, 0.09, 0.91);
            } else {
              // Demais jogadores se compactam em bloco + micro-oscilação orgânica
              const swayX =
                Math.sin(st.clockSec * 1.9 + i * 1.7 + (side === 'home' ? 0 : 3.1)) *
                0.018;
              const swayY =
                Math.cos(st.clockSec * 2.1 + i * 2.3 + (side === 'home' ? 1.2 : 4.4)) *
                0.022;

              const posWeight =
                slot.position === 'DEF' ? 0.65 : slot.position === 'MEI' ? 1.0 : 0.92;
              targetX = clamp(
                slot.baseX +
                  dir * tacticalShift * posWeight +
                  ballBiasX * posWeight +
                  swayX,
                0.08,
                0.92
              );
              targetY = clamp(slot.baseY + ballBiasY * 0.7 + swayY, 0.08, 0.92);
            }
          }

          const pLerp = clamp(dt * (props.isAnimating ? 5.2 * speedFactor : 8), 0, 1);
          positions[i].x += (targetX - positions[i].x) * pLerp;
          positions[i].y += (targetY - positions[i].y) * pLerp;
        }
      };

      updateTeam(st.homePos, props.homeSlots, 'home', homeShift);
      updateTeam(st.awayPos, props.awaySlots, 'away', awayShift);

      // --- RENDERIZAÇÃO CANVAS ---
      ctx.save();
      ctx.scale(dpr, dpr);

      const padX = Math.max(18, Math.round(width * 0.04));
      const padY = Math.max(12, Math.round(height * 0.055));
      const fieldX = padX;
      const fieldY = padY;
      const fieldW = width - padX * 2;
      const fieldH = height - padY * 2;

      // Fundo externo (beira do campo)
      ctx.fillStyle = '#0d1b13';
      ctx.fillRect(0, 0, width, height);

      // Listras alternadas do gramado
      const stripeCount = 10;
      const stripeW = fieldW / stripeCount;
      for (let s = 0; s < stripeCount; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#1b4d2e' : '#174328';
        ctx.fillRect(fieldX + s * stripeW, fieldY, stripeW + 0.5, fieldH);
      }

      // Efeito de refletor / Caldeirão
      if (props.weather === 'CALDEIRAO') {
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          fieldH * 0.2,
          width * 0.5,
          height * 0.5,
          width * 0.65
        );
        grad.addColorStop(0, 'rgba(249, 115, 22, 0.06)');
        grad.addColorStop(1, 'rgba(11, 18, 14, 0.34)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else {
        // Vinheta sutil de estádio
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          fieldH * 0.3,
          width * 0.5,
          height * 0.5,
          width * 0.68
        );
        grad.addColorStop(0, 'rgba(255,255,255,0.02)');
        grad.addColorStop(1, 'rgba(6,12,9,0.28)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Linhas brancas do campo
      ctx.strokeStyle = 'rgba(232, 245, 236, 0.68)';
      ctx.lineWidth = 1.5;

      // Contorno externo
      ctx.strokeRect(fieldX, fieldY, fieldW, fieldH);

      // Linha de meio-campo
      const midX = fieldX + fieldW / 2;
      const midY = fieldY + fieldH / 2;
      ctx.beginPath();
      ctx.moveTo(midX, fieldY);
      ctx.lineTo(midX, fieldY + fieldH);
      ctx.stroke();

      // Círculo central
      const centerR = Math.min(fieldW, fieldH) * 0.17;
      ctx.beginPath();
      ctx.arc(midX, midY, centerR, 0, Math.PI * 2);
      ctx.stroke();

      // Ponto central
      ctx.fillStyle = 'rgba(232, 245, 236, 0.85)';
      ctx.beginPath();
      ctx.arc(midX, midY, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Grandes e pequenas áreas
      const penW = fieldW * 0.155;
      const penH = fieldH * 0.56;
      const penY = midY - penH / 2;

      const boxW = fieldW * 0.055;
      const boxH = fieldH * 0.27;
      const boxY = midY - boxH / 2;

      // Área esquerda (Mandante defende)
      ctx.strokeRect(fieldX, penY, penW, penH);
      ctx.strokeRect(fieldX, boxY, boxW, boxH);
      // Arco esquerda
      ctx.beginPath();
      ctx.arc(fieldX + penW * 0.72, midY, centerR * 0.72, -0.68, 0.68);
      ctx.stroke();
      // Marca pênalti esquerda
      ctx.beginPath();
      ctx.arc(fieldX + penW * 0.72, midY, 2, 0, Math.PI * 2);
      ctx.fill();

      // Área direita (Visitante defende)
      ctx.strokeRect(fieldX + fieldW - penW, penY, penW, penH);
      ctx.strokeRect(fieldX + fieldW - boxW, boxY, boxW, boxH);
      // Arco direita
      ctx.beginPath();
      ctx.arc(
        fieldX + fieldW - penW * 0.72,
        midY,
        centerR * 0.72,
        Math.PI - 0.68,
        Math.PI + 0.68
      );
      ctx.stroke();
      // Marca pênalti direita
      ctx.beginPath();
      ctx.arc(fieldX + fieldW - penW * 0.72, midY, 2, 0, Math.PI * 2);
      ctx.fill();

      // Balizas / Redes (esquerda e direita)
      const goalDepth = Math.max(7, padX * 0.45);
      const goalH = fieldH * 0.21;
      const goalY = midY - goalH / 2;

      const goalShakeLeft =
        ballTarget.isGoal && st.activeHighlight?.event.clubId === props.awayClub.id
          ? Math.sin(now * 0.06) * 3
          : 0;
      const goalShakeRight =
        ballTarget.isGoal && st.activeHighlight?.event.clubId === props.homeClub.id
          ? Math.sin(now * 0.06) * 3
          : 0;

      // Gol esquerdo
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.fillRect(fieldX - goalDepth + goalShakeLeft, goalY, goalDepth, goalH);
      ctx.strokeRect(fieldX - goalDepth + goalShakeLeft, goalY, goalDepth, goalH);

      // Gol direito
      ctx.fillRect(fieldX + fieldW, goalY, goalDepth + goalShakeRight, goalH);
      ctx.strokeRect(fieldX + fieldW, goalY, goalDepth + goalShakeRight, goalH);

      // Helper para converter coordenada normalizada [0..1] para pixels no campo
      const toPx = (nx: number, ny: number) => ({
        px: fieldX + nx * fieldW,
        py: fieldY + ny * fieldH,
      });

      // Desenha os jogadores de um time
      const radius = clamp(Math.round(fieldH * 0.044), 7, 10.5);

      const drawTeam = (
        positions: Vec2[],
        slots: PitchSlot[],
        kit: KitColors,
        side: 'home' | 'away',
        redCount: number
      ) => {
        // Expulsões removem visualmente últimos jogadores de linha (nunca o goleiro)
        const visibleLimit = Math.max(7, slots.length - redCount);

        for (let i = 0; i < visibleLimit; i++) {
          const slot = slots[i];
          const pos = positions[i];
          if (!slot || !pos) continue;

          const { px, py } = toPx(pos.x, pos.y);
          const isGk = slot.position === 'GOL';
          const isOwner =
            props.isAnimating &&
            ballTarget.ownerSide === side &&
            ballTarget.ownerSlotIndex === i;

          // Anel pulsante no jogador com a posse
          if (isOwner) {
            ctx.strokeStyle = 'rgba(245, 197, 66, 0.75)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(px, py, radius + 3.5 + Math.sin(now * 0.012) * 1.2, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Sombra no gramado
          ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
          ctx.beginPath();
          ctx.ellipse(px, py + radius * 0.65, radius * 0.85, radius * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();

          // Corpo da bolinha
          ctx.fillStyle = isGk ? kit.gkFill : kit.fill;
          ctx.strokeStyle = isGk ? '#0b120e' : kit.stroke;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Número da camisa
          ctx.fillStyle = isGk ? kit.gkText : kit.text;
          ctx.font = `700 ${Math.max(8, Math.round(radius * 0.95))}px "IBM Plex Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(slot.shirtNumber), px, py + 0.5);
        }
      };

      drawTeam(st.homePos, props.homeSlots, props.kits.home, 'home', props.redCardsHome);
      drawTeam(st.awayPos, props.awaySlots, props.kits.away, 'away', props.redCardsAway);

      // Rastro da bola
      if (st.ballTrail.length > 1) {
        for (let t = 0; t < st.ballTrail.length - 1; t++) {
          const p0 = toPx(st.ballTrail[t].x, st.ballTrail[t].y);
          const p1 = toPx(st.ballTrail[t + 1].x, st.ballTrail[t + 1].y);
          const alpha = ((t + 1) / st.ballTrail.length) * (ballTarget.isShot ? 0.65 : 0.28);
          ctx.strokeStyle = ballTarget.isShot
            ? `rgba(245, 197, 66, ${alpha.toFixed(2)})`
            : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
          ctx.lineWidth = ballTarget.isShot ? 3 : 1.6;
          ctx.beginPath();
          ctx.moveTo(p0.px, p0.py);
          ctx.lineTo(p1.px, p1.py);
          ctx.stroke();
        }
      }

      // Bola
      const ballPx = toPx(st.ball.x, st.ball.y);
      const ballR = clamp(Math.round(radius * 0.52), 4, 5.5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(ballPx.px + 1, ballPx.py + ballR * 0.7, ballR * 0.95, ballR * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ballPx.px, ballPx.py, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Efeito expansivo no gol
      if (ballTarget.isGoal && st.activeHighlight?.event.type === 'GOAL') {
        const ringR = 12 + highlightProgress * 42;
        const ringAlpha = clamp(1 - highlightProgress, 0, 1) * 0.8;
        ctx.strokeStyle = `rgba(245, 197, 66, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ballPx.px, ballPx.py, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Efeito de Chuva Pesada
      if (props.weather === 'CHUVA') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
        ctx.lineWidth = 1;
        const dropCount = 34;
        for (let d = 0; d < dropCount; d++) {
          const rx = hash01(d * 19.3 + Math.floor(st.clockSec * 12)) * width;
          const ry = hash01(d * 41.7 + Math.floor(st.clockSec * 12) + 5) * height;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 11);
          ctx.stroke();
        }
      }

      // Banner overlay para Highlight ativo (GOOOL, Cartão, Lesão, Sub)
      if (st.activeHighlight && props.isAnimating) {
        const ev = st.activeHighlight.event;
        const isUserEv = ev.clubId === props.userClubId;
        const clubShort =
          ev.clubId === props.homeClub.id
            ? props.homeClub.shortName
            : props.awayClub.shortName;

        let title = '';
        let subtitle = '';
        let bg = 'rgba(11, 18, 14, 0.88)';
        let border = '#f5c542';
        let accent = '#f5c542';

        if (ev.type === 'GOAL') {
          title = `GOOOL! ${clubShort} · ${ev.minute}'`;
          subtitle = ev.assistPlayerName
            ? `${ev.playerName} (assist. ${ev.assistPlayerName})`
            : ev.playerName;
          bg = isUserEv ? 'rgba(20, 62, 37, 0.92)' : 'rgba(72, 20, 26, 0.92)';
          border = isUserEv ? '#2e9e5b' : '#dc3545';
          accent = isUserEv ? '#6fd193' : '#f07b86';
        } else if (ev.type === 'RED') {
          title = `EXPULSÃO! ${clubShort} · ${ev.minute}'`;
          subtitle = ev.playerName;
          bg = 'rgba(65, 16, 22, 0.90)';
          border = '#dc3545';
          accent = '#f07b86';
        } else if (ev.type === 'YELLOW') {
          title = `AMARELO · ${clubShort} ${ev.minute}'`;
          subtitle = ev.playerName;
          border = '#f5c542';
          accent = '#f5c542';
        } else if (ev.type === 'INJURY') {
          title = `LESÃO · ${clubShort} ${ev.minute}'`;
          subtitle = ev.playerName;
          border = '#f97316';
          accent = '#fdba74';
        } else if (ev.type === 'SUB') {
          title = `SUBSTITUIÇÃO · ${clubShort} ${ev.minute}'`;
          subtitle = ev.playerName;
          border = '#38bdf8';
          accent = '#7dd3fc';
        }

        const bannerW = Math.min(width - 24, ev.type === 'GOAL' ? 290 : 230);
        const bannerH = ev.type === 'GOAL' ? 46 : 38;
        const bx = (width - bannerW) / 2;
        const by = ev.type === 'GOAL' ? 14 : height - bannerH - 12;

        ctx.fillStyle = bg;
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(bx, by, bannerW, bannerH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = accent;
        ctx.font = `800 ${ev.type === 'GOAL' ? 13 : 11}px "Barlow Condensed", "IBM Plex Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, width / 2, by + (ev.type === 'GOAL' ? 15 : 13));

        ctx.fillStyle = '#ffffff';
        ctx.font = `600 ${ev.type === 'GOAL' ? 11 : 10}px "IBM Plex Sans", sans-serif`;
        ctx.fillText(subtitle, width / 2, by + (ev.type === 'GOAL' ? 32 : 27));
      }

      // Overlay discreto quando pausado (Intervalo / 75' / Fim de Jogo)
      if (!props.isAnimating) {
        const statusText =
          props.phase === 'HALFTIME'
            ? "INTERVALO · 45'"
            : props.phase === 'DECISION_75'
            ? "RETA FINAL · 75'"
            : 'FIM DE JOGO';

        const pillW = 148;
        const pillH = 26;
        const px = (width - pillW) / 2;
        const py = (height - pillH) / 2;

        ctx.fillStyle = 'rgba(9, 15, 11, 0.84)';
        ctx.strokeStyle =
          props.phase === 'HALFTIME' || props.phase === 'DECISION_75'
            ? '#f5c542'
            : '#2e4437';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle =
          props.phase === 'HALFTIME' || props.phase === 'DECISION_75'
            ? '#f5c542'
            : '#9ab0a2';
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(statusText, width / 2, py + pillH / 2 + 0.5);
      }

      ctx.restore();

      // Continua o loop somente enquanto a partida estiver animando
      if (props.isAnimating) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const observer = new ResizeObserver(() => {
      resize();
      if (!latestPropsRef.current.isAnimating) {
        drawFrame(performance.now());
      }
    });
    observer.observe(container);

    // Dispara 1 frame imediato (ou inicia o loop contínuo se animando)
    animStateRef.current.lastFrameTs = performance.now();
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    collapsed,
    isAnimating,
    phase,
    homeClub.formation,
    awayClub.formation,
    homeClub.id,
    awayClub.id,
    redCardsHome,
    redCardsAway,
    weather,
  ]);

  return (
    <div className="bg-[#0d1510] border border-[#24382c] rounded-md overflow-hidden">
      {/* Cabeçalho compacto de transmissão 2D */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#101c15] border-b border-[#1f3227]">
        <div className="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] font-scoreboard min-w-0">
          <span className="inline-flex items-center gap-1 text-[#6fd193] font-bold uppercase shrink-0">
            <Tv className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Campo 2D</span>
          </span>

          <span className="inline-flex items-center gap-1.5 text-white truncate">
            <span
              className="w-2.5 h-2.5 rounded-full border shrink-0"
              style={{ backgroundColor: kits.home.fill, borderColor: kits.home.stroke }}
            />
            <strong className={homeClub.id === userClubId ? 'text-[#f5c542]' : 'text-white'}>
              {homeClub.shortName}
            </strong>
            <span className="text-[#6f8678]">{homeClub.formation}</span>
            {redCardsHome > 0 && (
              <span className="px-1 rounded-xs bg-[#dc3545] text-white text-[9px] font-bold">
                -{redCardsHome}
              </span>
            )}
          </span>

          <span className="text-[#4a6153]">×</span>

          <span className="inline-flex items-center gap-1.5 text-white truncate">
            <span
              className="w-2.5 h-2.5 rounded-full border shrink-0"
              style={{ backgroundColor: kits.away.fill, borderColor: kits.away.stroke }}
            />
            <strong className={awayClub.id === userClubId ? 'text-[#f5c542]' : 'text-white'}>
              {awayClub.shortName}
            </strong>
            <span className="text-[#6f8678]">{awayClub.formation}</span>
            {redCardsAway > 0 && (
              <span className="px-1 rounded-xs bg-[#dc3545] text-white text-[9px] font-bold">
                -{redCardsAway}
              </span>
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#16251c] hover:bg-[#1e3226] border border-[#2a4033] text-[10px] font-scoreboard text-[#9ab0a2] hover:text-white cursor-pointer shrink-0"
          title={collapsed ? 'Expandir campo 2D' : 'Recolher campo 2D'}
        >
          {collapsed ? (
            <>
              Mostrar <ChevronDown className="w-3 h-3" />
            </>
          ) : (
            <>
              Ocultar <ChevronUp className="w-3 h-3" />
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div ref={containerRef} className="w-full relative select-none">
          <canvas
            ref={canvasRef}
            className="block w-full"
            aria-label={`Transmissão 2D: ${homeClub.name} contra ${awayClub.name}`}
          />
        </div>
      )}
    </div>
  );
}
