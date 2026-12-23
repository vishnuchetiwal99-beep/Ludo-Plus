interface DiceViewProps {
  value: number | null;
  rolling: boolean;
  canRoll: boolean;
  accentColor?: string;
  onRoll: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md' | 'lg';
}

const PIP_MAP: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 23],
    [72, 23],
    [28, 50],
    [72, 50],
    [28, 77],
    [72, 77],
  ],
};

export function DiceView({
  value,
  rolling,
  canRoll,
  accentColor = '#F5CB18',
  onRoll,
  ariaLabel,
  size = 'md',
}: DiceViewProps) {
  const face = value ?? 6;
  const pips = PIP_MAP[face] ?? PIP_MAP[6];
  const dim =
    size === 'sm'
      ? 'w-11 h-11 sm:w-12 sm:h-12'
      : size === 'lg'
        ? 'w-14 h-14 sm:w-16 sm:h-16'
        : 'w-12 h-12 sm:w-[54px] sm:h-[54px]';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.currentTarget.blur();
        onRoll();
      }}
      disabled={!canRoll}
      aria-label={ariaLabel}
      data-testid="dice-button"
      style={{
        boxShadow: canRoll
          ? `0 0 0 2.5px ${accentColor}, 0 6px 14px rgba(0,0,0,0.4)`
          : '0 3px 8px rgba(0,0,0,0.3)',
      }}
      className={`relative rounded-[12px] transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE484] ${dim} ${
        canRoll
          ? 'hover:scale-105 active:scale-95 bg-white'
          : 'bg-[#F3ECEA] opacity-95'
      } ${rolling ? 'animate-dice-tumble' : ''}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id="classicDieFace" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E4E7EE" />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="94"
          height="94"
          rx="18"
          fill="url(#classicDieFace)"
          stroke="#B4BCC8"
          strokeWidth="4"
        />
        <rect
          x="9"
          y="9"
          width="82"
          height="82"
          rx="13"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          opacity="0.85"
        />
        {pips.map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy + 1.4} r="8.8" fill="#000000" opacity="0.18" />
            <circle
              cx={cx}
              cy={cy}
              r="8.4"
              fill={face === 6 ? '#D91E24' : '#162033'}
            />
            <circle cx={cx - 2.2} cy={cy - 2.3} r="2.2" fill="#FFFFFF" opacity="0.34" />
          </g>
        ))}
      </svg>
    </button>
  );
}
