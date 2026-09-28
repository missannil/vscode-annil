# 项目维护说明

本文档面向 vscode-annil 的维护者。用户功能与配置说明见 [README.md](README.md)。

## 项目定位与有效源码

本仓库是 Annil 微信小程序框架的 VS Code 扩展，提供组件级 WXML、JSON、TypeScript 诊断及相关编辑辅助功能。

- `_src/`：唯一有效的扩展实现。
- `_test/`：Extension Host 测试、真实组件 fixture 和共享测试项目。
- `out/`：构建输出，已忽略，不手动编辑。
- `miniTest/`：仓库中的历史示例/生成产物，不是实现或测试事实源。

扩展运行入口为 `out/extension.js`，生产 bundle 从 `_src/extension.ts` 打包。

## 架构概览

扩展激活入口 [_src/extension.ts](_src/extension.ts) 初始化配置、linter、Code Actions、定义跳转、代码片段、右键生成命令和 miniTest 命令。

| 模块                       | 职责                                                                       |
| -------------------------- | -------------------------------------------------------------------------- |
| `_src/core/fileManager/`   | 解析并缓存 TypeScript、JSON、WXML 组件文件。                               |
| `_src/core/tsAnalyzer/`    | 从 Annil 组件定义收集 Root、Custom、Chunk 和导入组件信息；分析未使用数据。 |
| `_src/core/wxmlValidator/` | 编排 WXML 元素、表达式、组件契约、条件、循环和注释诊断。                   |
| `_src/core/jsonValidator/` | 校验 JSON 配置、组件导入、占位组件、路径及未知键。                         |
| `_src/linter/`             | 监听组件文档与文件变化，协调解析、诊断发布和依赖刷新。                     |
| `_src/codeActionProvider/` | 注册 WXML、JSON、TypeScript Quick Fix 和组件级 fix-all。                   |
| `_src/goToDefinition/`     | 提供基于已解析 Annil 组件契约的 WXML 定义跳转。                            |
| `_src/rightClickManager/`  | 创建组件/页面文件并恢复默认片段。                                          |
| `_src/snippets/`           | 初始化和维护 VS Code 用户 snippets 文件。                                  |
| `_src/miniTest/`           | 根据当前 WXML 生成 Python miniTest 包装类。                                |

组件诊断与跳转的入口条件是同一目录存在 `.ts`、`.wxml` 和 `.json` 三个兄弟文件。Annil AST 收集与作用域规则见 [.github/instructions/glossary.instructions.md](.github/instructions/glossary.instructions.md)，未使用数据契约见 [.github/instructions/unused-data.instructions.md](.github/instructions/unused-data.instructions.md)。

## 环境与依赖

- Node.js：使用与仓库锁定的 pnpm 及 esbuild 版本兼容的 Node.js 版本。
- 包管理器：仓库通过 `packageManager` 字段固定使用 pnpm；优先使用 `pnpm install` 安装依赖。
- VS Code：扩展最低版本由 `package.json` 的 `engines.vscode` 声明。
- 扩展使用 ESM；TypeScript 以 `moduleResolution: "Bundler"` 解析源码导入。

关键依赖、脚本和 VS Code 贡献点以 `package.json` 为准，避免在本说明中维护重复的版本号列表。

## 常用命令

| 命令                  | 用途                                                                         |
| --------------------- | ---------------------------------------------------------------------------- |
| `pnpm run typecheck`  | 仅运行 TypeScript 类型检查，不生成输出。                                     |
| `pnpm run build`      | 用 esbuild 从 `_src/extension.ts` 构建生产扩展到 `out/extension.js`。        |
| `pnpm run build:test` | 将 `_src/` 和 `_test/` TypeScript 编译到 `out/`。                            |
| `pnpm fmt`            | 使用 dprint 格式化项目文件。                                                 |
| `pnpm check`          | 运行类型检查、ESLint 和 dprint 检查；只检查，不格式化或修改文件。            |
| `pnpm test:extension` | 类型检查、清理输出、生产构建、测试编译，并在独立 Extension Host 中运行测试。 |
| `pnpm run vsix`       | 使用 vsce 打包 VSIX，不安装生产依赖。                                        |
| `pnpm run publish`    | 使用 vsce 发布扩展，不安装生产依赖。                                         |

完整 Extension Host 测试及 fixture 规范见 [测试说明](_test/README.md) 和 [.github/instructions/testing.instructions.md](.github/instructions/testing.instructions.md)。

GitHub Actions 在 push 和 pull request 时运行 `pnpm check` 与完整 Extension Host 测试，配置位于 [.github/workflows/ci.yml](.github/workflows/ci.yml)。

### 聚焦测试

可用 `ANNIL_TEST_FILTER` 指定 `_test/suite/` 下的测试路径；路径使用源文件 `.test.ts` 相对路径。示例：

```sh
ANNIL_TEST_FILTER=tsAnalyzer/unusedDataAnalyzer.test.ts pnpm test:extension
```

多个测试路径用逗号分隔。没有设置筛选变量时，测试入口使用 `_test/index.ts` 中的 `manuallyFocusedTests`；该数组为空时运行完整测试套件。不要用 `--` 传路径。

## 开发工作约定

1. 新功能和修复只修改 `_src/`、`_test/` 及确有必要的项目文档/配置；不要手动编辑 `out/`。
2. 一次处理一条业务规则。需求和验收标准明确时直接实施；涉及公共契约、目录、架构或跨模块数据流时，先提出简短方案。
3. 行为变更先新增或更新能表达预期行为的最小测试，再修改实现；测试必须尽量通过真实 Extension Host 与组件 fixture 覆盖用户可见行为。
4. fixture 放在其所属测试模块目录；`_test/miniprogram/` 仅用于跨测试共享环境。不同业务场景不要共用或混放 fixture。
5. 修改构建脚本、调试任务、启动配置或发布入口时，检查 [README.md](README.md)、本说明和 [_test/README.md](_test/README.md) 是否仍准确。
6. 用户要求提交前，按仓库工作流执行格式化、检查和测试；未获用户明确授权不要提交。
7. README 是面向扩展用户的安装、功能、快捷键和设置说明；本文件描述维护和构建流程。更新命令、设置或用户可见行为时，应同步核对文档与 `package.json`/`_src/` 实现。

## 构建与调试

生产 bundle 使用 esbuild；开发 Extension Host 使用 `.vscode/launch.json` 中的 `Run Annil (调试)` 配置及其 `tsc-watch` 预启动任务。该 F5 配置用于人工操作与断点调试，不等价于完整自动化测试。自动化测试应通过 `pnpm test:extension` 执行，它加载生产 bundle 并在独立 Extension Host 中运行 `_test/`。

## 发布注意事项

- 扩展元数据、命令、快捷键、设置、VS Code 版本要求及 npm scripts 以 `package.json` 为准。
- 发布前确认 README 中公开的设置和命令与 `package.json` 及 `_src/` 的实际行为一致。
- `vscode:prepublish` 会清理并重新构建生产 bundle；VSIX 文件不应包含开发源码或测试目录，打包忽略列表由 `.vscodeignore` 控制。
- 修改 `package.json` 的扩展贡献点时，应检查用户文档和相关 Extension Host 测试。
