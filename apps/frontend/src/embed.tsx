import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import App from './App';
import css from './style.css?inline';

export type MountedApp = {
  unmount: () => void;
};

/**
 * 在宿主主文档中直接挂载工作台。
 * 使用 Shadow DOM 隔离全局样式，避免与 Obsidian / Harness 的样式互相污染。
 */
export function mountApp(container: HTMLElement): MountedApp {
  const host = document.createElement('div');
  host.className = 'ming-app-host';
  host.style.cssText = 'display:block;width:100%;height:100%;min-height:0;';
  container.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  shadow.appendChild(style);

  const rootEl = document.createElement('div');
  rootEl.className = 'ming-app-root';
  shadow.appendChild(rootEl);

  const root: Root = createRoot(rootEl);
  root.render(createElement(App));

  return {
    unmount() {
      root.unmount();
      host.remove();
    },
  };
}
