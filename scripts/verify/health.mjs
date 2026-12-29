import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";

function burn(ms) {
  const end = Date.now() + ms;
  let value = 0;
  while (Date.now() < end) value += Math.sqrt(value + 1);
  return value;
}

async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifyProcessTree(root) {
  const { processTreePids, readProcessTable } = root;
  const child = spawn("sleep", ["30"], { stdio: "ignore" });
  try {
    await wait(100);
    const tree = processTreePids(readProcessTable(), [process.pid]);
    assert.ok(tree.includes(process.pid), "tree contains its root");
    assert.ok(tree.includes(child.pid), "tree contains a spawned child");
  } finally {
    child.kill();
  }
}

async function verifyProcessCpu(root) {
  const sampler = root.createProcessSampler();
  const [first] = sampler.sample([{ key: "self", pids: [process.pid] }], { gpu: false });
  assert.equal(first.sample.cpu, null, "first sample has no CPU delta yet");
  assert.ok(first.sample.memory.used_bytes > 0, "memory counts the process");
  burn(600);
  const [second] = sampler.sample([{ key: "self", pids: [process.pid] }], { gpu: false });
  assert.ok(second.sample.cpu.percent > 0, "busy work shows CPU use");
  assert.ok(second.sample.cpu.percent <= 100, "CPU is a share of the whole machine");
  await wait(600);
  const [third] = sampler.sample([{ key: "self", pids: [process.pid] }], { gpu: false });
  assert.ok(third.sample.cpu.percent < second.sample.cpu.percent, "an idle interval reads lower than a busy one");
  const [gone] = sampler.sample([{ key: "gone", pids: [999999999] }], { gpu: false });
  assert.deepEqual(gone.sample.process_pids, [], "a dead PID has no tree");
  assert.equal(gone.sample.memory, null, "a dead PID has no memory");
}

function verifySystem(root) {
  const memory = root.readMemoryInfo();
  assert.ok(memory.total_bytes > 0 && memory.available_bytes > 0, "memory totals are read");
  assert.equal(memory.used_bytes, memory.total_bytes - memory.available_bytes, "used memory excludes reclaimable cache");
  const cpu = root.createSystemCpuSampler();
  assert.equal(cpu.sample().percent, null, "first server CPU sample has no delta");
  burn(300);
  const next = cpu.sample();
  assert.ok(next.percent > 0 && next.percent <= 100, "server CPU reads a percent");
  assert.ok(next.items.length >= 1, "server CPU has at least one group");
}

function verifySeries(browser) {
  const { appendUsageSeries, usageEntries, usagePeak, weightedAverage } = browser;
  let usage = null;
  for (let index = 0; index < 5; index += 1) {
    usage = appendUsageSeries(
      usage,
      { percent: index * 10, recorded_at: new Date(Date.UTC(2026, 0, 1, 0, 0, index * 5)).toISOString() },
      { intervalMs: 5000, limit: 3, peak: "percent" }
    );
  }
  assert.equal(usage.history.length, 3, "history keeps the limit");
  const entries = usageEntries(usage);
  assert.equal(usagePeak(entries, (entry) => entry.percent), 40, "peak spans archive and history");
  assert.equal(weightedAverage([], (entry) => entry.percent), null, "no entries means no average");
}

function verifyHealthScore(browser) {
  const { assessHealth, healthSummary } = browser;
  assert.equal(assessHealth({}), null, "nothing measured means no score");
  const idle = assessHealth({ cpu: 1, memory: 2, ports: [{ ms: 3, open: true, port: 80 }], restarts: 0, server_memory: 40 });
  assert.equal(idle.score, 100, "an idle process that answers is fully healthy");
  assert.equal(idle.limit, null, "nothing holds a healthy process back");
  assert.ok(idle.checked.includes("ports"), "the checks are listed");
  const full = assessHealth({ cpu: 5, server_memory: 75 });
  assert.equal(full.score, 50, "load past 50% costs evenly up to 100 points at 100%");
  assert.equal(full.limit, "server_memory", "the biggest cost is named");
  const closed = assessHealth({ ports: [{ ms: null, open: false, port: 80 }], restarts: 2 });
  assert.equal(closed.score, 10, "a closed port and restarts add up");
  assert.equal(closed.level, "bad", "a low score is bad");
  const summary = healthSummary({ history: [{ score: 90 }, { score: 60 }], latest: { score: 60 } });
  assert.equal(summary.lowest, 60, "the lowest score is kept");
  assert.equal(summary.average, 75, "the average is weighted");
}

async function verifyPortProbe(root) {
  const server = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  try {
    const [open, closed] = await root.probePorts([server.port, 1], { timeoutMs: 500 });
    assert.equal(open.open, true, "a listening port answers");
    assert.ok(open.ms >= 0, "an answer has a time");
    assert.equal(closed.open, false, "a closed port does not answer");
  } finally {
    server.stop(true);
  }
}

async function verifyBrowserSafeSeries(rootDir) {
  const files = ["archive.js", "entries.js", "health.js"].map((name) => path.join(rootDir, "dist", "pure", "usage", name));
  const texts = await Promise.all(files.map((file) => Bun.file(file).text()));
  assert.ok(texts.every((text) => !/from "node:/u.test(text)), "usage series import no Node module");
  const browserEntry = await Bun.file(path.join(rootDir, "dist", "browser.js")).text();
  assert.ok(!browserEntry.includes("system/health"), "the browser entry leaves the samplers out");
}

async function verifyHealth(root, browser, rootDir) {
  await verifyProcessTree(root);
  await verifyProcessCpu(root);
  verifySystem(root);
  verifySeries(browser);
  verifyHealthScore(browser);
  await verifyPortProbe(root);
  await verifyBrowserSafeSeries(rootDir);
}

export { verifyHealth };
