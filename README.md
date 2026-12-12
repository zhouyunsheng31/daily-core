# Daily Core · 0.1.0

以 Cordis 为基础的开源微内核。空系统可以独立启动。应用由插件接入，已有项目无需实现插件接口。

[整体设计、两种发行方式与委托市场](docs/architecture.md)

## 快速运行

Node.js 22.19+，在项目根目录执行。测试环境为 Node.js 24。

```sh
npm ci
npm test
npm start
npm run demo
node src/cli.js examples/local.json serve hello
```

最后一条命令输出本机临时网址。在浏览器打开后点击按钮，按 Ctrl+C 停服。可以把 examples/local.json 的 file 改为自己的可信单文件网页，文件路径相对于工作目录。插件模块路径相对于清单文件。npm run demo 只解析已有 Web 应用入口，不会部署服务。

## 开发插件

默认导出一个对象。插件 id 和服务名使用小写字母开头，允许数字、点、连字符与下划线。start 可以异步返回，使用 onStop 登记清理函数。

```js
export default {
  id: 'my.assistant',
  requires: ['apps'],
  provides: ['assistant'],
  start({ services }) {
    return { assistant: { listApps: () => services.apps.list() } }
  }
}
```

在项目根目录保存为 assistant.js，并在清单的 plugins 数组加入相应路径。也可直接嵌入：

```js
import { boot } from './src/index.js'
import assistant from './assistant.js'
const core = await boot('examples/daily.json')
try {
  await core.install([assistant])
  console.log(core.service('assistant').listApps())
  await core.uninstall('my.assistant')
} finally {
  await core.close()
}
```

- createKernel() 只创建 Cordis 上下文和生命周期管理器。boot() 额外加载 storage、runtime 和 apps 三个独立服务。安装前检查依赖、循环和重名，卸载时保护仍被依赖的服务。
- 安装失败按逆序销毁本批次组件。回滚只覆盖已登记的生命周期资源，无法撤销任意外部写入。请等待安装完成再使用服务。插件由清单重新加载，应用登记保存在 DAILY_HOME 指定目录，默认 .daily。仅供单进程使用。
- examples/web.js 接入已有链接，examples/static.js 按需托管本地单文件 HTML。新增应用类型只需注册 runtime 驱动。样例不做热更新。
- 本版仅运行本地可信模块、清单和资源。插件拥有宿主 Node 权限。尚无不可信代码隔离、远程安装、酒馆后端部署、跨用户权限、官方桌面或交易功能。不要将示例暴露为公共服务。

## 许可证

MIT。使用 npm 发布的 Cordis 4.0.0-rc.15，依赖版本记录在 package-lock.json。
