# Codex Desktop Companion

一个面向本地 Codex 的桌宠式桌面伴侣，基于 Electron + React + TypeScript。

当前版本重点解决这几件事：

- 右下角悬浮像素桌宠
- 内部本地 Codex 线程 + 外部终端 Codex 会话的统一汇总
- 鼠标悬停查看当前工作内容
- 待确认/待输入时优先把你带回对应终端
- 托盘中查看和切换会话
- 面板内直接隐藏桌宠或退出程序

## 当前交互

### 桌宠

- 悬停：放大显示当前会话状态、来源、摘要、细节和后台会话数量
- 点击普通状态桌宠：打开微面板
- 点击单个待处理桌宠：直接尝试聚焦对应终端窗口
- 点击多个待处理桌宠：打开微面板，先让你选会话

### 微面板

- 显示当前查看会话与主焦点会话
- 明确标识 `内部桌宠会话` / `外部终端会话`
- 会话切换条支持查看后台会话
- `waiting_approval` / `waiting_input` 不再提供批准、拒绝、输入框
- 待处理状态只提供：
  - 前往终端
  - 复制说明/问题
- 其他状态可打开终端、复制说明、打开工作区
- 顶部提供：
  - 隐藏桌宠
  - 退出桌宠

### 托盘

- 显示当前主焦点状态
- 多会话时列出活跃会话
- 待处理状态下提供“前往当前会话终端”

## 终端聚焦策略

当前是纯本地实现，不走任何云端。

- Windows：扫描可见顶层窗口与本机 `codex.exe` 进程树，尽量把外部 Codex 绑定回实际终端窗口
- Linux：优先使用 `wmctrl`，回退到 `xdotool`
- 如果没找到匹配窗口，会回退为打开该工作区终端

这意味着：

- 如果你本地开的 Codex 终端标题里带有工作区名，聚焦命中率会更高
- 后续如果接本地 sidecar / 插件做窗口注册，这层可以无缝升级成稳定绑定

## 环境要求

```bash
node -v
codex --version
```

建议本机已经能直接运行：

```bash
codex --version
```

Linux 下如果希望启用窗口聚焦，建议安装至少一种：

```bash
wmctrl
xdotool
```

## 启动开发

```bash
npm install
npm run dev
```

不要手工额外启动 `codex app-server`。当前桌宠会自己在本项目内拉起内部本地线程，同时扫描你已经打开的外部 Codex 终端。

## 测试

```bash
npm run typecheck
npm test -- --run
```

## 构建

```bash
npm run build
```

## 已验证

- `npm run typecheck`
- `npm test -- --run`
- `npm run build`
