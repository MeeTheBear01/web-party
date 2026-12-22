# Poly Haven file layouts and selection

Never hard-code the complete file tree. Query `/files/{id}` and inspect the result because maps, resolutions, formats, LODs, and extras vary by asset.

The CLI converts terminal file records into slash-delimited logical paths:

```bash
node scripts/polyhaven.js files <asset-id> --flat
```

## HDRIs

Typical paths:

```text
hdri/24k/hdr
hdri/24k/exr
hdri/8k/hdr
hdri/4k/exr
hdri/2k/hdr
tonemapped
colorchart
backplates/<image>/<format>
```

Examples:

```bash
node scripts/polyhaven.js files sunset_jhbcentral --flat --resolution 4k
node scripts/polyhaven.js download sunset_jhbcentral --select hdri/4k/hdr
```

Use HDR for compatibility and EXR when the target pipeline explicitly prefers it. Backplates and color charts are optional extras, not required for ordinary environment lighting.

## Textures

Typical top-level map keys include:

- `Diffuse` or other base-color naming
- `Rough`
- `Metal`
- `AO`
- `Displacement`
- `nor_gl`
- `nor_dx`
- packed maps such as `arm`
- package trees such as `blend`, `gltf`, and `mtlx`

Map paths commonly look like:

```text
Diffuse/2k/jpg
Rough/2k/jpg
nor_gl/2k/png
Displacement/4k/exr
blend/2k/blend
mtlx/2k/mtlx
```

Examples:

```bash
node scripts/polyhaven.js files concrete_floor_01 --flat --resolution 2k
node scripts/polyhaven.js download concrete_floor_01 --map Diffuse --resolution 2k --format jpg
```

Normal-map convention:

- `nor_gl`: OpenGL Y convention, normally appropriate for Blender
- `nor_dx`: DirectX Y convention, commonly used by DirectX-oriented engines

Do not download both unless the user needs both conventions.

## Models

Common package trees:

```text
blend/<resolution>/blend
gltf/<resolution>/gltf
fbx/<resolution>/fbx
usd/<resolution>/usd
```

Models also expose individual texture maps. Some assets include LOD-related files or unusual maps.

Container records can contain an `include` object. These are declared dependencies—usually textures needed by the package. Use `--include-dependencies` for a self-contained package download:

```bash
node scripts/polyhaven.js download ceramic_vase_03 \
  --package blend \
  --resolution 2k \
  --include-dependencies
```

Without `--include-dependencies`, only the selected package file is downloaded.

## Selector behavior

Selectors are combined with AND:

```text
--package blend --resolution 2k
```

means “paths whose first segment is `blend` and that contain `2k`.”

Available selectors:

| Selector | Match behavior |
|---|---|
| `--select` | Exact logical path |
| `--resolution` | Matching path segment |
| `--format` | Matching path segment or URL extension |
| `--map` | Exact first path segment |
| `--package` | Exact first path segment |

The downloader refuses to run without at least one selector. It remains a dry run without `--yes`.

## Resolution guidance

| Use | Suggested starting point |
|---|---|
| Thumbnails, blocking, tests | 1K |
| Games and ordinary scenes | 1K–2K |
| General production | 2K–4K |
| Close-up hero assets | 4K–8K |
| Large-format/VFX/specialized capture | 8K+ only when justified |

For HDRIs, resolution affects environment detail and reflections. It does not automatically improve lighting enough to justify very large transfers.

## Download layout and integrity

Main selected files are saved by their URL filename. Dependencies preserve their declared relative paths when available. The downloader:

- rejects `..` traversal paths
- sanitizes platform-invalid filename characters
- writes to `.part` files
- verifies the supplied MD5 checksum
- atomically renames completed files
- skips existing matching files
- refuses mismatched existing files unless `--force` is set

Use `--max-bytes` in automation to cap total planned transfer size.
