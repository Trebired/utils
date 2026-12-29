import { readKernelUnits } from "./units.js";
import { readMemoryInfo, roundPercent } from "./memory.js";
import { normalizePciAddress, readNvidiaDevices, readNvidiaProcessMemory } from "./nvidia.js";
import type { GpuDevice, GpuProcessMemory } from "./nvidia.js";
import { processTreePids, readProcessPssBytes, readProcessTable } from "./table.js";
import type { ProcessTable } from "./table.js";
import os from "node:os";

type ProcessTarget = { key: string; pids: unknown; processGroupId?: unknown };

type ProcessGpuItem = {
  id: string;
  memory_percent: number | null;
  memory_total_bytes: number;
  memory_used_bytes: number;
  name: string;
  pci_address: string;
};

type ProcessSample = {
  cpu: { percent: number; recorded_at: string } | null;
  gpu: { items: ProcessGpuItem[]; recorded_at: string } | null;
  memory: { free_bytes: number; percent: number | null; recorded_at: string; total_bytes: number; used_bytes: number } | null;
  process_pids: number[];
  recorded_at: string;
};

type SampleOptions = { devices?: Array<Partial<GpuDevice>>; forgetOthers?: boolean; gpu?: boolean };

type TickEntry = { start: number; ticks: number };
type TickState = { at: number; ticks: Map<string, TickEntry>; uptime: number };

function treeTicks(pids: number[], table: ProcessTable) {
  const ticks = new Map<string, TickEntry>();
  pids.forEach((pid) => {
      const entry = table.get(pid);
      const start = entry?.startTicks ?? 0;
      ticks.set(`${pid}:${start}`, { start, ticks: entry?.ticks || 0 });
  });
  return ticks;
}

function usedTicks(current: Map<string, TickEntry>, before: TickState, clockTicks: number) {
  let used = 0;
  current.forEach((entry, key) => {
      const previous = before.ticks.get(key);
      if (previous) used += Math.max(0, entry.ticks - previous.ticks);
      else if (entry.start / clockTicks >= before.uptime - 1) used += entry.ticks;
  });
  return used;
}

function memorySample(pids: number[], table: ProcessTable, recordedAt: string) {
  if (!pids.length) return null;
  const { pageSize } = readKernelUnits();
  const memory = readMemoryInfo();
  const used = pids.reduce((sum, pid) => sum + (readProcessPssBytes(pid) ?? (table.get(pid)?.rssPages || 0) * pageSize), 0);
  return {
    free_bytes: memory.available_bytes,
    percent: memory.total_bytes > 0 ? roundPercent((used / memory.total_bytes) * 100) : null,
    recorded_at: recordedAt,
    total_bytes: memory.total_bytes,
    used_bytes: used,
  };
}

function deviceIndex(devices: Array<Partial<GpuDevice>>) {
  const byAddress = new Map<string, Partial<GpuDevice>>();
  devices.forEach((device) => {
      const address = normalizePciAddress(device && device.pci_address);
      if (address) byAddress.set(address, device);
  });
  return byAddress;
}

function gpuSample(pids: number[], usage: GpuProcessMemory[], devices: Map<string, Partial<GpuDevice>>, recordedAt: string) {
  const members = new Set(pids);
  const usedByAddress = new Map<string, number>();
  usage.forEach((entry) => {
      if (members.has(entry.pid)) usedByAddress.set(entry.pci_address, (usedByAddress.get(entry.pci_address) || 0) + entry.used_bytes);
  });
  const items: ProcessGpuItem[] = Array.from(usedByAddress.entries()).map(([address, used]) => {
      const device = devices.get(address) || {};
      const total = Number(device.memory_total_bytes) || 0;
      return {
        id: `pci:${address}`,
        memory_percent: total > 0 ? roundPercent((used / total) * 100) : null,
        memory_total_bytes: total,
        memory_used_bytes: used,
        name: String(device.name || ""),
        pci_address: address,
      };
  });
  return { items, recorded_at: recordedAt };
}

function createProcessSampler() {
  const previous = new Map<string, TickState>();

  function cpuSample(key: string, pids: number[], table: ProcessTable, now: number, uptime: number, recordedAt: string) {
    const ticks = treeTicks(pids, table);
    const before = previous.get(key);
    previous.set(key, { at: now, ticks, uptime });
    if (!before || now <= before.at || !pids.length) return null;
    const { clockTicks } = readKernelUnits();
    const seconds = (now - before.at) / 1000;
    const cores = Math.max(1, os.cpus().length);
    const percent = (usedTicks(ticks, before, clockTicks) / clockTicks / seconds / cores) * 100;
    return { percent: roundPercent(percent), recorded_at: recordedAt };
  }

  function forget(keepKeys: Iterable<string>) {
    const keep = new Set(keepKeys);
    for (const key of previous.keys()) if (!keep.has(key)) previous.delete(key);
  }

  function sample(targets: ProcessTarget[], options: SampleOptions = {}) {
    const list = Array.isArray(targets) ? targets.filter((target) => target && target.key) : [];
    if (options.forgetOthers) forget(list.map((target) => target.key));
    if (!list.length) return [];
    const table = readProcessTable();
    const now = Date.now();
    const uptime = os.uptime();
    const recordedAt = new Date(now).toISOString();
    const usage = options.gpu === false ? [] : readNvidiaProcessMemory();
    const devices = usage.length ? deviceIndex(options.devices && options.devices.length ? options.devices : readNvidiaDevices()) : new Map();
    return list.map((target) => {
        const pids = processTreePids(table, target.pids, target.processGroupId);
        const result: ProcessSample = {
          cpu: cpuSample(target.key, pids, table, now, uptime, recordedAt),
          gpu: usage.length ? gpuSample(pids, usage, devices, recordedAt) : null,
          memory: memorySample(pids, table, recordedAt),
          process_pids: pids,
          recorded_at: recordedAt,
        };
        return { key: target.key, sample: result };
    });
  }

  return { forget, sample };
}

export { createProcessSampler };
export type { ProcessGpuItem, ProcessSample, ProcessTarget, SampleOptions };
