#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')

const VERSION = '1.0.0'
const DEFAULT_BASE_URL = 'https://api.polyhaven.com'
const DEFAULT_USER_AGENT = `Pi-PolyHaven-Skill/${VERSION}`
const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_CACHE_TTL_SECONDS = 600
const TYPE_NAMES = ['hdris', 'textures', 'models']
const TYPE_LABELS = ['HDRI', 'Texture', 'Model']
const BOOLEAN_OPTIONS = new Set([
  'all-matching', 'dry-run', 'flat', 'force', 'help', 'include-dependencies', 'json',
  'no-cache', 'no-retry', 'yes', 'verbose',
])
const REPEATABLE_OPTIONS = new Set(['attribute', 'attr'])

class PolyHavenError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'PolyHavenError'
    Object.assign(this, details)
  }
}

function parseArgs(argv) {
  const positional = []
  const options = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (!token.startsWith('--')) {
      positional.push(token)
      continue
    }
    const eq = token.indexOf('=')
    const key = token.slice(2, eq === -1 ? undefined : eq)
    if (!key) throw new PolyHavenError('Invalid empty option')
    let value
    if (eq !== -1) value = token.slice(eq + 1)
    else if (BOOLEAN_OPTIONS.has(key)) value = true
    else {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        throw new PolyHavenError(`Option --${key} requires a value`)
      }
      value = argv[++i]
    }
    if (REPEATABLE_OPTIONS.has(key)) {
      options[key] = options[key] || []
      options[key].push(value)
    } else options[key] = value
  }
  return { positional, options }
}

function optionNumber(options, key, fallback, { min = -Infinity, max = Infinity } = {}) {
  if (options[key] === undefined) return fallback
  const value = Number(options[key])
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new PolyHavenError(`--${key} must be a number between ${min} and ${max}`)
  }
  return value
}

function parseAttributes(options) {
  const entries = [...(options.attribute || []), ...(options.attr || [])]
  const result = {}
  for (const entry of entries) {
    const index = String(entry).indexOf('=')
    if (index < 1 || index === String(entry).length - 1) {
      throw new PolyHavenError(`Invalid attribute "${entry}"; expected key=value`)
    }
    result[entry.slice(0, index)] = entry.slice(index + 1)
  }
  return result
}

function normalizeType(type, allowAll = true) {
  if (!type) return allowAll ? 'all' : undefined
  const value = String(type).toLowerCase()
  const aliases = { hdri: 'hdris', texture: 'textures', model: 'models' }
  const normalized = aliases[value] || value
  if (!TYPE_NAMES.includes(normalized) && !(allowAll && normalized === 'all')) {
    throw new PolyHavenError(`Unsupported asset type: ${type}. Expected ${TYPE_NAMES.join(', ')}${allowAll ? ', or all' : ''}`)
  }
  return normalized
}

function buildAssetQuery(options) {
  const query = {}
  if (options.type) query.type = normalizeType(options.type)
  if (options.category) query.category = options.category
  if (options.categories) query.categories = options.categories
  if (options.collection) query.collection = options.collection
  if (options.vault) query.vault = options.vault
  Object.assign(query, parseAttributes(options))
  return query
}

function defaultCacheDir() {
  if (process.env.POLYHAVEN_CACHE_DIR) return path.resolve(process.env.POLYHAVEN_CACHE_DIR)
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'pi-polyhaven')
  }
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'pi-polyhaven')
}

function cachePathFor(url, cacheDir = defaultCacheDir()) {
  const key = crypto.createHash('sha256').update(url).digest('hex')
  return path.join(cacheDir, `${key}.json`)
}

async function readCache(url, ttlSeconds, cacheDir) {
  try {
    const parsed = JSON.parse(await fsp.readFile(cachePathFor(url, cacheDir), 'utf8'))
    if (!parsed.fetchedAt || Date.now() - parsed.fetchedAt > ttlSeconds * 1000) return undefined
    return parsed.data
  } catch {
    return undefined
  }
}

async function writeCache(url, data, cacheDir) {
  const destination = cachePathFor(url, cacheDir)
  await fsp.mkdir(path.dirname(destination), { recursive: true })
  const temporary = `${destination}.${process.pid}.tmp`
  await fsp.writeFile(temporary, JSON.stringify({ fetchedAt: Date.now(), data }))
  await fsp.rm(destination, { force: true })
  await fsp.rename(temporary, destination)
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function retryDelay(response, attempt) {
  const retryAfter = response && response.headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
    const timestamp = Date.parse(retryAfter)
    if (Number.isFinite(timestamp)) return Math.max(0, timestamp - Date.now())
  }
  return Math.min(8000, 500 * (2 ** attempt))
}

function createConfig(options = {}) {
  return {
    baseUrl: String(options['base-url'] || process.env.POLYHAVEN_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, ''),
    userAgent: options['user-agent'] || process.env.POLYHAVEN_USER_AGENT || DEFAULT_USER_AGENT,
    timeoutMs: optionNumber(options, 'timeout', DEFAULT_TIMEOUT_MS, { min: 100, max: 600_000 }),
    retries: options['no-retry'] ? 0 : optionNumber(options, 'retries', 3, { min: 0, max: 10 }),
    cache: !options['no-cache'],
    cacheTtlSeconds: optionNumber(options, 'cache-ttl', DEFAULT_CACHE_TTL_SECONDS, { min: 0, max: 604_800 }),
    cacheDir: defaultCacheDir(),
    verbose: Boolean(options.verbose),
  }
}

async function fetchWithRetry(url, init, config) {
  let lastError
  for (let attempt = 0; attempt <= config.retries; attempt++) {
    try {
      if (config.verbose) process.stderr.write(`GET ${url}${attempt ? ` (retry ${attempt})` : ''}\n`)
      const response = await fetch(url, {
        ...init,
        headers: { 'User-Agent': config.userAgent, ...(init.headers || {}) },
        signal: AbortSignal.timeout(config.timeoutMs),
      })
      if ((response.status === 429 || response.status >= 500) && attempt < config.retries) {
        await response.body?.cancel()
        await sleep(retryDelay(response, attempt))
        continue
      }
      return response
    } catch (error) {
      lastError = error
      if (attempt >= config.retries) break
      await sleep(retryDelay(null, attempt))
    }
  }
  throw new PolyHavenError(`Request failed for ${url}: ${lastError?.message || 'unknown network error'}`, { cause: lastError })
}

async function apiGet(endpoint, query = {}, config = createConfig(), { cache = false } = {}) {
  const url = new URL(endpoint, `${config.baseUrl}/`)
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  if (cache && config.cache) {
    const cached = await readCache(url.href, config.cacheTtlSeconds, config.cacheDir)
    if (cached !== undefined) return cached
  }
  const response = await fetchWithRetry(url.href, { headers: { Accept: 'application/json' } }, config)
  const text = await response.text()
  if (!response.ok) {
    throw new PolyHavenError(`Poly Haven API returned ${response.status} for ${url.pathname}: ${text.slice(0, 500)}`, {
      status: response.status,
      endpoint: url.pathname,
    })
  }
  let data
  try { data = JSON.parse(text) } catch {
    throw new PolyHavenError(`Poly Haven API returned invalid JSON for ${url.pathname}`)
  }
  if (cache && config.cache) await writeCache(url.href, data, config.cacheDir)
  return data
}

function normalizeText(value) {
  return String(value ?? '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function flattenAttributeValues(attributes) {
  return Object.entries(attributes || {}).flatMap(([key, value]) => [key, ...(Array.isArray(value) ? value : [value])]).join(' ')
}

function scoreAsset(id, asset, query) {
  const raw = normalizeText(query)
  if (!raw) return 1
  const tokens = raw.split(' ').filter(Boolean)
  const fields = {
    id: normalizeText(id),
    name: normalizeText(asset.name),
    tags: normalizeText((asset.tags || []).join(' ')),
    category: normalizeText(asset.category || (asset.categories || []).join(' ')),
    attributes: normalizeText(flattenAttributeValues(asset.attributes)),
    description: normalizeText(asset.description),
  }
  let score = 0
  if (fields.id === raw) score += 140
  if (fields.name === raw) score += 130
  if (fields.name.startsWith(raw)) score += 70
  if (fields.id.startsWith(raw)) score += 60
  if (fields.name.includes(raw)) score += 45
  if (fields.id.includes(raw)) score += 40
  if (fields.tags.includes(raw)) score += 30
  if (fields.category.includes(raw)) score += 22
  if (fields.attributes.includes(raw)) score += 18
  if (fields.description.includes(raw)) score += 12
  for (const token of tokens) {
    if (fields.name.includes(token)) score += 12
    if (fields.id.includes(token)) score += 10
    if (fields.tags.includes(token)) score += 8
    if (fields.category.includes(token)) score += 6
    if (fields.attributes.includes(token)) score += 5
    if (fields.description.includes(token)) score += 3
  }
  return score
}

function assetRows(assets, query = '') {
  return Object.entries(assets).map(([id, asset]) => ({ id, ...asset, score: scoreAsset(id, asset, query) }))
}

function sortAssetRows(rows, sort = 'relevance', hasQuery = false) {
  const value = sort || (hasQuery ? 'relevance' : 'popular')
  const copy = [...rows]
  if (value === 'relevance') copy.sort((a, b) => b.score - a.score || (b.download_count || 0) - (a.download_count || 0))
  else if (value === 'popular') copy.sort((a, b) => (b.download_count || 0) - (a.download_count || 0))
  else if (value === 'newest') copy.sort((a, b) => (b.date_published || 0) - (a.date_published || 0))
  else if (value === 'name') copy.sort((a, b) => String(a.name).localeCompare(String(b.name)))
  else throw new PolyHavenError('--sort must be relevance, popular, newest, or name')
  return copy
}

function formatBytes(bytes) {
  if (!Number.isFinite(Number(bytes))) return '-'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let value = Number(bytes)
  let unit = 0
  while (Math.abs(value) >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(unit ? 1 : 0)} ${units[unit]}`
}

function formatDate(epoch) {
  return epoch ? new Date(epoch * 1000).toISOString().slice(0, 10) : '-'
}

function printAssetTable(rows) {
  if (!rows.length) { console.log('No assets found.'); return }
  console.log(['ID', 'TYPE', 'NAME', 'CATEGORY', 'DOWNLOADS', 'PUBLISHED'].join('\t'))
  for (const row of rows) {
    console.log([
      row.id,
      TYPE_LABELS[row.type] || row.type,
      row.name || '-',
      row.category || '-',
      row.download_count ?? '-',
      formatDate(row.date_published),
    ].join('\t'))
  }
}

function isFileRecord(value) {
  return value && typeof value === 'object' && typeof value.url === 'string'
}

function dependencyRecords(include) {
  const records = []
  function visit(value, parts) {
    if (isFileRecord(value)) {
      records.push({ path: parts.join('/'), url: value.url, size: value.size, md5: value.md5 })
      return
    }
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) visit(child, [...parts, key])
  }
  visit(include, [])
  return records
}

function flattenFiles(tree) {
  const records = []
  function visit(value, parts) {
    if (isFileRecord(value)) {
      records.push({
        path: parts.join('/'),
        url: value.url,
        size: value.size,
        md5: value.md5,
        dependencies: dependencyRecords(value.include),
      })
      return
    }
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) visit(child, [...parts, key])
  }
  visit(tree, [])
  return records
}

function selectFiles(records, options) {
  const selectedPath = options.select ? String(options.select).replace(/\\/g, '/').toLowerCase() : null
  const resolution = options.resolution ? normalizeText(options.resolution) : null
  const format = options.format ? normalizeText(options.format) : null
  const map = options.map ? normalizeText(options.map) : null
  const packageName = options.package ? normalizeText(options.package) : null
  return records.filter(record => {
    const parts = record.path.split('/').map(normalizeText)
    const normalizedPath = record.path.replace(/\\/g, '/').toLowerCase()
    if (selectedPath && normalizedPath !== selectedPath) return false
    if (resolution && !parts.includes(resolution)) return false
    if (format && !parts.includes(format) && !normalizeText(new URL(record.url).pathname).endsWith(`.${format}`)) return false
    if (map && parts[0] !== map) return false
    if (packageName && parts[0] !== packageName) return false
    return true
  })
}

function printFileTable(records) {
  if (!records.length) { console.log('No matching files found.'); return }
  console.log(['PATH', 'SIZE', 'DEPENDENCIES', 'MD5', 'URL'].join('\t'))
  for (const record of records) {
    console.log([record.path, formatBytes(record.size), record.dependencies.length, record.md5 || '-', record.url].join('\t'))
  }
}

function flattenTaxonomy(nodes, depth = 0, output = []) {
  for (const node of nodes || []) {
    output.push({ depth, name: node.name, path: node.path, slugPath: node.slugPath, id: node.id, description: node.description })
    flattenTaxonomy(node.children, depth + 1, output)
  }
  return output
}

function safeRelativePath(input) {
  const cleaned = decodeURIComponent(String(input || '')).replace(/\\/g, '/').replace(/^\/+/, '')
  const parts = cleaned.split('/').filter(part => part && part !== '.')
  if (!parts.length || parts.some(part => part === '..')) throw new PolyHavenError(`Unsafe output path: ${input}`)
  return parts.map(part => part.replace(/[<>:"|?*\x00-\x1f]/g, '_')).join(path.sep)
}

function filenameFromUrl(url) {
  const pathname = new URL(url).pathname
  return safeRelativePath(path.basename(decodeURIComponent(pathname)))
}

function expandDownloadPlan(records, includeDependencies) {
  const byUrl = new Map()
  const byOutput = new Map()
  const add = item => {
    const collision = byOutput.get(item.outputPath.toLowerCase())
    if (collision && collision !== item.url) {
      throw new PolyHavenError(`Two download URLs resolve to the same output path: ${item.outputPath}`)
    }
    byOutput.set(item.outputPath.toLowerCase(), item.url)
    if (!byUrl.has(item.url)) byUrl.set(item.url, item)
  }
  for (const record of records) {
    add({ ...record, outputPath: filenameFromUrl(record.url), dependency: false })
    if (includeDependencies) {
      for (const dependency of record.dependencies) {
        const outputPath = dependency.path ? safeRelativePath(dependency.path) : filenameFromUrl(dependency.url)
        add({ ...dependency, outputPath, dependency: true })
      }
    }
  }
  return [...byUrl.values()]
}

async function md5File(filePath) {
  const hash = crypto.createHash('md5')
  await pipeline(fs.createReadStream(filePath), hash)
  return hash.digest('hex')
}

async function downloadOne(item, destinationRoot, config, options) {
  const destination = path.resolve(destinationRoot, item.outputPath)
  const relative = path.relative(path.resolve(destinationRoot), destination)
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new PolyHavenError(`Unsafe download destination: ${destination}`)
  await fsp.mkdir(path.dirname(destination), { recursive: true })

  try {
    const stat = await fsp.stat(destination)
    if (stat.isFile() && item.md5 && await md5File(destination) === String(item.md5).toLowerCase()) {
      return { path: destination, status: 'skipped', reason: 'checksum already matches' }
    }
    if (!options.force) throw new PolyHavenError(`File exists and does not match: ${destination}. Use --force to replace it.`)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  const temporary = `${destination}.${process.pid}.part`
  await fsp.rm(temporary, { force: true })
  try {
    const response = await fetchWithRetry(item.url, { headers: { Accept: '*/*' } }, config)
    if (!response.ok || !response.body) {
      const body = await response.text().catch(() => '')
      throw new PolyHavenError(`Download returned ${response.status}: ${body.slice(0, 300)}`)
    }
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(temporary, { flags: 'wx' }))
    if (item.md5) {
      const actual = await md5File(temporary)
      if (actual !== String(item.md5).toLowerCase()) {
        throw new PolyHavenError(`MD5 mismatch for ${item.url}: expected ${item.md5}, got ${actual}`)
      }
    }
    if (options.force) await fsp.rm(destination, { force: true })
    await fsp.rename(temporary, destination)
    return { path: destination, status: 'downloaded', size: item.size }
  } catch (error) {
    await fsp.rm(temporary, { force: true })
    throw error
  }
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function runner() {
    while (true) {
      const index = cursor++
      if (index >= items.length) return
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runner))
  return results
}

function requireId(positional, command) {
  const id = positional[1]
  if (!id) throw new PolyHavenError(`${command} requires an asset or author ID`)
  if (!/^[a-zA-Z0-9_ -]{1,100}$/.test(id)) throw new PolyHavenError(`Invalid ID: ${id}`)
  return id
}

function printJson(data) {
  console.log(JSON.stringify(data, null, 2))
}

function summaryObject(id, asset) {
  return { id, ...asset, type_name: TYPE_NAMES[asset.type] || 'unknown' }
}

async function commandList(positional, options, config, queryText = '') {
  const assets = await apiGet('/assets', buildAssetQuery(options), config, { cache: true })
  let rows = assetRows(assets, queryText)
  if (queryText) rows = rows.filter(row => row.score > 0)
  rows = sortAssetRows(rows, options.sort || (queryText ? 'relevance' : 'popular'), Boolean(queryText))
  const limit = optionNumber(options, 'limit', 20, { min: 1, max: 10_000 })
  rows = rows.slice(0, limit)
  if (options.json) printJson(rows.map(({ score, ...row }) => queryText ? { ...row, score } : row))
  else printAssetTable(rows)
}

async function commandFiles(positional, options, config) {
  const id = requireId(positional, 'files')
  const tree = await apiGet(`/files/${encodeURIComponent(id)}`, {}, config, { cache: true })
  if (!options.flat && !options.select && !options.resolution && !options.format && !options.map && !options.package) {
    printJson(tree)
    return
  }
  let records = selectFiles(flattenFiles(tree), options)
  const limit = optionNumber(options, 'limit', records.length || 1, { min: 1, max: 100_000 })
  records = records.slice(0, limit)
  if (options.json) printJson(records)
  else printFileTable(records)
}

async function commandTaxonomy(positional, options, config) {
  const type = positional[1] ? normalizeType(positional[1], false) : undefined
  const data = await apiGet(type ? `/taxonomy/${type}` : '/taxonomy', {}, config, { cache: true })
  if (!options.flat) { printJson(data); return }
  if (type) {
    const rows = flattenTaxonomy(data.categories)
    if (options.json) printJson({ type, categories: rows, attributes: data.attributes })
    else {
      for (const row of rows) console.log(`${'  '.repeat(row.depth)}${row.name}\t${row.slugPath}\t${row.id}`)
      console.log('\nAttributes:')
      printJson(data.attributes)
    }
  } else {
    const result = {}
    for (const name of TYPE_NAMES) result[name] = flattenTaxonomy(data.types[name])
    printJson({ types: result, attributes: data.attributes })
  }
}

async function commandDownload(positional, options, config) {
  const id = requireId(positional, 'download')
  const hasSelector = ['select', 'resolution', 'format', 'map', 'package'].some(key => options[key])
  if (!hasSelector) throw new PolyHavenError('Refusing to select every asset file. Provide --select, --resolution, --format, --map, or --package. Inspect choices with: files <id> --flat')
  const tree = await apiGet(`/files/${encodeURIComponent(id)}`, {}, config, { cache: true })
  const selected = selectFiles(flattenFiles(tree), options)
  if (!selected.length) throw new PolyHavenError('No files matched the requested selectors. Inspect choices with: files <id> --flat')
  if (selected.length > 1 && options.select && !options['all-matching']) {
    throw new PolyHavenError(`Selector matched ${selected.length} files. Add more selectors or use --all-matching.`)
  }
  const plan = expandDownloadPlan(selected, Boolean(options['include-dependencies']))
  const totalSize = plan.reduce((sum, item) => sum + (Number(item.size) || 0), 0)
  const output = path.resolve(options.output || path.join(process.cwd(), 'polyhaven-assets', id))
  const summary = { asset: id, output, files: plan.length, total_size: totalSize, total_size_human: formatBytes(totalSize), plan }
  if (!options.json) {
    console.log(`Asset: ${id}`)
    console.log(`Output: ${output}`)
    printFileTable(plan.map(item => ({ ...item, path: `${item.dependency ? '[dependency] ' : ''}${item.outputPath}`, dependencies: [] })))
    console.log(`Total: ${plan.length} file(s), ${formatBytes(totalSize)}`)
  }
  const maxBytes = options['max-bytes'] === undefined ? Infinity : optionNumber(options, 'max-bytes', Infinity, { min: 0 })
  if (totalSize > maxBytes) throw new PolyHavenError(`Download plan is ${totalSize} bytes, exceeding --max-bytes ${maxBytes}`)
  if (!options.yes || options['dry-run']) {
    if (options.json) printJson({ dry_run: true, ...summary })
    else console.log('Dry run only. Re-run with --yes to download.')
    return { dryRun: true, ...summary }
  }
  const concurrency = optionNumber(options, 'concurrency', 3, { min: 1, max: 16 })
  const results = await runPool(plan, concurrency, item => downloadOne(item, output, config, options))
  if (options.json) printJson({ asset: id, output, results })
  else for (const result of results) console.log(`${result.status}: ${result.path}${result.reason ? ` (${result.reason})` : ''}`)
  return { dryRun: false, asset: id, output, results }
}

function helpText() {
  return `Poly Haven CLI ${VERSION}

Usage:
  polyhaven.js <command> [arguments] [options]

Discovery:
  types                              List asset types
  search <query>                     Search asset metadata locally
  list                               List/filter assets
  info <asset-id>                    Show one asset's metadata
  similar <asset-id>                 Show similar assets (best-effort endpoint)
  author <author-id>                 Show author metadata
  collections                        List asset collections (best-effort endpoint)
  vaults                             List asset vaults (best-effort endpoint)
  taxonomy [type] [--flat]           Show current taxonomy and attributes
  categories <type>                  Show legacy categories
  renders <asset-id>                 Show extra renders (best-effort endpoint)
  openapi                            Fetch the live OpenAPI document

Files and downloads:
  files <asset-id> [--flat]          Inspect available files
  download <asset-id> <selectors>    Plan or download selected files

Asset filters:
  --type <hdris|textures|models|all>
  --category <canonical-or-slug-path>
  --categories <legacy,categories>
  --collection <id>
  --vault <id>
  --attribute <key=value>            Repeatable structured attribute filter
  --sort <relevance|popular|newest|name>
  --limit <n>

File selectors:
  --select <logical/path>             Exact path from 'files --flat'
  --resolution <1k|2k|4k|...>
  --format <hdr|exr|jpg|png|blend|gltf|fbx|usd|mtlx>
  --map <Diffuse|Rough|nor_gl|...>
  --package <blend|gltf|fbx|usd|mtlx>
  --include-dependencies
  --all-matching

Download safety:
  --output <directory>
  --yes                               Required to transfer files
  --dry-run                           Force planning only
  --force                             Replace mismatched existing files
  --max-bytes <bytes>
  --concurrency <1-16>

HTTP and output:
  --json
  --user-agent <application/version>
  --timeout <milliseconds>
  --retries <0-10>
  --no-retry
  --no-cache
  --cache-ttl <seconds>
  --base-url <url>                    Primarily for testing
  --verbose

Environment:
  POLYHAVEN_USER_AGENT, POLYHAVEN_BASE_URL, POLYHAVEN_CACHE_DIR

Examples:
  polyhaven.js search "weathered concrete" --type textures --limit 5
  polyhaven.js files sunset_jhbcentral --flat --resolution 4k
  polyhaven.js download sunset_jhbcentral --select hdri/4k/hdr --yes
  polyhaven.js download ceramic_vase_03 --package blend --resolution 2k --include-dependencies --yes
`
}

async function main(argv = process.argv.slice(2)) {
  const { positional, options } = parseArgs(argv)
  const command = positional[0]
  if (!command || options.help || command === 'help') { console.log(helpText()); return }
  const config = createConfig(options)

  switch (command) {
    case 'types': printJson(await apiGet('/types', {}, config, { cache: true })); break
    case 'list': await commandList(positional, options, config); break
    case 'search': {
      const query = positional.slice(1).join(' ')
      if (!query) throw new PolyHavenError('search requires a query')
      await commandList(positional, options, config, query)
      break
    }
    case 'info': {
      const id = requireId(positional, 'info')
      const asset = await apiGet(`/info/${encodeURIComponent(id)}`, {}, config, { cache: true })
      printJson(summaryObject(id, asset))
      break
    }
    case 'files': await commandFiles(positional, options, config); break
    case 'taxonomy': await commandTaxonomy(positional, options, config); break
    case 'categories': {
      const type = normalizeType(positional[1], false)
      if (!type) throw new PolyHavenError('categories requires hdris, textures, or models')
      printJson(await apiGet(`/categories/${type}`, options.in ? { in: options.in } : {}, config, { cache: true }))
      break
    }
    case 'collections': printJson(await apiGet('/collections', {}, config, { cache: true })); break
    case 'vaults': printJson(await apiGet('/vaults', {}, config, { cache: true })); break
    case 'similar': {
      const id = requireId(positional, 'similar')
      const num = optionNumber(options, 'limit', 6, { min: 1, max: 100 })
      const data = await apiGet(`/similar/${encodeURIComponent(id)}`, { num }, config, { cache: true })
      const rows = assetRows(data)
      if (options.json) printJson(rows)
      else printAssetTable(rows)
      break
    }
    case 'author': printJson(await apiGet(`/author/${encodeURIComponent(requireId(positional, 'author'))}`, {}, config, { cache: true })); break
    case 'renders': printJson(await apiGet(`/renders/${encodeURIComponent(requireId(positional, 'renders'))}`, {}, config, { cache: true })); break
    case 'openapi': printJson(await apiGet('/api-docs/swagger.json', {}, config)); break
    case 'download': await commandDownload(positional, options, config); break
    case 'cache': {
      if (positional[1] !== 'clear') throw new PolyHavenError('Usage: cache clear')
      await fsp.rm(config.cacheDir, { recursive: true, force: true })
      console.log(`Cleared cache: ${config.cacheDir}`)
      break
    }
    default: throw new PolyHavenError(`Unknown command: ${command}. Run with --help for usage.`)
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`Error: ${error.message}\n`)
    if (process.env.DEBUG && error.stack) process.stderr.write(`${error.stack}\n`)
    process.exitCode = 1
  })
}

module.exports = {
  PolyHavenError,
  apiGet,
  assetRows,
  buildAssetQuery,
  createConfig,
  dependencyRecords,
  downloadOne,
  expandDownloadPlan,
  flattenFiles,
  flattenTaxonomy,
  formatBytes,
  md5File,
  normalizeType,
  parseArgs,
  parseAttributes,
  safeRelativePath,
  scoreAsset,
  selectFiles,
  sortAssetRows,
}
