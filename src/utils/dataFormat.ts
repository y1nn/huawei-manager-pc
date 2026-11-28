/**
 * Defensive byte, bit-rate, and duration formatting utilities.
 * - Guards against NaN, Infinity, and negative values.
 * - Uses SI base 1000 for bits/s (`isBits = true`) and binary base 1024 for bytes (`isBits = false`).
 * - Returns neutral slate color for idle 0 B/s rates.
 */

const UNIT_PREFIXES = ['', 'K', 'M', 'G', 'T'] as const;

export function formatBytes(bytes: number, isBits: boolean = false): string {
  const suffix = isBits ? 'b' : 'B';
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return `0 ${suffix}`;
  }

  const val = isBits ? bytes * 8 : bytes;
  if (val < 1) {
    return `0 ${suffix}`;
  }

  const base = isBits ? 1000 : 1024;
  const rawIndex = Math.floor(Math.log(val) / Math.log(base));
  const idx = Math.max(0, Math.min(rawIndex, UNIT_PREFIXES.length - 1));
  const scaled = val / Math.pow(base, idx);
  const decimals = idx === 0 ? 0 : idx === 1 ? 1 : 2;

  return `${scaled.toFixed(decimals)} ${UNIT_PREFIXES[idx]}${suffix}`;
}

export function formatSpeed(bytesPerSec: number, isBits: boolean = false): string {
  const suffix = isBits ? 'b/s' : 'B/s';
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) {
    return `0 ${suffix}`;
  }
  return `${formatBytes(bytesPerSec, isBits)}/s`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '00:00:00';
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '00:00:00';
  }
  const total = Math.floor(seconds);
  const days = Math.floor(total / 86400);
  const remaining = total % 86400;
  const time = formatTime(remaining);
  if (days > 0) {
    return `${days} يوم ${time}`;
  }
  return time;
}

export function speedToColor(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) {
    return '#64748b'; // Neutral slate for idle 0 B/s
  }
  if (bytesPerSec > 10_000_000) return '#22c55e'; // > 10 MB/s
  if (bytesPerSec > 5_000_000) return '#84cc16';  // > 5 MB/s
  if (bytesPerSec > 1_000_000) return '#06b6d4';  // > 1 MB/s
  if (bytesPerSec > 500_000) return '#eab308';    // > 500 KB/s
  if (bytesPerSec > 50_000) return '#f97316';     // > 50 KB/s
  return '#ef4444';                               // Low active traffic
}
