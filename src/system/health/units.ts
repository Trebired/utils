import { execFileSync } from "node:child_process";

const DEFAULT_CLOCK_TICKS = 100;
const DEFAULT_PAGE_SIZE = 4096;

let cachedUnits: { clockTicks: number; pageSize: number } | null = null;

function readConf(name: string, fallback: number) {
  try {
    const value = Number(String(execFileSync("getconf", [name], { encoding: "utf8", timeout: 1000 })).trim());
    return Number.isInteger(value) && value > 0 ? value : fallback;
  } catch {
    return fallback;
  }
}

function readKernelUnits() {
  if (!cachedUnits) {
    cachedUnits = {
      clockTicks: readConf("CLK_TCK", DEFAULT_CLOCK_TICKS),
      pageSize: readConf("PAGESIZE", DEFAULT_PAGE_SIZE),
    };
  }
  return cachedUnits;
}

export { readKernelUnits };
