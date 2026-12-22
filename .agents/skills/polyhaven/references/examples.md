# Poly Haven workflow examples

Run commands from the skill directory or use the absolute path to `scripts/polyhaven.js`.

## Find a weathered concrete texture

```bash
node scripts/polyhaven.js search "weathered concrete" \
  --type textures \
  --attribute condition=weathered \
  --limit 8
```

Inspect one result:

```bash
node scripts/polyhaven.js info concrete_floor_01
node scripts/polyhaven.js files concrete_floor_01 --flat --resolution 2k
```

Download selected OpenGL-oriented maps:

```bash
node scripts/polyhaven.js download concrete_floor_01 --map Diffuse --resolution 2k --format jpg
node scripts/polyhaven.js download concrete_floor_01 --map Diffuse --resolution 2k --format jpg --yes
node scripts/polyhaven.js download concrete_floor_01 --map nor_gl --resolution 2k --format png --yes
```

## Download a 4K HDRI

```bash
node scripts/polyhaven.js search "rooftop sunset" --type hdris --limit 5
node scripts/polyhaven.js files sunset_jhbcentral --flat --resolution 4k
node scripts/polyhaven.js download sunset_jhbcentral --select hdri/4k/hdr
node scripts/polyhaven.js download sunset_jhbcentral \
  --select hdri/4k/hdr \
  --output ./assets/hdris/sunset_jhbcentral \
  --yes
```

Use `--format exr` or an exact EXR path when EXR is required.

## Download a Blender model with dependencies

```bash
node scripts/polyhaven.js search "ceramic vase" --type models --limit 5
node scripts/polyhaven.js files ceramic_vase_03 --flat --package blend
node scripts/polyhaven.js download ceramic_vase_03 \
  --package blend \
  --resolution 2k \
  --include-dependencies
```

After checking the plan:

```bash
node scripts/polyhaven.js download ceramic_vase_03 \
  --package blend \
  --resolution 2k \
  --include-dependencies \
  --max-bytes 1073741824 \
  --output ./assets/models/ceramic_vase_03 \
  --yes
```

## Browse taxonomy and structured attributes

```bash
node scripts/polyhaven.js taxonomy hdris --flat
node scripts/polyhaven.js taxonomy textures --json
```

Example filtered requests:

```bash
node scripts/polyhaven.js list --type hdris \
  --attribute environment=outdoor \
  --attribute weather=clear \
  --sort popular

node scripts/polyhaven.js list --type models \
  --category "leisure/sports" \
  --attribute material=leather,rubber
```

## Browse collections and vaults

```bash
node scripts/polyhaven.js collections --json
node scripts/polyhaven.js list --collection moon --limit 50
node scripts/polyhaven.js vaults --json
node scripts/polyhaven.js list --vault beach --type hdris --limit 20
```

Collections and vaults are useful but currently absent from the public OpenAPI document, so integrations should treat their metadata shape as best-effort.

## Produce machine-readable metadata

```bash
node scripts/polyhaven.js search "wood floor" --type textures --limit 25 --json > wood-floors.json
node scripts/polyhaven.js files wooden_floor_01 --flat --json > wooden-floor-files.json
```

`--json` writes structured output to stdout. Errors and verbose HTTP diagnostics go to stderr.

## Use a product-specific User-Agent

```bash
node scripts/polyhaven.js search "forest" \
  --type hdris \
  --user-agent "MyEnvironmentBrowser/2.1"
```

For a persistent integration, set `POLYHAVEN_USER_AGENT` instead of repeating the flag.

## Refresh stale data

```bash
node scripts/polyhaven.js cache clear
node scripts/polyhaven.js list --type models --sort newest --no-cache
```

## Inspect the live API contract

```bash
node scripts/polyhaven.js openapi --json
```

The live OpenAPI contract is authoritative for documented endpoints. Current undocumented read-only endpoints are described in `references/api-reference.md`.
