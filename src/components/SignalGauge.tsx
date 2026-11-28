import { memo } from 'react';
import { calcSignalQuality, type SignalType } from '../utils/signalCalc';

export interface SignalGaugeProps {
  label: string;
  value: number | null | undefined;
  unit?: string;
  type: SignalType;
}

function SignalGaugeComponent({
  label,
  value,
  unit = 'dBm',
  type,
}: SignalGaugeProps) {
  const result = calcSignalQuality(type, value);
  const hasDisplayValue =
    result.valid && value !== null && value !== undefined && Number.isFinite(value);
  const clampedPct = Math.min(100, Math.max(0, result.percent));

  return (
    <div className="cyber-card p-3.5 sm:p-4">
      <div className="flex justify-between items-center gap-2 mb-2.5">
        <span className="text-xs sm:text-sm font-bold text-slate-200">{label}</span>
        <span
          dir="ltr"
          className="text-lg sm:text-xl font-mono font-black tabular-nums"
          style={{ color: result.color }}
        >
          {hasDisplayValue ? value : '—'}{' '}
          <span className="text-xs text-slate-400 font-semibold">{unit}</span>
        </span>
      </div>

      <div className="w-full bg-[#0b1120] rounded-full h-2.5 mb-2 p-0.5 border border-slate-700/50 overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            width: `${clampedPct}%`,
            backgroundColor: result.color,
            transition: 'width 300ms ease-out, background-color 250ms ease',
          }}
        />
      </div>

      <div className="flex justify-between items-center text-xs">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: result.color }}
          />
          <span style={{ color: result.color }} className="font-bold">
            {result.label}
          </span>
        </div>
        <span dir="ltr" className="font-mono text-slate-400 text-[11px] tabular-nums">
          {Math.round(clampedPct)}%
        </span>
      </div>
    </div>
  );
}

const SignalGauge = memo(SignalGaugeComponent);
export default SignalGauge;
