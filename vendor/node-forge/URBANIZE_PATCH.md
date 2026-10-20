# Urbanize node-forge security backport

This private package is **not an official node-forge release**. It contains the
Node/CommonJS library sources and license from the npm `node-forge@1.4.0` tarball,
plus the `lib/rsa.js` fix proposed in upstream PR #1152, commit
`ceba34402e329f0365134f23fe19898756527d65`.

- Advisory: https://github.com/advisories/GHSA-86w9-cpqp-85rv
- CVE: CVE-2026-85393
- Proposed fix: https://github.com/digitalbazaar/forge/pull/1152
- Original tarball: https://registry.npmjs.org/node-forge/-/node-forge-1.4.0.tgz
- Original SHA-512 integrity and per-source SHA-256 hashes: `integrity.json`
- License: BSD-3-Clause OR GPL-2.0; original `LICENSE` and copyright notices retained.

The only library change validates the nested `DigestAlgorithm` sequence's child
count (OID plus optional NULL), in addition to the existing outer `DigestInfo`
check. Extra children must throw instead of permitting signature forgery.
The upstream browser distribution is deliberately omitted because those bundles
still contain the vulnerable implementation. Expo's Node consumers use
`lib/index.js`; the original Node library files and browser mapping are retained.

The root `node-forge` dependency and `$node-forge` override route both `@expo/cli`
and `@expo/code-signing-certificates` to this local implementation. The scoped
name and `1.4.0-urbanize.1` version identify the local fork honestly, rather than
claiming that an official patched version was released.

**A clean npm audit alone does not verify this fork.** The registry does not scan
local modified source. `npm run security:dependencies` therefore also verifies
all library hashes, checks the implementation resolved by both Expo consumers,
rejects malformed signed ASN.1 blocks with RSA exponents 3 and 65537, accepts
valid SHA signatures with and without optional NULL parameters, and exercises
Expo's certificate, CSR and manifest-signing APIs. This check fails closed if
the local source or package resolution changes.

The security command also runs a separate upstream-identity audit using a
temporary lockfile for the original `node-forge@1.4.0`, without installing or
executing that vulnerable package. Only GHSA-86w9-cpqp-85rv is accepted there,
because its backport is verified first; any additional advisory fails the
security check. The normal project-wide npm audit remains enabled at level low.

Remove this backport and its override after an official release fixes this
advisory and passes the same regression cases. Do not update the manifest hashes
without reviewing the upstream diff and rerunning the regression checks.
