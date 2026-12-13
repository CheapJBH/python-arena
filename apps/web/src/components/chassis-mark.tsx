const COLORS: Record<string, string> = { RED: '#d8342a', BLUE: '#7f8b9e' };

export function ChassisMark({ chassis, side, size = 28 }: { chassis?: string | null; side: 'RED' | 'BLUE'; size?: number }) {
  const color = COLORS[side] ?? '#7f8b9e';
  const common = { stroke: color, strokeWidth: 1.6, fill: 'rgba(11,11,12,0.04)' };
  const body = (() => {
    if (chassis === 'SCOUT') {
      return <polygon points="14,3 25,24 3,24" {...common} />;
    }
    if (chassis === 'TANK') {
      return <rect x="4" y="4" width="20" height="20" {...common} />;
    }
    if (chassis === 'ARTILLERY') {
      return (
        <>
          <circle cx="14" cy="14" r="10" {...common} />
          <line x1="14" y1="14" x2="26" y2="6" stroke={color} strokeWidth="2" />
        </>
      );
    }
    return <polygon points="14,3 23.5,8.5 23.5,19.5 14,25 4.5,19.5 4.5,8.5" {...common} />;
  })();

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" style={{ flex: '0 0 auto' }}>
      {body}
    </svg>
  );
}
