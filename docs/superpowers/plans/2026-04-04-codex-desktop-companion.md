# Codex Desktop Companion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个基于 Electron + React + TypeScript 的 Codex 桌面伴侣 MVP，包含像素角色、悬停卡、微面板、托盘、通知与 Codex 事件模拟接入。

**Architecture:** 采用 Electron 主进程管理托盘、通知、窗口和会话状态；React 渲染进程负责像素角色、悬停卡和微面板显示；通过预加载层暴露受限 IPC 接口；首版使用本地模拟适配器驱动 Codex 状态流，为后续真实接入留出协议边界。

**Tech Stack:** Electron、React、TypeScript、Vite、Vitest、Testing Library、Zustand

---

## 文件结构

- `package.json`：项目脚本、依赖与打包入口
- `tsconfig.json` / `tsconfig.node.json`：TypeScript 配置
- `vite.config.ts`：渲染进程构建配置
- `vitest.config.ts`：测试配置
- `electron/main.ts`：主进程入口
- `electron/preload.ts`：预加载层 IPC 桥
- `electron/state/session-store.ts`：会话状态仓库
- `electron/tray/create-tray.ts`：托盘与菜单
- `electron/windows/create-windows.ts`：角色窗、面板窗
- `electron/notifications/notify.ts`：通知策略
- `electron/codex/mock-adapter.ts`：Codex 模拟事件源
- `src/main.tsx`：渲染入口
- `src/App.tsx`：渲染根组件
- `src/state/ui-store.ts`：前端 UI 状态
- `src/state/session-store.ts`：渲染层会话状态
- `src/components/pet/PetWidget.tsx`：像素角色
- `src/components/pet/PetSprite.tsx`：像素帧动画播放器
- `src/components/hover-card/HoverCard.tsx`：悬停卡
- `src/components/micro-panel/MicroPanel.tsx`：微面板
- `src/components/shared/StatusBadge.tsx`：状态标签
- `src/styles/*.css`：布局、动画与主题样式
- `src/types/session.ts`：会话与状态协议
- `src/lib/format.ts`：时长与文案格式化
- `tests/unit/*.test.ts`：工具与状态单元测试
- `tests/ui/*.test.tsx`：组件行为测试

## Task 1：初始化仓库与工程骨架

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `index.html`
- Create: `.gitignore`

- [ ] **Step 1: 初始化 Git 仓库**

Run: `git init`
Expected: 输出 `Initialized empty Git repository`

- [ ] **Step 2: 写入项目基础配置文件**

写入 Electron + Vite + React 的最小配置，保证主进程、预加载层、渲染层有明确入口，并保留 `dev`、`build`、`test` 脚本。

- [ ] **Step 3: 安装依赖并验证基础命令**

Run: `npm install`
Expected: 依赖安装成功，无锁文件冲突

- [ ] **Step 4: 运行空测试确认测试框架可执行**

Run: `npm test -- --run`
Expected: 允许零测试通过或输出可识别的空测试结果

## Task 2：定义 Codex 会话协议与状态仓库

**Files:**
- Create: `src/types/session.ts`
- Create: `electron/state/session-store.ts`
- Create: `tests/unit/session-store.test.ts`

- [ ] **Step 1: 先写状态仓库失败测试**

覆盖行为：
- 初始状态为空闲
- 新事件进入后可以切换到更高优先级状态
- 完成和失败事件会生成最近事件流

- [ ] **Step 2: 运行测试确认按预期失败**

Run: `npm test -- --run tests/unit/session-store.test.ts`
Expected: 因模块不存在或函数未定义失败

- [ ] **Step 3: 实现协议类型与主进程状态仓库**

最小实现：
- `SessionStatus`
- `SessionEvent`
- `SessionSnapshot`
- `reduceSessionEvent()`
- `pickPrimarySession()`

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/unit/session-store.test.ts`
Expected: PASS

## Task 3：搭建主进程窗口系统

**Files:**
- Create: `electron/windows/create-windows.ts`
- Create: `electron/main.ts`
- Create: `tests/unit/window-config.test.ts`

- [ ] **Step 1: 先写窗口配置失败测试**

覆盖行为：
- 角色窗口默认右下角吸附
- 面板窗口默认隐藏
- 角色窗口始终置顶且无边框

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/unit/window-config.test.ts`
Expected: 因窗口配置工厂不存在失败

- [ ] **Step 3: 实现窗口工厂与主进程启动逻辑**

最小实现：
- `createPetWindowConfig()`
- `createPanelWindowConfig()`
- `bootstrapApp()`

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/unit/window-config.test.ts`
Expected: PASS

## Task 4：实现托盘、菜单与通知策略

**Files:**
- Create: `electron/tray/create-tray.ts`
- Create: `electron/notifications/notify.ts`
- Create: `tests/unit/tray-menu.test.ts`

- [ ] **Step 1: 先写托盘菜单失败测试**

覆盖行为：
- 不同状态生成不同菜单标题
- 菜单包含打开终端、静音、设置、退出
- 等待确认状态优先展示审批入口

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/unit/tray-menu.test.ts`
Expected: 因菜单生成器不存在失败

- [ ] **Step 3: 实现菜单生成器与通知节流逻辑**

最小实现：
- `buildTrayMenuModel()`
- `shouldNotify()`
- `createNotificationPayload()`

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/unit/tray-menu.test.ts`
Expected: PASS

## Task 5：实现预加载层 IPC 与模拟适配器

**Files:**
- Create: `electron/preload.ts`
- Create: `electron/codex/mock-adapter.ts`
- Create: `tests/unit/mock-adapter.test.ts`

- [ ] **Step 1: 先写模拟事件流失败测试**

覆盖行为：
- 模拟适配器能按顺序发出分析、修改、执行、等待确认、完成事件
- 订阅者可收到规范化事件对象

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/unit/mock-adapter.test.ts`
Expected: 因适配器不存在失败

- [ ] **Step 3: 实现 IPC 接口与模拟事件源**

最小实现：
- `window.codexCompanion.subscribeSession()`
- `window.codexCompanion.sendCommand()`
- `startMockCodexStream()`

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/unit/mock-adapter.test.ts`
Expected: PASS

## Task 6：实现渲染层会话状态与格式化工具

**Files:**
- Create: `src/state/session-store.ts`
- Create: `src/lib/format.ts`
- Create: `tests/unit/format.test.ts`

- [ ] **Step 1: 先写格式化与前端状态失败测试**

覆盖行为：
- 可格式化时长
- 可根据状态输出中文标签
- 会话事件进入前端后能更新当前主会话

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/unit/format.test.ts`
Expected: 因模块不存在失败

- [ ] **Step 3: 实现格式化工具与前端状态仓库**

最小实现：
- `formatDuration()`
- `getStatusLabel()`
- `createSessionStore()`

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/unit/format.test.ts`
Expected: PASS

## Task 7：实现像素角色组件

**Files:**
- Create: `src/components/pet/PetSprite.tsx`
- Create: `src/components/pet/PetWidget.tsx`
- Create: `src/styles/pet.css`
- Create: `tests/ui/pet-widget.test.tsx`

- [ ] **Step 1: 先写角色组件失败测试**

覆盖行为：
- 不同状态显示不同的动作标签
- hover 时触发卡片显示回调
- 等待确认状态带高优先级视觉标识

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/ui/pet-widget.test.tsx`
Expected: 因组件不存在失败

- [ ] **Step 3: 实现像素角色与帧动画播放器**

最小实现：
- 基于 CSS steps 或定时切帧
- 角色支持状态名、动作名、优先级 ring
- 为后续接入真实 sprite 留出数组接口

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/ui/pet-widget.test.tsx`
Expected: PASS

## Task 8：实现悬停卡与微面板

**Files:**
- Create: `src/components/hover-card/HoverCard.tsx`
- Create: `src/components/micro-panel/MicroPanel.tsx`
- Create: `src/components/shared/StatusBadge.tsx`
- Create: `src/styles/panel.css`
- Create: `tests/ui/micro-panel.test.tsx`

- [ ] **Step 1: 先写面板失败测试**

覆盖行为：
- 面板显示当前工作区、状态、任务摘要
- 不同状态显示不同快捷按钮
- 最近事件最多渲染 3 条

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/ui/micro-panel.test.tsx`
Expected: 因组件不存在失败

- [ ] **Step 3: 实现悬停卡、状态标签和微面板**

最小实现：
- Hover 卡显示任务摘要、耗时、快捷按钮
- 面板支持运行中、等待确认、等待输入、完成、失败五类动作集

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/ui/micro-panel.test.tsx`
Expected: PASS

## Task 9：组装渲染层根组件

**Files:**
- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Create: `src/styles/app.css`
- Create: `tests/ui/app-shell.test.tsx`

- [ ] **Step 1: 先写根组件失败测试**

覆盖行为：
- 应用启动后显示角色
- 收到事件后可切换状态展示
- 点击角色可展开面板

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test -- --run tests/ui/app-shell.test.tsx`
Expected: 因根组件不存在失败

- [ ] **Step 3: 实现应用根组件并接入 IPC 订阅**

最小实现：
- 启动时订阅主进程事件
- 管理 hover、panel 开合与状态同步

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test -- --run tests/ui/app-shell.test.tsx`
Expected: PASS

## Task 10：验证开发命令与构建

**Files:**
- Modify: `package.json`
- Modify: `README.md`

- [ ] **Step 1: 补充运行说明**

写明：
- 如何启动开发模式
- 如何运行测试
- 如何查看模拟 Codex 流

- [ ] **Step 2: 运行全量测试**

Run: `npm test -- --run`
Expected: 全部通过

- [ ] **Step 3: 运行构建命令**

Run: `npm run build`
Expected: 渲染层构建成功，Electron TypeScript 编译成功

- [ ] **Step 4: 运行开发模式**

Run: `npm run dev`
Expected: 本地桌面应用启动，可看到角色、托盘和模拟状态流

## 自检

- 规格覆盖：
  - 角色状态与动作：Task 7、Task 9
  - Hover 卡与微面板：Task 8、Task 9
  - 托盘与通知：Task 4
  - Codex 事件协议：Task 2、Task 5、Task 6
  - 终端回跳：Task 4、Task 9
  - 构建与运行：Task 10
- 占位符检查：未保留 TODO/TBD
- 类型一致性：
  - 使用统一 `SessionStatus`、`SessionEvent`、`SessionSnapshot`
  - 主进程与渲染层共享同一状态命名

## 执行方式

用户已明确要求“完整开发”，默认采用当前会话内直接执行，不再等待二次选择。
