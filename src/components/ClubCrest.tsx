import type { CrestPattern } from '../engine/types';

interface ClubCrestProps {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crestPattern?: CrestPattern;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function ClubCrest({
  shortName,
  primaryColor,
  secondaryColor,
  accentColor,
  crestPattern = 'sash',
  size = 'md',
}: ClubCrestProps) {
  const dim =
    size === 'xs'
      ? 'w-5 h-5 text-[6px]'
      : size === 'sm'
      ? 'w-7 h-8 text-[8px]'
      : size === 'lg'
      ? 'w-12 h-14 text-xs'
      : 'w-9 h-10 text-[10px]';

  const clipId = `crest-${shortName}-${crestPattern}-${size}`;
  const isCircle = crestPattern === 'circle';
  const third = accentColor ?? '#ffffff';

  const shieldPath =
    crestPattern === 'tricolor'
      ? 'M3 5 H37 V19 L20 43 L3 19 Z' // Escudo triangular/pentagonal clássico
      : crestPattern === 'diamond'
      ? 'M20 2 L37 22 L20 44 L3 22 Z' // Losango clássico
      : 'M4 4 H36 V22 C36 34 20 43 20 43 C20 43 4 34 4 22 Z'; // Brasão clássico

  const textColor =
    primaryColor.toLowerCase() === '#ffffff' && crestPattern !== 'tricolor'
      ? secondaryColor
      : accentColor ?? secondaryColor;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${dim}`}>
      <svg viewBox="0 0 40 46" className="w-full h-full drop-shadow-sm" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            {isCircle ? (
              <circle cx="20" cy="23" r="18" />
            ) : (
              <path d={shieldPath} />
            )}
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="40" height="46" fill={primaryColor} />

          {crestPattern === 'stripes-h' && (
            <>
              <rect x="0" y="8" width="40" height="7" fill={secondaryColor} />
              <rect x="0" y="21" width="40" height="7" fill={secondaryColor} />
              <rect x="0" y="34" width="40" height="7" fill={secondaryColor} />
            </>
          )}

          {crestPattern === 'stripes-v' && (
            <>
              <rect x="8" y="0" width="6" height="46" fill={secondaryColor} />
              <rect x="20" y="0" width="6" height="46" fill={secondaryColor} />
              <rect x="32" y="0" width="6" height="46" fill={secondaryColor} />
            </>
          )}

          {crestPattern === 'tricolor' && (
            <>
              <rect x="0" y="0" width="40" height="16" fill={primaryColor} />
              <rect x="0" y="16" width="40" height="10" fill={secondaryColor} />
              <rect x="0" y="26" width="40" height="20" fill={third} />
            </>
          )}

          {crestPattern === 'halves' && (
            <>
              <rect x="20" y="0" width="20" height="46" fill={secondaryColor} />
              <polygon points="0,20 40,20 40,25 0,25" fill={third} />
            </>
          )}

          {crestPattern === 'sash' && (
            <polygon points="-4,34 34,-4 44,6 6,44" fill={secondaryColor} />
          )}

          {crestPattern === 'circle' && (
            <>
              <circle cx="20" cy="23" r="14" fill="none" stroke={secondaryColor} strokeWidth="2.5" />
              {accentColor && (
                <rect x="0" y="19" width="40" height="8" fill={accentColor} opacity="0.22" />
              )}
            </>
          )}

          {crestPattern === 'star' && (
            <polygon
              points="20,9 23,18 32,18 25,23 27,32 20,27 13,32 15,23 8,18 17,18"
              fill={secondaryColor}
              opacity="0.92"
            />
          )}

          {crestPattern === 'diamond' && (
            <polygon
              points="20,9 31,22 20,35 9,22"
              fill="none"
              stroke={secondaryColor}
              strokeWidth="2.5"
            />
          )}
        </g>

        {isCircle ? (
          <circle
            cx="20"
            cy="23"
            r="18"
            fill="none"
            stroke={secondaryColor}
            strokeOpacity="0.8"
            strokeWidth="2"
          />
        ) : (
          <path
            d={shieldPath}
            fill="none"
            stroke={third}
            strokeOpacity="0.7"
            strokeWidth="2"
          />
        )}
      </svg>

      {size !== 'xs' && (
        <span
          className="absolute font-display font-black tracking-wider leading-none select-none"
          style={{
            color: textColor,
            textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.85)',
          }}
        >
          {shortName}
        </span>
      )}
    </div>
  );
}
