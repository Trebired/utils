import { clampPercent } from "./numbers.js";
import { toTrimmedString } from "./text.js";
import { resolveLocale } from "./time.js";

function countLabel(
  count: unknown,
  singular: unknown,
  plural?: unknown,
): string {
  const value = Number.isFinite(Number(count))
  ? Math.max(0, Math.trunc(Number(count)))
  : 0;
  const singularText = toTrimmedString(singular);
  const pluralText = toTrimmedString(plural) || `${singularText}s`;
  return `${value} ${value === 1 ? singularText : pluralText}`.trim();
}

type FormatCountOptions = {
  fallback?: string;
  locale?: string;
  round?: boolean;
};

function formatCount(value: unknown, options: FormatCountOptions = {}): string {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return toTrimmedString(options.fallback, "0");

  const count = Math.max(0, options.round === true ? Math.round(raw) : raw);
  return count.toLocaleString(resolveLocale(options.locale));
}

function localizedFixed(num: number, decimals: number, locale: unknown, trim = false): string {
  return new Intl.NumberFormat(resolveLocale(locale), {
      maximumFractionDigits: decimals,
      minimumFractionDigits: trim ? 0 : decimals,
      useGrouping: false,
  }).format(num);
}

type FormatPercentOptions = {
  clamp?: boolean;
  decimals?: number;
  fallback?: string;
  locale?: string;
  round?: boolean;
  suffix?: string;
  trim?: boolean;
};

function formatPercent(
  value: unknown,
  options: FormatPercentOptions = {},
): string {
  let num = value == null || value === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(num)) return toTrimmedString(options.fallback, "unknown");
  if (options.clamp === true) num = clampPercent(num);

  const suffix = toTrimmedString(options.suffix, "%");
  if (options.round === true) return `${localizedFixed(Math.round(num), 0, options.locale)}${suffix}`;

  const rawDecimals = Number(options.decimals);
  const decimals = Number.isInteger(rawDecimals)
  ? Math.max(0, Math.min(20, rawDecimals))
  : 1;
  return `${localizedFixed(num, decimals, options.locale, options.trim === true)}${suffix}`;
}

type FormatTemperatureOptions = {
  bounded?: boolean;
  decimals?: number;
  fallback?: string;
  locale?: string;
  suffix?: string;
};

function formatTemperature(
  value: unknown,
  options: FormatTemperatureOptions = {},
): string {
  const num = Number(value);
  const fallback = toTrimmedString(options.fallback, "unknown");
  if (!Number.isFinite(num)) return fallback;
  if (options.bounded !== false && (num <= 0 || num >= 250)) return fallback;

  const rawDecimals = Number(options.decimals);
  const decimals = Number.isInteger(rawDecimals)
  ? Math.max(0, Math.min(20, rawDecimals))
  : 1;
  return `${localizedFixed(num, decimals, options.locale)}${toTrimmedString(options.suffix, "\u00b0C")}`;
}

function formatRemainingDuration(value: unknown): string {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms <= 0) return "expired";

  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

type FormatBytesOptions = {
  fallback?: string;
  invalid?: "fallback" | "zero";
  locale?: string;
  negative?: "fallback" | "signed" | "zero";
  precision?: "compact" | "upload" | "wide";
  trim?: boolean;
  units?: string[];
  zero?: string;
};

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];
const COMPACT_BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

function bytePrecision(
  size: number,
  unitIndex: number,
  style: FormatBytesOptions["precision"],
): number {
  if (unitIndex === 0) return 0;
  if (style === "wide") return size >= 100 ? 0 : size >= 10 ? 1 : 2;
  if (style === "upload") return size < 10 ? 2 : size < 100 ? 1 : 0;
  return size >= 10 ? 0 : 1;
}

function formatBytes(value: unknown, options: FormatBytesOptions = {}): string {
  const zero = toTrimmedString(options.zero, "0 B");
  const fallback = toTrimmedString(options.fallback, "unknown");
  const raw = value == null || value === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(raw)) {
    return options.invalid === "zero" ? zero : fallback;
  }

  const num = resolveByteValue(raw, options);
  if (num == null) return fallback;
  if (num === 0) return zero;

  return formatByteValue(num, options);
}

function resolveByteValue(
  raw: number,
  options: FormatBytesOptions,
): number | null {
  if (raw >= 0) return raw;
  if (options.negative === "zero") return 0;
  if (options.negative === "signed") return raw;
  return null;
}

function formatByteValue(num: number, options: FormatBytesOptions): string {
  const units =
  Array.isArray(options.units) && options.units.length
  ? options.units
  : BYTE_UNITS;
  let size = Math.abs(num);
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const precision = bytePrecision(
    size,
    unitIndex,
    options.precision || "compact",
  );
  const normalized = localizedFixed(size, precision, options.locale, options.trim === true);
  return `${num < 0 ? "-" : ""}${normalized} ${units[unitIndex] || ""}`.trim();
}

function formatCompactBytes(value: unknown, options: { locale?: string } = {}): string {
  return formatBytes(value, {
      invalid: "zero",
      locale: options.locale,
      negative: "signed",
      units: COMPACT_BYTE_UNITS,
  });
}

export {
  countLabel,
  formatBytes,
  formatCompactBytes,
  formatCount,
  formatPercent,
  formatRemainingDuration,
  formatTemperature,
};
export type {
  FormatBytesOptions,
  FormatCountOptions,
  FormatPercentOptions,
  FormatTemperatureOptions,
};
