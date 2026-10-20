const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const vendor = fs.realpathSync(path.join(root, "vendor/braces"));
const manifest = require("../vendor/braces/integrity.json");
const lock = require("../package-lock.json");
const files = ["index.js", ...fs.readdirSync(path.join(vendor, "lib"))
  .filter((name) => name.endsWith(".js")).map((name) => `lib/${name}`)].sort();
assert.deepEqual(files, Object.keys(manifest.files).sort());
for (const [file, hashes] of Object.entries(manifest.files)) {
  const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(vendor, file))).digest("hex");
  assert.equal(actual, hashes.patchedSha256, `Modified braces source: ${file}`);
}
let consumers = 0;
for (const [location, metadata] of Object.entries(lock.packages)) {
  if (!metadata.dependencies?.braces && !metadata.devDependencies?.braces) continue;
  const packageFile = path.join(root, location, "package.json");
  if (!fs.existsSync(packageFile)) continue;
  const consumerRequire = createRequire(packageFile);
  assert.equal(consumerRequire("braces/package.json").name, "@urbanize/braces-patched");
  assert.equal(consumerRequire("braces/package.json").version, "3.0.3-urbanize.1");
  assert.equal(fs.realpathSync(consumerRequire.resolve("braces")), path.join(vendor, "index.js"));
  consumers += 1;
}
assert.ok(consumers >= 2, "Project and micromatch must resolve the patched braces");

// Run attacks in a bounded child process so a regression cannot stall CI.
const result = spawnSync(process.execPath, ["-e", String.raw`
  const assert = require("node:assert/strict");
  const braces = require("braces");
  const upstream = require("./vendor/braces/lib/depth");
  const depthError = (error) => error instanceof SyntaxError && /maximum depth/.test(error.message);
  for (const wrap of [(s) => "{" + s + "}", (s) => "(" + s + ")", (s) => "{(" + s + ")}"]) {
    let pattern = "a,b";
    for (let i = 0; i < 2000; i++) pattern = wrap(pattern);
    for (const operation of [braces, braces.parse, braces.compile, braces.expand, braces.stringify]) {
      assert.throws(() => operation(pattern, { maxDepth: Infinity }), depthError);
    }
  }
  assert.throws(() => braces.compile("{".repeat(4000) + "a"), depthError);
  const exploit = "{".repeat(4000) + "a,b" + "}".repeat(4000);
  assert.throws(() => braces.compile(exploit), depthError);
  assert.throws(() => braces.expand(exploit), depthError);
  assert.throws(() => braces.expand("(".repeat(4000) + "a"), depthError);
  let ast = { type: "text", value: "a" };
  for (let i = 0; i < 4000; i++) ast = { type: "paren", nodes: [ast] };
  for (const operation of [braces.compile, braces.expand, braces.stringify]) {
    assert.throws(() => operation(ast), depthError);
  }
  const cyclic = { type: "root", nodes: [] };
  cyclic.nodes.push(cyclic);
  assert.throws(() => braces.compile(cyclic), depthError);
  const bounded = "{".repeat(upstream.MAX_DEPTH) + "a,b" + "}".repeat(upstream.MAX_DEPTH);
  assert.doesNotThrow(() => braces.compile(bounded));
  assert.deepEqual(braces.expand(bounded), ["a", "b"].map((value) =>
    "{".repeat(upstream.MAX_DEPTH - 1) + value + "}".repeat(upstream.MAX_DEPTH - 1)));
  assert.deepEqual(braces.expand("src/{app,components}/file-{1..3}.js"), [
    "src/app/file-1.js", "src/app/file-2.js", "src/app/file-3.js",
    "src/components/file-1.js", "src/components/file-2.js", "src/components/file-3.js",
  ]);
  assert.equal(braces.compile("a/{b,c}/d"), "a/(b|c)/d");
  assert.deepEqual(braces.expand("{a,{b,c}}"), ["a", "b", "c"]);
  assert.equal(braces.stringify(braces.parse("a/{b,c}/d")), "a/{b,c}/d");
  // Literal braces in escaped strings, quotes and character classes do not consume depth.
  for (const literal of ["\\{".repeat(200), '"' + "{".repeat(200) + '"', "[" + "{".repeat(200) + "]"]) {
    assert.doesNotThrow(() => braces.compile(literal));
  }
  const micromatch = require("micromatch");
  assert.deepEqual(micromatch(["src/app.ts", "src/app.js", "src/a.png"], "src/*.{ts,js}"), ["src/app.ts", "src/app.js"]);
`], { cwd: root, encoding: "utf8", timeout: 5000 });
if (result.error) throw result.error;
assert.equal(result.signal, null, "braces regression process terminated unexpectedly");
assert.equal(result.status, 0, result.stderr);
console.log(`braces security patch OK (source integrity, ${consumers} consumers, nested strings/ASTs and micromatch compatibility)`);
