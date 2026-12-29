# @trebired/utils

Shared utility helpers for Trebired packages and applications.

This package owns small reusable normalization, env, filesystem, package metadata, product identity, version compatibility, hashing, formatting, time, and plain-object helpers. Callers own domain-specific data models, validation policy, persistence, and application behavior.

## Install

Runtime support: Bun 1+.

```sh
bun i @trebired/utils
```

## Quick Start

```ts
import {
  readEnvFile,
  readProductIdentity,
  toTrimmedString,
} from "@trebired/utils";

const env = readEnvFile(".env");
const product = readProductIdentity();
const name = toTrimmedString(env.NAME, product.name);
```

## Concepts

### Root-Only API

The package exposes its public helpers from the root import. It does not publish utility subpaths.

### Version Compatibility

Package config loaders use the version helpers to require matching major and minor versions while allowing patch drift when the package chooses that policy.

### Presets

Every Trebired package that accepts presets resolves them here, so a preset reads the same in every tool. A config names presets under `presets.use` as `<package>/<tool>/<preset>`:

```ts
presets: {
  use: ["@trebired/configs/code-discipline/preset_01"],
},
```

The name points at `.<organization>/<tool>/<preset>/config.ts` inside that package, where `<organization>` is the preset package's own `config.organization.name`, so one package carries named presets for any number of tools. Every preset has a name, and a tool accepts only presets for itself: a frontend config naming a code-discipline preset is refused. A preset default-exports a config object with its own `forVersion`, checked against the calling tool's version, and may not declare presets.

`applyPresets(config, { importModule, label, packageName, packageVersion, projectRoot, merge })` loads the presets in order, merges them, merges the config over them, and returns the result with the loaded preset files. `packageName` is the calling tool's folder name. The tool passes its own `importModule` and, when its arrays combine rather than replace, its own `merge`; `mergePresetConfig` is the default, merging objects key by key and replacing every other value. `loadPresets`, `resolvePresetFile` and `parsePresetId` expose the steps.

### Health Sampling

The health helpers measure processes and the server on Linux, so every app that reports health computes it the same way.

A process target is a key and its root PIDs, plus an optional process group id. Its tree is every root that is alive, every process in the group, and every descendant of those. CPU, memory and GPU memory are the sum over the whole tree.

Process CPU is the CPU time the tree used since the previous sample of the same key, divided by the elapsed time and by the number of logical CPUs, so 100% means every core was busy. The first sample of a key returns `cpu: null`, never an estimate. A process that joined the tree counts in full only when it started after the previous sample. Server CPU reads `/proc/stat`, counts iowait as idle, and also returns `percent: null` on its first sample.

Used server memory is `MemTotal` minus `MemAvailable`, so page cache the kernel can reclaim is not used. Process memory is the resident memory of the tree, as a share of `MemTotal`.

Process GPU items exist only for NVIDIA devices where the tree holds memory, read from `nvidia-smi` and keyed by PCI address (`pci:0000:07:00.0`). `memory_percent` is the tree's share of that device's memory. No driver interface gives per-process GPU compute load reliably, so it is not reported.

### Usage Series

A usage series is `{ interval_ms, latest, history, archive }`. `appendUsageSeries` adds the latest sample, keeps `limit` samples in `history`, and folds older samples into the archive in minute buckets that double in width once more than 360 buckets exist. Archived points carry `count` and `peak`, so averages stay weighted and peaks survive folding. The series helpers are browser-safe.

`assessHealth(input)` scores one moment of a process from 0 to 100, where 100 means every check passed. Pass what was measured: `cpu` and `memory` (the process's share of the server), `server_cpu` and `server_memory` (how busy and how full the server is), `gpu_memory`, `ports` (`probePorts` results for the ports the process should answer on) and `restarts` (crash restarts so far). Each load costs nothing up to 50% and up to 100 points at 100%. A port that does not answer costs up to 60 points (all of them closed), an answer slower than 500 ms costs 10, and each restart 15, at most 45. The costs add up; `limit` names the biggest one, `checked` lists what was measured and `penalties` holds each cost. A score of 80 or more is `"good"`, 50 or more `"warn"`, below that `"bad"` (`healthLevel`). `healthSummary(usage)` reads a usage series of recorded scores and gives the latest entry, the weighted average and the lowest score. `probePort` and `probePorts` (Node only) try a TCP connection to `127.0.0.1` with a 1 second timeout and report `{ port, open, ms }`. CPU is a share of the whole server, so a process that keeps one core of many busy still scores well.

## Runtime

Filesystem, env, package-json, product identity and health sampling helpers are Node/Bun runtime helpers. The health samplers read `/proc` and run on Linux only. Pure value helpers remain browser-safe through the root browser condition.

## Public API

The root export includes pure value helpers, env helpers, filesystem helpers, hashing helpers, health samplers (`createProcessSampler`, `createSystemCpuSampler`, `readMemoryInfo`, `readProcessTable`, `processTreePids`, `isProcessAlive`, `toPids`, `readNvidiaDevices`, `readNvidiaProcessMemory`, `normalizePciAddress`), usage series helpers (`appendUsageSeries`, `archiveUsageSamples`, `readUsageArchive`, `usageEntries`, `weightedAverage`, `usagePeak`, `seriesPoint`, `pointsAverage`, `pointsPeak`, `SERVER_USAGE_WINDOW_MS`), health scoring (`assessHealth`, `healthLevel`, `healthSummary`, `probePort`, `probePorts`), package metadata helpers, preset helpers, product identity helpers, result metadata helpers, time helpers, and version compatibility helpers.

## What It Does Not Do

This package does not:

- Own domain validation or persistence.
- Replace package-specific config loaders.
- Provide application-specific product metadata.
- Expose utility subpaths as public API.
- Run a timer for the health samplers, or store, send or render their samples.
- Sample processes on macOS or Windows.
