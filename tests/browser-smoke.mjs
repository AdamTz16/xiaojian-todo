// 小笺待办 · 真实浏览器冒烟检查
// 需要 Node.js 22+、本机 Edge 或 Chrome。使用临时配置目录，不读取个人浏览器资料。
// 用法：npm run test:browser；或先设置环境变量 BROWSER_BIN 指向 Chromium 内核浏览器。
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pageUrl = pathToFileURL(join(root, "index.html")).href;

function findBrowser() {
  const candidates = [
    process.env.BROWSER_BIN,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe"),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Microsoft\\Edge\\Application\\msedge.exe"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate));
}

const browserPath = findBrowser();
if (!browserPath) {
  console.error("未找到 Edge 或 Chrome。请安装 Chromium 内核浏览器，或设置环境变量 BROWSER_BIN。");
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), "xiaojian-e2e-"));
const browser = spawn(
  browserPath,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-extensions",
    "--disable-sync",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
    "about:blank",
  ],
  { stdio: "ignore" },
);

const passed = [];
function check(name, condition, detail = "") {
  if (!condition) throw new Error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  passed.push(name);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

try {
  let port;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
      if (port) break;
    } catch {}
    await sleep(100);
  }
  if (!port) throw new Error("浏览器没有暴露 DevTools 端口");
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = pages.find((page) => page.type === "page" && page.url === "about:blank");
  if (!target) throw new Error("没有找到 about:blank 标签页目标");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  const exceptions = [];
  const errorLogs = [];
  const requests = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const job = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) job.reject(new Error(JSON.stringify(message.error)));
      else job.resolve(message.result);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      exceptions.push(message.params.exceptionDetails.text);
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errorLogs.push(message.params.entry.text);
    }
    if (message.method === "Network.requestWillBeSent") {
      requests.push(message.params.request.url);
    }
    for (const listener of listeners.get(message.method) || []) listener(message.params);
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const once = (method) =>
    new Promise((resolve) => {
      const handler = (params) => {
        listeners.set(
          method,
          (listeners.get(method) || []).filter((entry) => entry !== handler),
        );
        resolve(params);
      };
      listeners.set(method, [...(listeners.get(method) || []), handler]);
    });
  const evaluate = async (expression) => {
    const response = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  };
  const snapshot = async () => {
    const raw = await evaluate(`JSON.stringify((() => {
      const q = (s) => document.querySelector(s);
      const items = [...document.querySelectorAll(".task-item")].map((li) => ({
        id: li.dataset.id,
        text: (li.querySelector(".task-text") || li.querySelector(".task-edit-input"))?.textContent
          ?? li.querySelector(".task-edit-input")?.value ?? "",
        done: li.classList.contains("is-done"),
        editing: li.classList.contains("is-editing"),
        isNew: li.classList.contains("is-new"),
        checked: li.querySelector(".task-toggle")?.checked ?? false,
      }));
      const counts = [...document.querySelectorAll(".filter-button")].map((b) => ({
        filter: b.dataset.filter,
        pressed: b.getAttribute("aria-pressed"),
        active: b.classList.contains("is-active"),
        count: b.querySelector(".filter-count").textContent,
      }));
      const stored = localStorage.getItem("xiaojian.todo.v1");
      return {
        items, counts,
        allIds: items.map((x) => x.id),
        labels: [...document.querySelectorAll(".task-text")].map((x) => x.textContent),
        titles: [...document.querySelectorAll(".task-toggle")].map((x) => x.getAttribute("aria-label")),
        progress: q("#progress-label").textContent,
        now: q(".progress-track").getAttribute("aria-valuenow"),
        valueText: q(".progress-track").getAttribute("aria-valuetext"),
        fill: q("#progress-fill").style.width,
        caption: q("#progress-caption").textContent,
        summary: q("#items-summary").textContent,
        storageText: q("#storage-note-text").textContent,
        storageWarning: q("#storage-note").classList.contains("is-warning"),
        clearDisabled: q("#clear-completed").disabled,
        listHidden: q("#todo-list").hidden,
        emptyHidden: q("#empty-state").hidden,
        emptyTitle: q("#empty-title").textContent,
        emptyCopy: q("#empty-copy").textContent,
        errorHidden: q("#input-error").hidden,
        errorText: q("#input-error").textContent,
        invalid: q("#todo-input").getAttribute("aria-invalid"),
        hasError: q(".input-wrap").classList.contains("has-error"),
        filled: q("#todo-input").value,
        activeTag: document.activeElement && document.activeElement.tagName,
        activeId: document.activeElement && document.activeElement.id,
        activeClass: document.activeElement && document.activeElement.className,
        activeAction: document.activeElement && document.activeElement.dataset.action,
        live: q("#live-status").textContent,
        total: items.length,
        done: items.filter((x) => x.done).length,
        editingCount: items.filter((x) => x.editing).length,
        newCount: items.filter((x) => x.isNew).length,
        editValue: q(".task-edit-input")?.value ?? null,
        editErrorHidden: q(".task-edit-error")?.hidden ?? null,
        editErrorText: q(".task-edit-error")?.textContent ?? "",
        editInvalid: q(".task-edit-input")?.getAttribute("aria-invalid") ?? null,
        editButtons: [...document.querySelectorAll(".task-edit")].map((x) => x.getAttribute("aria-label")),
        stored,
        complete: q(".notebook").classList.contains("is-complete"),
        incompatibleImages: document.querySelectorAll("#todo-list img, #todo-list script").length,
      };
    })())`);
    return JSON.parse(raw);
  };
  const input = async (value) =>
    evaluate(`(() => {
      const el = document.querySelector("#todo-input");
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    })()`);
  const submit = async () => {
    await evaluate(`document.querySelector("#todo-form").requestSubmit(); void 0`);
    await sleep(45);
  };
  const add = async (text) => {
    await input(text);
    await submit();
  };
  const click = async (selector) => {
    const ok = await evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`,
    );
    if (!ok) throw new Error(`Missing click target ${selector}`);
    await sleep(45);
  };
  const toggleByText = async (text, checked) => {
    const result = await evaluate(`(() => {
      const label = [...document.querySelectorAll(".task-text")].find((el) => el.textContent === ${JSON.stringify(text)});
      if (!label) return "missing-label";
      const toggle = document.querySelector("#" + CSS.escape(label.htmlFor));
      if (!toggle) return "missing-toggle";
      toggle.focus();
      toggle.checked = ${checked};
      toggle.dispatchEvent(new Event("change", { bubbles: true }));
      return "ok";
    })()`);
    check(`toggle target exists: ${text.slice(0, 20)}`, result === "ok", result);
    await sleep(45);
  };
  const deleteByText = async (text) => {
    const result = await evaluate(`(() => {
      const label = [...document.querySelectorAll(".task-text")].find((el) => el.textContent === ${JSON.stringify(text)});
      if (!label) return "missing-label";
      const button = label.closest(".task-item").querySelector(".task-delete");
      button.click();
      return "ok";
    })()`);
    check(`delete target exists: ${text.slice(0, 20)}`, result === "ok", result);
    await sleep(45);
  };
  const editByText = async (text) => {
    const result = await evaluate(`(() => {
      const label = [...document.querySelectorAll(".task-text")].find((el) => el.textContent === ${JSON.stringify(text)});
      if (!label) return "missing-label";
      const button = label.closest(".task-item").querySelector(".task-edit");
      if (!button) return "missing-edit-button";
      button.click();
      return "ok";
    })()`);
    check(`edit target exists: ${text.slice(0, 20)}`, result === "ok", result);
    await sleep(45);
  };
  const setEditValue = async (value) => {
    const result = await evaluate(`(() => {
      const el = document.querySelector(".task-edit-input");
      if (!el) return false;
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    check("edit input exists", result === true);
    await sleep(20);
  };
  const submitEdit = async () => {
    const result = await evaluate(`(() => {
      const form = document.querySelector(".task-edit-form");
      if (!form) return false;
      form.requestSubmit();
      return true;
    })()`);
    check("edit form exists", result === true);
    await sleep(45);
  };
  // 使用 CDP 发送真实按键，验证 Enter 的默认表单提交与 Escape 的处理逻辑。
  const pressNativeKey = async (key) => {
    const info =
      key === "Enter"
        ? { code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r" }
        : { code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 };
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, ...info });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, ...info, text: undefined });
    await sleep(70);
  };
  const reload = async () => {
    const loaded = once("Page.loadEventFired");
    await send("Page.reload", { ignoreCache: true });
    await loaded;
    await sleep(300);
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const loaded = once("Page.loadEventFired");
  await send("Page.navigate", { url: pageUrl });
  await loaded;
  await sleep(500);

  let state = await snapshot();
  check("初始为空清单", state.total === 0 && !state.emptyHidden && state.listHidden);
  check("初始计数正确", same(state.counts.map((x) => x.count), ["0", "0", "0"]));
  check("初始进度为 0%", state.progress === "0 / 0" && state.now === "0" && state.fill === "0%");
  check("初始清理禁用", state.clearDisabled === true);
  check("初始存储状态正常", state.storageText === "已自动保存在本机" && !state.storageWarning);
  check("初始日期已更新为动态值", !!(await evaluate(`document.querySelector("#today-weekday").textContent && document.querySelector("#today-date").textContent`)));

  await input("    ");
  await submit();
  state = await snapshot();
  check("空白任务被拒绝", state.total === 0 && !state.errorHidden && state.hasError);
  check("空白提示有可读文字", state.errorText.includes("具体的小事") && state.invalid === "true");
  check("错误时焦点回到输入框", state.activeId === "todo-input", JSON.stringify([state.activeId, state.activeTag]));

  await input("完成项目 README 初稿");
  state = await snapshot();
  check("重新输入会清除错误", state.errorHidden && !state.hasError && state.invalid === null);
  await submit();
  state = await snapshot();
  check("可添加第一项任务", state.total === 1 && state.items[0].text === "完成项目 README 初稿" && !state.items[0].done);
  check("添加后输入框已清空并保留焦点", state.filled === "" && state.activeId === "todo-input");
  check("添加后计数/进度正确", same(state.counts.map((x) => x.count), ["1", "1", "0"]) && state.progress === "0 / 1" && state.fill === "0%");
  check("添加后写入 localStorage", JSON.parse(state.stored).version === 1 && JSON.parse(state.stored).todos.length === 1);
  check("读屏播报包含新增任务", state.live.includes("已添加待办"));

  await add("给阳台的绿植浇水");
  await add("  回复设计评审的  两条建议  ");
  state = await snapshot();
  check("可继续添加并规范化空白", same(state.labels, ["回复设计评审的 两条建议", "给阳台的绿植浇水", "完成项目 README 初稿"]));
  check("任务使用随机 UUID 或安全回退 id", state.allIds.every((x) => /^[A-Za-z0-9_-]+$/.test(x)) && new Set(state.allIds).size === 3);

  const xssText = `<img src=x onerror="window.__xss=1">`;
  await add(xssText);
  state = await snapshot();
  check("用户文本按纯文本渲染", state.labels.includes(xssText) && state.incompatibleImages === 0);
  check("未执行注入内容", !(await evaluate(`Boolean(window.__xss)`)));

  const tooLong = "长".repeat(81);
  await input(tooLong);
  await submit();
  state = await snapshot();
  check("超过 80 字被拒绝并解释", state.total === 4 && !state.errorHidden && state.errorText.includes("80") && state.filled === tooLong);
  await input("a");
  await input("");
  const exactlyEighty = "好".repeat(80);
  await add(exactlyEighty);
  state = await snapshot();
  check("恰好 80 字可以添加", state.total === 5 && state.labels[0] === exactlyEighty);
  await deleteByText(exactlyEighty);
  state = await snapshot();
  check("删除 80 字任务后恢复 4 项", state.total === 4);

  await toggleByText("完成项目 README 初稿", true);
  state = await snapshot();
  check("勾选后状态与样式更新", state.items.find((x) => x.text === "完成项目 README 初稿").done === true);
  check("键盘勾选后焦点留在新复选框", state.activeAction === "toggle" && state.activeId === "todo-" + state.items.find((x) => x.done).id, JSON.stringify([state.activeId, state.activeAction]));
  check("1/4 时计数与 ARIA 正确", state.progress === "1 / 4" && state.now === "25" && state.fill === "25%" && same(state.counts.map((x) => x.count), ["4", "3", "1"]));
  check("进度说明与总结更新", state.caption === "已完成 1 项，还剩 3 项" && state.summary === "共 4 项 · 1 项已完成" && state.valueText === "已完成 1 项，共 4 项");
  check("勾选结果已持久化", JSON.parse(state.stored).todos.find((x) => x.text === "完成项目 README 初稿").done === true);
  check("可清理按钮已启用", state.clearDisabled === false);

  await click('[data-filter="done"]');
  state = await snapshot();
  check("已完成筛选仅显示完成项", same(state.labels, ["完成项目 README 初稿"]) && state.counts.find((x) => x.filter === "done").pressed === "true");
  check("其他筛选按钮未选中", state.counts.filter((x) => x.filter !== "done").every((x) => x.pressed === "false" && !x.active));

  await click('[data-filter="active"]');
  state = await snapshot();
  check("进行中筛选显示未完成项", state.total === 3 && state.items.every((x) => !x.done));
  await toggleByText("回复设计评审的 两条建议", true);
  state = await snapshot();
  check("筛选下完成事项会移出当前视图", state.total === 2 && state.labels.every((x) => x !== "回复设计评审的 两条建议"));
  check("移出后焦点回到当前筛选按钮", state.activeClass.includes("filter-button"), JSON.stringify([state.activeTag, state.activeClass]));

  await click('[data-filter="done"]');
  state = await snapshot();
  check("已完成筛选含刚完成的事项", state.total === 2 && state.labels.includes("回复设计评审的 两条建议"));
  await click('[data-filter="all"]');
  state = await snapshot();
  check("切回全部显示 4 项", state.total === 4 && state.counts.find((x) => x.filter === "all").pressed === "true");

  await toggleByText("完成项目 README 初稿", false);
  await click("#clear-completed");
  state = await snapshot();
  check("恢复未完成后清理仅删除已完成", state.total === 3 && !state.labels.includes("回复设计评审的 两条建议") && state.done === 0);
  check("清理后汇总与按钮复位", state.progress === "0 / 3" && state.clearDisabled && state.now === "0" && state.live.includes("已清理 1 项"));

  await deleteByText("给阳台的绿植浇水");
  state = await snapshot();
  check("删除按钮只移除目标任务", state.total === 2 && !state.labels.includes("给阳台的绿植浇水") && state.labels.includes("完成项目 README 初稿"));
  check("删除后焦点回到筛选按钮", state.activeClass.includes("filter-button"));
  check("删除已持久化", JSON.parse(state.stored).todos.length === 2);

  await toggleByText("完成项目 README 初稿", true);
  await reload();
  state = await snapshot();
  check("刷新后清单与完成态恢复", state.total === 2 && state.items.find((x) => x.text === "完成项目 README 初稿").done === true && state.progress === "1 / 2");
  check("刷新后筛选重置为全部", state.counts.find((x) => x.filter === "all").pressed === "true" && state.total === 2);
  check("刷新后进度条为 50%", state.now === "50" && state.fill === "50%");

  await click("#clear-completed");
  state = await snapshot();
  check("清理后只剩 1 项且未完成", state.total === 1 && state.items[0].text === xssText && !state.items[0].done);
  await deleteByText(xssText);
  state = await snapshot();
  check("删空后回到空状态", state.total === 0 && !state.emptyHidden && state.listHidden && state.emptyTitle === "清单还是空的");
  check("空清单存储为空数组", same(JSON.parse(state.stored), { version: 1, todos: [] }));
  check("空清单进度归零", state.progress === "0 / 0" && state.now === "0" && state.fill === "0%");

  // v1.1.0：原地编辑任务，以及“只在新增时播放入场动画”的回归检查。
  await add("读十页书");
  state = await snapshot();
  check("新增任务会播放入场动画且只标记当前任务", state.newCount === 1 && state.items[0].isNew);
  check(
    "每个任务有带可访问名称的编辑按钮",
    state.editButtons.length === 1 && state.editButtons[0] === "编辑待办：读十页书",
  );
  await add("给朋友回电话");
  state = await snapshot();
  check(
    "重渲染只给最新任务添加入场标记",
    state.newCount === 1 && state.items[0].isNew && !state.items[1].isNew,
  );
  const editTodoId = state.items.find((item) => item.text === "读十页书").id;
  await toggleByText("给朋友回电话", true);
  state = await snapshot();
  check(
    "勾选任务导致重渲染时不会重播所有入场动画",
    state.newCount === 0 && state.items.find((item) => item.id === editTodoId).done === false,
  );
  await toggleByText("给朋友回电话", false);

  await editByText("读十页书");
  state = await snapshot();
  check(
    "点击编辑进入原地编辑并聚焦输入框",
    state.editingCount === 1 && state.editValue === "读十页书" &&
      state.activeAction === "edit-input" && state.activeTag === "INPUT" &&
      state.activeClass.includes("task-edit-input"),
  );
  check(
    "编辑时其他任务保持可读且不会新增或丢失任务",
    state.total === 2 && same(state.labels, ["给朋友回电话"]),
  );

  await setEditValue("    ");
  await pressNativeKey("Enter");
  state = await snapshot();
  check(
    "编辑为空白会被拒绝且保留草稿和焦点",
    state.editingCount === 1 && state.editValue === "    " &&
      state.editErrorHidden === false && state.editErrorText.includes("不能为空") &&
      state.editInvalid === "true" && state.activeAction === "edit-input",
  );
  check(
    "编辑校验失败不会改动已保存的原文",
    JSON.parse(state.stored).todos.find((todo) => todo.id === editTodoId).text === "读十页书",
  );

  await setEditValue("  读完手边的 20 页书  ");
  state = await snapshot();
  check(
    "继续输入会清除编辑错误但仍等待保存",
    state.editingCount === 1 && state.editErrorHidden === true &&
      state.editInvalid === null && state.editErrorText === "",
  );
  await pressNativeKey("Enter");
  state = await snapshot();
  check(
    "保存编辑后规范化空白、保留任务 ID 与顺序",
    state.editingCount === 0 && state.total === 2 &&
      state.items[0].text === "给朋友回电话" &&
      state.items.find((item) => item.id === editTodoId)?.text === "读完手边的 20 页书",
  );
  check(
    "保存后焦点回到该任务的编辑按钮",
    state.activeAction === "edit" && state.activeTag === "BUTTON" &&
      state.activeClass.includes("task-edit"),
  );
  check(
    "编辑结果写入 localStorage 且其他任务不变",
    JSON.parse(state.stored).todos.find((todo) => todo.id === editTodoId).text === "读完手边的 20 页书" &&
      state.labels.includes("给朋友回电话") && state.progress === "0 / 2" &&
      state.live.includes("已修改待办"),
  );

  await editByText("读完手边的 20 页书");
  const overlongEdit = "新".repeat(81);
  await setEditValue(overlongEdit);
  await submitEdit();
  state = await snapshot();
  check(
    "编辑同样拒绝超过 80 字并显示错误",
    state.editingCount === 1 && state.editValue === overlongEdit &&
      state.editErrorHidden === false && state.editErrorText.includes("80") &&
      state.editInvalid === "true" && state.activeAction === "edit-input",
  );
  check(
    "超长草稿不会覆盖持久化原文",
    JSON.parse(state.stored).todos.find((todo) => todo.id === editTodoId).text === "读完手边的 20 页书",
  );

  await pressNativeKey("Escape");
  state = await snapshot();
  check(
    "按 Escape 取消编辑、恢复原文并归还焦点",
    state.editingCount === 0 && state.total === 2 &&
      state.labels.includes("读完手边的 20 页书") && !state.labels.includes(overlongEdit) &&
      state.activeAction === "edit" && state.live.includes("已取消编辑") &&
      JSON.parse(state.stored).todos.find((todo) => todo.id === editTodoId).text === "读完手边的 20 页书",
  );

  await editByText("读完手边的 20 页书");
  await setEditValue("未保存的草稿");
  await click(".task-edit-cancel");
  state = await snapshot();
  check(
    "点击取消按钮会丢弃草稿并把焦点还给编辑按钮",
    state.editingCount === 0 && state.total === 2 &&
      state.labels.includes("读完手边的 20 页书") && !state.labels.includes("未保存的草稿") &&
      state.activeAction === "edit" &&
      JSON.parse(state.stored).todos.find((todo) => todo.id === editTodoId).text === "读完手边的 20 页书",
  );

  await editByText("读完手边的 20 页书");
  await editByText("给朋友回电话");
  state = await snapshot();
  check(
    "同时只允许编辑一项，切换目标会恢复上一项原文",
    state.editingCount === 1 && state.editValue === "给朋友回电话" &&
      state.labels.includes("读完手边的 20 页书"),
  );
  await submitEdit();
  state = await snapshot();
  check(
    "未修改直接保存会退出编辑且不提示内容已修改",
    state.editingCount === 0 && state.activeAction === "edit" &&
      state.live.includes("没有变化") && state.total === 2,
  );

  await deleteByText("读完手边的 20 页书");
  await deleteByText("给朋友回电话");
  state = await snapshot();
  check("编辑专项任务清理后回到空清单", state.total === 0 && !state.emptyHidden);

  // 所有任务的完成状态，用于验证 100% 边界。
  await add("喝一杯水");
  await toggleByText("喝一杯水", true);
  state = await snapshot();
  check("全部完成进度为 100%", state.progress === "1 / 1" && state.now === "100" && state.fill === "100%" && state.complete && state.caption.includes("全部完成"));
  await click('[data-filter="active"]');
  state = await snapshot();
  check("进行中视图在全部完成时显示空态", state.total === 0 && !state.emptyHidden && state.emptyTitle.includes("已清空"));
  await click('[data-filter="done"]');
  state = await snapshot();
  check("已完成视图仍有 1 项", state.total === 1);
  await click('[data-filter="done"]');
  check("重复点击当前筛选无异常", (await snapshot()).total === 1);
  await click('[data-filter="all"]');

  // 模拟隐私模式/配额耗尽：localStorage.setItem 抛出异常，应用应退化为仅本次会话可用。
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `Storage.prototype.setItem = function () { throw new DOMException("Storage blocked", "QuotaExceededError"); };`,
  });
  await reload();
  state = await snapshot();
  check("本地存储不可用时正常载入空清单", state.total === 0 && state.storageWarning);
  check("本地存储不可用时明确提示", state.storageText.includes("本地保存不可用"));
  await add("仅本次会话的待办");
  state = await snapshot();
  check("本地存储不可用时仍可添加当前会话任务", state.total === 1 && state.labels[0] === "仅本次会话的待办");
  check("未保存结果不会伪装成已保存", state.storageWarning && state.storageText.includes("修改可能不会保留") && state.live.includes("无法保存"));

  check("全程无未捕获异常", exceptions.length === 0, exceptions.join(" | "));
  check("控制台无 error 日志", errorLogs.length === 0, errorLogs.join(" | "));
  const external = requests.filter((url) => url.startsWith("http://") || url.startsWith("https://"));
  check("页面运行不发起网络请求", external.length === 0, external.join(" | "));
  console.log(JSON.stringify({ passed: passed.length, results: passed, requests: [...new Set(requests)] }, null, 2));
  ws.close();
} finally {
  browser.kill();
  await sleep(300);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {}
}
