window.__ModuleLoader__.load({
  id: '@local/dsh-prewarm-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'prewarmPanel'
    const PANEL = 'prewarm-panel'
    const API = 'api/prewarm-panel/task'
    const AUTO_INSTALL_KEY = 'prewarmPanel.autoInstall'

    const readAutoInstall = () => {
      try { return localStorage.getItem(AUTO_INSTALL_KEY) === '1' } catch { return false }
    }

    const zh = {
      panel: '插件预热',
      title: '插件预热舱',
      subtitle: '先下载后安装：下载走独立进程，对话照常；下好再点安装，只占几秒。',
      specLabel: '包名（可带版本）',
      specPlaceholder: '例如 dsh-plugin-prompt-tips@0.2.2',
      registryLabel: '下载源',
      download: '开始下载',
      install: '立即安装',
      cancel: '取消下载',
      delete: '删除',
      clearAll: '清空任务',
      prune: '清理缓存',
      pruning: '清理中…',
      pruneDone: '缓存已清理',
      pruneHint: '清理缓存会一并移除未安装的预热任务，不影响已安装插件。',
      clear: '清空状态',
      downloading: '正在下载（可以继续对话）',
      fetching: '正在获取',
      ready: '已下好，点「立即安装」',
      installing: '正在安装（只需几秒）',
      idle: '待命',
      error: '出错了',
      log: '输出',
      storeDir: '缓存目录',
      tip: '下载完成后进程自动停止，不会自动安装。',
      searchPlaceholder: '搜市场里的插件名或中文关键词，例如 prompt、壁纸',
      search: '搜索市场',
      market: '市场插件',
      searching: '正在搜索…',
      more: '加载更多',
      empty: '没有找到匹配的插件',
      installed: '已安装',
      updateAvailable: '有更新',
      provided: '内置',
      selected: '已选中',
      restartNote: '安装成功，但需重启 DSH 才生效。',
      installedNote: '安装成功并已生效。',
      busy: '已有任务在进行中',
      taskbar: '预热任务栏',
      noTasks: '暂无预热任务，下载完成后会出现在这里',
      phaseDownloading: '下载中',
      phaseReady: '待安装',
      phaseInstalling: '安装中',
      phaseError: '失败',
      deleteHint: '删除仅移除任务，pnpm 缓存留在本地',
      autoInstallLabel: '下载完成后自动安装',
      autoInstallHint: '打开后下好即自动安装（几秒）；关闭则停在「待安装」等你手动点',
      autoInstallOn: '自动安装已开启',
      autoInstallOff: '自动安装已关闭',
    }
    const en = {
      panel: 'Prewarm',
      title: 'Plugin prewarm',
      subtitle: 'Download first, install later. Downloading runs in a separate process so chat stays responsive; installing takes seconds.',
      specLabel: 'Package (optionally pinned)',
      specPlaceholder: 'e.g. dsh-plugin-prompt-tips@0.2.2',
      registryLabel: 'Registry',
      download: 'Download',
      install: 'Install now',
      cancel: 'Cancel download',
      delete: 'Delete',
      clearAll: 'Clear all',
      prune: 'Clean cache',
      pruning: 'Cleaning…',
      pruneDone: 'Cache cleaned',
      pruneHint: 'Cleaning the cache also removes uninstalled prewarm tasks; installed plugins are unaffected.',
      clear: 'Clear status',
      downloading: 'Downloading (chat stays usable)',
      fetching: 'Fetching',
      ready: 'Downloaded — click Install now',
      installing: 'Installing (a few seconds)',
      idle: 'Idle',
      error: 'Failed',
      log: 'Output',
      storeDir: 'Store directory',
      tip: 'The download process stops when finished; nothing is installed until you click Install.',
      searchPlaceholder: 'Search plugins by name or keyword',
      search: 'Search market',
      market: 'Market plugins',
      searching: 'Searching…',
      more: 'Load more',
      empty: 'No matching plugins',
      installed: 'Installed',
      updateAvailable: 'Update',
      provided: 'Built-in',
      selected: 'Selected',
      restartNote: 'Installed. Restart DSH to apply.',
      installedNote: 'Installed and applied.',
      busy: 'A task is already running',
      taskbar: 'Prewarm tasks',
      noTasks: 'No prewarm tasks yet. Downloaded packages appear here',
      phaseDownloading: 'Downloading',
      phaseReady: 'Ready',
      phaseInstalling: 'Installing',
      phaseError: 'Failed',
      deleteHint: 'Deleting removes the task; the pnpm store cache stays on disk',
      autoInstallLabel: 'Install automatically after download',
      autoInstallHint: 'On: install right after downloading (a few seconds). Off: wait for you to click Install.',
      autoInstallOn: 'Auto-install on',
      autoInstallOff: 'Auto-install off',
    }

    const CSS = `
      .prewarm-page { padding: 24px 28px 40px; max-width: 760px; color: var(--dsw-alias-label-primary); }
      .prewarm-page h1 { margin: 0 0 6px; font-size: 20px; font-weight: 600; }
      .prewarm-sub { margin: 0 0 20px; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
      .prewarm-field { margin-bottom: 14px; }
      .prewarm-field label { display: block; font-size: 12px; margin-bottom: 6px; color: var(--dsw-alias-label-secondary); }
      .prewarm-input { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 8px;
        border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary); font-size: 13px; outline: none; }
      .prewarm-input:focus { border-color: var(--dsw-alias-brand-primary); }
      .prewarm-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
      .prewarm-btn { padding: 7px 13px; border-radius: 8px; font-size: 12px; cursor: pointer; white-space: nowrap;
        border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary); }
      .prewarm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .prewarm-btn.primary { background: var(--dsw-alias-button-primary-fill);
        color: var(--dsw-alias-label-primary-foreground); border-color: transparent; }
      .prewarm-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .prewarm-progress { margin: 8px 0 5px; height: 7px; border-radius: 999px; overflow: hidden;
        background: var(--dsw-alias-bg-layer-2); }
      .prewarm-progress-fill { height: 100%; border-radius: 999px;
        background: var(--dsw-alias-brand-primary); transition: width 0.3s ease; }
      .prewarm-progress.indeterminate .prewarm-progress-fill { width: 35% !important;
        animation: prewarm-slide 1.2s ease-in-out infinite; }
      @keyframes prewarm-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }
      .prewarm-progress-label { font-size: 11px; color: var(--dsw-alias-label-secondary);
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .prewarm-log { margin-top: 8px; padding: 8px; border-radius: 6px; max-height: 140px; overflow: auto;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
        white-space: pre-wrap; word-break: break-all; color: var(--dsw-alias-label-secondary); }
      .prewarm-note { margin-top: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.6; }
      .prewarm-search { display: flex; gap: 8px; margin-bottom: 12px; }
      .prewarm-list { display: flex; flex-direction: column; gap: 6px; max-height: 300px; overflow: auto; margin-bottom: 18px; }
      .prewarm-item { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 8px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); text-align: left; }
      .prewarm-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .prewarm-item.active { border-color: var(--dsw-alias-brand-primary); }
      .prewarm-item-icon { width: 28px; height: 28px; border-radius: 6px; object-fit: contain; flex: none; }
      .prewarm-item-body { min-width: 0; flex: 1; }
      .prewarm-item-title { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); }
      .prewarm-item-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-top: 2px;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .prewarm-tag { flex: none; font-size: 10px; padding: 2px 6px; border-radius: 5px;
        border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
      .prewarm-subhead { font-size: 12px; font-weight: 600; margin: 0 0 8px; color: var(--dsw-alias-label-secondary); }
      .prewarm-taskbar { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
      .prewarm-taskbar-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .prewarm-taskbar-head .prewarm-subhead { margin: 0; }
      .prewarm-taskbar-actions { display: flex; gap: 8px; }
      .prewarm-tasks { display: flex; flex-direction: column; gap: 8px; }
      .prewarm-task { padding: 11px 13px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
        background: var(--dsw-alias-bg-layer-1); }
      .prewarm-task.ready { border-color: var(--dsw-alias-state-success-primary); }
      .prewarm-task.error { border-color: var(--dsw-alias-state-error-primary); }
      .prewarm-task-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .prewarm-task-spec { font-size: 13px; font-weight: 500; word-break: break-all; }
      .prewarm-task-status { flex: none; font-size: 11px; padding: 2px 7px; border-radius: 5px;
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
      .prewarm-task.ready .prewarm-task-status { color: var(--dsw-alias-state-success-primary); }
      .prewarm-task.error .prewarm-task-status { color: var(--dsw-alias-state-error-primary); }
      .prewarm-task.downloading .prewarm-task-status,
      .prewarm-task.installing .prewarm-task-status { color: var(--dsw-alias-brand-primary); }
      .prewarm-task-error { margin-top: 6px; font-size: 11px; color: var(--dsw-alias-state-error-primary);
        word-break: break-all; }
      .prewarm-task .prewarm-actions { margin: 10px 0 0; }
      .prewarm-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 10px 12px; margin-bottom: 14px; border-radius: 8px;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
      .prewarm-toggle-text { font-size: 12px; color: var(--dsw-alias-label-primary); }
      .prewarm-toggle-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-top: 3px; line-height: 1.5; }
      .prewarm-switch { position: relative; width: 38px; height: 22px; border-radius: 999px; flex: none;
        border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
        cursor: pointer; padding: 0; transition: background 0.2s ease, border-color 0.2s ease; }
      .prewarm-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); border-color: transparent; }
      .prewarm-switch-dot { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
        border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
        transition: transform 0.2s ease; }
      .prewarm-switch[aria-checked="true"] .prewarm-switch-dot { transform: translateX(16px); }
    `

    async function request(body) {
      const response = await fetch(API, {
        cache: 'no-store',
        method: body ? 'POST' : 'GET',
        ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
      })
      const data = await response.json().catch(() => null)
      return { ok: response.ok, data }
    }

    function PrewarmIcon({ size }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      h('path', { d: 'M12 3v12' }),
      h('path', { d: 'M7 10l5 5 5-5' }),
      h('path', { d: 'M4 20h16' }))
    }

    function phaseText(t, phase) {
      return phase === 'downloading' ? t('phaseDownloading')
        : phase === 'ready' ? t('phaseReady')
        : phase === 'installing' ? t('phaseInstalling')
        : phase === 'error' ? t('phaseError') : t('idle')
    }

    function TaskCard({ task, t, busy, onInstall, onDelete }) {
      const prog = task.progress || {}
      const showProgress = task.phase === 'downloading' || (task.phase === 'ready' && prog.percent > 0)
      return h('div', { key: task.id, className: `prewarm-task ${task.phase}` },
        h('div', { className: 'prewarm-task-head' },
          h('div', { className: 'prewarm-task-spec' }, task.spec),
          h('span', { className: 'prewarm-task-status' }, phaseText(t, task.phase))),
        showProgress ? h('div', { className: `prewarm-progress${prog.indeterminate ? ' indeterminate' : ''}` },
          h('div', { className: 'prewarm-progress-fill', style: { width: `${prog.percent}%` } })) : null,
        showProgress && prog.text
          ? h('div', { className: 'prewarm-progress-label' },
            prog.current ? `${t('fetching')} ${prog.current}` : prog.text)
          : null,
        task.error ? h('div', { className: 'prewarm-task-error' }, task.error) : null,
        task.phase === 'error' && task.output ? h('div', { className: 'prewarm-log' }, task.output) : null,
        h('div', { className: 'prewarm-actions' },
          task.phase === 'ready'
            ? h('button', { className: 'prewarm-btn primary', disabled: busy,
              onClick: () => onInstall(task.id) }, t('install'))
            : null,
          h('button', { className: 'prewarm-btn', disabled: task.phase === 'installing',
            onClick: () => onDelete(task.id) },
          task.phase === 'downloading' ? t('cancel') : t('delete'))))
    }

    function PrewarmPage({ t }) {
      const [spec, setSpec] = useState('')
      const [registry, setRegistry] = useState('https://registry.npmmirror.com')
      const [data, setData] = useState(null)
      const [message, setMessage] = useState('')
      const [query, setQuery] = useState('')
      const [entries, setEntries] = useState([])
      const [total, setTotal] = useState(0)
      const [nextOffset, setNextOffset] = useState(null)
      const [marketState, setMarketState] = useState('idle')
      const [picked, setPicked] = useState('')
      const [autoInstall, setAutoInstall] = useState(readAutoInstall)
      const alive = useRef(true)
      const lastInstallAt = useRef(null)
      useEffect(() => () => { alive.current = false }, [])

      const searchMarket = async (text, offset = 0, append = false) => {
        setMarketState('searching')
        try {
          const res = await request({ action: 'search', text, offset, limit: 20 })
          if (!alive.current) return
          if (res.ok && res.data?.ok) {
            setEntries((prev) => append ? [...prev, ...(res.data.entries || [])] : (res.data.entries || []))
            setTotal(res.data.total || 0)
            setNextOffset(res.data.nextOffset ?? null)
            setMarketState('idle')
          } else {
            setMarketState('error')
            setMessage(res.data?.message || '搜索失败')
          }
        } catch (error) {
          if (alive.current) {
            setMarketState('error')
            setMessage(String(error?.message ?? error))
          }
        }
      }

      useEffect(() => { searchMarket('') }, [])

      const pick = (item) => {
        setPicked(item.name)
        setSpec(item.spec)
        setRegistry(item.registry || 'https://registry.npmmirror.com')
        setMessage('')
      }

      const refresh = useCallback(async () => {
        const res = await request().catch(() => ({ ok: false }))
        if (alive.current && res.ok && res.data) setData(res.data)
      }, [])

      useEffect(() => { refresh() }, [refresh])

      const tasks = data?.tasks || []
      const prune = data?.prune
      const busy = tasks.some((task) => task.phase === 'downloading' || task.phase === 'installing')
        || prune?.phase === 'running'
      useEffect(() => {
        if (!busy) return
        const timer = setInterval(refresh, 500)
        return () => clearInterval(timer)
      }, [busy, refresh])

      useEffect(() => {
        const at = data?.lastInstall?.at
        if (!at || at === lastInstallAt.current) return
        lastInstallAt.current = at
        const info = data.lastInstall
        if (info.error) setMessage(`${t('install')}: ${info.error}`)
        else setMessage(info.restartReason ? t('restartNote') : t('installedNote'))
      }, [data?.lastInstall?.at, t])

      const act = async (action, payload = {}) => {
        setMessage('')
        try {
          const res = await request({ action, spec: spec.trim(), registry: registry.trim(), ...payload })
          if (!alive.current) return
          if (res.data) setData(res.data)
          if (!res.ok || res.data?.ok === false) {
            setMessage(res.data?.message || res.data?.error || `HTTP ${res.status || 'error'}`)
          }
          if (action === 'install' && res.ok && res.data?.installed) {
            setMessage(res.data.installed.restartReason ? t('restartNote') : t('installedNote'))
          }
        } catch (error) {
          if (alive.current) setMessage(String(error?.message ?? error))
        }
      }

      const pruneMessage = prune?.phase === 'done'
        ? `${t('pruneDone')}${prune.output ? ' · ' + prune.output.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' · ') : ''}`
        : prune?.phase === 'error' ? `${t('prune')}: ${prune.error}` : ''

      const toggleAutoInstall = () => {
        const next = !autoInstall
        setAutoInstall(next)
        try { localStorage.setItem(AUTO_INSTALL_KEY, next ? '1' : '0') } catch {}
        setMessage(next ? t('autoInstallOn') : t('autoInstallOff'))
      }

      return h('div', { className: 'prewarm-page' },
        h('h1', null, t('title')),
        h('p', { className: 'prewarm-sub' }, t('subtitle')),
        h('p', { className: 'prewarm-subhead' }, `${t('market')}（${total}）`),
        h('div', { className: 'prewarm-search' },
          h('input', { className: 'prewarm-input', value: query,
            placeholder: t('searchPlaceholder'),
            onChange: (e) => setQuery(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') searchMarket(query) } }),
          h('button', { className: 'prewarm-btn', disabled: marketState === 'searching',
            onClick: () => searchMarket(query) }, marketState === 'searching' ? t('searching') : t('search'))),
        h('div', { className: 'prewarm-list' },
          entries.map((item) => {
            const tag = item.status === 'installed' ? t('installed')
              : item.status === 'update-available' ? t('updateAvailable')
              : item.status === 'provided' ? t('provided') : ''
            return h('div', {
              key: item.name,
              className: `prewarm-item${picked === item.name ? ' active' : ''}`,
              onClick: () => pick(item),
            },
            item.icon ? h('img', { className: 'prewarm-item-icon', src: item.icon, alt: '' }) : null,
            h('div', { className: 'prewarm-item-body' },
              h('div', { className: 'prewarm-item-title' }, item.title),
              h('div', { className: 'prewarm-item-sub' }, `${item.spec}${item.description ? ' · ' + item.description : ''}`)),
            picked === item.name ? h('span', { className: 'prewarm-tag' }, t('selected'))
              : tag ? h('span', { className: 'prewarm-tag' }, tag) : null)
          }),
          entries.length === 0 && marketState === 'idle' ? h('div', { className: 'prewarm-note' }, t('empty')) : null),
        nextOffset !== null ? h('div', { className: 'prewarm-actions' },
          h('button', { className: 'prewarm-btn', disabled: marketState === 'searching',
            onClick: () => searchMarket(query, nextOffset, true) }, t('more'))) : null,
        h('p', { className: 'prewarm-subhead' }, t('specLabel')),
        h('div', { className: 'prewarm-field' },
          h('input', { className: 'prewarm-input', value: spec,
            placeholder: t('specPlaceholder'), onChange: (e) => setSpec(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter' && !busy && spec.trim()) act('download') } })),
        h('div', { className: 'prewarm-field' },
          h('label', null, t('registryLabel')),
          h('input', { className: 'prewarm-input', value: registry,
            onChange: (e) => setRegistry(e.target.value) })),
        h('div', { className: 'prewarm-toggle-row' },
          h('div', null,
            h('div', { className: 'prewarm-toggle-text' }, t('autoInstallLabel')),
            h('div', { className: 'prewarm-toggle-sub' }, t('autoInstallHint'))),
          h('button', {
            type: 'button',
            className: 'prewarm-switch',
            role: 'switch',
            'aria-checked': autoInstall,
            'aria-label': t('autoInstallLabel'),
            title: autoInstall ? t('autoInstallOn') : t('autoInstallOff'),
            onClick: toggleAutoInstall,
          }, h('span', { className: 'prewarm-switch-dot' }))),
        h('div', { className: 'prewarm-actions' },
          h('button', { className: 'prewarm-btn primary', disabled: busy || !spec.trim(),
            onClick: () => act('download', { autoInstall }) }, t('download'))),
        message ? h('div', { className: 'prewarm-note' }, message) : null,
        pruneMessage ? h('div', { className: 'prewarm-note' }, pruneMessage) : null,
        h('div', { className: 'prewarm-taskbar' },
          h('div', { className: 'prewarm-taskbar-head' },
            h('p', { className: 'prewarm-subhead' }, `${t('taskbar')}（${tasks.length}）`),
            h('div', { className: 'prewarm-taskbar-actions' },
              h('button', { className: 'prewarm-btn', disabled: busy,
                onClick: () => act('prune') }, prune?.phase === 'running' ? t('pruning') : t('prune')),
              tasks.length ? h('button', { className: 'prewarm-btn', disabled: busy,
                onClick: () => act('clear') }, t('clearAll')) : null)),
          h('div', { className: 'prewarm-tasks' },
            tasks.map((task) => h(TaskCard, {
              task, t, busy,
              onInstall: (id) => act('install', { id }),
              onDelete: (id) => act('delete', { id }),
            })),
            tasks.length === 0 ? h('div', { className: 'prewarm-note' }, t('noTasks')) : null)),
        h('p', { className: 'prewarm-note' }, `${t('tip')} ${t('deleteHint')} ${t('pruneHint')}`),
        data?.storeDir ? h('p', { className: 'prewarm-note' }, `${t('storeDir')}: ${data.storeDir}`) : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), '@local/dsh-prewarm-panel: dictionaries')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = '@local/dsh-prewarm-panel'
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, '@local/dsh-prewarm-panel: styles')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL, locale: NS,
        }, PrewarmPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL, order: 35, locale: NS,
          label: () => t('panel'),
        }, PrewarmIcon))
      },
    }
  },
})
