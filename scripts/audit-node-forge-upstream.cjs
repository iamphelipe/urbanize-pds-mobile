const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const manifest = require("../vendor/node-forge/integrity.json");

// Keep auditing the upstream identity too: npm cannot associate advisories
// with a private local fork. Only the backport exercised by our regression
// tests is allowed; any new advisory against this source fails the check.
assert.equal(manifest.upstream.name, "node-forge");
assert.equal(manifest.upstream.version, "1.4.0");
assert.ok(process.env.npm_execpath, "Run this check through npm run security:dependencies");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "urbanize-forge-audit-"));
try {
  const rootPackage = {
    name: "urbanize-forge-upstream-audit",
    version: "1.0.0",
    private: true,
    dependencies: { "node-forge": manifest.upstream.version },
  };
  fs.writeFileSync(path.join(directory, "package.json"), JSON.stringify(rootPackage));
  fs.writeFileSync(path.join(directory, "package-lock.json"), JSON.stringify({
    name: rootPackage.name,
    version: rootPackage.version,
    lockfileVersion: 3,
    requires: true,
    packages: {
      "": rootPackage,
      "node_modules/node-forge": {
        version: manifest.upstream.version,
        resolved: manifest.upstream.tarball,
        integrity: manifest.upstream.integrity,
      },
    },
  }));
  const result = spawnSync(process.execPath, [
    process.env.npm_execpath, "audit", "--json", "--package-lock-only", "--ignore-scripts",
  ], { cwd: directory, encoding: "utf8", timeout: 60_000 });
  if (result.error) throw result.error;
  assert.ok(result.status === 0 || result.status === 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(!report.error, JSON.stringify(report.error));
  assert.ok(report.vulnerabilities, "npm returned no audit report");
  for (const [name, vulnerability] of Object.entries(report.vulnerabilities)) {
    assert.equal(name, "node-forge", `Unexpected upstream dependency: ${name}`);
    assert.ok(vulnerability.via.length > 0, "Missing upstream advisory details");
    for (const advisory of vulnerability.via) {
      assert.equal(
        advisory.url,
        "https://github.com/advisories/GHSA-86w9-cpqp-85rv",
        `New node-forge advisory requires review: ${JSON.stringify(advisory)}`,
      );
    }
  }
  console.log("node-forge upstream audit OK (known advisory backported; new advisories fail this check)");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
