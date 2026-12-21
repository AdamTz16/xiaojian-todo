// 小笺待办 · 内容、安全约定与一致性检查（仅使用 Node.js 内置模块）
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFileSync(join(root, name), "utf8");
const html = read("index.html");
const css = read("assets/style.css");
const js = read("assets/app.js");
const readme = read("README.md");
const pkg = JSON.parse(read("package.json"));

const projectFiles = [
  "index.html",
  "assets/app.js",
  "assets/style.css",
  "assets/favicon.svg",
  "README.md",
  "LICENSE",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "CHANGELOG.md",
  "SECURITY.md",
  "docs/architecture.md",
  "docs/team-playbook.md",
  "docs/test-checklist.md",
  "docs/preview.png",
  "docs/preview-mobile.png",
  "tests/content.test.mjs",
  "tests/browser-smoke.mjs",
  "package.json",
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  ".github/ISSUE_TEMPLATE/bug_report.yml",
  ".github/ISSUE_TEMPLATE/feature_request.yml",
  ".github/ISSUE_TEMPLATE/config.yml",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".github/workflows/ci.yml",
];

test("项目文件完整", () => {
  for (const file of projectFiles) {
    assert.ok(existsSync(join(root, file)), `缺少文件：${file}`);
  }
});

test("包元数据表达清晰且无第三方依赖", () => {
  assert.equal(pkg.name, "xiaojian-todo");
  assert.equal(pkg.version, "1.1.0");
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
  assert.equal(pkg.license, "MIT");
  assert.match(pkg.description, /小笺待办/);
  assert.match(pkg.engines.node, />=22/);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.scripts.test, "node --test tests/content.test.mjs");
  assert.equal(pkg.scripts["test:browser"], "node tests/browser-smoke.mjs");
});

test("页面声明语言、编码、视口与描述", () => {
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  assert.match(html, /<meta name="theme-color" content="#[0-9a-f]{6}">/i);
  assert.match(html, /<title>小笺待办[^<]*<\/title>/);
});

test("版本号在包、页面与更新记录中一致", () => {
  assert.match(html, /class="version-chip">v1\.1\.0</);
  assert.match(html, /<footer class="site-footer">[\s\S]*?<span>v1\.1\.0<\/span>/);
  assert.match(read("CHANGELOG.md"), /^## \[1\.1\.0\] - 2026-12-21$/m);
  assert.match(read("CHANGELOG.md"), /^## \[1\.0\.0\] - 2026-12-21$/m);
  assert.match(read("CHANGELOG.md"), /^# 版本记录/m);
  assert.match(read("LICENSE"), /^MIT License/);
  assert.match(read("LICENSE"), /Copyright \(c\) 2026 Xiaojian Todo contributors/);
});

test("页面 ID 唯一且核心节点齐全", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length >= 20);
  assert.equal(new Set(ids).size, ids.length, "HTML 中存在重复 ID");
  for (const id of [
    "top",
    "main-content",
    "today",
    "about",
    "hero-title",
    "list-title",
    "principles-title",
    "today-weekday",
    "today-date",
    "progress-label",
    "progress-caption",
    "progress-fill",
    "todo-form",
    "todo-input",
    "input-error",
    "clear-completed",
    "todo-list",
    "empty-state",
    "empty-title",
    "empty-copy",
    "items-summary",
    "storage-note",
    "storage-note-text",
    "live-status",
  ]) {
    assert.ok(ids.includes(id), `缺少页面 ID：#${id}`);
  }
  for (const id of [
    "today-weekday", "today-date", "progress-label", "progress-fill", "progress-caption",
    "todo-form", "todo-input", "input-error", "clear-completed", "todo-list", "empty-state",
    "empty-title", "empty-copy", "items-summary", "storage-note", "storage-note-text", "live-status",
  ]) {
    assert.ok(js.includes(`#${id}`), `脚本未引用运行时节点 #${id}`);
  }
});

test("页面只加载本地样式与单个延迟脚本", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /\bdefer\b/);
  assert.match(scripts[0][1], /\bsrc="assets\/app\.js"/);
  assert.equal(scripts[0][2].trim(), "", "不应包含内联脚本");
  assert.doesNotMatch(html, /\son[a-z]+\s*=\s*["']/i, "不应包含内联事件处理器");
  assert.doesNotMatch(html, /\bstyle\s*=\s*["']/i, "不应包含内联样式");
  assert.doesNotMatch(html, /(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
  assert.doesNotMatch(html, /javascript:/i);

  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const target = match[1];
    if (target.startsWith("#")) continue;
    const relativePath = decodeURIComponent(target.split(/[?#]/)[0]);
    assert.ok(existsSync(resolve(root, relativePath)), `页面引用的文件不存在：${target}`);
  }
  assert.match(html, /<link rel="icon" href="assets\/favicon\.svg" type="image\/svg\+xml">/);
  assert.match(html, /<link rel="stylesheet" href="assets\/style\.css">/);
  const svg = read("assets/favicon.svg");
  assert.match(svg, /<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /viewBox="0 0 \d+ \d+"/);
});

test("ARIA 引用、表单标签和进度语义有效", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const match of html.matchAll(/\bfor="([^"]+)"/g)) {
    assert.ok(ids.has(match[1]), `label for 指向不存在的 ID：${match[1]}`);
  }
  for (const match of html.matchAll(/\baria-(?:labelledby|describedby|controls)="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert.ok(ids.has(id), `ARIA 引用指向不存在的 ID：${id}`);
    }
  }
  const inputTag = html.match(/<input\b[\s\S]*?>/)?.[0] || "";
  assert.match(inputTag, /\bid="todo-input"/);
  assert.match(inputTag, /\bmaxlength="80"/);
  assert.match(html, /<label class="sr-only" for="todo-input">添加新任务<\/label>/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="清单为空"/);
  assert.match(html, /id="live-status" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(html, /id="input-error" role="alert" hidden/);
  assert.match(html, /class="skip-link" href="#main-content"/);
  for (const filter of ["all", "active", "done"]) {
    assert.match(html, new RegExp(`data-filter="${filter}"[^>]*aria-pressed=`));
  }
  assert.match(html, /id="empty-state" hidden/);
});

test("初始 HTML 不展示虚假的待办占位数据", () => {
  assert.match(html, /id="progress-label">0 \/ 0</);
  assert.match(html, /id="items-summary">共 0 项</);
  assert.match(html, /id="progress-caption">清单还是空的，先写下一件小事。</);
  assert.match(html, /<ul class="todo-list" id="todo-list" aria-label="任务列表"><\/ul>/);
  assert.equal((html.match(/class="filter-count">0</g) || []).length, 3);
});

test("样式表结构完整并具备关键可访问性与响应式规则", () => {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const opens = (withoutComments.match(/\{/g) || []).length;
  const closes = (withoutComments.match(/\}/g) || []).length;
  assert.ok(opens > 100, "样式规则数量异常");
  assert.equal(opens, closes, "CSS 花括号不平衡");
  assert.doesNotMatch(css, /@import\b/i);
  assert.doesNotMatch(css, /url\(\s*['"]?(?:https?:)?\/\//i);
  assert.doesNotMatch(css, /expression\s*\(/i);
  for (const token of [
    ":root",
    ":focus-visible",
    ".skip-link",
    ".sr-only",
    ".task-item",
    ".task-item.is-new",
    ".task-item.is-editing",
    ".task-edit-input",
    ".task-edit-form",
    ".task-edit-error",
    ".task-edit-save",
    ".task-edit-cancel",
    ".is-done",
    ".input-error",
    ".storage-note.is-warning",
    "overflow-x: clip",
    "@media (max-width: 1180px)",
    "@media (max-width: 920px)",
    "@media (max-width: 640px)",
    "@media (max-width: 380px)",
    "@media (prefers-reduced-motion: reduce)",
  ]) {
    assert.ok(css.includes(token), `缺少关键样式约定：${token}`);
  }
  assert.match(css, /\.margin-note\s*\{[\s\S]*?left:\s*-140px;[\s\S]*?\}/);
});

test("脚本语法有效并保持零依赖、纯文本渲染和本地存储约定", () => {
  const checked = spawnSync(process.execPath, ["--check", join(root, "assets/app.js")], {
    encoding: "utf8",
  });
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(js, /^\/\* 小笺待办/m);
  assert.match(js, /"use strict";/);
  assert.match(js, /const STORAGE_KEY = "xiaojian\.todo\.v1";/);
  assert.match(js, /const STORAGE_VERSION = 1;/);
  assert.match(js, /const MAX_LENGTH = 80;/);
  assert.match(js, /VALID_FILTERS = new Set\(\["all", "active", "done"\]\)/);
  assert.match(js, /let editingId = null;/);
  assert.match(js, /let enteringTodoId = null;/);
  assert.match(js, /function beginEdit\(id\)/);
  assert.match(js, /function commitEdit\(id\)/);
  assert.match(js, /function cancelEdit\(\)/);
  assert.match(js, /event\.key === "Escape"/);
  assert.match(js, /editDraft = target\.value;/);
  assert.match(js, /if \(changed\) \{\s+todo\.text = text;\s+persistTodos\(\);/);
  assert.match(js, /isEntering \? "is-new" : ""/);
  assert.match(js, /window\.localStorage\.setItem\(/);
  assert.match(js, /JSON\.stringify\(\{ version: STORAGE_VERSION, todos \}\)/);
  assert.match(js, /catch \(error\) \{\s+storageAvailable = false;\s+return false;/);
  assert.match(js, /label\.textContent = todo\.text;/);
  assert.match(js, /refs\.inputError\.textContent = message;/);
  assert.match(js, /todos\.filter\(\(todo\) => !todo\.done\)/);
  assert.doesNotMatch(js, /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/);
  assert.doesNotMatch(js, /\beval\s*\(|\bnew\s+Function\b/);
  assert.doesNotMatch(js, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/);
  assert.doesNotMatch(js, /localStorage\.clear\s*\(/);
  assert.doesNotMatch(js, /\b(?:gtag|analytics|track)\s*\(/);
  assert.match(js, /window\.addEventListener\("storage"/);
  assert.match(js, /prefers-reduced-motion: reduce/);
});

test("Markdown 相对链接与图片引用均可解析", () => {
  const markdownFiles = [];
  const collect = (directory) => {
    for (const name of readdirSync(directory)) {
      if ([".git", "node_modules"].includes(name)) continue;
      const full = join(directory, name);
      if (statSync(full).isDirectory()) collect(full);
      else if (extname(name).toLowerCase() === ".md") markdownFiles.push(full);
    }
  };
  collect(root);

  const stripFences = (text) => {
    let fenced = false;
    const kept = [];
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        continue;
      }
      if (!fenced) kept.push(line);
    }
    return kept.join("\n").replace(/`[^`\n]+`/g, "");
  };
  const isExternal = (target) => /^(?:https?:|mailto:|tel:|data:|#)/i.test(target);
  const assertLocal = (target, sourceFile) => {
    const clean = target.replace(/^<|>$/g, "").split(/[?#]/)[0];
    if (!clean) return;
    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {}
    const full = resolve(dirname(sourceFile), decoded);
    assert.ok(existsSync(full), `${relative(root, sourceFile)} 中的链接不存在：${target}`);
  };

  for (const file of markdownFiles) {
    const content = stripFences(readFileSync(file, "utf8"));
    for (const match of content.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      if (isExternal(match[1])) continue;
      assertLocal(match[1], file);
    }
    for (const match of content.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      if (isExternal(match[1])) continue;
      assertLocal(match[1], file);
    }
    assert.doesNotMatch(content, /example\.invalid|\bTODO\b|\bTBD\b|\bPLACEHOLDER\b/i, `${relative(root, file)} 含未完成占位内容`);
  }
  assert.ok(markdownFiles.length >= 7);
  for (const heading of ["## 功能", "## 快速开始", "## 使用方法", "## 数据与隐私", "## 开发与验证", "## 参与贡献", "## 许可证"]) {
    assert.ok(readme.includes(heading), `README 缺少章节：${heading}`);
  }
  assert.match(readme, /!\[[^\]]+\]\(docs\/preview\.png\)/);
});

test("项目采用产品化、可持续维护的表达", () => {
  const textFiles = [];
  const extensions = new Set([".html", ".css", ".js", ".mjs", ".json", ".md", ".yml", ".yaml", ".svg", ".txt", ""]);
  const collect = (directory) => {
    for (const name of readdirSync(directory)) {
      if ([".git", "node_modules"].includes(name)) continue;
      const full = join(directory, name);
      if (statSync(full).isDirectory()) collect(full);
      else if (extensions.has(extname(name).toLowerCase())) textFiles.push(full);
    }
  };
  collect(root);
  assert.ok(textFiles.length >= 20);
  for (const file of textFiles) {
    // 测试自身包含用于识别占位词和旧品牌词的模式，不参与内容扫描。
    if (relative(root, file).replaceAll("\\", "/") === "tests/content.test.mjs") continue;
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(
      text,
      /First\s*PR|First-open-source|新手实践手册|开源新手|第一次做|课堂|作业|老师|课程设计/i,
      `${relative(root, file)} 含有不合适的定位或未完成标记`,
    );
    assert.doesNotMatch(text, /\bTODO\b|\bFIXME\b/, `${relative(root, file)} 含有未完成标记`);
    assert.doesNotMatch(text, /file:\/\/\/[A-Za-z]:|\/Users\/|\\Users\\/, `${relative(root, file)} 含本机绝对路径`);
  }
});
