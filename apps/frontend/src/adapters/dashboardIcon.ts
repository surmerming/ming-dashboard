type IconShape = {
  tag: 'path' | 'rect';
  attrs: Record<string, string | number>;
};

export const DASHBOARD_ICON_ID = 'ming-dashboard';

/**
 * 工作台图标：桌面 + 显示器。
 * 坐标系 24×24；描边加粗到 18px 显示下仍清晰；颜色用 currentColor 适配明暗主题。
 */
export const DASHBOARD_ICON_SHAPES: IconShape[] = [
  { tag: 'path', attrs: { d: 'M5.3 15.7V20.7', strokeWidth: 1.6 } },
  { tag: 'path', attrs: { d: 'M18.7 15.7V20.7', strokeWidth: 1.6 } },
  { tag: 'rect', attrs: { x: 9.1, y: 5.2, width: 6.2, height: 5.5, rx: 0.7, strokeWidth: 1.8 } },
  { tag: 'path', attrs: { d: 'M12.2 10.7V11.9', strokeWidth: 1.4 } },
  { tag: 'path', attrs: { d: 'M10.8 11.9H13.6', strokeWidth: 1.4 } },
  { tag: 'rect', attrs: { x: 4.8, y: 9.8, width: 2.3, height: 2.6, rx: 0.3, strokeWidth: 1.4 } },
  { tag: 'path', attrs: { d: 'M7.1 10.4H7.6V11.3H7.1', strokeWidth: 1.2 } },
  { tag: 'rect', attrs: { x: 17.1, y: 10.2, width: 2.1, height: 2.2, rx: 0.3, strokeWidth: 1.4 } },
  { tag: 'path', attrs: { d: 'M17.8 8.9V10.4', strokeWidth: 1.2 } },
  { tag: 'path', attrs: { d: 'M18.5 9.3V10.4', strokeWidth: 1.2 } },
  { tag: 'rect', attrs: { x: 3.4, y: 12.5, width: 17.2, height: 3.2, rx: 0.5, strokeWidth: 1.8 } },
  { tag: 'path', attrs: { d: 'M10.4 14.1H13.6', strokeWidth: 1.2 } },
];

const toKebabCase = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * Obsidian 的 addIcon 需要传入 SVG 内部内容，宿主会把它放进 viewBox="0 0 100 100" 的 <svg> 里。
 * 这里用 <g> 把 24×24 坐标系整体放大到 100×100，避免图标缩成左上角一小点。
 */
export const DASHBOARD_ICON_SVG_BODY = `<g transform="scale(4.1666667)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${DASHBOARD_ICON_SHAPES.map(
  (shape) =>
    `<${shape.tag} ${Object.entries(shape.attrs)
      .map(([key, value]) => `${toKebabCase(key)}="${value}"`)
      .join(' ')}/>`,
).join('')}</g>`;
