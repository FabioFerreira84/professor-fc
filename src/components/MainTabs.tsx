import { lazy, Suspense } from 'react';
import type { Club, CupStage, GameState, LiveMatchSession, StandingRow } from '../engine/types';
import type { ContinentalStage } from '../engine/continentalEngine';
import { getReputationProjection } from '../engine/seasonEngine';
import { buildStaffBriefing } from '../engine/staffBriefing';
import { SquadTab } from './SquadTab';
import type { NextOpponentInfo, TabKey } from './AppHeader';
import type { InspectedPlayerContext } from './PlayerSheetModal';
import type { useGameActions } from '../hooks/useGameActions';
import type { useMatchFlow } from '../hooks/useMatchFlow';

const RoundTab = lazy(() => import('./RoundTab').then((m) => ({ default: m.RoundTab })));
const StandingsTab = lazy(() =>
  import('./StandingsTab').then((m) => ({ default: m.StandingsTab }))
);
const HallOfFameTab = lazy(() =>
  import('./HallOfFameTab').then((m) => ({ default: m.HallOfFameTab }))
);
const MarketTab = lazy(() =>
  import('./MarketTab').then((m) => ({ default: m.MarketTab }))
);
const ClubTab = lazy(() => import('./ClubTab').then((m) => ({ default: m.ClubTab })));
const CupTab = lazy(() => import('./CupTab').then((m) => ({ default: m.CupTab })));

interface MainTabsProps {
  activeTab: TabKey;
  game: GameState;
  userClub: Club;
  userRank: number;
  nextOpponent?: NextOpponentInfo;
  standings: StandingRow[];
  liveSession: LiveMatchSession | null;
  pendingCupStage: CupStage | null;
  pendingContinentalStage: ContinentalStage | null;
  actions: ReturnType<typeof useGameActions>;
  match: ReturnType<typeof useMatchFlow>;
  onSelectTab: (tab: TabKey) => void;
  onInspectPlayer: (ctx: InspectedPlayerContext) => void;
}

export function MainTabs({
  activeTab,
  game,
  userClub,
  userRank,
  nextOpponent,
  standings,
  liveSession,
  pendingCupStage,
  pendingContinentalStage,
  actions,
  match,
  onSelectTab,
  onInspectPlayer,
}: MainTabsProps) {
  return (
    <>
      {activeTab === 'squad' && (
        <SquadTab
          club={userClub}
          nextOpponent={nextOpponent}
          h2hRecord={nextOpponent ? game.h2hHistory?.[nextOpponent.club.id] : undefined}
          userRank={userRank}
          opponentRank={
            nextOpponent
              ? standings.findIndex((r) => r.clubId === nextOpponent.club.id) + 1
              : undefined
          }
          onChangeFormation={actions.handleChangeFormation}
          onChangePlayStyle={actions.handleChangePlayStyle}
          onChangePressing={actions.handleChangePressing}
          onChangeAttackFocus={actions.handleChangeAttackFocus}
          onChangeWeeklyTraining={actions.handleChangeWeeklyTraining}
          onToggleAutoSubs={actions.handleToggleAutoSubs}
          onChangeSetPieceTaker={actions.handleChangeSetPieceTaker}
          onChangeCaptain={actions.handleChangeCaptain}
          onToggleStarter={actions.handleToggleStarter}
          onAutoPick={actions.handleAutoPick}
          onInspectPlayer={(player) =>
            onInspectPlayer({ player, clubName: userClub.name, isOwnClub: true })
          }
          staffBriefing={buildStaffBriefing(game)}
          onInspectBriefingTarget={onInspectPlayer}
          onNavigateTab={onSelectTab}
        />
      )}

      <Suspense
        fallback={
          <div className="bg-[#121c16] border border-[#24362b] rounded-md p-8 text-center text-xs font-scoreboard text-[#8ea396]">
            Carregando módulo...
          </div>
        }
      >
        {activeTab === 'club' && (
          <ClubTab
            club={userClub}
            season={game.season}
            currentRound={game.currentRound}
            totalRounds={game.totalRounds}
            boardConfidence={game.boardConfidence ?? 75}
            boardObjectives={game.boardObjectives ?? []}
            reputationProjection={getReputationProjection(game, userClub)}
            onUpgradeFacility={actions.handleUpgradeFacility}
            onPromoteYouth={actions.handlePromoteYouth}
            onSelectSponsor={actions.handleSelectSponsor}
            onChangeTicketPricing={actions.handleChangeTicketPricing}
            onRenewContract={actions.handleRenewContract}
            onInspectPlayer={(player) =>
              onInspectPlayer({ player, clubName: `${userClub.name} (Sub-19)`, isOwnClub: true })
            }
            feedback={null}
          />
        )}
        {activeTab === 'market' && (
          <MarketTab
            game={game}
            onBuyPlayer={actions.handleBuyPlayer}
            onSellPlayer={actions.handleSellPlayer}
            onSignFreeAgent={actions.handleSignFreeAgent}
            onSignRivalYouth={actions.handleSignRivalYouth}
            onLoanInPlayer={actions.handleLoanIn}
            onLoanOutPlayer={actions.handleLoanOut}
            onReturnLoanedPlayer={actions.handleReturnLoaned}
            onBuyLoanedPlayer={actions.handleBuyLoaned}
            onSignPreContract={actions.handleSignPreContract}
            onToggleTransferWindowMode={actions.handleToggleTransferWindowMode}
            onBidAuction={actions.handleBidAuction}
            onWithdrawAuction={actions.handleWithdrawAuction}
            onToggleWatchlist={actions.handleToggleWatchlist}
            onInspectPlayer={(player, clubName, isOwnClub, opportunityTag, discountPct) =>
              onInspectPlayer({ player, clubName, isOwnClub, opportunityTag, discountPct })
            }
            feedback={null}
          />
        )}
        {activeTab === 'round' && (
          <RoundTab
            clubs={[...game.clubs, ...(game.continentalCup?.foreignClubs ?? [])]}
            userClubId={game.userClubId}
            results={game.lastRoundResults}
            liveSession={liveSession}
            displayMinute={match.displayMinute}
            isAnimating={match.isAnimating}
            simSpeed={match.simSpeed}
            onCycleSimSpeed={match.handleCycleSimSpeed}
            onSkipAnimation={match.handleSkipAnimation}
            onChangeFormation={actions.handleChangeLiveFormation}
            onChangePlayStyle={actions.handleChangePlayStyle}
            onChangePressing={actions.handleChangePressing}
            onChangeAttackFocus={actions.handleChangeAttackFocus}
            onMakeSubstitution={match.handleMakeSubstitution}
            onResumeSecondHalf={match.handleResumeSecondHalf}
            onChooseLateOrder={match.handleChooseLateOrder}
            onOpenCupTab={() => onSelectTab('cup')}
            onOpenSquadTab={() => onSelectTab('squad')}
            onNextRound={match.handlePlayRound}
            canPlayNextRound={!game.seasonFinished && !pendingCupStage && !liveSession}
          />
        )}
        {activeTab === 'cup' && (
          <CupTab
            cup={game.cup}
            continentalCup={game.continentalCup}
            clubs={game.clubs}
            userClubId={game.userClubId}
            pendingStage={pendingCupStage}
            pendingContinentalStage={pendingContinentalStage}
            currentRound={game.currentRound}
            onPlayCupStage={match.handlePlayCupStage}
            onPlayContinentalStage={match.handlePlayContinentalStage}
          />
        )}
        {activeTab === 'standings' && (
          <StandingsTab
            clubs={game.clubs}
            fixtures={game.fixtures}
            userClubId={game.userClubId}
            userDivision={userClub.division}
            onInspectPlayer={(player, clubName, isOwnClub) =>
              onInspectPlayer({ player, clubName, isOwnClub })
            }
          />
        )}
        {activeTab === 'hof' && (
          <HallOfFameTab
            hallOfFame={game.hallOfFame}
            history={game.history}
            managerCareer={game.managerCareer ?? []}
          />
        )}
      </Suspense>
    </>
  );
}
