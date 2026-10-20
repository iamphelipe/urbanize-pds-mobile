const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");

const testCode = String.raw`
  const assert = require("node:assert/strict");
  const { createRequire } = require("node:module");
  const metroRequire = createRequire(require.resolve("metro/package.json"));
  const { imageSize } = metroRequire("image-size");
  const metadata = metroRequire("image-size/package.json");

  assert.equal(metadata.name, "@urbanize/image-size-patched");
  assert.equal(metadata.version, "1.2.1");

  const icns = Buffer.alloc(16);
  icns.write("icns", 0);
  icns.writeUInt32BE(16, 4);
  icns.write("ICON", 8);
  icns.writeUInt32BE(0, 12);
  assert.throws(() => imageSize(icns), /Invalid ICNS entry length/);

  const jxl = Buffer.alloc(36);
  jxl.writeUInt32BE(12, 0);
  jxl.write("JXL ", 4);
  jxl.writeUInt32BE(16, 12);
  jxl.write("ftyp", 16);
  jxl.write("jxl ", 20);
  jxl.writeUInt32BE(0, 28);
  jxl.write("jxlp", 32);
  assert.throws(() => imageSize(jxl));

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  assert.deepEqual(imageSize(png), { height: 1, width: 1, type: "png" });
`;

const result = spawnSync(process.execPath, ["-e", testCode], {
  cwd: process.cwd(),
  encoding: "utf8",
  timeout: 5000,
});

if (result.error) {
  throw result.error;
}

if (result.status !== 0) {
  process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}

assert.equal(result.signal, null);
console.log("image-size security patch OK");
