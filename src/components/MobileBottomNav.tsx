import type { NavTab, TabKey } from './AppHeader';

interface MobileBottomNavProps {
  tabs: NavTab[];
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

export function MobileBottomNav({ tabs, activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0d1611]/95 backdrop-blur border-t-2 border-[#24362b] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-7 gap-0.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onSelectTab(tab.key)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded transition-colors cursor-pointer ${
                active ? 'text-[#f5c542] bg-[#16241c]' : 'text-[#8ea396]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] font-scoreboard font-bold leading-tight mt-0.5 truncate max-w-full px-0.5">
                {tab.shortLabel}
              </span>
              {tab.badgeCount && (
                <span
                  className={`absolute top-0.5 right-1.5 px-1 rounded-full font-scoreboard text-[8px] font-bold leading-tight ${
                    tab.badgeUrgent
                      ? 'bg-[#dc3545] text-white'
                      : 'bg-[#f5c542] text-[#0b120e]'
                  }`}
                >
                  {tab.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
