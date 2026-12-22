# Poly Haven terms and attribution

This is a practical summary, not legal advice. Check the live terms before making compliance-sensitive decisions.

Sources verified July 31, 2026:

- API overview: https://polyhaven.com/our-api
- Live terms: https://github.com/Poly-Haven/Public-API/blob/master/ToS.md
- Raw terms: https://raw.githubusercontent.com/Poly-Haven/Public-API/master/ToS.md
- Asset license FAQ: https://polyhaven.com/license

## Three distinct things

### 1. Poly Haven assets

Downloaded HDRIs, textures, and models are published under CC0. They can be used personally or commercially, modified, redistributed, and self-hosted without attribution.

### 2. Live hosted API access

Access to `api.polyhaven.com` is governed by the API Terms of Service, separately from the CC0 asset license.

The current terms explicitly permit individuals, organizations, and companies to use the API for personal, academic, commercial, and for-profit purposes without an API key, fee, premium tier, revenue share, or commercial license requirement.

### 3. Public API source code

The source repository identifies its code license as AGPL. That code license is separate from both CC0 asset rights and the terms for using Poly Haven's hosted API.

## Requirements for live API use

### Recognizable request identity

API calls from software, a website, or a service must use a unique `User-Agent` or `Referer` matching the software name so Poly Haven can group its traffic.

This skill defaults to:

```text
Pi-PolyHaven-Skill/1.0
```

A product integration should override it:

```bash
set POLYHAVEN_USER_AGENT=MyAssetBrowser/1.0
```

PowerShell:

```powershell
$env:POLYHAVEN_USER_AGENT = "MyAssetBrowser/1.0"
```

POSIX shell:

```bash
export POLYHAVEN_USER_AGENT="MyAssetBrowser/1.0"
```

### Visible source credit

A product that uses the live API to surface Poly Haven content must make it reasonably clear that the content comes from Poly Haven. Acceptable examples given by Poly Haven include:

- a UI title, menu item, or button naming Poly Haven
- a lightweight “Powered by Poly Haven” credit near the content
- a suitable Poly Haven logo

The credit must not imply that Poly Haven owns, made, or officially endorses the integrating product.

This requirement applies to use of the live API service. It does not turn the downloaded CC0 assets into attribution-required assets.

## Operational conditions

- Do not disrupt, spam, attack, or degrade the API.
- The API is provided on an as-available, best-effort basis without an SLA.
- Poly Haven may modify, suspend, or terminate endpoints.
- Terms may change, so production users should review them periodically.
- Optional corporate funding, provenance attestations, and bulk snapshots do not change the free basic API terms.

For a business that depends heavily on the API, see https://polyhaven.com/corporate and consider contacting Poly Haven. Status information is available at https://status.polyhaven.org.

## Common scenarios

| Scenario | Asset attribution | Live API credit |
|---|---:|---:|
| Download an asset and use it in a render/game | Not required | Not applicable after download |
| Self-host previously downloaded CC0 files | Not required | Not applicable if the live API is not used |
| Build an in-app browser backed by the live API | Asset attribution not required | Required in the interface |
| Bulk-download for research or ML data | Not required for assets | Identify requests; avoid abusive traffic |
| Commercial asset browser using the live API | Asset attribution not required | Required; commercial use is permitted |
