<div align="center">
  <img src="assets/favicon.svg" width="76" height="76" alt="小笺待办图标">
  <h1>小笺待办</h1>
  <p><strong>把今天写成一张清单。</strong></p>
  <p>一款安静、轻巧、离线可用的本地待办工具。</p>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f5a4a" alt="MIT License"></a>
    <img src="https://img.shields.io/badge/runtime%20dependencies-0-de7b5d" alt="零运行时依赖">
    <img src="https://img.shields.io/badge/network%20requests-0-699785" alt="不发起网络请求">
  </p>
</div>

![小笺待办桌面端界面](docs/preview.png)

小笺待办只做几件必要的事：写下任务、随时修改、完成后勾选、按状态筛选、移除不再需要的事项。没有账号体系，没有通知打扰，也不会上传任何内容。

## 功能

- **即开即用**：纯 HTML、CSS 和 JavaScript，无运行时依赖、无构建步骤、无 CDN。
- **本地持久化**：任务自动保存在当前浏览器的 `localStorage`，刷新或重新打开后仍在。
- **清晰的进度反馈**：实时显示完成比例、剩余数量与分类计数，全部完成时给出明确反馈。
- **轻量任务管理**：添加、原地编辑、完成 / 恢复、删除、筛选（全部 / 进行中 / 已完成）与清理已完成事项。
- **为细节而设计**：空白与长度校验、编辑草稿保护、筛选后的空状态、纯文本渲染、键盘焦点管理、读屏状态播报与 `prefers-reduced-motion` 支持。
- **完整的响应式体验**：从 320 px 的小屏到宽屏桌面均保持可读、可操作。
- **离线优先**：页面本身不依赖远程资源；加载完成后断网不影响使用。

## 快速开始

项目没有第三方依赖，也不需要安装或构建。

### 方式一：直接打开

下载或克隆仓库后，双击 `index.html`，用现代浏览器打开即可。

### 方式二：使用本地静态服务器

```bash
# 在仓库根目录执行
python -m http.server 8080
```

然后访问 <http://localhost:8080>。

### 部署

仓库根目录就是完整的静态站点。将根目录发布到任意静态托管服务即可，不需要额外构建命令。站内资源均使用相对路径，可部署在域名根路径或子路径下。

## 使用方法

| 想做的事 | 操作 |
| --- | --- |
| 添加任务 | 在输入框写下内容（最多 80 个字符），按 `Enter` 或点击“添加” |
| 编辑任务 | 点击任务右侧的编辑图标，在原位置修改；按 `Enter` 或点击“保存”生效，按 `Esc` 或点击“取消”放弃草稿 |
| 完成任务 | 点击任务左侧的复选框；再次点击可恢复为进行中 |
| 删除一项 | 点击任务右侧的删除图标 |
| 查看指定状态 | 点击“全部”“进行中”或“已完成”筛选 |
| 清理已完成 | 点击“清理已完成”，仅移除已勾选的事项 |
| 开始记录 | 点击首屏的“写下今天的事”，页面会定位并聚焦输入框 |

数据默认只保存在当前浏览器。换设备、换浏览器、使用无痕窗口或清除站点数据后，清单不会自动迁移或恢复。

## 数据与隐私

任务保存在浏览器 `localStorage` 的 `xiaojian.todo.v1` 键下，数据结构如下：

```json
{
  "version": 1,
  "todos": [
    {
      "id": "2a44f5c7-3c76-4d5e-9a5e-3a2e3d4e5f6a",
      "text": "整理本周项目周报",
      "done": false,
      "createdAt": 1797840000000
    }
  ]
}
```

- 任务文本只通过 `textContent` 写入页面，不解析为 HTML。
- 应用不包含分析脚本、远程字体、远程图片或第三方运行时依赖，也不会发起网络请求发送清单内容。
- 读取旧数据时会检查字段类型、限制任务数量并过滤空文本；无法解析的数据按空清单处理。
- 当浏览器禁止写入本地存储或配额耗尽时，应用会进入仅当前会话可用的降级模式，并在界面上明确提示，不会把未保存误报为已保存。

## 浏览器支持

建议使用较新的 Chrome、Edge、Firefox 或 Safari。当前发布版本已在 Windows 上的 Microsoft Edge（Chromium 内核）完成自动化验证，覆盖 1440、1024、768、390 与 320 px 视口；验证内容包括功能、持久化、键盘焦点、无横向溢出以及零外部请求。其他浏览器与设备上的反馈欢迎通过 Issue 提交。

## 项目结构

```text
.
├── assets/
│   ├── app.js            # 交互、状态、校验与本地持久化
│   ├── favicon.svg       # 品牌图标与 favicon
│   └── style.css         # 视觉系统与响应式样式
├── docs/
│   ├── architecture.md   # 架构与数据流说明
│   ├── preview.png       # 桌面端预览
│   ├── preview-mobile.png
│   ├── team-playbook.md  # 三人协作与发布约定
│   └── test-checklist.md # 自动化与人工验收清单
├── tests/
│   ├── content.test.mjs  # Node 内置测试：内容、安全与一致性
│   └── browser-smoke.mjs # 无头 Edge / Chrome 交互检查
├── .github/              # Issue / PR 模板与 CI
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── index.html
├── LICENSE
├── package.json
└── SECURITY.md
```

## 开发与验证

需要 Node.js 22 或更新版本用于运行测试；应用本身不需要 Node.js。

```bash
# 内容、链接、可访问性标记与一致性检查（零依赖）
npm test

# 可选：在真实浏览器中运行完整交互检查
# 自动查找本机 Edge / Chrome，也可通过 BROWSER_BIN 指定路径
npm run test:browser
```

浏览器检查使用本机已安装的 Chromium 内核浏览器，启动临时无头配置，不读取个人浏览资料。更多人工检查项见 [docs/test-checklist.md](docs/test-checklist.md)。

> Windows PowerShell 如果提示“禁止运行脚本”（`npm.ps1`），这是系统的执行策略限制。改用 `npm.cmd test` 与 `npm.cmd run test:browser` 即可，无需修改系统策略。

## 参与贡献

欢迎报告问题、改进文档、提出想法或提交代码。开始前请阅读：

- [CONTRIBUTING.md](CONTRIBUTING.md)：分支、提交、测试与 Pull Request 约定；
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)：社区行为准则；
- [SECURITY.md](SECURITY.md)：安全问题报告方式；
- [docs/architecture.md](docs/architecture.md)：实现边界与设计取舍；
- [docs/team-playbook.md](docs/team-playbook.md)：维护者分工、评审与发布流程。

参与贡献即表示你同意遵守上述约定。较小的改动可以直接提交 Pull Request；涉及交互、数据格式或较大范围的改动，建议先开 Issue 对齐目标。

## 版本记录

当前版本为 **v1.1.0**。版本变化见 [CHANGELOG.md](CHANGELOG.md)，项目遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## 许可证

本项目以 [MIT License](LICENSE) 开源。你可以使用、复制、修改、合并、发布、分发、再许可和销售本软件，但需保留版权声明与许可声明。

---

<p align="center">少一点功能，多一点专注。</p>
