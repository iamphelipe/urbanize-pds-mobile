const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(process.argv[2] || "dist/security-ios");
const sourceMaps = [];
function collectMaps(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) collectMaps(file);
    else if (entry.name.endsWith(".map")) sourceMaps.push(file);
  }
}
collectMaps(root);
assert.ok(sourceMaps.length > 0, "No production source maps found");
// Expo's Metro module loader legitimately comes from @expo/cli. Check the
// affected cryptographic libraries themselves, rather than every CLI helper.
const affectedDependency = /(?:^|\/)(?:node-forge|@urbanize\/node-forge-patched|@expo\/code-signing-certificates)\//;
let sourceCount = 0;
function inspectMap(map) {
  if (Array.isArray(map.sections)) {
    for (const section of map.sections) inspectMap(section.map);
    return;
  }
  assert.ok(Array.isArray(map.sources), "Invalid production source map");
  for (const source of map.sources) {
    const normalized = `${map.sourceRoot || ""}/${source}`.replaceAll("\\", "/");
    assert.ok(!affectedDependency.test(normalized), `Affected crypto library in mobile bundle: ${source}`);
    sourceCount += 1;
  }
}
for (const file of sourceMaps) inspectMap(JSON.parse(fs.readFileSync(file, "utf8")));
assert.ok(sourceCount > 0, "Production source maps contain no modules");
console.log(`Production mobile bundle OK (${sourceCount} modules; node-forge and code-signing-certificates absent)`);
