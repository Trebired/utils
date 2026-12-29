import fs from "node:fs";

type ProcessEntry = { pgrp: number; ppid: number; rssPages: number; startTicks: number; ticks: number };
type ProcessTable = ReadonlyMap<number, ProcessEntry>;

function parseStat(raw: string): ProcessEntry | null {
  const fields = raw.slice(raw.lastIndexOf(")") + 2).split(" ");
  if (fields.length < 22) return null;
  return {
    pgrp: Number(fields[2]) || 0,
    ppid: Number(fields[1]) || 0,
    rssPages: Number(fields[21]) || 0,
    startTicks: Number(fields[19]) || 0,
    ticks: (Number(fields[11]) || 0) + (Number(fields[12]) || 0),
  };
}

function readProcessEntry(pid: number) {
  try {
    return parseStat(fs.readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return null;
  }
}

function readProcessTable(): ProcessTable {
  const table = new Map<number, ProcessEntry>();
  let names: string[] = [];
  try {
    names = fs.readdirSync("/proc");
  } catch {
    return table;
  }
  for (const name of names) {
    if (!/^\d+$/u.test(name)) continue;
    const entry = readProcessEntry(Number(name));
    if (entry) table.set(Number(name), entry);
  }
  return table;
}

function toPids(values: unknown) {
  const out = new Set<number>();
  (Array.isArray(values) ? values : []).forEach((value) => {
      const pid = Math.floor(Number(value));
      if (Number.isFinite(pid) && pid > 0) out.add(pid);
  });
  return Array.from(out);
}

function processTreePids(table: ProcessTable, rootPids: unknown, processGroupId?: unknown) {
  const members = new Set(toPids(rootPids).filter((pid) => table.has(pid)));
  const group = Math.floor(Number(processGroupId));
  if (group > 1) table.forEach((entry, pid) => entry.pgrp === group && members.add(pid));
  let grew = members.size > 0;
  while (grew) {
    grew = false;
    table.forEach((entry, pid) => {
        if (members.has(pid) || !members.has(entry.ppid)) return;
        members.add(pid);
        grew = true;
    });
  }
  return Array.from(members).sort((left, right) => left - right);
}

function readProcessPssBytes(pid: number): number | null {
  try {
    const match = /^Pss:\s+(\d+)\s+kB$/mu.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`, "utf8"));
    return match ? Number(match[1]) * 1024 : null;
  } catch {
    return null;
  }
}

function isProcessAlive(pid: unknown) {
  const value = Math.floor(Number(pid));
  return Number.isFinite(value) && value > 0 && readProcessEntry(value) != null;
}

export { isProcessAlive, processTreePids, readProcessPssBytes, readProcessTable, toPids };
export type { ProcessEntry, ProcessTable };
