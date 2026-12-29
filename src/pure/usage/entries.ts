type Reader = (entry: any) => unknown;

const SERVER_USAGE_WINDOW_MS = 10 * 60 * 1000;

function usageEntries(usage: any) {
  const archive = usage && usage.archive && typeof usage.archive === "object" ? usage.archive : {};
  const archived = Array.isArray(archive.points) ? archive.points : [];
  const history = Array.isArray(usage && usage.history) ? usage.history : [];
  return [...archived, ...history];
}

function knownNumber(value: unknown) {
  return value == null || value === "" ? Number.NaN : Number(value);
}

function entryWeight(entry: any) {
  return Number(entry && entry.count) > 0 ? Number(entry.count) : 1;
}

function weightedAverage(entries: any[], reader: Reader) {
  let total = 0;
  let weight = 0;
  entries.forEach((entry) => {
      const value = knownNumber(reader(entry));
      if (!Number.isFinite(value)) return;
      total += value * entryWeight(entry);
      weight += entryWeight(entry);
  });
  return weight ? total / weight : null;
}

function usagePeak(entries: any[], reader: Reader, peakReader: Reader = (entry) => entry && entry.peak) {
  const values = entries
  .map((entry) => {
      const peak = peakReader(entry);
      return knownNumber(peak != null ? peak : reader(entry));
  })
  .filter(Number.isFinite);
  return values.length ? Math.max(...values) : null;
}

type SeriesPoint = { count?: number; label: string; peak?: number; value: number };

function seriesPoint(entry: any, value: number): SeriesPoint {
  const point: SeriesPoint = { label: String((entry && entry.recorded_at) || ""), value };
  const peak = Number(entry && entry.peak);
  if (entry && entry.peak != null && Number.isFinite(peak)) point.peak = peak;
  if (Number(entry && entry.count) > 1) point.count = Number(entry.count);
  return point;
}

function pointsAverage(points: SeriesPoint[]) {
  return weightedAverage(points, (point) => point && point.value);
}

function pointsPeak(points: SeriesPoint[]) {
  return usagePeak(points, (point) => point && point.value);
}

export {
  pointsAverage,
  pointsPeak,
  SERVER_USAGE_WINDOW_MS,
  seriesPoint,
  usageEntries,
  usagePeak,
  weightedAverage,
};
export type { SeriesPoint };
