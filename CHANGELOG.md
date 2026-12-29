# Changelog

All notable package changes are documented here.

## Unreleased

- `formatPercent` and `formatBytes` treat a missing value (`null`, `undefined`, an empty string) as unknown and return the fallback (`"unknown"`), or `"0 B"` with `formatBytes(value, { invalid: "zero" })`. Before, a missing value became `0%` or `0 B`, so a page showed zero for something it never measured.
- Added health sampling, so every app that reports health measures it the same way. `createProcessSampler` measures CPU, memory and GPU memory for whole process trees. `createSystemCpuSampler` reads server CPU from `/proc/stat`, and `readMemoryInfo` reads server memory from `/proc/meminfo`. `readProcessTable`, `processTreePids`, `isProcessAlive`, `toPids`, `readNvidiaDevices`, `readNvidiaProcessMemory` and `normalizePciAddress` expose the steps. Process CPU is the time used since the previous sample of the same key; the first sample returns `null`. Used memory excludes cache the kernel can reclaim. A process's memory is its proportional share (PSS, from `/proc/<pid>/smaps_rollup`), so memory several processes share, such as a database's shared buffers, counts once across the tree instead of once per process; where that file can't be read, the resident size is used. The samplers run on Linux only.
- Added usage series helpers for health history: `appendUsageSeries`, `archiveUsageSamples`, `readUsageArchive`, `usageEntries`, `weightedAverage`, `usagePeak`, `seriesPoint`, `pointsAverage`, `pointsPeak` and `SERVER_USAGE_WINDOW_MS`. They are browser-safe. `weightedAverage` and `usagePeak` skip missing values (`null`, `undefined`, an empty string) rather than counting them as 0.
- Added health scoring for processes. `assessHealth` scores one moment from 0 to 100 (100 means every check passed) from the process's CPU and memory, how busy and how full the server is, GPU memory, whether its ports answer and how often it was restarted after a crash. Loads cost nothing up to 50%; a closed port, a slow answer and each restart cost points too. The result names the biggest cost in `limit`, lists `checked` and `penalties`, and has a level from `healthLevel`: `good` (80 and up), `warn` (50 and up) or `bad`. `healthSummary` reads a recorded score series. `probePort` and `probePorts` (Node only) try TCP connections to `127.0.0.1`.

## 0.9.10

- Every formatter uses a locale. `time()` builds relative times (`rel_short`, `rel_long`) with `Intl.RelativeTimeFormat`, so they follow the language's grammar ("před 5 dny", "včera", "vor 5 Tagen") instead of always printing English. `formatCount`, `formatPercent`, `formatTemperature`, `formatBytes`, `formatCompactBytes` and `formatClockTimeLabel` take `locale` and format numbers with that language's decimal and grouping separators. The locale is the one passed, then the language of the server render in progress, then the page's `lang`, then English; there is no way to turn it off, and `formatCount` no longer accepts `locale: false`. `resolveLocale` is exported for code that needs the same choice, and `withRenderLocale(locale, render)` sets the language for a synchronous server render, which `@trebired/frontend` does for every page it renders.

## 0.9.9

- `requestCookies` parses the `Cookie` header when the request carries no `cookies` object. Before, it returned an empty object unless the app had installed a cookie parser, so a package reading a cookie through it silently saw nothing in an app without one. A parsed `cookies` object still wins, and the first value of a repeated name is kept.

## 0.9.8

- Moved the repository's own Code Discipline config to `@trebired/code-discipline` 8 and the named preset `@trebired/configs/code-discipline/preset_01` from `@trebired/configs` 0.6.0.

## 0.9.7

- Added the shared preset system: `applyPresets`, `loadPresets`, `resolvePresetFile`, `parsePresetId` and `mergePresetConfig`. A config names `<package>/<tool>/<preset>` under `presets.use`, the preset is read from `.<organization>/<tool>/<preset>/config.ts` in that package, and a tool accepts only presets for itself, so one package carries named presets for many tools and every tool resolves them the same way.

## 0.9.6

- Moved to `@trebired/logger-adapter` 0.6.0, which depends on `@trebired/logger` 3.0.0.
- Updated the shipped `.trebired/logger/config.ts` `forVersion` to `3.0.0`. The logger checks `forVersion` by major and minor version, so under `@trebired/logger` 3.0 the old `2.7.0` value failed the check and this package's log prefix was dropped.

## 0.9.5

- Changed the verification scripts and examples to print through `@trebired/logger-adapter` instead of `console` and `process.stdout`.
- Added `@trebired/logger-adapter` as a development dependency for the verification scripts.

## 0.9.4

- Updated the shipped `.trebired/logger/config.ts` `forVersion` to `2.7.0` and the `@trebired/code-discipline` / `@trebired/configs` ranges to `^7.2.0` / `^0.4.0`. The logger config named an older release, so under `@trebired/logger` 2.7 the version check threw and this package's log prefix was dropped.

## 0.9.3

- Fixed the key-order rule breaking callers that do not pass `config`. Omitting it now skips the check instead of failing, so a package published before the option existed keeps working. Order is still enforced wherever the config object is supplied.

## 0.9.2

- Fixed the key-order rule masking the clearer missing-value error. A config file with no `forVersion` at all now fails with `config is missing forVersion` rather than `must declare forVersion first`, since the order rule only applies once the key is present.

## 0.9.1

- Fixed `assertForVersionFirst()` applying to programmatic option objects. The key-order rule now runs only when `configPath` is set, so it governs real `.trebired/<package>/config.ts` files and leaves inline or partial option objects alone. 0.9.0 rejected legitimate calls such as `createBootstrap({ logger, subsystems })` and `applyProjectConfigToFrontendBundlerOptions(options, projectConfig)`, where key order carries no meaning.
- Changed `ForVersionValidationOptions.config` back to optional, since it is only required when a config path is being validated.

## 0.9.0

- Added `assertForVersionFirst()` and wired it into `assertCompatibleForVersion()` and `resolveForVersion()`. A config must now declare `forVersion` as its first key, so a config cannot bury its version target below other options.
- Changed `ForVersionValidationOptions.config` to a required field carrying the config object itself. Validation reads its key order, so a caller that does not pass the object fails with `config object was not provided for validation`. Every package that validates a `forVersion` must pass `config`. There is no opt-out flag.

## 0.8.0

- Removed the env module (`readEnvFile`, `writeEnvFileValue`, `writeEnvFileObject`, `parseEnvText`, `formatEnvAssignment`, `sortEnvKeys`, `serializeEnvLines`, `updateEnvTextValue`, `stripEnvQuotes`, `parseEnvAssignmentLine`, `readProcessEnv`, `readProcessEnvValue`, `writeProcessEnvValue`, `deleteProcessEnvValues`, `normalizeProcessEnvObject`, `buildProcessEnvObject`, `writeProcessEnvObject`, `readProcessEnvFlag`, `readProcessEnvNumber`, `readOptionalNonNegativeEnvNumber`) and their types. This moved to the new `@trebired/env` package.
- Added `disconnectSocketHard(socket)`, a defensive `socket.disconnect(true)` wrapper.
- Added a framework-agnostic HTTP request/response helper module (`requestHeader`, `requestBody`, `requestCookies`, `requestQuery`, `responseSecure`, `setResponseHeader`, `sendJson`, `sendText`, `redirectResponse`, `serverObject`, `serverString`, and the `ServerRequestLike`/`ServerResponseLike`/`HeaderMap`/`CookieOptions` types), relocated from `@trebired/frontend/server`, which now re-exports it.
- Added `findPackageConfigPath(packageName, options?)` and `loadPackageConfig(packageName, options?)`: find and load a consumer's `.{organization}/<packageName>/config.ts`, the same walk-up-and-dynamically-import mechanism `@trebired/frontend` and `@trebired/bundler` each already reimplement privately for their own config. Organization directory name is read from the caller's own `package.json#config.organization.name` via the existing `readOrganizationIdentity`, not hardcoded.

## 0.7.0

- Added a `quote` option (default `true`, matching prior behavior) to `formatEnvAssignment()`, and threaded it through `writeEnvFileValue()`/`writeEnvFileObject()`/`updateEnvTextValue()` so consumers that need unquoted `.env` output can opt out of the default `KEY="value"` quoting.
- Added a `sortKeys` option to `writeEnvFileObject()` for supplying a custom key ordering instead of the default alphabetical `sortEnvKeys()`.
- Fixed `writeProcessEnvObject()`'s `useEnvFileValue` handling to respect `onlyMissing`: previously it always overwrote `process.env.ENV_FILE` from `ENV_FILE_VALUE` regardless of `onlyMissing`, letting a lower-precedence env file's `ENV_FILE` value clobber one the process was already launched with.
- Added `readProcessEnvFlag(name, fallback)`, `readProcessEnvNumber(name, fallback, options?)`, and `readOptionalNonNegativeEnvNumber(value)`, pure env-value parsing helpers with no prior equivalent in this package.

## 0.6.0

- Removed `readPackageIdentity()`, `PackageIdentity`, and `PackageIdentityOptions`. Compose `readPackageJsonUrl()`/`readPackageJsonPath()`, `readOrganizationIdentity()`, and the new pure helpers below directly instead.
- Added `packageScope()` and `packageSlug()` to the root and browser exports (moved out of the removed `package-identity` module; unchanged behavior).
- Added `joinLogGroup(...parts)`, a pure helper that trims and joins non-empty parts with `.` for building dotted log-group names.
- Removed `config.creator` from `package.json`; unused by any code. `author` remains the only creator/authorship field.

## 0.5.0

- Added `readOrganizationIdentity()` and `OrganizationIdentity`/`OrganizationIdentityOptions` types, reading `package.json#config.organization.{displayName,name,website}`.
- Changed `readProductIdentity()` to read the nested `package.json#config.product.{displayName,name,website}` shape instead of the flat `config.productName`/`config.productWebsite`/`config.productDomain` keys, matching `config.organization`'s shape. Added `displayName` to `ProductIdentity`.
- Changed `readPackageIdentity()` to derive `organizationName` through `readOrganizationIdentity()` instead of duck-typing `config.organization.name` itself.

## 0.4.4

- Made package `forVersion` validation failures emit compact config diagnostics instead of uncaught `Error` source-frame dumps.

## 0.4.3

- Extended `nowIso()` to accept existing date, timestamp, or ISO-compatible string inputs.

## 0.4.2

- Added shared package identity/log-group metadata helpers and explicit date/ISO time helpers for package runtimes.

## 0.4.1

- Added shared runtime label helpers, local listening-port helpers, and configurable env assignment formatting.

## 0.4.0

- Added shared text error/unique helpers, numeric integer set helpers, result metadata helpers, date label/partition formatting helpers, Node filesystem helpers, and SHA-256 hashing.
- Expanded browser-safe exports for pure text, result, number, and time helpers.

## 0.3.1

- Made `toArray()` default to `any[]` for compatibility with older object utility imports.

## 0.3.0

- Added shared normalizer, formatting, record, graph, HTML, id, time, timer, and small logic helpers to the root API.
- Kept public exports root-only while expanding the browser-safe root bundle.

## 0.2.5

- Added a root-only browser condition so browser bundles use the browser-safe helper surface.

## 0.2.4

- Made the package public API root-only and removed helper subpath exports.

## 0.2.3

- Re-exported env, package-json, product, and version helpers from the root package import.

## 0.2.2

- Made package-json URL reads fall back to the nearest package manifest when promoted dist files resolve beside `dist`.

## 0.2.1

- Added shared plain-object detection and recursive plain cloning helpers.

## 0.2.0

- Added shared version parsing and package `forVersion` validation helpers.

## 0.1.0

- Added the first utility package with pure helpers plus explicit env, package-json, and product subpath exports.
