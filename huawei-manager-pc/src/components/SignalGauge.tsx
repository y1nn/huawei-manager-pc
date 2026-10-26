import { calcSignalQuality } from '../utils/signalCalc';

interface SignalGaugeProps {
  label: string;
  value: number;
  unit?: string;
  type: 'rsrp' | 'rsrq' | 'sinr' | 'rssi' | 'rscp' | 'ecio';
}

export default function SignalGauge({ label, value, unit = 'dBm', type }: SignalGaugeProps) {
  const result = calcSignalQuality(type, value);

  return (
    <div className="cyber-card p-4 relative overflow-hidden group">
      <div className="flex justify-between items-center mb-2.5">
        <span className="text-xs sm:text-sm font-bold text-gray-200">{label}</span>
        <div className="flex items-center gap-2">
          <span
            className="text-lg sm:text-xl font-mono font-black"
            style={{ color: result.color, direction: 'ltr', fontVariantNumeric: 'tabular-nums' }}
          >
            {value !== 0 ? value : '-'} <span className="text-xs text-gray-400 font-bold">{unit}</span>
          </span>
        </div>
      </div>

      {/* Progress Bar with glowing indicator */}
      <div className="w-full bg-[#0b1324] rounded-full h-3 mb-2.5 p-0.5 border border-slate-700/50 relative overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 relative"
          style={{
            width: `${result.percent}%`,
            backgroundColor: result.color,
            boxShadow: `0 0 10px ${result.color}aa`,
          }}
        />
      </div>

      <div className="flex justify-between items-center text-xs">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: result.color }} />
          <span style={{ color: result.color }} className="font-bold">{result.label}</span>
        </div>
        <span className="font-mono text-gray-400 text-[11px]" style={{ direction: 'ltr' }}>
          {result.percent}%
        </span>
      </div>
    </div>
  );
}
