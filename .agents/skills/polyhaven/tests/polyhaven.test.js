'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const fsp = require('node:fs/promises')
const crypto = require('node:crypto')

const {
  PolyHavenError,
  apiGet,
  assetRows,
  buildAssetQuery,
  createConfig,
  downloadOne,
  expandDownloadPlan,
  flattenFiles,
  normalizeType,
  parseArgs,
  safeRelativePath,
  scoreAsset,
  selectFiles,
  sortAssetRows,
} = require('../scripts/polyhaven.js')

function md5(data) {
  return crypto.createHash('md5').update(data).digest('hex')
}

async function withServer(handler, fn) {
  const server = http.createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  try { return await fn(`http://127.0.0.1:${address.port}`) }
  finally { await new Promise(resolve => server.close(resolve)) }
}

test('parseArgs handles positional, boolean, repeatable, and equals options', () => {
  const parsed = parseArgs([
    'list', '--type=textures', '--attribute', 'condition=worn',
    '--attribute=material=wood,metal', '--json',
  ])
  assert.deepEqual(parsed.positional, ['list'])
  assert.equal(parsed.options.type, 'textures')
  assert.deepEqual(parsed.options.attribute, ['condition=worn', 'material=wood,metal'])
  assert.equal(parsed.options.json, true)
})

test('type aliases and asset query construction are normalized', () => {
  assert.equal(normalizeType('HDRI'), 'hdris')
  assert.equal(normalizeType('model'), 'models')
  assert.throws(() => normalizeType('audio'), PolyHavenError)
  const query = buildAssetQuery({
    type: 'texture', category: 'brick-block', collection: 'shed',
    attribute: ['condition=weathered', 'origin=man_made'],
  })
  assert.deepEqual(query, {
    type: 'textures', category: 'brick-block', collection: 'shed',
    condition: 'weathered', origin: 'man_made',
  })
})

test('metadata search scores exact and relevant matches', () => {
  const assets = {
    concrete_floor_01: {
      name: 'Concrete Floor 01', description: 'Weathered aggregate concrete',
      tags: ['cement', 'rough'], category: 'Concrete/Floors', attributes: { condition: ['weathered'] },
      download_count: 10,
    },
    clean_brick: { name: 'Clean Brick', description: 'New wall', tags: ['brick'], download_count: 100 },
  }
  assert.ok(scoreAsset('concrete_floor_01', assets.concrete_floor_01, 'weathered concrete') > 0)
  assert.equal(scoreAsset('clean_brick', assets.clean_brick, 'weathered concrete'), 0)
  const rows = sortAssetRows(assetRows(assets, 'concrete floor'), 'relevance', true)
  assert.equal(rows[0].id, 'concrete_floor_01')
})

test('file trees flatten package dependencies and selectors combine', () => {
  const tree = {
    Diffuse: { '2k': { jpg: { url: 'https://dl.polyhaven.org/diff.jpg', size: 10, md5: 'a' } } },
    blend: {
      '2k': {
        blend: {
          url: 'https://dl.polyhaven.org/model.blend', size: 20, md5: 'b',
          include: {
            'textures/diff.jpg': { url: 'https://dl.polyhaven.org/diff.jpg', size: 10, md5: 'a' },
          },
        },
      },
    },
  }
  const records = flattenFiles(tree)
  assert.equal(records.length, 2)
  const packageRecord = records.find(record => record.path === 'blend/2k/blend')
  assert.equal(packageRecord.dependencies.length, 1)
  assert.equal(packageRecord.dependencies[0].path, 'textures/diff.jpg')
  assert.deepEqual(selectFiles(records, { package: 'BLEND', resolution: '2k' }).map(record => record.path), ['blend/2k/blend'])
  assert.deepEqual(selectFiles(records, { select: 'Diffuse/2k/jpg' }).map(record => record.path), ['Diffuse/2k/jpg'])
})

test('download plan deduplicates dependencies and rejects output collisions', () => {
  const records = [{
    path: 'blend/2k/blend', url: 'https://dl.polyhaven.org/model.blend', size: 20, md5: 'b',
    dependencies: [
      { path: 'textures/diff.jpg', url: 'https://dl.polyhaven.org/diff.jpg', size: 10, md5: 'a' },
      { path: 'textures/diff.jpg', url: 'https://dl.polyhaven.org/diff.jpg', size: 10, md5: 'a' },
    ],
  }]
  const plan = expandDownloadPlan(records, true)
  assert.equal(plan.length, 2)
  assert.equal(plan.find(item => item.dependency).outputPath, path.join('textures', 'diff.jpg'))

  const collision = [{
    path: 'x', url: 'https://one.example/same.bin', dependencies: [],
  }, {
    path: 'y', url: 'https://two.example/same.bin', dependencies: [],
  }]
  assert.throws(() => expandDownloadPlan(collision, false), /same output path/)
})

test('safeRelativePath rejects traversal and sanitizes invalid characters', () => {
  assert.throws(() => safeRelativePath('../secret'), /Unsafe output path/)
  assert.equal(safeRelativePath('textures/a:b.jpg'), path.join('textures', 'a_b.jpg'))
})

test('apiGet sends configured User-Agent and parses JSON', async () => {
  let observedAgent
  await withServer((req, res) => {
    observedAgent = req.headers['user-agent']
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: true, value: req.url }))
  }, async baseUrl => {
    const config = createConfig({ 'base-url': baseUrl, 'user-agent': 'PolyHaven-Test/1.0', 'no-cache': true })
    const result = await apiGet('/assets', { type: 'textures' }, config)
    assert.equal(result.ok, true)
    assert.equal(result.value, '/assets?type=textures')
  })
  assert.equal(observedAgent, 'PolyHaven-Test/1.0')
})

test('apiGet retries a transient server error', async () => {
  let attempts = 0
  await withServer((req, res) => {
    attempts++
    if (attempts === 1) { res.statusCode = 500; res.end('temporary'); return }
    res.setHeader('Content-Type', 'application/json')
    res.end('{"ok":true}')
  }, async baseUrl => {
    const config = createConfig({ 'base-url': baseUrl, retries: '1', 'no-cache': true })
    assert.deepEqual(await apiGet('/types', {}, config), { ok: true })
  })
  assert.equal(attempts, 2)
})

test('downloadOne streams, verifies checksum, and skips matching files', async () => {
  const payload = Buffer.from('poly haven fixture')
  const expected = md5(payload)
  await withServer((req, res) => {
    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader('Content-Length', payload.length)
    res.end(payload)
  }, async baseUrl => {
    const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'polyhaven-test-'))
    try {
      const item = { url: `${baseUrl}/asset.bin`, outputPath: 'asset.bin', size: payload.length, md5: expected }
      const config = createConfig({ 'no-cache': true, retries: '0' })
      const first = await downloadOne(item, directory, config, { force: false })
      assert.equal(first.status, 'downloaded')
      assert.deepEqual(await fsp.readFile(path.join(directory, 'asset.bin')), payload)
      const second = await downloadOne(item, directory, config, { force: false })
      assert.equal(second.status, 'skipped')
    } finally {
      await fsp.rm(directory, { recursive: true, force: true })
    }
  })
})
