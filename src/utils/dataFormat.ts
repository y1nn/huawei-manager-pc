// تحويل البايتات إلى وحدة مقروءة
export function formatBytes(bytes: number, isBits: boolean = false): string {
  if (bytes === 0) return '0 B';
  const val = isBits ? bytes * 8 : bytes;
  const suffix = isBits ? 'b' : 'B';
  const k = 1024;
  const sizes = ['', 'K', 'M', 'G', 'T'];
  const i = Math.floor(Math.log(Math.abs(val)) / Math.log(k));
  const idx = Math.max(0, Math.min(i, sizes.length - 1));
  return (val / Math.pow(k, idx)).toFixed(idx > 1 ? 2 : 0) + ' ' + sizes[idx] + suffix;
}

// تحويل السرعة إلى وحدة مقروءة
export function formatSpeed(bytesPerSec: number, isBits: boolean = false): string {
  return formatBytes(bytesPerSec, isBits) + '/s';
}

// تحويل الثواني إلى صيغة الوقت
export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// تحويل إلى أيام وساعات
export function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const remaining = seconds % 86400;
  const time = formatTime(remaining);
  if (days > 0) {
    return `${days} يوم ${time}`;
  }
  return time;
}

// لون السرعة بناء على القيمة
export function speedToColor(bytesPerSec: number): string {
  if (bytesPerSec > 10000000) return '#22c55e'; // > 10 MB/s أخضر
  if (bytesPerSec > 5000000) return '#84cc16';  // > 5 MB/s أخضر فاتح
  if (bytesPerSec > 1000000) return '#06b6d4';  // > 1 MB/s سماوي
  if (bytesPerSec > 500000) return '#eab308';   // > 500 KB/s أصفر
  if (bytesPerSec > 50000) return '#f97316';    // > 50 KB/s برتقالي
  return '#ef4444';                              // أحمر
}
