---
name: polyhaven
description: Search, inspect, filter, and download CC0 HDRIs, PBR textures, and 3D models from Poly Haven. Use when a user mentions Poly Haven, needs free 3D assets, environment maps, material textures, asset metadata, taxonomy browsing, exact file variants, or verified Poly Haven downloads.
compatibility: Requires Node.js 18+ and network access to api.polyhaven.com and Poly Haven download hosts.
metadata:
  version: "1.0.0"
  api: "https://api.polyhaven.com"
---

# Poly Haven

Use the bundled CLI to discover and safely download Poly Haven assets. It has no npm dependencies.

## Non-negotiable rules

1. Send a recognizable User-Agent on every request. The CLI does this automatically. For a user's product, set `POLYHAVEN_USER_AGENT` to that product's name/version.
2. Distinguish the licenses correctly: downloaded assets are CC0 and need no attribution; a product surfacing content through the live API must visibly credit Poly Haven.
3. Inspect available files before downloading. Poly Haven assets can be many gigabytes.
4. Show the selected files and total transfer size before downloading unless the user already specified exact variants and explicitly asked to download them.
5. Never use undocumented write endpoints. This skill uses read-only endpoints only.
6. Prefer the current `category`, `category_id`, and `attributes` fields. Treat the `categories` array and `/categories` endpoint as legacy.

Read [terms and attribution](references/terms-and-attribution.md) when advising on licensing, redistribution, commercial use, or API integration. Read [file layouts](references/file-layouts.md) when selecting maps, packages, dependencies, or resolutions. Read [the API reference](references/api-reference.md) for endpoint details.

## CLI

In commands below, resolve paths relative to this skill directory:

```bash
node scripts/polyhaven.js --help
```

### Discover assets

```bash
node scripts/polyhaven.js search "weathered concrete" --type textures --limit 10
node scripts/polyhaven.js list --type hdris --category "studio/photo-studios" --sort popular
node scripts/polyhaven.js list --type models --attribute material=wood --attribute rigged=true
node scripts/polyhaven.js info concrete_floor_01
node scripts/polyhaven.js similar concrete_floor_01 --limit 6
```

Search is deterministic metadata search over IDs, names, descriptions, tags, categories, and attributes. It is not semantic/vector search.

Use `--json` when results will be parsed or transformed programmatically.

### Inspect taxonomy

```bash
node scripts/polyhaven.js taxonomy textures --flat
node scripts/polyhaven.js collections
node scripts/polyhaven.js vaults
```

Taxonomy category matching is inclusive: selecting a parent also includes descendants. Canonical paths and URL slug paths are accepted by the API.

### Inspect files

Always inspect the flattened file tree before choosing a variant:

```bash
node scripts/polyhaven.js files sunset_jhbcentral --flat
node scripts/polyhaven.js files sunset_jhbcentral --flat --resolution 4k
node scripts/polyhaven.js files ceramic_vase_03 --flat --package blend --resolution 2k
```

The `PATH` column is the logical selector for `--select`.

### Plan a download

Downloads are dry-run by default:

```bash
node scripts/polyhaven.js download sunset_jhbcentral --select hdri/4k/hdr
node scripts/polyhaven.js download ceramic_vase_03 --package blend --resolution 2k --include-dependencies
```

Review the file count, each size, and total size. If a selector is broad, narrow it using `--resolution`, `--format`, `--map`, or an exact `--select` path.

### Download and verify

Add `--yes` only after the plan is acceptable:

```bash
node scripts/polyhaven.js download sunset_jhbcentral \
  --select hdri/4k/hdr \
  --output ./assets/sunset_jhbcentral \
  --yes

node scripts/polyhaven.js download ceramic_vase_03 \
  --package blend \
  --resolution 2k \
  --include-dependencies \
  --output ./assets/ceramic_vase_03 \
  --yes
```

The CLI streams through `.part` files, verifies MD5 when supplied, and atomically renames successful files. It skips an existing file whose MD5 already matches. Use `--force` only when replacement is intended.

For unattended workflows, use `--max-bytes` as an additional transfer guard.

## Recommended workflow

1. Clarify asset type, intended application, preferred format, resolution, and output directory.
2. Run `search` with type/taxonomy/attribute filters.
3. Present a small result set with asset IDs, names, categories, and relevant metadata.
4. Run `info <id>` for the selected asset.
5. Run `files <id> --flat` with likely resolution/package filters.
6. Choose an exact file or narrowly scoped package. Include declared dependencies for Blend, glTF, FBX, USD, or MaterialX packages when appropriate.
7. Run `download` without `--yes` and report the plan.
8. After approval—or when the user's original request explicitly authorized the exact transfer—run it with `--yes`.
9. Report downloaded/skipped paths and verification results.

## Choosing sensible defaults

- Preview/testing: 1K or 2K.
- General production: 2K or 4K.
- Close-ups: 4K or 8K only when justified.
- HDRIs: prefer `.hdr` for broad compatibility; use `.exr` when the pipeline specifically benefits from it.
- Normal maps: `nor_gl` for Blender/OpenGL pipelines; `nor_dx` for DirectX-oriented pipelines.
- Models: prefer a native package requested by the user. Blender workflows normally use `blend`; interoperable workflows often use `gltf`, `fbx`, or `usd`.

## Errors and recovery

- `400 Unknown category/value`: inspect `taxonomy <type>` and use an allowed slug/path or attribute value.
- `404`: verify the asset ID with `search` or `list`.
- `429` or transient server errors: the CLI retries with backoff and honors `Retry-After`.
- Existing mismatched file: choose a new output path or deliberately pass `--force`.
- MD5 mismatch: the partial file is removed; retry rather than using the file.
- Stale metadata: pass `--no-cache` or run `node scripts/polyhaven.js cache clear`.

See [examples](references/examples.md) for complete workflows.
