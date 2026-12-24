# 插件预热舱（DSH Prewarm Panel）

> 先下载、后安装：把插件预下载进 pnpm 缓存，下载全程不占对话；安装只花几秒。

DSH 装插件走的是 `pnpm add`，它会一直握着 profile `package.json` 的写锁，下载多久就锁多久。锁没释放时发送的消息只会进队列，界面上看起来就是「对话框发不出去」。

这个插件把慢的那一半挪出宿主：下载在独立进程里跑，只写 pnpm 内容寻址缓存；等包全部下好，再由 DSH 原来的安装流程做本地链接，写锁只被占 1–3 秒。

![插件预热舱实机界面](docs/images/00-real-ui.png)

*实机界面：市场搜索、下载表单、自动安装开关与预热任务栏。*

![侧栏入口与市场搜索](docs/images/01-sidebar-market.png)

## 功能

- **市场搜索**：直接读取本地 DSH 市场目录（一万多个插件），搜中文关键词或包名；点一下列表项，包名、版本、下载源自动填好，不用去找链接。
- **独立进程预下载**：`pnpm store add <包>` 跑在系统临时目录的独立进程里，不继承 profile 工作目录，不碰 `package.json` / `pnpm-lock.yaml`，不拿写锁。下载期间对话照常。
- **实时下载进度**：显示百分比与当前获取的包，支持取消下载。
- **下载完成后自动安装**：面板上的滑动开关（默认关闭）。开启后下好即自动触发安装；关闭则停在「待安装」，等你手动点。
- **预热任务栏**：一次可以攒多个任务，逐个「立即安装」或「删除」，失败任务可重试。
- **清理缓存**：调用 `pnpm store prune` 真正释放 pnpm store 里未被引用的磁盘空间。

## 安装

方式一：在 DSH 的插件市场搜索「插件预热」或 `dsh-prewarm-panel`，点安装。

方式二：把本仓库放到本地目录后，在 profile 的 `package.json` 里加入依赖与 bundle：

```json
{
  "dependencies": {
    "dsh-prewarm-panel": "link:D:/path/to/dsh-prewarm-panel"
  },
  "bundles": [
    { "id": "prewarm-panel", "name": "dsh-prewarm-panel" }
  ]
}
```

插件自带 `cordis.patch.yml`，启用后会在左侧栏出现「插件预热」入口。

## 怎么用

![下载进度与自动安装开关](docs/images/02-download-progress.png)

1. 在左侧栏点「插件预热」。
2. 在「市场插件」搜索框里输入关键词（如 `prompt`、`壁纸`），点结果把包名和版本带进表单；也可以直接手填，例如 `dsh-plugin-prompt-tips@0.2.2`。
3. 选下载源。访问 `registry.npmjs.org` 常被重置时，默认使用 `https://registry.npmmirror.com`，可按需改成任意 npm registry。
4. 按需打开「下载完成后自动安装」滑动开关，然后点「开始下载」。
5. 看着进度条走完；下载期间可以照常聊天。
   - 开关开启：下好后自动安装，页面会提示安装结果；需要重启才生效的插件会提示重启。
   - 开关关闭：状态变成「待安装」，回到预热任务栏点「立即安装」。

一次只跑一个下载任务；再点「开始下载」会提示已有任务在跑。

## 预热任务栏与缓存清理

![预热任务栏与清理缓存](docs/images/03-taskbar-clean.png)

下好未完成安装的任务会留在任务栏里：

- **立即安装**：走 DSH 原生的 `plugin_manager.installBundle`，因为包已在本地缓存，通常 1–3 秒完成。
- **删除**：只移除这条任务记录，不动已下载的包。
- **取消下载**：杀掉正在跑的下载进程并移除任务。
- **清理缓存**：执行 `pnpm store prune --store-dir <storeDir>`，清理未被引用的缓存文件，同时移除已结束的任务记录。
- **清空任务**：清掉任务列表，不删缓存。

## 工作原理

```text
点「开始下载」
  └─ 宿主启动独立子进程：pnpm store add <spec> --store-dir <storeDir> --registry <源>
       ├─ 只写 pnpm 内容寻址缓存，不碰 profile 的 package.json / pnpm-lock.yaml
       ├─ 进度行经 NDJSON 解析后实时推给页面
       └─ 下载完成，子进程退出（打开自动安装则紧接着调用安装）

点「立即安装」/ 自动安装触发
  └─ DSH 原生 plugin_manager.installBundle
       └─ pnpm 从本地缓存链接，1–3 秒释放写锁
```

缓存目录从 profile 的 `pnpm-workspace.yaml` 读取 `storeDir`，读不到时回落到 `$DSH_HOME/.pnpm-store`（本机为 `D:\dsh\.pnpm-store`）。

这个页面只是把「先下载、后安装」做成按钮，不改变 DSH 本身的安装流程；安装失败时仍然是 DSH 原来那套报错。

## 常见问题

| 问题 | 说明 |
| --- | --- |
| 下载很慢或连接被重置 | 换下载源，默认已用 npmmirror 镜像；也可填公司内网 registry |
| 下载完了还要多久安装 | 包已在缓存里，只做本地链接，一般 1–3 秒；慢插件视依赖而定 |
| 自动安装开关在哪保存 | 存在浏览器 localStorage 的 `prewarmPanel.autoInstall`，刷新页面保持 |
| 删任务和清缓存区别 | 删除只移任务记录；清理缓存才真正释放 pnpm store 磁盘空间 |
| 装完提示需要重启 | 部分 DSH 插件需重启宿主才加载，按页面提示重启即可 |

## 项目结构

```text
.
├── index.js             # 宿主侧：pnpm prewarm / install / prune / 市场目录读取
├── client.js            # Web 侧：侧栏入口、面板、市场搜索、进度与任务栏 UI
├── cordis.patch.yml     # DSH bundle patch，注册左侧栏入口
├── icon.svg             # 插件图标
├── locale/
│   ├── zh.json
│   └── en.json
└── docs/
    ├── DETAIL.md        # 简短说明
    └── images/          # 本文所用配图
```
