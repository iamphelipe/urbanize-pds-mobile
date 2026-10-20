# Urbanize braces depth guard

This local MIT-licensed fork is based on npm braces 3.0.3 and mitigates
GHSA-vfj7-8cjw-p6xm / CVE-2026-93687. The upstream advisory had no fixed
release on 2026-10-05.

The parser rejects nesting beyond 128 container nodes, including parentheses.
Compile, expand and stringify also check supplied ASTs with an iterative
traversal before entering their recursive walkers. The cap cannot be raised
through options. Ordinary brace expansion, ranges and micromatch behavior
remain covered by regression checks.

The npm override applies this fork to every braces consumer. Source hashes,
resolved consumer paths, attack cases and the upstream advisory identity are
checked by `npm run security:dependencies`. New upstream advisories fail the
audit instead of being silently hidden by the local package name.

`integrity.json` records the registry tarball integrity and upstream/patched
SHA-256 for each executable source file. The added file is lib/depth.js; the
modified files are lib/parse.js, lib/compile.js, lib/expand.js and
lib/stringify.js. Keep this fork until a reviewed upstream fix can replace it.

References:
- https://github.com/advisories/GHSA-vfj7-8cjw-p6xm
- https://github.com/micromatch/braces/issues/70
