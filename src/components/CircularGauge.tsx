import { calcSignalQuality } from '../utils/signalCalc';

interface CircularGaugeProps {
  label: string;
  value: number;
  type: 'rsrp' | 'rsrq' | 'sinr' | 'rssi' | 'rscp' | 'ecio';
  unit?: string;
  size?: number;
  subtitle?: string;
}

export default function CircularGauge({
  label,
  value,
  type,
  unit = 'dBm',
  size = 145,
  subtitle,
}: CircularGaugeProps) {
  const { percent, color, label: qualityLabel } = calcSignalQuality(type, value);

  // SVG Gauge calculations
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = radius * 2 * Math.PI;
  // Use a 250-degree arc for a modern tachometer look
  const arcLength = circumference * 0.72;
  const strokeDashoffset = arcLength - (arcLength * Math.min(100, Math.max(0, percent))) / 100;

  return (
    <div className="cyber-card p-4 flex flex-col items-center justify-between relative overflow-hidden group">
      {/* Background ambient glow matching signal color */}
      <div
        className="absolute -top-12 -right-12 w-28 h-28 rounded-full blur-2xl opacity-15 pointer-events-none transition-all duration-700"
        style={{ backgroundColor: color }}
      />

      {/* Header: Label and Quality Badge */}
      <div className="w-full flex items-center justify-between mb-1 z-10">
        <div>
          <span className="text-xs font-bold text-gray-200 block">{label}</span>
          {subtitle && <span className="text-[10px] text-gray-400 block">{subtitle}</span>}
        </div>
        <span
          className="text-[10px] font-black px-2.5 py-0.5 rounded-full border shadow-sm transition-colors duration-500 flex items-center gap-1"
          style={{
            color: color,
            borderColor: color + '55',
            backgroundColor: color + '18',
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: color }} />
          {qualityLabel}
        </span>
      </div>

      {/* SVG Circular Arc */}
      <div className="relative flex items-center justify-center my-1.5" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="transform -rotate-[130deg]"
          viewBox={`0 0 ${size} ${size}`}
        >
          {/* Subtle Outer Ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius + 4}
            stroke="#1e293b"
            strokeWidth={1}
            fill="transparent"
            strokeDasharray="2 4"
          />

          {/* Background Track Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#0b1324"
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />

          {/* Value Progress Arc with Glow */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
            style={{
              filter: `drop-shadow(0 0 6px ${color}88)`,
            }}
          />
        </svg>

        {/* Center Display Value - Strictly LTR to preserve negative sign alignment */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
          <div
            className="text-2xl sm:text-3xl font-mono font-black text-white tracking-tight"
            style={{ direction: 'ltr', fontVariantNumeric: 'tabular-nums' }}
          >
            {value !== 0 ? value : '-'}
          </div>
          <div className="text-[11px] font-mono font-bold text-gray-400 mt-0.5 tracking-wider uppercase">
            {unit}
          </div>
        </div>
      </div>

      {/* Footer Percentage Bar */}
      <div className="w-full mt-1.5 z-10 flex items-center justify-between text-[11px] font-mono text-gray-400 border-t border-slate-700/40 pt-1.5">
        <span className="text-[10px] text-slate-500">0%</span>
        <div className="flex items-center gap-1.5">
          <div className="w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${percent}%`, backgroundColor: color }}
            />
          </div>
          <span className="font-extrabold text-slate-200 text-xs" style={{ direction: 'ltr' }}>
            {Math.round(percent)}%
          </span>
        </div>
        <span className="text-[10px] text-slate-500">100%</span>
      </div>
    </div>
  );
}
