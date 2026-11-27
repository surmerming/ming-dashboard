import * as bundledReact from 'react';
import { mountApp } from '../embed';
import { DASHBOARD_ICON_SHAPES } from './dashboardIcon';

type RequireFn = (id: string) => unknown;

type HostReact = {
  createElement: (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => unknown;
  useRef: <T>(initial: T) => { current: T };
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => void;
};

type SlotContext = {
  slots: {
    inject: (name: string, callback: () => void) => void;
    register: (options: Record<string, unknown>, component: unknown) => void;
  };
};

type ModuleLoader = {
  load: (definition: { id: string; factory: (require?: RequireFn) => unknown }) => void;
};

/** 宿主渲染侧必须使用宿主提供的 React，插件自带 React 创建的元素会被宿主判为非法子节点。 */
function resolveReact(require?: RequireFn): HostReact {
  try {
    const hostReact = require?.('react') as HostReact | undefined;
    if (hostReact && typeof hostReact.createElement === 'function') return hostReact;
  } catch {
    // 宿主未提供 require 时回退到插件内置 React
  }
  return bundledReact as unknown as HostReact;
}

function createPlugin(React: HostReact) {
  const Panel = () => {
    const hostRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      const mounted = mountApp(host);
      return () => mounted.unmount();
    }, []);

    return React.createElement('div', {
      ref: hostRef,
      className: 'ming-dashboard-panel',
      style: { display: 'flex', width: '100%', height: '100%', minHeight: 0 },
    });
  };

  const Icon = (props?: { size?: number }) => {
    const size = props?.size ?? 18;
    return React.createElement(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      ...DASHBOARD_ICON_SHAPES.map((shape, index) => React.createElement(shape.tag, { key: index, ...shape.attrs })),
    );
  };

  return {
    isPlugin: true,
    inject: ['slots'],
    apply(ctx: SlotContext) {
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register({ name: 'sidebar.panellist', id: 'dsh-ming-dashboard', order: 8, label: '我的工作台' }, Icon),
      );
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'dsh-ming-dashboard' }, Panel));
    },
  };
}

(window as unknown as { __ModuleLoader__: ModuleLoader }).__ModuleLoader__.load({
  id: '@local/dsh-ming-dashboard',
  factory: (require) => createPlugin(resolveReact(require)),
});
