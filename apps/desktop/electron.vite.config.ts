import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

// workspace 内部包（@goa/*）的源码是 .ts，必须打包进来；
// 真正的 node_modules（electron 自身、Node 内置等）继续走 externalize
const internalWorkspacePackages = ['@goa/core', '@goa/assets']

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: internalWorkspacePackages })],
    build: {
      outDir: 'out/main',
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') },
        output: { format: 'es', entryFileNames: '[name].mjs' },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: internalWorkspacePackages })],
    build: {
      outDir: 'out/preload',
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/preload/index.ts') },
        // Preload 在 sandboxed 模式下要 CJS；我们 sandbox: false，仍用 CJS 最稳，
        // 只是文件名给 .cjs 让 Node 不会按 type:module 解析为 ESM
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [preact(), tailwindcss()],
    build: {
      outDir: 'out/renderer',
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/renderer/index.html') },
      },
    },
    server: {
      // electron-vite 默认会注入端口；这里只是显式占位
    },
  },
})
