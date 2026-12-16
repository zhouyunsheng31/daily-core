# Daily Core · 0.3.0

基于 [Cordis 4](https://github.com/cordiverse/cordis) 的应用骨架：空配置可以启动，一切功能由插件提供。

Cordis 内核、官方配套插件与 CLI 全部以**源码内嵌**方式放在 `vendor/`，仓库自己拥有框架层，不依赖 npm 上的同名包。旧版手写微内核已移除，历史见 git 记录。

## 结构

```
cordis.yml            应用配置树：每个插件一行
src/main.js           入口：文件服务 → 加载配置树 → settle
plugins/hello.js      示例插件：服务 / 事件 / 可逆副作用
cordis.test.yml       测试用配置树
test/smoke.test.js    冒烟测试
vendor/               内嵌的 Cordis 与全部上游运行时包（源码 + 构建产物）
  cordis/             4.0.0-rc.15  核心
  spec/               1.0.0-rc.0   配置树声明（Spec）
  group/              2.0.0-rc.0   分组
  include/            2.0.0-rc.2   从配置文件装载插件
  fs/                 2.0.0-rc.2   文件系统服务
  fs-node/            1.0.0-rc.0   Node 文件系统
  fs-memory/          1.0.0-rc.0   内存文件系统（测试用）
  hmr/                2.0.0-rc.2   热重载
  http/               2.0.0-rc.1   HTTP / WebSocket 客户端
  http-socks/         2.0.0-rc.1   SOCKS 代理
  logger/             1.0.0-rc.0   日志服务
  logger-console/     2.0.0-rc.0   控制台日志输出
  env/                2.0.0-rc.1   .env 环境变量
  timer/              2.0.0-rc.1   定时器
  package-manager/    1.0.0-rc.1   包管理服务
  server/             2.0.0-rc.1   HTTP / WebSocket 服务
  server-acl/         2.0.0-rc.1   Host 访问控制
  server-echo/        2.0.0-rc.1   POST / WebSocket 回显
  server-proxy/       2.0.0-rc.2   反向代理
  server-static/      2.0.0-rc.1   静态文件托管
  cli/                5.0.0-rc.1   命令行服务
  cli-cordis/         2.0.0-rc.2   cordis run 命令
```

## 快速开始

Node.js 22.19+（或 24+），在仓库根目录：

```sh
npm install
npm start
npm test
```

`npm start` 会启动 HTTP 服务（默认端口 3140），并装载示例插件。`npm test` 验证：配置树装载 → 服务可用 → 卸载后清空。

## 加一个插件

1. 在 `plugins/` 下写一个模块：

```js
export const name = 'my.plugin'
export const inject = ['std:timer']

export function apply(ctx, config) {
  ctx.provide('myService', { hello: () => 'hi' })
  ctx.on('some/event', (payload) => { /* ... */ })
  ctx.interval(() => { /* ... */ }, 1000)
}
```

2. 在 `cordis.yml` 里加一行：

```yaml
- id: my-plugin
  name: './plugins/my-plugin.js'
```

依赖、事件、定时器全部随 fiber 卸载自动回收，不需要手写清理逻辑。

## 常用插件配置（cordis.yml）

- 默认启用：`logger` / `logger-console`（框架日志）、`env`（.env 环境变量）、`timer`、`http`、`http-socks`、`server`（3140）、`server-acl`、`package-manager`、示例 `hello`。
- 按需启用（默认 `disabled: true` 并附示例配置）：`server-static`（`root: ./public`）、`server-proxy`（`target`）、`server-echo`、`cli` + `cli-cordis`（`run` 命令）、`fs-memory`（替代 `fs-node`）、`hmr`（热重载）。
- 配置项说明见各包 `vendor/<name>/src/index.ts` 的 JSDoc 与 schemastery schema。

## 插件与服务的可用接口

- `ctx.provide(name, value)` 提供服务；其他插件 `inject: ['name']` 或 `ctx.get('name')`
- `ctx.on / ctx.emit / ctx.waterfall / ctx.parallel / ctx.serial / ctx.bail` 类型化事件
- `ctx.effect(fn)`、`ctx.interval()`、`ctx.timeout()` 可逆副作用
- 配置错误会定位到 `文件:行:列`

## 热重载

`cordis.yml` 里的 `hmr` 默认 `disabled: true`。开发时改为 `false`，修改 `plugins/` 下的代码会局部重载，其余插件不受影响。

## 关于 vendor

`vendor/` 中的包来自 [cordiverse/cordis](https://github.com/cordiverse/cordis) 同一 commit（cordis 4.0.0-rc.15），覆盖全部可发布的运行时包、配套插件与 CLI，保留 `src/` 与构建后的 `lib/`，并移除了各包的 `devDependencies`、`scripts` 与 CLI `bin` 字段（本仓库不需要）。

未内嵌的两个上游包：`create-cordis`（独立脚手架 CLI，不是运行时插件）与 `@cordisjs/fs-conformance`（上游私有测试夹具）。

要改框架代码，改 `vendor/*/src` 后用上游工具链（yarn + yakumo）重新构建，产物写入对应 `lib/`。

## 边界

- Cordis 4 处于 rc 期，升级前请读上游 changelog
- 仅支持单进程；插件拥有宿主 Node 权限，只运行可信代码
- 尚无远程安装、权限隔离与多用户支持
