# Daily Core · 0.2.0

基于 [Cordis 4](https://github.com/cordiverse/cordis) 的应用骨架：空配置可以启动，一切功能由插件提供。

Cordis 内核与配套插件以**源码内嵌**方式放在 `vendor/`，仓库自己拥有框架层，不依赖 npm 上的同名包。旧版手写微内核已移除，历史见 git 记录。

## 结构

```
cordis.yml            应用配置树：每个插件一行
src/main.js           入口：文件服务 → 加载配置树 → settle
plugins/hello.js      示例插件：服务 / 事件 / 可逆副作用
cordis.test.yml       测试用配置树
test/smoke.test.js    冒烟测试
vendor/               内嵌的 Cordis 与配套插件（源码 + 构建产物）
  cordis/             4.0.0-rc.15
  spec/               1.0.0-rc.0
  group/              2.0.0-rc.0
  include/            2.0.0-rc.2
  fs/                 2.0.0-rc.2
  fs-node/            1.0.0-rc.0
  hmr/                2.0.0-rc.2
  server/             2.0.0-rc.1
  http/               2.0.0-rc.1
  timer/              2.0.0-rc.1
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

## 插件与服务的可用接口

- `ctx.provide(name, value)` 提供服务；其他插件 `inject: ['name']` 或 `ctx.get('name')`
- `ctx.on / ctx.emit / ctx.waterfall / ctx.parallel / ctx.serial / ctx.bail` 类型化事件
- `ctx.effect(fn)`、`ctx.interval()`、`ctx.timeout()` 可逆副作用
- 配置错误会定位到 `文件:行:列`

## 热重载

`cordis.yml` 里的 `hmr` 默认 `disabled: true`。开发时改为 `false`，修改 `plugins/` 下的代码会局部重载，其余插件不受影响。

## 关于 vendor

`vendor/` 中的包来自 [cordiverse/cordis](https://github.com/cordiverse/cordis) 同一 commit（rc.15），保留 `src/` 与构建后的 `lib/`，并移除了各包的 `devDependencies`、`scripts` 与 CLI `bin` 字段（本仓库不需要）。要改框架代码，改 `vendor/*/src` 后用上游工具链（yarn + yakumo）重新构建，产物写入对应 `lib/`。

## 边界

- Cordis 4 处于 rc 期，升级前请读上游 changelog
- 仅支持单进程；插件拥有宿主 Node 权限，只运行可信代码
- 尚无远程安装、权限隔离与多用户支持
