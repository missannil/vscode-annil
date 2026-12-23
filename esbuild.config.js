import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: {
    extension: './_src/extension.ts',
    'cli/create-component': './_src/cli/createComponent.ts',
  },
  outdir: './out',
  bundle: true,
  platform: 'node',
  format: 'esm',
  mainFields: ['module', 'main'],
  external: ["vscode"],
  alias: {
    '#deps': './_src/utils/deps.ts',
  },
});

await esbuild.build({
  entryPoints: ['./_src/cli/checkComponent.ts'],
  outfile: './out/cli/check-component.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  mainFields: ['module', 'main'],
  target: 'node22',
  alias: {
    '#deps': './_src/utils/cliDeps.ts',
  },
});

console.log('[esbuild] 生产打包完成 → out/extension.js、out/cli/*');
