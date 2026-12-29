import { usageEntries, weightedAverage } from "./entries.js";

type HealthLoad = "cpu" | "memory" | "server_cpu" | "server_memory" | "gpu_memory";
type HealthReason = HealthLoad | "ports" | "slow_ports" | "restarts";
type HealthLevel = "good" | "warn" | "bad";
type HealthPortCheck = { ms: number | null; open: boolean; port: number };
type HealthInput = Partial<Record<HealthLoad, number|null|undefined>>& { ports?: HealthPortCheck[]; restarts?: number | null };
type HealthAssessment = {
  checked: HealthReason[];
  level: HealthLevel;
  limit: HealthReason | null;
  penalties: Partial<Record<HealthReason, number>>;
  score: number;
};
type HealthSummary = { average: number | null; latest: any; lowest: number | null };

const HEALTH_COMFORT_PERCENT = 50;
const HEALTH_GOOD_SCORE = 80;
const HEALTH_WARN_SCORE = 50;
const HEALTH_SLOW_PORT_MS = 500;
const CLOSED_PORTS_PENALTY = 60;
const SLOW_PORT_PENALTY = 10;
const RESTART_PENALTY = 15;
const RESTART_PENALTY_LIMIT = 45;
const LOADS: HealthLoad[] = ["cpu", "memory", "server_cpu", "server_memory", "gpu_memory"];

function finite(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function healthLevel(score: number): HealthLevel {
  if (score >= HEALTH_GOOD_SCORE) return "good";
  return score >= HEALTH_WARN_SCORE ? "warn" : "bad";
}

function loadPenalty(load: number) {
  return Math.min(100, Math.max(0, load - HEALTH_COMFORT_PERCENT) * (100 / (100 - HEALTH_COMFORT_PERCENT)));
}

function portPenalties(ports: HealthPortCheck[], penalties: Partial<Record<HealthReason, number>>) {
  if (!ports.length) return;
  const closed = ports.filter((check) => !check.open).length;
  penalties.ports = (closed / ports.length) * CLOSED_PORTS_PENALTY;
  const slow = ports.some((check) => check.open && Number(check.ms) > HEALTH_SLOW_PORT_MS);
  penalties.slow_ports = slow ? SLOW_PORT_PENALTY : 0;
}

function collectPenalties(input: HealthInput) {
  const penalties: Partial<Record<HealthReason, number>> = {};
  LOADS.forEach((load) => {
      const value = finite(input && input[load]);
      if (value != null) penalties[load] = loadPenalty(value);
  });
  portPenalties(Array.isArray(input && input.ports) ? (input.ports as HealthPortCheck[]) : [], penalties);
  const restarts = finite(input && input.restarts);
  if (restarts != null) penalties.restarts = Math.min(RESTART_PENALTY_LIMIT, Math.max(0, restarts) * RESTART_PENALTY);
  return penalties;
}

function worstReason(penalties: Partial<Record<HealthReason, number>>) {
  let limit: HealthReason | null = null;
  (Object.keys(penalties) as HealthReason[]).forEach((reason) => {
      const value = Number(penalties[reason]);
      if (value > 0 && (limit == null || value > Number(penalties[limit]))) limit = reason;
  });
  return limit;
}

function assessHealth(input: HealthInput): HealthAssessment | null {
  const penalties = collectPenalties(input || {});
  const checked = Object.keys(penalties) as HealthReason[];
  if (!checked.length) return null;
  const total = checked.reduce((sum, reason) => sum + Number(penalties[reason]), 0);
  const score = Number(Math.max(0, 100 - total).toFixed(1));
  return { checked, level: healthLevel(score), limit: worstReason(penalties), penalties, score };
}

function healthSummary(usage: unknown): HealthSummary {
  const entries = usageEntries(usage);
  const scores = entries.map((entry) => finite(entry && entry.score)).filter((value) => value != null) as number[];
  const source: any = usage && typeof usage === "object" ? usage : {};
  const latest = source.latest && typeof source.latest === "object" ? source.latest : null;
  return {
    average: weightedAverage(entries, (entry) => entry && entry.score),
    latest: latest && finite(latest.score) != null ? latest : null,
    lowest: scores.length ? Math.min(...scores) : null,
  };
}

export {
  assessHealth,
  HEALTH_COMFORT_PERCENT,
  HEALTH_GOOD_SCORE,
  HEALTH_SLOW_PORT_MS,
  HEALTH_WARN_SCORE,
  healthLevel,
  healthSummary,
};
export type { HealthAssessment, HealthInput, HealthLevel, HealthLoad, HealthPortCheck, HealthReason, HealthSummary };
