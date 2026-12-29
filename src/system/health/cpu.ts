import fs from "node:fs";
import os from "node:os";
import { roundPercent } from "./memory.js";

type CpuTimes = { busy: number; total: number };
type CpuGroup = { id: string; label: string; socket_index: number };
type CpuGroupResolver = (cpuIndex: number) => CpuGroup | null | undefined;
type CpuUsageItem = CpuGroup& { percent: number };
type SystemCpuSample = { items: CpuUsageItem[]; percent: number | null; recorded_at: string };

const DEFAULT_GROUP: CpuGroup = { id: "cpu_socket_0", label: "Socket 1", socket_index: 0 };

function timesFromProcStat(): CpuTimes[] | null {
  try {
    const lines = fs.readFileSync("/proc/stat", "utf8").split("\n").filter((line) => /^cpu\d+\s/u.test(line));
    return lines.map((line) => {
        const values = line.trim().split(/\s+/u).slice(1, 9).map((part) => Number(part) || 0);
        const total = values.reduce((sum, value) => sum + value, 0);
        const idle = (values[3] || 0) + (values[4] || 0);
        return { busy: total - idle, total };
    });
  } catch {
    return null;
  }
}

function timesFromNode(): CpuTimes[] {
  return os.cpus().map((cpu) => {
      const { idle, irq, nice, sys, user } = cpu.times;
      return { busy: user + nice + sys + irq, total: user + nice + sys + irq + idle };
  });
}

function readCpuTimes() {
  const fromProc = timesFromProcStat();
  return fromProc && fromProc.length ? fromProc : timesFromNode();
}

function busyPercent(current: CpuTimes, previous: CpuTimes | undefined) {
  if (!previous) return null;
  const total = current.total - previous.total;
  if (!(total > 0)) return null;
  return roundPercent(((current.busy - previous.busy) / total) * 100);
}

function sumTimes(entries: CpuTimes[]) {
  return entries.reduce((sum, entry) => ({ busy: sum.busy + entry.busy, total: sum.total + entry.total }), { busy: 0, total: 0 });
}

function groupTimes(times: CpuTimes[], groupOf: CpuGroupResolver | undefined) {
  const groups = new Map<string, {group:CpuGroup;times:CpuTimes[]}>();
  times.forEach((entry, cpuIndex) => {
      const group = (groupOf && groupOf(cpuIndex)) || DEFAULT_GROUP;
      const current = groups.get(group.id) || { group, times: [] };
      current.times.push(entry);
      groups.set(group.id, current);
  });
  return Array.from(groups.values())
  .map((entry) => ({ group: entry.group, times: sumTimes(entry.times) }))
  .sort((left, right) => left.group.socket_index - right.group.socket_index);
}

function createSystemCpuSampler() {
  let previousTotal: CpuTimes | undefined;
  const previousGroups = new Map<string, CpuTimes>();

  function sample(options: { groupOf?: CpuGroupResolver } = {}): SystemCpuSample {
    const times = readCpuTimes();
    const total = sumTimes(times);
    const groups = groupTimes(times, options.groupOf);
    const items: CpuUsageItem[] = [];
    groups.forEach(({ group, times: groupTotal }) => {
        const percent = busyPercent(groupTotal, previousGroups.get(group.id));
        previousGroups.set(group.id, groupTotal);
        if (percent != null) items.push({ ...group, percent });
    });
    const percent = busyPercent(total, previousTotal);
    previousTotal = total;
    return { items, percent, recorded_at: new Date().toISOString() };
  }

  return { sample };
}

export { createSystemCpuSampler };
export type { CpuGroup, CpuGroupResolver, CpuUsageItem, SystemCpuSample };
