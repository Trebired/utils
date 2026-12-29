import fs from "node:fs";
import os from "node:os";

type MemoryInfo = {
  available_bytes: number;
  percent: number | null;
  total_bytes: number;
  used_bytes: number;
};

function readMeminfoBytes(text: string, key: string) {
  const match = new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, "mu").exec(text);
  return match ? Number(match[1]) * 1024 : null;
}

function roundPercent(value: number) {
  return Number(Math.min(100, Math.max(0, value)).toFixed(2));
}

function readMemoryInfo(): MemoryInfo {
  let total = Number(os.totalmem()) || 0;
  let available = Number(os.freemem()) || 0;
  try {
    const text = fs.readFileSync("/proc/meminfo", "utf8");
    total = readMeminfoBytes(text, "MemTotal") ?? total;
    available = readMeminfoBytes(text, "MemAvailable") ?? available;
  } catch {}
  const used = Math.max(0, total - available);
  return {
    available_bytes: available,
    percent: total > 0 ? roundPercent((used / total) * 100) : null,
    total_bytes: total,
    used_bytes: used,
  };
}

export { readMemoryInfo, roundPercent };
export type { MemoryInfo };
