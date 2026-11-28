import { memo } from 'react';
import { calcSignalQuality, type SignalType } from '../utils/signalCalc';

export interface CircularGaugeProps {
  label: string;
  value: number | null | undefined;
  type: SignalType;
  unit?: string;
  size?: number;
  subtitle?: string;
}

function CircularGaugeComponent({
  label,
  value,
  type,
  unit = 'dBm',
  size = 140,
  subtitle,
}: CircularGaugeProps) {
  const result = calcSignalQuality(type, value);
  const hasDisplayValue =
    result.valid && value !== null && value !== undefined && Number.isFinite(value);

  const strokeWidth = 9;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = radius * 2 * Math.PI;
  // 255-degree tachometer arc
  const arcLength = circumference * 0.71;
  const clampedPct = Math.min(100, Math.max(0, result.percent));
  const strokeDashoffset = arcLength - (arcLength * clampedPct) / 100;

  return (
    <div className="cyber-card p-3.5 sm:p-4 flex flex-col items-center justify-between relative overflow-hidden">
      {/* Header: Label & Quality Pill */}
      <div className="w-full flex items-start justify-between gap-2 mb-1">
        <div className="min-w-0">
          <span className="text-xs font-bold text-slate-100 block truncate">{label}</span>
          {subtitle && (
            <span className="text-[10px] text-slate-400 block truncate">{subtitle}</span>
          )}
        </div>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1"
          style={{
            color: result.color,
            borderColor: `${result.color}55`,
            backgroundColor: `${result.color}18`,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: result.color }}
          />
          {result.label}
        </span>
      </div>

      {/* Lightweight SVG Circular Arc (no heavy GPU blur filters) */}
      <div
        className="relative flex items-center justify-center my-1"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          className="transform -rotate-[128deg]"
          viewBox={`0 0 ${size} ${size}`}
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#0b1120"
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />

          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={result.color}
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            style={{
              transition: 'stroke-dashoffset 350ms ease-out, stroke 250ms ease',
            }}
          />
        </svg>

        {/* Center Display Value — strictly LTR & tabular-nums so 0 dB SINR and negative dBm render accurately */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <div
            dir="ltr"
            className="text-2xl sm:text-[26px] font-mono font-black text-slate-50 tracking-tight tabular-nums leading-none"
          >
            {hasDisplayValue ? value : '—'}
          </div>
          <div className="text-[10px] font-mono font-semibold text-slate-400 mt-1 tracking-wider uppercase">
            {unit}
          </div>
        </div>
      </div>

      {/* Compact Footer Progress Bar */}
      <div className="w-full mt-1 flex items-center justify-between text-[11px] font-mono text-slate-400 border-t border-slate-700/40 pt-2">
        <span className="text-[10px] text-slate-500">0%</span>
        <div className="flex items-center gap-1.5">
          <div className="w-14 h-1.5 bg-[#0b1120] rounded-full overflow-hidden border border-slate-700/50">
            <div
              className="h-full rounded-full"
              style={{
                width: `${clampedPct}%`,
                backgroundColor: result.color,
                transition: 'width 300ms ease-out',
              }}
            />
          </div>
          <span dir="ltr" className="font-bold text-slate-200 text-xs tabular-nums">
            {Math.round(clampedPct)}%
          </span>
        </div>
        <span className="text-[10px] text-slate-500">100%</span>
      </div>
    </div>
  );
}

const CircularGauge = memo(CircularGaugeComponent);
export default CircularGauge;
