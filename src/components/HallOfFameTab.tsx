import { Trophy, Award, Flame, Star, Crown, Briefcase } from 'lucide-react';
import type { HallOfFame, ManagerSeasonEntry, SeasonSummary } from '../engine/types';
import { useI18n } from '../i18n';

interface HallOfFameTabProps {
  hallOfFame: HallOfFame;
  history: SeasonSummary[];
  managerCareer?: ManagerSeasonEntry[];
}

export function HallOfFameTab({ hallOfFame, history, managerCareer = [] }: HallOfFameTabProps) {
  const { t } = useI18n();
  const titleRanking = Object.entries(hallOfFame.titlesByClub).sort((a, b) => b[1] - a[1]);
  const totalManagerTitles = managerCareer.reduce(
    (s, e) => s + (e.wonLeague ? 1 : 0) + (e.wonCup ? 1 : 0) + (e.wonContinental ? 1 : 0),
    0
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#f5c542] mb-2">
            <Trophy className="w-4 h-4" />
            {t('hof.champions')}
          </div>
          {titleRanking.length === 0 ? (
            <p className="text-xs text-[#7f9688]">{t('hof.noChampions')}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {titleRanking.slice(0, 5).map(([clubName, titles]) => (
                <li key={clubName} className="flex items-center justify-between">
                  <span className="text-[#dce4df]">{clubName}</span>
                  <span className="font-scoreboard font-bold text-[#f5c542]">{titles}x</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#e07a5f] mb-2">
            <Flame className="w-4 h-4" />
            {t('hof.biggestWin')}
          </div>
          {hallOfFame.biggestWin ? (
            <div className="text-sm space-y-1">
              <div className="font-scoreboard font-bold text-white text-xl">{hallOfFame.biggestWin.score}</div>
              <div className="text-[#dce4df]">
                {t('hof.over', {
                  winner: hallOfFame.biggestWin.winnerName,
                  loser: hallOfFame.biggestWin.loserName,
                })}
              </div>
              <div className="text-xs font-scoreboard text-[#7f9688]">
                {t('hof.seasonRound', {
                  season: hallOfFame.biggestWin.season,
                  round: hallOfFame.biggestWin.round,
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#7f9688]">{t('hof.noMatches')}</p>
          )}
        </div>

        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#6fd193] mb-2">
            <Award className="w-4 h-4" />
            {t('hof.scorerRecord')}
          </div>
          {hallOfFame.bestSeasonScorer ? (
            <div className="text-sm space-y-1">
              <div className="font-scoreboard font-bold text-white text-xl">
                {t('common.goals', { goals: hallOfFame.bestSeasonScorer.goals })}
              </div>
              <div className="text-[#dce4df]">{hallOfFame.bestSeasonScorer.playerName}</div>
              <div className="text-xs font-scoreboard text-[#7f9688]">
                {hallOfFame.bestSeasonScorer.clubName} · {t('common.seasonDot', { season: hallOfFame.bestSeasonScorer.season })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#7f9688]">{t('hof.recordedEnd')}</p>
          )}
        </div>
      </div>

      {/* Bola de Ouro + Ídolos da Era */}
      {((hallOfFame.goldenBalls?.length ?? 0) > 0 ||
        Object.keys(hallOfFame.clubIdols ?? {}).length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
            <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#f5c542] mb-2">
              <Star className="w-4 h-4 fill-current" />
              {t('hof.goldenBalls')}
            </div>
            {(hallOfFame.goldenBalls?.length ?? 0) === 0 ? (
              <p className="text-xs text-[#7f9688]">{t('hof.awardedEnd')}</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {[...(hallOfFame.goldenBalls ?? [])].reverse().map((gb) => (
                  <li key={gb.season} className="flex items-center justify-between gap-2">
                    <span className="text-[#dce4df] truncate">
                      <strong className="font-scoreboard text-[#7f9688] mr-1.5">T{gb.season}</strong>
                      <strong className="text-white">{gb.playerName}</strong> ({gb.clubName})
                    </span>
                    <span className="font-scoreboard text-[#f5c542] font-bold shrink-0">
                      {gb.avgRating.toFixed(2)} · {gb.goals}G
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
            <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#6fd193] mb-2">
              <Crown className="w-4 h-4" />
              {t('hof.idols')}
            </div>
            {Object.keys(hallOfFame.clubIdols ?? {}).length === 0 ? (
              <p className="text-xs text-[#7f9688]">{t('hof.noIdols')}</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {Object.entries(hallOfFame.clubIdols ?? {}).map(([clubName, idol]) => (
                  <li key={clubName} className="flex items-center justify-between gap-2">
                    <span className="text-[#dce4df] truncate">
                      <strong className="text-white">{idol.playerName}</strong> ({clubName})
                    </span>
                    <span className="font-scoreboard text-[#6fd193] font-bold shrink-0">
                      {idol.goals}G · {idol.assists}A
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Currículo Pessoal do Técnico */}
      {managerCareer.length > 0 && (
        <div className="bg-[#121c16] border border-[#2d4536] rounded-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-extrabold uppercase tracking-wider text-[#7dd3fc]">
              <Briefcase className="w-4 h-4" />
              {t('hof.careerTitle', { count: managerCareer.length })}
            </div>
            <span className="font-scoreboard text-xs font-bold text-[#f5c542]">
              {t('hof.titlesCount', { count: totalManagerTitles })}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#24362b] text-[10px] font-scoreboard uppercase text-[#7f9688] bg-[#0d1510]">
                  <th className="py-2 px-3 text-center">{t('hof.colSeason')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colClub')}</th>
                  <th className="py-2 px-2 text-center">{t('hof.colDiv')}</th>
                  <th className="py-2 px-2 text-center">{t('hof.colPos')}</th>
                  <th className="py-2 px-2 text-center">{t('hof.colPts')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colTrophies')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1d2b22]">
                {[...managerCareer].reverse().map((entry) => {
                  const badges: string[] = [];
                  if (entry.wonLeague) badges.push(entry.division === 1 ? '🏆 Série A' : '🏆 Série B');
                  if (entry.wonCup) badges.push('🏅 Copa');
                  if (entry.wonContinental) badges.push('🌎 Continental');
                  return (
                    <tr key={`${entry.season}-${entry.clubId}`} className="hover:bg-[#16231b]">
                      <td className="py-2 px-3 text-center font-scoreboard text-[#8ea396]">#{entry.season}</td>
                      <td className="py-2 px-3 font-bold text-white">{entry.clubName}</td>
                      <td className="py-2 px-2 text-center font-scoreboard text-[#8ea396]">
                        Série {entry.division === 1 ? 'A' : 'B'}
                      </td>
                      <td className="py-2 px-2 text-center font-scoreboard font-bold text-[#f5c542]">
                        {entry.finalRank}º
                      </td>
                      <td className="py-2 px-2 text-center font-scoreboard text-[#cdd8d1]">{entry.points}</td>
                      <td className="py-2 px-3">
                        {badges.length > 0 ? (
                          <span className="font-bold text-[#f5c542]">{badges.join(' · ')}</span>
                        ) : (
                          <span className="text-[#6b8073]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#24362b] bg-[#0e1712] font-display text-base font-extrabold uppercase tracking-wider text-white">
          {t('hof.almanac', { count: history.length })}
        </div>
        {history.length === 0 ? (
          <p className="p-6 text-xs text-[#7f9688] text-center">
            {t('hof.noAlmanac')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#24362b] text-[11px] font-scoreboard uppercase text-[#7f9688] bg-[#0d1510]">
                  <th className="py-2 px-3 text-center">{t('hof.colSeason')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colLeagueChamp')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colCupChamp')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colRunnerUp')}</th>
                  <th className="py-2 px-3 text-left">{t('hof.colTopScorer')}</th>
                  <th className="py-2 px-3 text-center">{t('hof.colGoalsPerGame')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1d2b22]">
                {[...history].reverse().map((s) => (
                  <tr key={s.seasonNumber}>
                    <td className="py-2 px-3 text-center font-scoreboard text-xs text-[#89a092]">
                      #{s.seasonNumber}
                    </td>
                    <td className="py-2 px-3 font-bold text-[#f5c542]">{s.championName}</td>
                    <td className="py-2 px-3 font-semibold text-[#6fd193]">{s.cupChampionName ?? '-'}</td>
                    <td className="py-2 px-3 text-[#cdd8d1]">{s.runnerUpName}</td>
                    <td className="py-2 px-3 text-[#cdd8d1]">
                      {s.topScorerName} ({s.topScorerGoals})
                    </td>
                    <td className="py-2 px-3 text-center font-scoreboard text-xs text-[#89a092]">
                      {s.avgGoalsPerMatch.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
