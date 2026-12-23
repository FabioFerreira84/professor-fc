interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        viewBox="0 0 64 64"
        className={compact ? 'w-9 h-9 shrink-0' : 'w-14 h-14 shrink-0'}
        aria-hidden="true"
      >
        <path
          d="M10 8 H54 V31 C54 47 32 57 32 57 C32 57 10 47 10 31 Z"
          fill="#13261b"
          stroke="#f5c542"
          strokeWidth="3.2"
        />
        <line x1="12" y1="29" x2="52" y2="29" stroke="#f3efe6" strokeOpacity="0.22" strokeWidth="1.5" />
        <circle cx="32" cy="29" r="6" fill="none" stroke="#f3efe6" strokeOpacity="0.22" strokeWidth="1.5" />
        <path
          d="M20 42 Q32 35 42 22"
          fill="none"
          stroke="#f5c542"
          strokeWidth="2.6"
          strokeDasharray="3.5 2.5"
          strokeLinecap="round"
        />
        <polygon points="44,19 37,21 42,26" fill="#f5c542" />
        <circle cx="20" cy="42" r="3" fill="#f3efe6" />
        <path d="M11.5 9.5 H52.5 V18 H11.5 Z" fill="#f5c542" />
        <text
          x="32"
          y="16"
          textAnchor="middle"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="900"
          fontSize="8.5"
          fill="#0b120e"
          letterSpacing="0.8"
        >
          PROFESSOR
        </text>
      </svg>

      <div>
        <div className="flex items-baseline gap-1.5 leading-none">
          <span
            className={`font-display font-black uppercase tracking-tight text-white ${
              compact ? 'text-2xl' : 'text-5xl sm:text-6xl'
            }`}
          >
            PROFESSOR
          </span>
          <span
            className={`font-display font-black uppercase text-[#f5c542] ${
              compact ? 'text-2xl' : 'text-5xl sm:text-6xl'
            }`}
          >
            FC
          </span>
        </div>
        {!compact && (
          <div className="text-[11px] font-scoreboard uppercase tracking-[0.18em] text-[#8ea396] mt-1">
            Prancheta · Vestiário · Arquibancada
          </div>
        )}
      </div>
    </div>
  );
}
