import { execFileSync } from "node:child_process";

type GpuDevice = {
  id: string;
  memory_total_bytes: number;
  name: string;
  pci_address: string;
};

type GpuProcessMemory = { pci_address: string; pid: number; used_bytes: number };

const MIB = 1024 * 1024;
let nvidiaMissing = false;

function normalizePciAddress(value: unknown) {
  const text = String(value ?? "").trim().toLowerCase();
  const match = /([0-9a-f]+):([0-9a-f]{2}):([0-9a-f]{2})\.([0-9a-f])$/u.exec(text);
  if (!match) return "";
  const [, domain = "", bus, device, fn] = match;
  return `${domain.slice(-4).padStart(4, "0")}:${bus}:${device}.${fn}`;
}

function nvidiaLines(args: string[]) {
  if (nvidiaMissing) return [];
  try {
    const output = execFileSync("nvidia-smi", args, { encoding: "utf8", maxBuffer: 256 * 1024, timeout: 2500 });
    return String(output).split("\n").map((line) => line.trim()).filter(Boolean);
  } catch (error: any) {
    if (error && error.code === "ENOENT") nvidiaMissing = true;
    return [];
  }
}

function csvParts(line: string) {
  return line.split(",").map((part) => part.trim());
}

function mibToBytes(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * MIB) : 0;
}

function readNvidiaDevices(): GpuDevice[] {
  return nvidiaLines(["--query-gpu=pci.bus_id,name,memory.total", "--format=csv,noheader,nounits"])
  .map((line) => {
      const [bus, name, total] = csvParts(line);
      const address = normalizePciAddress(bus);
      return address ? { id: `pci:${address}`, memory_total_bytes: mibToBytes(total), name: name || "", pci_address: address } : null;
  })
  .filter(Boolean) as GpuDevice[];
}

function readNvidiaProcessMemory(): GpuProcessMemory[] {
  return nvidiaLines(["--query-compute-apps=pid,gpu_bus_id,used_gpu_memory", "--format=csv,noheader,nounits"])
  .map((line) => {
      const [pid, bus, used] = csvParts(line);
      const address = normalizePciAddress(bus);
      const value = Number(pid);
      return address && Number.isInteger(value) && value > 0
      ? { pci_address: address, pid: value, used_bytes: mibToBytes(used) }
      : null;
  })
  .filter(Boolean) as GpuProcessMemory[];
}

export { normalizePciAddress, readNvidiaDevices, readNvidiaProcessMemory };
export type { GpuDevice, GpuProcessMemory };
