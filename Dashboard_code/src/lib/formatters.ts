export function formatVoltage(value: number, precision = 6): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(precision)} V`;
}

export function formatVoltagePlain(value: number, precision = 6): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(precision);
}

export function formatTimeSec(value: number | null, precision = 6): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(precision)} s`;
}

export function formatScan(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return String(value).padStart(6, "0");
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatClockMs(epochMs: number | null): string {
  if (epochMs === null) return "—";
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(
    d.getMilliseconds()
  ).padStart(3, "0")}`;
}
