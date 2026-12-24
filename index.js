import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROUTE = '/api/prewarm-panel/task'
const DEFAULT_REGISTRY = 'https://registry.npmmirror.com'
const SPEC = /^(@[a-z0-9._-]+\/)?[a-z0-9._-]+(@[a-zA-Z0-9._^~><=*+-]+)?$/
const OUTPUT_LIMIT = 4000

const emptyProgress = () => ({
  percent: 0,
  done: 0,
  total: 0,
  bytes: 0,
  totalBytes: 0,
  current: '',
  text: '',
  indeterminate: true,
})

const formatBytes = (n) => n < 1024 ? `${n} B`
  : n < 1048576 ? `${(n / 1024).toFixed(1)} KB`
  : `${(n / 1048576).toFixed(1)} MB`

function feedProgress(line, progress, sizes) {
  let ev
  try { ev = JSON.parse(line) } catch { return }
  if (!ev || typeof ev !== 'object') return
  if (ev.name === 'pnpm:fetching-progress' && ev.status === 'started') {
    const id = ev.packageId || ''
    if (!sizes.has(id)) {
      sizes.set(id, Number(ev.size) || 0)
      progress.totalBytes += Number(ev.size) || 0
    }
    progress.current = id
  } else if (ev.name === 'pnpm:progress' && (ev.status === 'fetched' || ev.status === 'found_in_store')) {
    const id = ev.packageId || ''
    progress.done += 1
    progress.bytes += sizes.get(id) || 0
    if (progress.current === id) progress.current = ''
  } else {
    return
  }
  progress.total = Math.max(sizes.size, progress.done)
  progress.percent = progress.total > 0
    ? Math.min(100, Math.round(progress.done / progress.total * 100))
    : 0
  progress.indeterminate = progress.percent === 0
  progress.text = progress.current
    ? progress.current
    : `${progress.done}/${progress.total || 0} · ${formatBytes(progress.bytes)}`
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
})

function storeDirOf(ctx) {
  const dir = ctx.get('profileContext')?.dir || process.env.DSH_PROFILE_DIR
  if (dir) {
    const ws = join(dir, 'pnpm-workspace.yaml')
    if (existsSync(ws)) {
      const line = readFileSync(ws, 'utf8').split(/\r?\n/)
        .find((row) => /^\s*storeDir\s*:/.test(row))
      if (line) {
        const value = line.replace(/^\s*storeDir\s*:\s*/, '').trim().replace(/^["']|["']$/g, '')
        if (value) return resolve(dir, value)
      }
    }
  }
  const home = ctx.get('profileContext')?.home || process.env.DSH_HOME || join(process.env.USERPROFILE || tmpdir(), '.dsh')
  return join(home, '.pnpm-store')
}

function pnpmInvocation(ctx) {
  const pm = ctx.get('profileContext')?.packageManager
  if (pm?.command && Array.isArray(pm.args)) return pm
  const node = process.execPath
  const pnpm = 'C:\\Users\\wzx\\.dsh\\dsh-runtimes\\dsh-next-primary-runtime\\dependencies\\pnpm\\bin\\pnpm.mjs'
  if (existsSync(pnpm)) return { command: node, args: [pnpm], env: {} }
  return { command: 'pnpm', args: [], env: {} }
}

function tail(text, limit = OUTPUT_LIMIT) {
  return String(text || '').slice(-limit)
}

let catalogCache = null

function loadCatalog(ctx) {
  const home = ctx.get('profileContext')?.home || join(process.env.USERPROFILE || tmpdir(), '.dsh')
  const dir = join(home, 'dsh-market', 'catalog-served', 'v1')
  if (!existsSync(dir)) return []
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
    const p = join(dir, f)
    return { p, m: statSync(p).mtimeMs }
  }).sort((a, b) => b.m - a.m)
  if (!files.length) return []
  const top = files[0]
  if (catalogCache?.file === top.p && catalogCache?.mtimeMs === top.m) return catalogCache.plugins
  let plugins = []
  try {
    const raw = JSON.parse(readFileSync(top.p, 'utf8'))
    plugins = raw?.data?.plugins || []
  } catch {}
  catalogCache = { file: top.p, mtimeMs: top.m, plugins }
  return plugins
}

function installedNames(ctx) {
  try {
    const dir = ctx.get('profileContext')?.dir || process.env.DSH_PROFILE_DIR
    const raw = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    return new Set(Object.keys(raw.dependencies || {}))
  } catch {
    return new Set()
  }
}

async function searchMarket(ctx, text, offset, limit) {
  const off = Number.isInteger(offset) && offset >= 0 ? offset : 0
  const lim = Number.isInteger(limit) && limit >= 1 && limit <= 50 ? limit : 20
  const plugins = loadCatalog(ctx)
  const installed = installedNames(ctx)
  const q = String(text || '').trim().toLowerCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const scored = []
  for (const p of plugins) {
    const npm = String(p.npm || '').trim()
    if (!npm) continue
    const title = String(p.name || npm)
    const desc = String(p.description?.zh || p.description?.en || '')
    const hay = `${title} ${npm} ${p.owner || ''} ${desc} ${(p.category || []).join(' ')}`.toLowerCase()
    if (terms.length && !terms.every((t) => hay.includes(t))) continue
    let score = 0
    if (q) {
      if (title.toLowerCase().includes(q)) score += 100
      if (npm.toLowerCase().includes(q)) score += 80
      if (desc.toLowerCase().includes(q)) score += 20
    }
    scored.push({ p, npm, title, desc, score })
  }
  scored.sort((a, b) => b.score - a.score || (b.p.downloads || 0) - (a.p.downloads || 0))
  const entries = scored.slice(off, off + lim).map(({ p, npm, title, desc }) => ({
    name: npm,
    title,
    description: desc.slice(0, 140),
    author: p.owner || '',
    icon: '',
    version: p.version || '',
    spec: `${npm}${p.version ? '@' + p.version : ''}`,
    registry: '',
    status: installed.has(npm) ? 'installed' : 'not-installed',
    downloads: p.downloads || 0,
  }))
  return {
    ok: true,
    total: scored.length,
    nextOffset: off + lim < scored.length ? off + lim : null,
    entries,
  }
}

export function apply(ctx) {
  const tasks = new Map()
  let seq = 0
  let activeId = null
  let prune = { phase: 'idle', output: '', error: '', startedAt: null, finishedAt: null }
  let pruneChild = null
  let pruneGen = 0
  let lastInstall = null

  const publicTask = (t) => ({
    id: t.id,
    spec: t.spec,
    registry: t.registry,
    phase: t.phase,
    progress: t.progress,
    output: t.output,
    error: t.error,
    result: t.result,
    startedAt: t.startedAt,
    finishedAt: t.finishedAt,
  })

  const snapshot = () => ({
    ok: true,
    tasks: [...tasks.values()].map(publicTask),
    current: activeId,
    prune: { ...prune },
    lastInstall,
    storeDir: storeDirOf(ctx),
    defaultRegistry: DEFAULT_REGISTRY,
  })

  const stopTask = (t) => {
    t.gen++
    if (t.child) {
      const pid = t.child.pid
      try { t.child.kill() } catch {}
      if (process.platform === 'win32' && pid) {
        try { spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }) } catch {}
      }
      t.child = null
    }
    if (t.workDir) {
      try { rmSync(t.workDir, { recursive: true, force: true }) } catch {}
      t.workDir = null
    }
  }

  const removeTask = (id) => {
    const t = tasks.get(id)
    if (!t) return false
    stopTask(t)
    tasks.delete(id)
    if (activeId === id) activeId = [...tasks.keys()].at(-1) || null
    return true
  }

  const startDownload = (spec, registry, autoInstall = false) => {
    const busy = [...tasks.values()].find((t) => t.phase === 'downloading' || t.phase === 'installing')
    if (busy) return json(409, { ok: false, error: 'busy', message: '已有任务在进行中', ...snapshot() })
    const existing = [...tasks.values()].find((t) => t.spec === spec && t.phase === 'ready')
    if (existing) {
      activeId = existing.id
      return json(200, { ok: true, ...snapshot() })
    }
    const task = {
      id: `t${++seq}`,
      spec,
      registry,
      phase: 'downloading',
      autoInstall: Boolean(autoInstall),
      progress: emptyProgress(),
      output: '',
      error: '',
      result: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      child: null,
      workDir: null,
      gen: 0,
    }
    tasks.set(task.id, task)
    activeId = task.id
    task.workDir = mkdtempSync(join(tmpdir(), 'dsh-prewarm-panel-'))
    const pm = pnpmInvocation(ctx)
    const argv = [
      ...pm.args,
      'store', 'add', spec,
      '--store-dir', storeDirOf(ctx),
      `--registry=${registry}`,
      '--reporter=ndjson',
    ]
    const sizes = new Map()
    let stdoutBuf = ''
    const myGen = ++task.gen
    try {
      task.child = spawn(pm.command, argv, {
        cwd: task.workDir,
        env: { ...process.env, ...pm.env },
        windowsHide: true,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      task.phase = 'error'
      task.error = String(error?.message ?? error)
      task.finishedAt = new Date().toISOString()
      stopTask(task)
      return json(500, { ok: false, error: 'spawn', message: task.error, ...snapshot() })
    }
    task.child.unref()
    task.child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString()
      const lines = stdoutBuf.split(/\r?\n/)
      stdoutBuf = lines.pop() || ''
      for (const line of lines) {
        if (!line.trim()) continue
        feedProgress(line, task.progress, sizes)
        if (!line.trim().startsWith('{')) task.output = tail(task.output + line + '\n')
      }
    })
    task.child.stderr.on('data', (chunk) => { task.output = tail(task.output + chunk.toString()) })
    task.child.on('error', (error) => {
      if (myGen !== task.gen) return
      task.phase = 'error'
      task.error = String(error?.message ?? error)
      task.finishedAt = new Date().toISOString()
      stopTask(task)
    })
    task.child.on('close', (code) => {
      if (myGen !== task.gen) return
      if (stdoutBuf.trim()) {
        feedProgress(stdoutBuf.trim(), task.progress, sizes)
        if (!stdoutBuf.trim().startsWith('{')) task.output = tail(task.output + stdoutBuf.trim() + '\n')
      }
      task.finishedAt = new Date().toISOString()
      if (code === 0) {
        task.phase = 'ready'
        task.error = ''
        task.progress.percent = 100
        task.progress.indeterminate = false
        task.progress.current = ''
        task.progress.text = `${task.progress.done}/${task.progress.total || 1} · ${formatBytes(task.progress.bytes)}`
      } else {
        task.phase = 'error'
        task.error = `下载进程退出码 ${code}`
      }
      stopTask(task)
      if (code === 0 && task.autoInstall) void install(task.id)
    })
    return json(200, { ok: true, ...snapshot() })
  }

  const install = async (id) => {
    const task = tasks.get(id || activeId)
    if (!task) return json(404, { ok: false, error: 'not-found', message: '任务不存在', ...snapshot() })
    if (task.phase !== 'ready') return json(409, { ok: false, error: 'not-ready', message: '该任务尚未下载完成', ...snapshot() })
    const manager = ctx.get('pluginManager')
    if (!manager || typeof manager.installBundle !== 'function') {
      return json(503, { ok: false, error: 'unavailable', message: '插件管理器不可用' })
    }
    task.phase = 'installing'
    task.error = ''
    task.result = null
    try {
      const result = await manager.installBundle(task.spec, { registry: task.registry })
      const pkg = result?.packageResult || {}
      const installed = {
        spec: task.spec,
        application: result?.application ?? '',
        restartReason: result?.restartReason ?? '',
        bundle: result?.bundle ?? '',
        version: result?.version ?? '',
        changed: result?.changed === true,
        exitCode: pkg.exitCode ?? null,
        error: result?.error ?? null,
        output: tail(pkg.output || '', 1500),
      }
      if (result?.application === 'failed') {
        task.phase = 'error'
        task.error = String(result?.error?.message ?? result?.error ?? '安装失败')
        task.result = installed
        lastInstall = { ...installed, at: new Date().toISOString() }
        return json(200, { ok: false, error: 'install', message: task.error, installed, ...snapshot() })
      }
      removeTask(task.id)
      lastInstall = { ...installed, at: new Date().toISOString() }
      return json(200, { ok: true, installed, ...snapshot() })
    } catch (error) {
      task.phase = 'error'
      task.error = String(error?.message ?? error)
      lastInstall = { spec: task.spec, error: task.error, at: new Date().toISOString() }
      return json(500, { ok: false, error: 'install', message: task.error, ...snapshot() })
    }
  }

  const startPrune = () => {
    const busy = [...tasks.values()].find((t) => t.phase === 'downloading' || t.phase === 'installing')
    if (busy) return json(409, { ok: false, error: 'busy', message: '请先取消正在进行的任务', ...snapshot() })
    if (prune.phase === 'running') return json(200, { ok: true, ...snapshot() })
    prune = { phase: 'running', output: '', error: '', startedAt: new Date().toISOString(), finishedAt: null }
    const pm = pnpmInvocation(ctx)
    const argv = [...pm.args, 'store', 'prune', '--store-dir', storeDirOf(ctx)]
    const myGen = ++pruneGen
    try {
      pruneChild = spawn(pm.command, argv, {
        cwd: tmpdir(),
        env: { ...process.env, ...pm.env },
        windowsHide: true,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      prune.phase = 'error'
      prune.error = String(error?.message ?? error)
      prune.finishedAt = new Date().toISOString()
      pruneChild = null
      return json(500, { ok: false, error: 'spawn', message: prune.error, ...snapshot() })
    }
    pruneChild.unref()
    pruneChild.stdout.on('data', (c) => { prune.output = tail(prune.output + c.toString(), 2000) })
    pruneChild.stderr.on('data', (c) => { prune.output = tail(prune.output + c.toString(), 2000) })
    pruneChild.on('error', (error) => {
      if (myGen !== pruneGen) return
      prune.phase = 'error'
      prune.error = String(error?.message ?? error)
      prune.finishedAt = new Date().toISOString()
      pruneChild = null
    })
    pruneChild.on('close', (code) => {
      if (myGen !== pruneGen) return
      prune.finishedAt = new Date().toISOString()
      pruneChild = null
      if (code === 0) {
        prune.phase = 'done'
        prune.error = ''
        for (const id of [...tasks.keys()]) removeTask(id)
      } else {
        prune.phase = 'error'
        prune.error = `清理进程退出码 ${code}`
      }
    })
    return json(200, { ok: true, ...snapshot() })
  }

  ctx.inject(['connection'], (inner) => {
    if (typeof inner.connection?.fetch?.register !== 'function') return
    return inner.effect(() => inner.connection.fetch.register({
      path: ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        if (request.method === 'GET') return json(200, snapshot())
        let body
        try { body = await request.json() } catch { return json(400, { ok: false, error: 'invalid', message: '请求体不是 JSON' }) }
        const action = body?.action
        if (action === 'search') {
          try {
            return json(200, await searchMarket(ctx, String(body?.text ?? '').trim(), body?.offset, body?.limit))
          } catch (error) {
            return json(500, { ok: false, error: 'search', message: String(error?.message ?? error) })
          }
        }
        if (action === 'download') {
          const spec = String(body?.spec ?? '').trim()
          const registry = String(body?.registry ?? DEFAULT_REGISTRY).trim() || DEFAULT_REGISTRY
          if (!SPEC.test(spec)) return json(400, { ok: false, error: 'invalid', message: '包名格式应为 name 或 name@version' })
          if (!/^https?:\/\/[^\s]+$/.test(registry)) return json(400, { ok: false, error: 'invalid', message: '源地址不合法' })
          return startDownload(spec, registry, body?.autoInstall === true)
        }
        if (action === 'install') return install(String(body?.id ?? ''))
        if (action === 'delete' || action === 'cancel') {
          removeTask(String(body?.id ?? ''))
          return json(200, { ok: true, ...snapshot() })
        }
        if (action === 'clear') {
          for (const id of [...tasks.keys()]) removeTask(id)
          return json(200, { ok: true, ...snapshot() })
        }
        if (action === 'prune') return startPrune()
        return json(400, { ok: false, error: 'invalid', message: '未知操作' })
      },
    }))
  })

  ctx.effect(() => () => {
    for (const t of tasks.values()) stopTask(t)
    tasks.clear()
    pruneGen++
    if (pruneChild) {
      try { pruneChild.kill() } catch {}
      pruneChild = null
    }
  }, 'dsh-prewarm-panel: cleanup')
}
