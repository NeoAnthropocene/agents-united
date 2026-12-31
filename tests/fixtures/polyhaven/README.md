# Poly Haven Test Fixtures

These files are tiny synthetic, recorded-shape fixtures modeled on the Poly Haven Public API documentation (`Poly-Haven/Public-API`) and `ahujasid/mcp-for-blender`, **not live captures** from `api.polyhaven.com`.

- `blobs/` holds tiny ASCII RFC 1321 test-vector payloads with exact MD5 digests so tests can verify checksum validation deterministically offline.
- `files-bad_include_model.json`, `files-abs_include_model.json`, and `files-winabs_include_model.json` test path-traversal and absolute `include` path refusals.
- `files-bad_md5_hdri.json` tests MD5 mismatch refusal.
- `files-hdri_4k_only.json` and `files-huge_hdri.json` test resolution and >50 MB `--yes` guards.
