# Urbanize security patch

This local package is based on image-size 1.2.1 under its MIT license.

It mitigates:

- GHSA-w3rx-r6r6-pgpr
- GHSA-5p2g-fcmc-qvqq

The patch rejects invalid zero-length ICNS and ISO BMFF entries before
they can cause non-terminating parsing loops.

Remove this fork after Expo/Metro adopts an officially patched release.
