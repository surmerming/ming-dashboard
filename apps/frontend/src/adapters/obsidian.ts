import { addIcon, ItemView, Plugin } from 'obsidian';
import type { WorkspaceLeaf } from 'obsidian';
import { mountApp } from '../embed';
import type { MountedApp } from '../embed';
import { registerDirectoryPicker } from '../host';
import type { DirectoryPickResult } from '../host';
import { DASHBOARD_ICON_ID, DASHBOARD_ICON_SVG_BODY } from './dashboardIcon';

declare const require: (id: string) => unknown;

type ElectronDialog = {
  showOpenDialog: (options: { properties: string[] }) => Promise<{ canceled: boolean; filePaths: string[] }> | void;
};

function electronDialog(): ElectronDialog | null {
  try {
    const electron = require('electron') as { remote?: { dialog?: ElectronDialog } };
    if (electron?.remote?.dialog) return electron.remote.dialog;
  } catch {
    // 当前 Obsidian 版本可能禁用了 remote，继续尝试 @electron/remote
  }
  try {
    const remote = require('@electron/remote') as { dialog?: ElectronDialog } | undefined;
    if (remote?.dialog) return remote.dialog;
  } catch {
    // 无可用 Electron 对话框，回退到后端代开系统对话框
  }
  return null;
}

const VIEW_TYPE = 'obs-ming-dashboard-view';

class MingDashboardView extends ItemView {
  private mounted: MountedApp | null = null;

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return '我的工作台';
  }

  getIcon() {
    return DASHBOARD_ICON_ID;
  }

  async onOpen() {
    this.contentEl.addClass('ming-dashboard-view');
    this.contentEl.style.padding = '0';
    this.contentEl.style.height = '100%';
    this.mounted = mountApp(this.contentEl);
  }

  async onClose() {
    this.mounted?.unmount();
    this.mounted = null;
  }
}

export default class MingDashboardPlugin extends Plugin {
  async onload() {
    addIcon(DASHBOARD_ICON_ID, DASHBOARD_ICON_SVG_BODY);

    const dialog = electronDialog();
    if (dialog) {
      registerDirectoryPicker(async (): Promise<DirectoryPickResult> => {
        try {
          const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
          if (!result || result.canceled || result.filePaths.length === 0) return { status: 'cancelled' };
          return { status: 'picked', path: result.filePaths[0] };
        } catch {
          return { status: 'unavailable' };
        }
      });
    }

    this.registerView(VIEW_TYPE, (leaf) => new MingDashboardView(leaf));
    this.addRibbonIcon(DASHBOARD_ICON_ID, '打开我的工作台', () => {
      void this.activateView();
    });
    this.addCommand({
      id: 'open-ming-dashboard',
      name: '打开我的工作台',
      callback: () => {
        void this.activateView();
      },
    });
  }

  async activateView() {
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
}
