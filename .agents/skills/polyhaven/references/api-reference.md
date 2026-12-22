# Poly Haven API reference

Base URL: `https://api.polyhaven.com`

Live OpenAPI JSON: `https://api.polyhaven.com/api-docs/swagger.json`

The CLI sends `User-Agent: Pi-PolyHaven-Skill/1.0` unless overridden with `--user-agent` or `POLYHAVEN_USER_AGENT`.

## Stable documented endpoints

### `GET /types`

Returns:

```json
["hdris", "textures", "models"]
```

### `GET /assets`

Returns an object keyed by asset ID. Supported query parameters:

| Parameter | Purpose |
|---|---|
| `type` | `hdris`, `textures`, `models`, or `all` |
| `category` | Current canonical category path or slug path; parents include descendants |
| `collection` | Collection ID |
| `vault` | Vault ID |
| `categories` | Legacy comma-separated categories; all must match |
| attribute keys | Structured filters such as `weather=clear`, `material=wood,metal`, or `rigged=true` |

Comma-separated values for one attribute are ORed. Different attributes are ANDed. Unknown attribute values return HTTP 400.

Compatibility aliases observed in the public source include `t` for `type` and `c` for legacy `categories`; new integrations should use the full names.

### `GET /info/{id}`

Returns metadata for one asset.

Common fields:

- `name`, `description`
- `type`: `0` HDRI, `1` texture, `2` model
- `date_published`: Unix epoch seconds
- `download_count`
- `authors`: author ID/name to contribution map
- `tags`
- `category`, `category_id`
- `attributes`
- `max_resolution`
- `thumbnail_url`
- `files_hash`: SHA-1 of the `/files` object; changes when files change

Type-specific fields may include HDRI capture metadata, physical texture dimensions, and model flags.

### `GET /files/{id}`

Returns a nested tree of downloadable variants. Terminal file records use:

```json
{
  "url": "https://dl.polyhaven.org/...",
  "size": 23911312,
  "md5": "20a622af5c6bd9a1e8a3ea7ee749627b"
}
```

Container/package records may also include an `include` object listing required files and their URLs. Use `files <id> --flat` rather than assuming a fixed tree shape.

### `GET /author/{id}`

Returns author data such as `name`, `link`, optional `email`, and optional donation information.

### `GET /taxonomy`

Returns:

```json
{
  "types": {
    "hdris": [],
    "textures": [],
    "models": []
  },
  "attributes": {}
}
```

Each category node contains a stable UUID `id`, canonical `path`, URL-safe `slugPath`, description, and children. Stable IDs are preferable when persisting category identity across renames or moves.

### `GET /taxonomy/{type}`

Returns the category tree and attribute schema for one type:

```json
{
  "type": "textures",
  "categories": [],
  "attributes": {}
}
```

### `GET /categories/{type}`

Legacy pseudo-category counts. Prefer `/taxonomy` for new work. The optional `in` query accepts comma-separated legacy categories.

## Useful best-effort endpoints

These endpoints are live and are used by Poly Haven, but are not currently listed in the public OpenAPI document. Treat their shapes as less stable.

| Endpoint | Purpose |
|---|---|
| `GET /collections` | Collection metadata and sample/member asset IDs |
| `GET /vaults` | Vault metadata and member asset IDs |
| `GET /similar/{id}?num=6` | Assets ranked by shared legacy tags/categories |
| `GET /renders/{id}` | Additional render metadata for an asset |

The skill does not call private, authenticated, analytics, tracking, sponsorship, or mutation endpoints.

## Current structured attributes

Always inspect the live taxonomy because allowed values can evolve.

Typical HDRI attributes:

- `time_of_day`
- `weather`
- `light_type`
- `contrast`
- `season`
- `environment`: `indoor` or `outdoor`
- `sky_view`: `open` or `obstructed`
- `pure_sky`
- `backplates`

Typical texture attributes:

- `surface_use`
- `origin`: `man_made` or `natural`
- `setting`: `indoor`, `outdoor`, or `either`
- `condition`: multi-value
- `aerial`

Typical model attributes:

- `condition`: multi-value
- `material`: multi-value
- `rigged`
- `lods`
- `geonodes`

Boolean attributes are normally present only when true. The live taxonomy schema defines how false, missing, `none`, and unassessed values should be interpreted.

## Caching and errors

The CLI caches large read-only responses for 10 minutes by default. Use `--no-cache`, `--cache-ttl`, or `cache clear` when freshness matters.

Expected errors:

- `400`: unsupported type, malformed ID, unknown category, or invalid attribute value
- `404`: unknown asset/author/render ID
- `429`: throttling; retry after the supplied delay
- `5xx`: transient API failure; retry with backoff

Poly Haven provides the service on a best-effort basis and may change endpoints or authentication methods. Production integrators should contact Poly Haven and monitor `https://status.polyhaven.org`.
