const http = require('node:http')
const { DatabaseSync } = require('node:sqlite')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
require('node:fs').mkdirSync(join(__dirname, '..', 'local'), { recursive: true })
const db = new DatabaseSync(process.env.GROG_DB || join(__dirname, '..', 'local', 'grogolizer.sqlite'))

db.exec(`
 CREATE TABLE IF NOT EXISTS presets(id TEXT PRIMARY KEY, name TEXT, category TEXT, params TEXT, date INTEGER);
 CREATE TABLE IF NOT EXISTS events(preset TEXT, guest TEXT, kind TEXT, PRIMARY KEY(preset,guest,kind));
`)

const port = Number(process.env.PORT || process.env.GROG_PORT || 3030)
const publicUrl = process.env.GROG_ORIGIN || process.env.RENDER_EXTERNAL_URL
const origin = new URL(publicUrl || 'http://localhost:' + port)
const host = publicUrl ? '0.0.0.0' : '127.0.0.1'
const assets = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/app.js': 'app.js', '/audio.js': 'audio.js', '/presets.js': 'presets.js' }
const limits = { position: [0, 100], tune: [-100, 100], cut: [20, 20000], q: [0, 10], attack: [5, 2000], decay: [10, 2000], sustain: [0, 100], release: [10, 4000], rate: [.1, 15], depth: [0, 100], mix: [0, 50] }
function valid(item) {
  return item && typeof item.name === 'string' && item.name.trim() && item.name.length <= 40 &&
    ['Пэд', 'Бас', 'Лид', 'Эффект'].includes(item.category) && item.params &&
    Object.keys(item.params).length === Object.keys(limits).length &&
    Object.entries(limits).every(([key, [min, max]]) => Number.isFinite(item.params[key]) && item.params[key] >= min && item.params[key] <= max)
}

assets['/tables.js'] = 'tables.js'
assets['/factory.js'] = 'factory.js'
assets['/capture.js'] = 'capture.js'
assets['/transcription.js'] = 'transcription.js'
assets['/preview.js'] = 'preview.js'
assets['/export.js'] = 'export.js'
assets['/lame.min.js'] = 'lame.min.js'
assets['/favicon.png'] = 'favicon.png'

function validPreset(item) {
  if (!item || !item.params || typeof item.params !== 'object') return false
  const { table = 0, octave = 3, drive = 0, vowel = 0, bite = 0, ...params } = item.params
  return Number.isInteger(table) && table >= 0 && table <= 11 &&
    [drive, vowel, bite].every(value => Number.isFinite(value) && value >= 0 && value <= 100) &&
    Number.isInteger(octave) && octave >= 0 && octave <= 6 &&
    valid({ ...item, params })
}

function seedFactory() {
  const upsert = db.prepare(`
    INSERT INTO presets VALUES (?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET params=excluded.params, name=excluded.name, category=excluded.category
  `)
  db.exec('BEGIN IMMEDIATE')
  try {
    require('../public/js/factory.js').forEach((item, index) => {
      if (!validPreset(item)) throw Error('Invalid preset ' + item.name)
      const id = 'faca0000-0000-4000-8000-' + String(index + 1).padStart(12, '0')
      upsert.run(id, item.name, item.category, JSON.stringify(item.params), Date.now() - index)
    })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

seedFactory()
const counts = db.prepare(`SELECT count(*) FILTER(WHERE kind='star') stars,
 count(*) FILTER(WHERE kind='use') uses,
 count(*) FILTER(WHERE kind='star' AND guest=?) liked FROM events WHERE preset=?`)

let changes = 0
setInterval(() => { changes = 0 }, 60000).unref()

http.createServer(async (req, res) => {
  function send(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  try {
    if (!publicUrl && req.headers.host !== origin.host) return send(403, null)
    if (Object.hasOwn(assets, req.url)) {
      const file = assets[req.url]
      const mime = file.endsWith('.html') ? 'text/html; charset=utf-8' :
        file.endsWith('.css') ? 'text/css; charset=utf-8' :
        file === 'favicon.png' ? 'image/png' : 'text/javascript; charset=utf-8'
      res.setHeader('Content-Type', mime)
      const directory = file === 'index.html' || file === 'favicon.png' ? '../public' :
        file === 'style.css' ? '../public/css' :
        file === 'lame.min.js' ? '../public/vendor' : '../public/js'
      const content = readFileSync(join(__dirname, directory, file))
      return res.end(content)
    }

    const match = req.url.match(/^\/api\/presets(?:\/([a-f0-9-]{36})\/(star|use))?$/)
    
    if (!match) return send(404, null)
    const [, id, kind] = match
    const cookie = req.headers.cookie?.match(/(?:^|; )grog=([a-f0-9-]{36})(?:;|$)/)
    const guest = cookie?.[1] || randomUUID()
    
    if (!cookie) res.setHeader('Set-Cookie', 'grog=' + guest + '; Path=/; HttpOnly; SameSite=Strict' + (origin.protocol === 'https:' ? '; Secure' : ''))
    if (req.method === 'GET' && !id) {
      const items = db.prepare('SELECT * FROM presets ORDER BY date DESC').all()
      return send(200, items.map(r => ({ ...r, params: JSON.parse(r.params), ...counts.get(guest, r.id) })))
    }

    if (req.headers.origin !== origin.origin) return send(403, null)
      
    if (++changes > 120) return send(429, null)

    if (!id && req.method === 'POST') {
      if (req.headers['content-type'] !== 'application/json') return send(415, null)
      let body = ''
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk
        if (body.length > 4096) return send(413, null)
      }
      const item = JSON.parse(body)
      if (!validPreset(item)) return send(400, null)
      db.prepare('INSERT INTO presets VALUES (?,?,?,?,?)').run(randomUUID(), item.name.trim(), item.category, JSON.stringify(item.params), Date.now())
      return send(201, true)
    }
    if (!id || !db.prepare('SELECT id FROM presets WHERE id=?').get(id)) return send(404, null)
    if (req.method === 'PUT') db.prepare('INSERT OR IGNORE INTO events VALUES (?,?,?)').run(id, guest, kind)
    else if (req.method === 'DELETE' && kind === 'star') db.prepare('DELETE FROM events WHERE preset=? AND guest=? AND kind=?').run(id, guest, kind)
    else return send(405, null)
    return send(200, counts.get(guest, id))
  } catch (error) { send(error instanceof SyntaxError ? 400 : 500, null) }
}).listen(port, host, () => {
  console.log(origin.origin)
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    require('node:child_process').execFile('rundll32.exe', ['url.dll,FileProtocolHandler', 'http://localhost:' + port])
  }
})



