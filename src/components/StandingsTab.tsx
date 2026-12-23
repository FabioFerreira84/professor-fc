import { useState } from 'react';
import type { Club, Division, Fixture, Player } from '../engine/types';
import { computeStandings } from '../engine/seasonEngine';
import { ClubCrest } from './ClubCrest';
import { PlayerNameButton, PosBadge } from './PlayerPrimitives';
import { useI18n } from '../i18n';

interface StandingsTabProps {
  clubs: Club[];
  fixtures: Fixture[];
  userClubId: string;
  userDivision: Division;
  onInspectPlayer?: (player: Player, clubName: string, isOwnClub: boolean) => void;
}

export function StandingsTab({
  clubs,
  fixtures,
  userClubId,
  userDivision,
  onInspectPlayer,
}: StandingsTabProps) {
  const { t } = useI18n();
  const [viewDiv, setViewDiv] = useState<Division>(userDivision);
  const standings = computeStandings(clubs, fixtures, viewDiv);

  const divClubs = clubs.filter((c) => c.division === viewDiv);
  const allPlayers = divClubs.flatMap((c) =>
    c.roster.map((p) => ({
      id: p.id,
      player: p,
      name: p.name,
      clubName: c.name,
      clubShort: c.shortName,
      isUser: c.id === userClubId,
      goals: p.goals,
      assists: p.assists,
    }))
  );

  const topScorers = [...allPlayers]
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 8);

  const topAssists = [...allPlayers]
    .filter((p) => p.assists > 0)
    .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
    .slice(0, 8);

  return (
    <div className="space-y-4">
      <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewDiv(1)}
              className={`px-3 py-1 rounded font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer ${
                viewDiv === 1 ? 'bg-[#f5c542] text-[#0b120e]' : 'bg-[#121c16] text-[#8ea396] hover:text-white'
              }`}
            >
              {t('common.divA')}
            </button>
            <button
              onClick={() => setViewDiv(2)}
              className={`px-3 py-1 rounded font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer ${
                viewDiv === 2 ? 'bg-[#2e9e5b] text-[#0b120e]' : 'bg-[#121c16] text-[#8ea396] hover:text-white'
              }`}
            >
              {t('common.divB')}
            </button>
          </div>
          <div className="flex items-center gap-3 font-scoreboard text-[10px] uppercase text-[#88a091]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 bg-[#2e9e5b] inline-block" /> {viewDiv === 1 ? 'G4' : t('std.g4Promo')}
            </span>
            {viewDiv === 1 && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 bg-[#dc3545] inline-block" /> {t('std.z4Rel')}
              </span>
            )}
          </div>
        </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#24362b] text-[11px] font-scoreboard uppercase text-[#7f9688] bg-[#0d1510]">
              <th className="py-2 px-2 sm:px-3 text-center w-8 sm:w-10">#</th>
              <th className="py-2 px-2 sm:px-3 text-left">{t('std.colClub')}</th>
              <th className="py-2 px-1.5 sm:px-2 text-center font-bold text-[#f5c542]">{t('std.colPts')}</th>
              <th className="py-2 px-1.5 sm:px-2 text-center">{t('std.colP')}</th>
              <th className="py-2 px-1.5 sm:px-2 text-center">{t('std.colW')}</th>
              <th className="hidden sm:table-cell py-2 px-2 text-center">{t('std.colD')}</th>
              <th className="hidden sm:table-cell py-2 px-2 text-center">{t('std.colL')}</th>
              <th className="hidden sm:table-cell py-2 px-2 text-center">{t('std.colGF')}</th>
              <th className="hidden sm:table-cell py-2 px-2 text-center">{t('std.colGA')}</th>
              <th className="py-2 px-1.5 sm:px-2 text-center">{t('std.colGD')}</th>
              <th className="hidden sm:table-cell py-2 px-3 text-right">{t('std.colForm')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1d2b22] font-scoreboard">
            {standings.map((row, idx) => {
              const pos = idx + 1;
              const isUser = row.clubId === userClubId;
              const zoneCls =
                pos <= 4
                  ? 'border-l-3 border-l-[#2e9e5b]'
                  : viewDiv === 1 && pos >= standings.length - 3
                  ? 'border-l-3 border-l-[#dc3545]'
                  : 'border-l-3 border-l-transparent';

              return (
                <tr
                  key={row.clubId}
                  className={`${zoneCls} ${isUser ? 'bg-[#1c2e23]' : 'hover:bg-[#16231b]'}`}
                >
                  <td className="py-2 px-2 sm:px-3 text-center text-xs text-[#89a092]">{pos}</td>
                  <td className="py-2 px-2 sm:px-3 font-sans">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubCrest
                        shortName={row.shortName}
                        primaryColor={row.primaryColor}
                        secondaryColor={row.secondaryColor}
                        accentColor={row.accentColor}
                        crestPattern={row.crestPattern}
                        size="xs"
                      />
                      <span className={`font-semibold text-xs sm:text-sm truncate ${isUser ? 'text-[#f5c542]' : 'text-[#eaece8]'}`}>
                        {row.clubName}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-1.5 sm:px-2 text-center font-bold text-white">{row.points}</td>
                  <td className="py-2 px-1.5 sm:px-2 text-center text-xs text-[#89a092]">{row.played}</td>
                  <td className="py-2 px-1.5 sm:px-2 text-center text-xs text-[#cdd8d1]">{row.won}</td>
                  <td className="hidden sm:table-cell py-2 px-2 text-center text-xs text-[#89a092]">{row.drawn}</td>
                  <td className="hidden sm:table-cell py-2 px-2 text-center text-xs text-[#89a092]">{row.lost}</td>
                  <td className="hidden sm:table-cell py-2 px-2 text-center text-xs text-[#89a092]">{row.goalsFor}</td>
                  <td className="hidden sm:table-cell py-2 px-2 text-center text-xs text-[#89a092]">{row.goalsAgainst}</td>
                  <td className="py-2 px-1.5 sm:px-2 text-center text-xs text-[#cdd8d1]">
                    {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                  </td>
                  <td className="hidden sm:table-cell py-2 px-3">
                    <div className="flex items-center justify-end gap-1">
                      {row.form.map((f, i) => (
                        <span
                          key={i}
                          className={`w-5 h-5 rounded-xs text-[10px] font-bold flex items-center justify-center ${
                            f === 'V'
                              ? 'bg-[#2e9e5b]/25 text-[#6fd193]'
                              : f === 'E'
                              ? 'bg-[#2a3b31] text-[#a7bab0]'
                              : 'bg-[#dc3545]/25 text-[#f07b86]'
                          }`}
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>

    {/* Artilharia & Garçons da Temporada */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
        <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-[#f5c542] mb-2.5">
          {t('std.topScorers')}
        </h3>
        {topScorers.length === 0 ? (
          <p className="text-xs text-[#7f9688]">{t('std.noGoals')}</p>
        ) : (
          <ul className="divide-y divide-[#1d2b22] text-xs">
            {topScorers.map((p, idx) => (
              <li key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="font-scoreboard text-[#7f9688] w-4 shrink-0">{idx + 1}.</span>
                  <PosBadge position={p.player.position} />
                  <PlayerNameButton
                    player={p.player}
                    onInspect={() => onInspectPlayer?.(p.player, p.clubName, p.isUser)}
                    className={p.isUser ? 'font-bold text-[#f5c542]' : ''}
                  />
                  <span className="font-scoreboard text-[10px] text-[#7f9688] shrink-0">({p.clubShort})</span>
                </span>
                <span className="font-scoreboard font-bold text-white shrink-0">
                  {t('common.goals', { goals: p.goals })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
        <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-[#6fd193] mb-2.5">
          {t('std.topAssists')}
        </h3>
        {topAssists.length === 0 ? (
          <p className="text-xs text-[#7f9688]">{t('std.noAssists')}</p>
        ) : (
          <ul className="divide-y divide-[#1d2b22] text-xs">
            {topAssists.map((p, idx) => (
              <li key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="font-scoreboard text-[#7f9688] w-4 shrink-0">{idx + 1}.</span>
                  <PosBadge position={p.player.position} />
                  <PlayerNameButton
                    player={p.player}
                    onInspect={() => onInspectPlayer?.(p.player, p.clubName, p.isUser)}
                    className={p.isUser ? 'font-bold text-[#f5c542]' : ''}
                  />
                  <span className="font-scoreboard text-[10px] text-[#7f9688] shrink-0">({p.clubShort})</span>
                </span>
                <span className="font-scoreboard font-bold text-white shrink-0">
                  {t('std.assistsCount', { count: p.assists })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  </div>
  );
}
