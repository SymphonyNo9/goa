# 暗色模式

代码：
- [renderer/src/theme.ts](../apps/desktop/src/renderer/src/theme.ts)
- [renderer/src/components/ThemeToggle.tsx](../apps/desktop/src/renderer/src/components/ThemeToggle.tsx)
- [renderer/src/index.css](../apps/desktop/src/renderer/src/index.css)（`@custom-variant dark`）

## 三种模式

```ts
type ThemeMode = 'light' | 'dark' | 'auto'
```

- `light` / `dark` —— 强制
- `auto` —— 跟随 `prefers-color-scheme`，且监听变化实时响应

`effectiveDark(mode)` 决定当下是否给 `<html>` 加 `.dark` class。

## 切换机制

Tailwind 4 默认是 `prefers-color-scheme` 策略；我们要 class 策略（受用户控制），所以在 `index.css` 里加了：

```css
@custom-variant dark (&:where(.dark, .dark *));
```

之后所有 `dark:bg-xxx` 都会匹配 `<html class="dark">` 下的元素。

## ThemeToggle 按钮

页面右上角的 `◐` / `☀` / `☾` 按钮。一次点击循环 `auto → light → dark → auto`。

- 视觉上"当前模式名"也写在按钮上（"跟随系统" / "亮" / "暗"）
- 切换后立即 `applyTheme()` 改 html class + 写 `localStorage`

## 启动序列

`App.tsx` 第一个 `useEffect`：

```ts
useEffect(() => {
  applyTheme(getStoredMode())
}, [])
```

页面 mount 立即应用持久化的模式，避免一闪而过的浅色。

`auto` 模式下 ThemeToggle 还会监听 `matchMedia('(prefers-color-scheme: dark)').change` 事件，OS 切换时自动应用。

## CSS bootstrap 兜底

`index.css` 还显式给 `html.dark` 设了 body 颜色：

```css
html.dark, html.dark body {
  background-color: #1c1917;  /* stone-900 */
  color: #e7e5e4;             /* stone-200 */
}
```

避免 Tailwind 类没覆盖到的角落（Vite 加载中、`<select>` 等浏览器原生控件）出现亮色闪屏。

## Tailwind dark variant 习惯

各组件统一用这套配色：

| 浅色 | 暗色 |
|---|---|
| `bg-white` | `dark:bg-stone-800` |
| `bg-stone-50` | `dark:bg-stone-900` |
| `border-stone-200` | `dark:border-stone-700` |
| `border-stone-300` | `dark:border-stone-600` |
| `text-stone-800` | `dark:text-stone-100` |
| `text-stone-700` | `dark:text-stone-200` |
| `text-stone-500` | `dark:text-stone-400` |
| `text-stone-400` | `dark:text-stone-500` |
| `hover:bg-stone-100` | `dark:hover:bg-stone-700` |

新增组件请遵循这个映射；避免引入新颜色组造成不一致。

## 棋盘暗色

`@sabaki/shudan` 默认棋盘是"木纹黄"，**没有针对 dark mode 调整**——它在两种模式下都保持原色。这是有意保留：棋盘是内容焦点，不该被主题反转。围绕棋盘的 UI（侧栏 / header / 按钮）才走 dark 变体。

## 已知限制 / 待办

- 棋盘外的"黄色 wood"在暗色下显得很突出；将来可考虑棋盘也变暗木色（修改 shudan css 变量或自定义渲染）
- 表单原生控件（`<input type="number">` / `<input type="range">`）在暗色下默认是亮色块；要彻底美化需要 `accent-color` + 自定义样式
- 系统主题 ↔ 应用主题切换瞬间会有 1 帧的"错色"；优先级低
