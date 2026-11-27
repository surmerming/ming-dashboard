import { chooseDirectoryViaBackend, chooseFilesViaBackend } from './api/files';

export type DirectoryPickResult = { status: 'picked'; path: string } | { status: 'cancelled' } | { status: 'unavailable' };

export type FilesPickResult = { status: 'picked'; paths: string[] } | { status: 'cancelled' } | { status: 'unavailable' };

type DirectoryPicker = () => Promise<DirectoryPickResult>;
type FilesPicker = () => Promise<FilesPickResult>;

let hostPicker: DirectoryPicker | null = null;

/** 由宿主适配层（如 Obsidian）注册原生目录选择能力。 */
export function registerDirectoryPicker(picker: DirectoryPicker) {
  hostPicker = picker;
}

function harnessPicker(): DirectoryPicker | null {
  const api = (window as unknown as { __DSH_DIRECTORY_PICKER__?: { pick?: () => Promise<string | null> } }).__DSH_DIRECTORY_PICKER__;
  if (!api || typeof api.pick !== 'function') return null;
  return async () => {
    try {
      const path = await api.pick!();
      return path ? { status: 'picked', path } : { status: 'cancelled' };
    } catch {
      return { status: 'unavailable' };
    }
  };
}

const backendPicker: DirectoryPicker = async () => {
  try {
    const result = await chooseDirectoryViaBackend();
    return result.path ? { status: 'picked', path: result.path } : { status: 'cancelled' };
  } catch {
    return { status: 'unavailable' };
  }
};

/**
 * 依次尝试宿主原生能力：
 * Obsidian/Electron 注册的选择器 → Harness 主 frame 的目录选择 → 本地后端代开系统对话框。
 */
export async function pickDirectory(): Promise<DirectoryPickResult> {
  const candidates = [hostPicker, harnessPicker(), backendPicker].filter((picker): picker is DirectoryPicker => Boolean(picker));
  for (const picker of candidates) {
    const result = await picker();
    if (result.status !== 'unavailable') return result;
  }
  return { status: 'unavailable' };
}

const backendFilesPicker: FilesPicker = async () => {
  try {
    const result = await chooseFilesViaBackend();
    return result.paths.length > 0 ? { status: 'picked', paths: result.paths } : { status: 'cancelled' };
  } catch {
    return { status: 'unavailable' };
  }
};

/** 打开系统文件选择框，返回选中的本地文件路径。 */
export function pickFiles(): Promise<FilesPickResult> {
  return backendFilesPicker();
}
