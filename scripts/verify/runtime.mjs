import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import { resolveLogger } from "@package/logger-adapter";
import { verifyHealth } from "./health.mjs";
import { verifyPresets } from "./presets.mjs";

const log = resolveLogger({ source: "@trebired/utils" });

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "trebired-utils-"));
const root = await importDist("index.js");
const browser = await importDist("browser.js");

function importDist(relativePath) {
  return import(pathToFileURL(path.join(rootDir, "dist", relativePath)).href);
}

function verifyPureHelpers() {
  verifyStringAndNumberHelpers();
  verifyLocaleFormatting();
  verifyPackageNameHelpers();
  verifyObjectAndRuntimeHelpers();
}

function verifyPackageNameHelpers() {
  const { joinLogGroup, packageScope, packageSlug } = root;
  assert.equal(packageScope("@trebired/logger"), "trebired");
  assert.equal(packageSlug("@trebired/logger"), "logger");
  assert.equal(joinLogGroup("trebired", "logger", "", "init"), "trebired.logger.init");
}

function verifyLocaleFormatting() {
  const { formatBytes, formatCount, formatPercent, time, withRenderLocale } = root;
  const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000 - 60_000).toISOString();
  assert.equal(time(fiveDaysAgo, "rel_long", { locale: "en" }), "5 days ago");
  assert.equal(time(fiveDaysAgo, "rel_long", { locale: "cs" }), "před 5 dny", "relative time uses the locale's grammar");
  assert.equal(time(new Date(Date.now() - 86_400_000 - 60_000).toISOString(), "rel_long", { locale: "cs" }), "včera");
  assert.equal(time(fiveDaysAgo, "rel_long"), "5 days ago", "with no locale and no page, English is the fallback");
  assert.equal(withRenderLocale("cs", () => time(fiveDaysAgo, "rel_long")), "před 5 dny", "a server render's language applies without passing it");
  assert.equal(time(fiveDaysAgo, "rel_long"), "5 days ago", "the render language is dropped when the render ends");
  assert.equal(formatCount(1234567, { locale: "cs" }), "1\u00a0234\u00a0567");
  assert.equal(formatBytes(1536, { locale: "cs" }), "1,5 KB");
  assert.equal(formatPercent(12.5, { locale: "cs" }), "12,5%");
}

function verifyStringAndNumberHelpers() {
  const {
    errorMessage,
    escapeHtml,
    envToken,
    formatBytes,
    formatPercent,
    formatUtcHourPartitionKey,
    firstString,
    normalizers,
    resultMetaText,
    sha256Hex,
    safeDomId,
    slugText,
    time,
    toPositiveInteger,
    toStrictInteger,
    toArray,
    toString,
    toTrimmedString,
    uniquePositiveIntegers,
    uniqueText,
  } = root;
  const defaultArray = toArray([1, 2]);
  defaultArray.push(3);
  assert.equal(toString(null, "fallback"), "fallback");
  assert.equal(toString("  value  "), "  value  ");
  assert.equal(toTrimmedString("  value  "), "value");
  assert.equal(normalizers.toString("  value  "), "value");
  assert.equal(toStrictInteger("1.5", null), null);
  assert.equal(slugText("Hello, World"), "hello-world");
  assert.equal(safeDomId("A B"), "A_B");
  assert.equal(envToken("hello-world"), "HELLO_WORLD");
  assert.equal(firstString(["", "next"]), "next");
  assert.equal(formatBytes(1024), "1.0 KB");
  assert.equal(formatBytes(null), "unknown");
  assert.equal(formatBytes(undefined, { invalid: "zero" }), "0 B");
  assert.equal(formatPercent(null), "unknown");
  assert.equal(errorMessage(new Error("failed")), "failed");
  assert.equal(escapeHtml("<tag>"), "&lt;tag&gt;");
  assert.equal(formatUtcHourPartitionKey("2026-08-15T12:34:56.000Z"), "2026-08-15-12-0000");
  assert.equal(resultMetaText({ meta: { stdout: "ok" } }, "stdout"), "ok");
  assert.equal(sha256Hex("value").length, 64);
  assert.equal(time("2026-08-15T12:34:56.000Z", "iso"), "2026-08-15T12:34:56.000Z");
  assert.equal(toPositiveInteger("0", 3), 3);
  assert.deepEqual(defaultArray, [1, 2, 3]);
  assert.deepEqual(uniquePositiveIntegers([1, "2", 2, 0]), [1, 2]);
  assert.deepEqual(uniqueText(["A", "A", "B"], { exclude: ["B"] }), ["A"]);
}

function verifyObjectAndRuntimeHelpers() {
  const {
    clonePlain,
    compactArray,
    compactRecord,
    graphRightDetails,
    isPlainObject,
    isTruthy,
    randomToken,
  } = root;
  assert.equal(graphRightDetails(100).length, 5);
  assert.equal(typeof randomToken(8), "string");
  assert.equal(isPlainObject(Object.create(null)), true);
  assert.equal(isPlainObject(new Date()), false);
  assert.equal(isTruthy("yes"), true);
  assert.deepEqual(compactArray([1, null, 2]), [1, 2]);
  assert.deepEqual(compactRecord({ a: "", b: 2, c: null }), { b: 2 });
  assert.deepEqual(clonePlain({ a: [{ b: 1 }] }), { a: [{ b: 1 }] });
}

function verifySocketHelpers() {
  const { disconnectSocketHard } = root;
  let disconnectedWith = null;
  disconnectSocketHard({ disconnect: (close) => { disconnectedWith = close; } });
  assert.equal(disconnectedWith, true);
  assert.doesNotThrow(() => disconnectSocketHard({ disconnect: () => { throw new Error("boom"); } }));
}

function verifyHttpHelpers() {
  const { requestCookies, requestHeader, sendJson, setResponseHeader } = root;
  assert.equal(requestHeader({ headers: { "X-Test": "value" } }, "x-test"), "value");
  assert.deepEqual(requestCookies({ cookies: { parsed: "1" }, headers: { cookie: "raw=2" } }), { parsed: "1" });
  assert.deepEqual(requestCookies({ headers: { Cookie: "a=1; b=hello%20world; a=2; broken" } }), { a: "1", b: "hello world" });
  assert.deepEqual(requestCookies(null), {});
  const headers = {};
  const res = { setHeader: (name, value) => { headers[name] = value; } };
  setResponseHeader(res, "X-Custom", "1");
  assert.equal(headers["X-Custom"], "1");
  let sentBody = null;
  let sentStatus = null;
  const jsonRes = {
    status: (status) => { sentStatus = status; return jsonRes; },
    json: (body) => { sentBody = body; },
  };
  sendJson(jsonRes, { ok: true }, 201);
  assert.equal(sentStatus, 201);
  assert.deepEqual(sentBody, { ok: true });
}

async function verifyPackageConfigHelpers() {
  const { findPackageConfigPath, loadPackageConfig } = root;
  const appDir = path.join(tempRoot, "config-app");
  const nestedDir = path.join(appDir, "nested", "deep");
  await fs.mkdir(path.join(appDir, ".example-org", "verify-pkg"), { recursive: true });
  await fs.mkdir(nestedDir, { recursive: true });
  await fs.writeFile(
    path.join(appDir, "package.json"),
    JSON.stringify({ config: { organization: { name: "example-org" } } }),
  );
  await fs.writeFile(
    path.join(appDir, ".example-org", "verify-pkg", "config.ts"),
    "export default { forVersion: \"0.1.0\", hello: \"world\" };",
  );
  const found = await findPackageConfigPath("verify-pkg", { cwd: nestedDir });
  assert.equal(found, path.join(appDir, ".example-org", "verify-pkg", "config.ts"));
  const loaded = await loadPackageConfig("verify-pkg", { cwd: nestedDir });
  assert.deepEqual(loaded.config, { forVersion: "0.1.0", hello: "world" });
  const missing = await loadPackageConfig("no-such-pkg", { cwd: nestedDir });
  assert.equal(missing.config, null);
  assert.equal(missing.configPath, null);
}

async function writePackageJsonFixture(packageDir) {
  await fs.mkdir(path.join(packageDir, "nested"), { recursive: true });
  await fs.writeFile(path.join(packageDir, "package.json"), JSON.stringify({
        config: {
          organization: {
            displayName: "Example Org",
            name: "example-org",
            website: "https://example-org.test",
          },
          product: {
            displayName: "Example App",
            name: "Example App",
            website: "https://example.test",
          },
        },
        homepage: "https://fallback.test",
        name: "@scope/example",
        repository: { url: "git@example.test/repo.git" },
        version: "1.2.3",
  }));
}

function verifyIdentityHelpers(packageDir) {
  const { readOrganizationIdentity, readProductIdentity } = root;
  const identity = readProductIdentity({ startDir: path.join(packageDir, "nested") });
  assert.equal(identity.name, "Example App");
  assert.equal(identity.displayName, "Example App");
  assert.equal(identity.domain, "example.test");
  assert.equal(identity.slug, "example-app");
  assert.equal(identity.envPrefix, "EXAMPLE_APP");
  assert.equal(identity.version, "v1.2.3");

  const organization = readOrganizationIdentity({ startDir: path.join(packageDir, "nested") });
  assert.equal(organization.displayName, "Example Org");
  assert.equal(organization.name, "example-org");
  assert.equal(organization.website, "https://example-org.test");
}

async function verifyPackageJsonHelpers() {
  const { ensureParentDir, findPackageJson, pathExists, readPackageJsonPath, readTextFile, readTrimmedFile, removePath, writeJsonFile } = root;
  const packageDir = path.join(tempRoot, "package");
  await writePackageJsonFixture(packageDir);
  assert.equal(findPackageJson(path.join(packageDir, "nested")), path.join(packageDir, "package.json"));
  assert.equal(readPackageJsonPath(path.join(packageDir, "package.json"))?.name, "@scope/example");
  assert.equal(readPackageJsonPath(path.join(packageDir, "nested", "package.json"))?.name, "@scope/example");
  verifyIdentityHelpers(packageDir);

  const dataFile = path.join(packageDir, "nested", "data", "item.json");
  ensureParentDir(dataFile);
  writeJsonFile(dataFile, { ok: true });
  assert.equal(pathExists(dataFile), true);
  assert.equal(readTextFile(dataFile).includes("\"ok\": true"), true);
  assert.equal(readTrimmedFile(dataFile).endsWith("}"), true);
  removePath(path.dirname(dataFile), { recursive: true });
  assert.equal(pathExists(dataFile), false);
}

function verifyVersionHelpers() {
  const {
    assertCompatibleForVersion,
    isCompatibleVersion,
    parseVersion,
    resolveForVersion,
  } = root;
  assert.equal(parseVersion("v6.5.1")?.normalized, "6.5.1");
  assert.equal(isCompatibleVersion("6.5.0", "6.5.99"), true);
  assert.equal(isCompatibleVersion("6.6.0", "6.5.99"), false);
  assert.equal(assertCompatibleForVersion({
        config: { forVersion: "6.5.0" },
        forVersion: "6.5.0",
        label: "verify",
        packageVersion: "6.5.99",
    }), "6.5.0");
  assert.equal(resolveForVersion({
        config: { forVersion: "" },
        packageVersion: "1.2.3",
        requireForVersion: false,
    }), "1.2.3");
  assert.throws(() => assertCompatibleForVersion({
        config: { forVersion: "6.6.0" },
        forVersion: "6.6.0",
        label: "verify",
        packageVersion: "6.5.99",
    }), /targets 6\.6\.0/u);
  assert.throws(() => assertCompatibleForVersion({
        config: { label: "x", forVersion: "6.5.0" },
        configPath: ".trebired/verify/config.ts",
        forVersion: "6.5.0",
        label: "verify",
        packageVersion: "6.5.99",
    }), /must declare forVersion first/u);
  assert.equal(assertCompatibleForVersion({
        configPath: ".trebired/verify/config.ts",
        forVersion: "6.5.0",
        label: "verify",
        packageVersion: "6.5.99",
    }), "6.5.0");
  assert.equal(assertCompatibleForVersion({
        config: { label: "x", forVersion: "6.5.0" },
        forVersion: "6.5.0",
        label: "verify",
        packageVersion: "6.5.99",
    }), "6.5.0");
}

async function main() {
  assert.ok(rootDir);
  verifyPureHelpers();
  verifySocketHelpers();
  verifyHttpHelpers();
  await verifyPackageConfigHelpers();
  await verifyPackageJsonHelpers();
  verifyVersionHelpers();
  await verifyPresets(root, tempRoot);
  await verifyHealth(root, browser, rootDir);
  log.info("verify.runtime", "Runtime verification succeeded.");
}

await main();
