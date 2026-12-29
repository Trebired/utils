const ARCHIVE_BUCKET_MS = 60 * 1000;
const ARCHIVE_POINT_LIMIT = 360;
const SKIPPED_FIELDS = new Set(["count", "items", "peak", "recorded_at"]);

type ArchivePoint = Record<string, any>& { count: number; recorded_at: string };
type UsageArchive = { bucket_ms: number; points: ArchivePoint[] };
type ArchiveOptions = { itemPeak?: string; peak?: string };
type UsageSeriesOptions = ArchiveOptions& { intervalMs: number; limit: number };

function sampleTime(entry: any) {
  const parsed = Date.parse(String((entry && entry.recorded_at) || ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function finite(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  return value !== "" && Number.isFinite(number) ? number : null;
}

function averaged(left: unknown, leftCount: number, right: unknown, rightCount: number) {
  const first = finite(left);
  const second = finite(right);
  if (first == null) return second;
  if (second == null) return first;
  return Number(((first * leftCount + second * rightCount) / (leftCount + rightCount)).toFixed(2));
}

function highest(...values: unknown[]) {
  const numbers = values.map(finite).filter((value) => value != null) as number[];
  return numbers.length ? Math.max(...numbers) : null;
}

function numericFields(source: any) {
  const fields: Record<string, number> = {};
  Object.keys(source && typeof source === "object" ? source : {}).forEach((key) => {
      if (SKIPPED_FIELDS.has(key)) return;
      const value = finite(source[key]);
      if (value != null) fields[key] = value;
  });
  return fields;
}

function mergeNumericFields(left: any, leftCount: number, right: any, rightCount: number) {
  const merged: Record<string, number|null> = {};
  new Set([...Object.keys(numericFields(left)), ...Object.keys(numericFields(right))]).forEach((key) => {
      merged[key] = averaged(left[key], leftCount, right[key], rightCount);
  });
  return merged;
}

function itemKey(item: any, index: number) {
  return item && item.id != null && item.id !== "" ? `id:${String(item.id)}` : `index:${index}`;
}

function toArchiveItem(item: any, options: ArchiveOptions) {
  const next: Record<string, any> = { ...numericFields(item) };
  if (item && item.id != null) next.id = item.id;
  if (item && typeof item.name === "string") next.name = item.name;
  if (options.itemPeak) next.peak = highest(item && item.peak, item && item[options.itemPeak]);
  return next;
}

function mergeItems(left: any[], leftCount: number, right: any[], rightCount: number) {
  const byKey = new Map<string, any>();
  left.forEach((item, index) => byKey.set(itemKey(item, index), item));
  right.forEach((item, index) => {
      const key = itemKey(item, index);
      const current = byKey.get(key);
      if (!current) return byKey.set(key, item);
      byKey.set(key, {
          ...current,
          ...mergeNumericFields(current, leftCount, item, rightCount),
          peak: highest(current.peak, item.peak),
      });
  });
  return Array.from(byKey.values());
}

function toArchivePoint(entry: any, bucketStart: number, options: ArchiveOptions): ArchivePoint {
  const point: ArchivePoint = {
    ...numericFields(entry),
    count: Number(entry.count) || 1,
    recorded_at: new Date(bucketStart).toISOString(),
  };
  if (options.peak) point.peak = highest(entry.peak, entry[options.peak]);
  if (Array.isArray(entry.items)) point.items = entry.items.map((item: any) => toArchiveItem(item, options));
  return point;
}

function mergePoints(left: ArchivePoint, right: ArchivePoint): ArchivePoint {
  const merged: ArchivePoint = {
    ...left,
    ...mergeNumericFields(left, left.count, right, right.count),
    count: left.count + right.count,
  };
  if (left.peak != null || right.peak != null) merged.peak = highest(left.peak, right.peak);
  if (Array.isArray(left.items) || Array.isArray(right.items)) {
    merged.items = mergeItems(left.items || [], left.count, right.items || [], right.count);
  }
  return merged;
}

function addToBuckets(points: ArchivePoint[], entry: any, bucketMs: number, options: ArchiveOptions) {
  const time = sampleTime(entry);
  if (time == null) return points;
  const bucketStart = Math.floor(time / bucketMs) * bucketMs;
  const next = toArchivePoint(entry, bucketStart, options);
  const last = points[points.length - 1];
  if (last && sampleTime(last) === bucketStart) {
    points[points.length - 1] = mergePoints(last, next);
    return points;
  }
  points.push(next);
  return points;
}

function readUsageArchive(value: unknown): UsageArchive {
  const source: any = value && typeof value === "object" ? value : {};
  return {
    bucket_ms: Number(source.bucket_ms) > 0 ? Number(source.bucket_ms) : ARCHIVE_BUCKET_MS,
    points: Array.isArray(source.points) ? source.points.slice() : [],
  };
}

function archiveUsageSamples(archiveInput: unknown, entries: any[], options: ArchiveOptions = {}) {
  const archive = readUsageArchive(archiveInput);
  let points = entries.reduce((next: ArchivePoint[], entry) => addToBuckets(next, entry, archive.bucket_ms, options), archive.points);
  let bucketMs = archive.bucket_ms;
  while (points.length > ARCHIVE_POINT_LIMIT) {
    bucketMs *= 2;
    const size = bucketMs;
    points = points.reduce((next: ArchivePoint[], point) => addToBuckets(next, point, size, options), []);
  }
  return { bucket_ms: bucketMs, points };
}

function appendUsageSeries(currentUsage: unknown, latest: unknown, options: UsageSeriesOptions) {
  const usage: any = currentUsage && typeof currentUsage === "object" ? currentUsage : {};
  const sample = latest && typeof latest === "object" ? latest : null;
  const history = Array.isArray(usage.history) ? usage.history : [];
  const grown = sample ? [...history, sample] : history;
  const overflow = Math.max(0, grown.length - options.limit);
  return {
    interval_ms: options.intervalMs,
    latest: sample || (usage.latest && typeof usage.latest === "object" ? usage.latest : null),
    history: grown.slice(overflow),
    archive: overflow ? archiveUsageSamples(usage.archive, grown.slice(0, overflow), options) : readUsageArchive(usage.archive),
  };
}

export { appendUsageSeries, archiveUsageSamples, readUsageArchive };
export type { ArchiveOptions, ArchivePoint, UsageArchive };
