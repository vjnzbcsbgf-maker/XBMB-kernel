# PKX manifest catalog

PKX 1.0 in XBMB WebOS is a local manifest registry prototype.

The current release can list, search, register and unregister built-in package metadata in the persistent workspace. It deliberately does not execute package scripts, install arbitrary binaries, resolve dependencies or trust remote repositories.

A future archive format should define:
- Canonical JSON manifest schema and strict validation.
- Content-addressed archive hashes.
- Ed25519 signatures and trusted repository keys.
- Dependency graph and conflict handling.
- Transactional staging, rollback and uninstall manifests.

Do not add arbitrary host command execution to the web-facing PKX API.
