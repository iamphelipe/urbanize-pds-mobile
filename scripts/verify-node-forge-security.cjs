const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");

const projectRoot = path.resolve(__dirname, "..");
const projectRequire = createRequire(path.join(projectRoot, "package.json"));
const expoRequire = createRequire(projectRequire.resolve("expo/package.json"));
const cliRequire = createRequire(expoRequire.resolve("@expo/cli/package.json"));
const certificatesRequire = createRequire(
  cliRequire.resolve("@expo/code-signing-certificates/package.json"),
);
const consumers = [projectRequire, cliRequire, certificatesRequire];
const vendorRoot = fs.realpathSync(path.join(projectRoot, "vendor/node-forge"));
const manifest = projectRequire("./vendor/node-forge/integrity.json");

// The audit registry cannot identify a local fork. Verify its actual source and
// the package used by each Expo consumer before relying on a clean npm audit.
const libraryFiles = fs.readdirSync(path.join(vendorRoot, "lib")).sort();
assert.deepEqual(
  libraryFiles,
  Object.keys(manifest.files).map((file) => path.basename(file)).sort(),
);
assert.deepEqual(
  Object.entries(manifest.files)
    .filter(([, hashes]) => hashes.upstreamSha256 !== hashes.patchedSha256)
    .map(([file]) => file),
  ["lib/rsa.js"],
);
for (const [file, hashes] of Object.entries(manifest.files)) {
  const actual = crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(vendorRoot, file))).digest("hex");
  assert.equal(actual, hashes.patchedSha256, `Modified vendored source: ${file}`);
}
for (const consumerRequire of consumers) {
  const metadata = consumerRequire("node-forge/package.json");
  assert.equal(metadata.name, "@urbanize/node-forge-patched");
  assert.equal(metadata.version, "1.4.0-urbanize.1");
  assert.equal(
    fs.realpathSync(consumerRequire.resolve("node-forge")),
    path.join(vendorRoot, "lib/index.js"),
    "An Expo consumer resolved a different node-forge implementation",
  );
}

const forge = cliRequire("node-forge");
const asn1 = forge.asn1;
const sequence = (values) => asn1.create(
  asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, values,
);
const octets = (value) => asn1.create(
  asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, value,
);
const nullParameter = () => asn1.create(
  asn1.Class.UNIVERSAL, asn1.Type.NULL, false, "",
);
const invalidDigestInfo = /does not contain a valid RSASSA-PKCS1-v1_5 DigestInfo/;
const message = Buffer.from("Urbanize code signing regression");

// Sign exact encoded blocks with a test key so verification exercises the
// malformed DigestAlgorithm even when PKCS#1 padding is otherwise valid.
// Both e=3 (the advisory's attack) and the usual e=65537 are covered.
for (const exponent of [3, 65537]) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicExponent: exponent,
  });
  const forgePublicKey = forge.pki.publicKeyFromPem(
    publicKey.export({ type: "spki", format: "pem" }),
  );
  const encodeSignature = (algorithmElements, digest, outerExtra = []) => {
    const der = asn1.toDer(sequence([
      sequence(algorithmElements), octets(digest), ...outerExtra,
    ])).getBytes();
    const paddingLength = 256 - der.length - 3;
    assert.ok(paddingLength >= 8);
    const encoded = Buffer.concat([
      Buffer.from([0, 1]), Buffer.alloc(paddingLength, 0xff),
      Buffer.from([0]), Buffer.from(der, "binary"),
    ]);
    return crypto.privateEncrypt({
      key: privateKey, padding: crypto.constants.RSA_NO_PADDING,
    }, encoded).toString("binary");
  };
  for (const algorithm of ["sha1", "sha256", "sha384", "sha512"]) {
    const digest = crypto.createHash(algorithm).update(message).digest("binary");
    const oid = () => asn1.create(
      asn1.Class.UNIVERSAL, asn1.Type.OID, false,
      asn1.oidToDer(forge.oids[algorithm]).getBytes(),
    );
    // RFC 8017 compatibility: SHA AlgorithmIdentifier accepts absent NULL.
    for (const parameters of [[], [nullParameter()]]) {
      const valid = encodeSignature([oid(), ...parameters], digest);
      assert.equal(forgePublicKey.verify(digest, valid), true);
      const differentDigest = crypto.createHash(algorithm)
        .update("different message").digest("binary");
      assert.equal(forgePublicKey.verify(differentDigest, valid), false);

      for (const garbage of [octets("garbage"), nullParameter(), sequence([])]) {
        const invalid = encodeSignature([oid(), ...parameters, garbage], digest);
        // OID + NULL is valid; a second NULL or any other extra child is not.
        if (parameters.length === 0 && garbage.type === asn1.Type.NULL) continue;
        assert.throws(() => forgePublicKey.verify(digest, invalid), invalidDigestInfo);
      }
    }
    const outerGarbage = encodeSignature(
      [oid(), nullParameter()], digest, [octets("outer garbage")],
    );
    assert.throws(() => forgePublicKey.verify(digest, outerGarbage), invalidDigestInfo);
    // Standard signatures generated by Node remain interoperable.
    const standardSignature = crypto.sign(algorithm, message, privateKey);
    assert.equal(forgePublicKey.verify(digest, standardSignature.toString("binary")), true);
  }
}

// Exercise the real Expo certificate and manifest-signing API as well as RSA.
const certificates = cliRequire("@expo/code-signing-certificates");
const keyPair = certificates.generateKeyPair();
const certificate = certificates.generateSelfSignedCodeSigningCertificate({
  keyPair,
  validityNotBefore: new Date(Date.now() - 60_000),
  validityNotAfter: new Date(Date.now() + 60_000),
  commonName: "Urbanize security regression",
});
certificates.validateSelfSignedCertificate(certificate, keyPair);
const signature = certificates.signBufferRSASHA256AndVerify(
  keyPair.privateKey, certificate, message,
);
assert.equal(crypto.verify(
  "sha256", message, forge.pki.publicKeyToPem(keyPair.publicKey),
  Buffer.from(signature, "base64"),
), true);
const csr = certificates.generateCSR(keyPair, "Urbanize security regression");
assert.equal(csr.verify(), true);
console.log("node-forge security patch OK (source integrity, Expo resolution, RSA rejection and code signing)");
