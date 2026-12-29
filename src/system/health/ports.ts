import net from "node:net";

type PortProbe = { ms: number | null; open: boolean; port: number };
type PortProbeOptions = { host?: string; timeoutMs?: number };

const DEFAULT_PROBE_TIMEOUT_MS = 1000;

function probePort(port: number, options: PortProbeOptions = {}): Promise<PortProbe> {
  const startedAt = performance.now();
  return new Promise((resolve) => {
      const socket = net.connect({ host: options.host || "127.0.0.1", port });
      const finish = (open: boolean) => {
        socket.destroy();
        resolve({ ms: open ? Math.round(performance.now() - startedAt) : null, open, port });
      };
      socket.setTimeout(options.timeoutMs || DEFAULT_PROBE_TIMEOUT_MS);
      socket.once("connect", () => finish(true));
      socket.once("timeout", () => finish(false));
      socket.once("error", () => finish(false));
  });
}

function validPorts(ports: unknown[]) {
  const numbers = ports.map((port) => Number(port)).filter((port) => Number.isInteger(port) && port > 0 && port < 65536);
  return Array.from(new Set(numbers));
}

async function probePorts(ports: unknown[], options: PortProbeOptions = {}): Promise<PortProbe[]> {
  return await Promise.all(validPorts(Array.isArray(ports) ? ports : []).map((port) => probePort(port, options)));
}

export { probePort, probePorts };
export type { PortProbe, PortProbeOptions };
