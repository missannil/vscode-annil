# vscode-annil 开发约束

## 范围

- 本项目是 Annil 微信小程序框架的 VS Code 诊断插件。
- 扩展实现和测试分别位于 `_src/`、`_test/`；不要修改生成目录 `out/`。
- 根目录 `miniTest/` 中的文件是示例/生成产物，不是扩展实现或测试事实源。
- `_test/miniprogram` 只保留跨测试共享的小程序项目环境和基础组件；业务功能测试的真实组件 demo、fixture 和 expected 文件必须放在对应测试模块目录下，例如 `_test/suite/miniTest/fixtures`，不得放入 `_test/miniprogram`。
- `_test/suite` 下每个独立业务场景必须使用独立子目录；目录内只放该场景自己的 `*.test.ts`、同名 `.ts`、`.json`、`.wxml` 及其辅助文件。不同场景不得共用或混放 fixture；例如 `goToDefinition` 的子组件跳转和 RootComponent 数据跳转必须分别放在两个目录。
- `_src/`、`_test/` 是扩展实现和测试的唯一事实源。

## 工作方式

- 一次只处理一条业务规则，不做无关重构、改名或目录整理。
- 用户可见功能、命令、快捷键或设置发生变化时，同步核对 README 与 `package.json`/`_src/` 实际行为；`description.md` 维护开发、构建和发布流程。
- 需求已明确给出范围和验收标准时直接实施。
- 仅当涉及公共契约、目录、架构或跨模块数据流时，先给出简短方案并等待确认。
- 行为变更先建立或更新最小测试，再修改实现；纯内部整理不得改变现有行为。
- 优先读取目标实现、直接调用方和对应测试，不扫描整个旧目录。
- 遵循现有 TypeScript、ESLint 和 dprint 风格；只为非显然约束或复杂算法添加注释。

## 构建与调试事实

- 生产 bundle 使用 `pnpm build`（esbuild），测试编译使用 `pnpm build:test`；完整 Extension Host 测试使用 `pnpm test:extension`。
- `pnpm test:extension` 会加载生产 bundle，并额外编译 `out/_test` 测试入口；不要把它与仅用于 F5 手动调试的 `tsc-watch` 任务混为一谈。
- 当前 `.vscode/launch.json` 只有 `Run Annil (调试)`；测试日常通过 `pnpm test:extension`，不要假设存在 `Run Annil Tests` 配置。
- 修改构建脚本、`launch.json`、`tasks.json` 或发布入口后，必须同步检查 `description.md` 和 `_test/README.md` 中的流程说明。

## 按需说明

- 涉及 Annil 组件收集、CustomComponent、ChunkComponent 或 WXML 作用域时，读取 `instructions/glossary.instructions.md`。
- 涉及测试、fixture、诊断、Code Action 或验证命令时，读取 `instructions/testing.instructions.md`。
- 不预加载与当前任务无关的说明文件。

Annil 框架行为不明确时，先确认当前项目实际安装的版本，再使用 `annil-framework` Skill；必要时查阅该版本源码和官方文档。确定行为后更新对应测试，不把完整框架文档复制到本项目说明。
