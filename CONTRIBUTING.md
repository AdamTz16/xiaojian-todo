# 参与贡献

感谢你愿意帮助小笺待办变得更好。无论是修正一个错别字、补充文档、报告问题，还是改进交互或代码，都是有价值的贡献。

## 开始之前

1. 阅读 [README.md](README.md) 了解项目目标与边界；
2. 遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；
3. 搜索已有 Issue，避免重复报告；
4. 较大的功能或数据格式调整，请先开 Issue 说明使用场景与预期行为，达成一致后再动手。

## 报告问题

- 使用仓库的 Bug Report 模板，说明浏览器及版本、操作系统、复现步骤、预期结果与实际结果。
- 涉及界面问题时，如果方便，请附上截图。
- 请勿在公开 Issue 中粘贴真实待办内容、密码、令牌或其他隐私信息；示例请使用虚构文本。
- 安全问题不要公开提交，请按 [SECURITY.md](SECURITY.md) 处理。

## 分支与提交

建议从最新的默认分支创建短生命周期分支：

| 类型 | 分支示例 |
| --- | --- |
| 新功能 | `feat/import-export` |
| 缺陷修复 | `fix/mobile-filter-overflow` |
| 文档 | `docs/update-browser-support` |
| 维护 | `chore/update-ci` |

提交信息使用祈使句，清楚说明改了什么、为什么改。推荐 Conventional Commits：

```text
feat: add keyboard shortcut for clearing completed tasks
fix: keep focus on the active filter when an item leaves the view
docs: explain localStorage schema and fallback behavior
```

一次提交只做一件事。不要把无关的重构、格式化与功能改动混在同一个提交里。

## 开发约定

- 保持 **零运行时依赖、零构建步骤**；不要为简单交互引入框架或远程资源。
- 用户输入必须通过 `textContent` 或 `.value` 写入 DOM，禁止将其拼进 `innerHTML`。
- 新增交互时同时考虑鼠标、触摸与键盘，并保留可见焦点。
- 动态状态应同步到合适的 ARIA 属性；筛选结果变化不要丢失键盘焦点。
- 新界面状态需要同时补充空状态、禁用状态和错误状态。
- 改动数据格式时，必须保持向后兼容或提供清晰的迁移方案，并更新 [docs/architecture.md](docs/architecture.md)。
- 色彩对比、间距、字号使用 `assets/style.css` 中已有的设计变量优先。
- 修改后运行下表全部适用的检查。

## 本地检查

```bash
npm test                 # 内容、链接、安全与一致性检查
npm run test:browser     # 交互与持久化回归（需要 Edge 或 Chrome）
```

无需执行 `npm install`：项目没有第三方依赖，测试只使用 Node.js 内置模块。浏览器检查会自动寻找本机浏览器，也可以通过环境变量指定：

```powershell
$env:BROWSER_BIN = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
npm run test:browser
```

如果 Windows PowerShell 因执行策略阻止 `npm.ps1`，请将命令中的 `npm` 换成 `npm.cmd`。

提交前请确认：

- [ ] 变更范围聚焦，与关联 Issue 对应；
- [ ] 测试通过，新增行为有对应检查或说明；
- [ ] 文档、版本号与截图随界面或行为变化同步更新；
- [ ] 没有提交个人配置、真实待办数据或构建产物；
- [ ] Commit 信息与 Pull Request 描述能让评审者理解动机与验证方式。

## Pull Request

1. 从最新默认分支创建分支；
2. 完成改动并本地验证；
3. 按模板提交 Pull Request：说明背景、改动内容、验证方式和相关 Issue；
4. 至少一位维护者评审通过后合并；评审意见应逐条回应或说明取舍。

提交 Pull Request 即表示你同意你的贡献以项目的 MIT License 发布，并确认你有权提交该内容。

## 文档贡献

文档与代码同样重要。修改 README 或 `docs/` 时，请保持语气清晰、克制、可验证：

- 用具体操作与结果代替宣传性表述；
- 不夸大浏览器兼容性或安全保证；
- 链接优先指向官方文档；
- 命令、路径和界面文字要与当前版本一致。

## 获取帮助

可以在仓库 Issues 中提问，或查看已有讨论。描述问题时请提供环境信息、期望结果以及你已经尝试过的方法。维护者会尽力在可用的时间内回复，但这是一个由贡献者利用业余时间维护的项目，请给予理解和耐心。
