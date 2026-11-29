import { apiFetch } from '../lib/api';

export interface NoteFile {
  id: string;
  content: string;
  done: boolean;
  created: string;
  updated: string;
  /** 仅列表返回时存在；保存时可传旧文件名以处理重命名 */
  filename?: string;
}

/** 扫描所选空间 QuickNote 子目录下的 .md 文件；legacy_count 为散落在空间根目录的旧笔记数。 */
export function listNotes(dir: string) {
  return apiFetch<{ dir: string; notes: NoteFile[]; legacy_count: number }>(
    `/api/notes/list?dir=${encodeURIComponent(dir)}`,
  );
}

/** 写入（新建或覆盖）一条笔记到所选空间；首行变化导致文件名变化时会自动删旧文件。 */
export function saveNote(dir: string, filename: string | null, note: NoteFile) {
  return apiFetch<{ filename: string; dir: string }>('/api/notes/save', {
    method: 'POST',
    body: JSON.stringify({ dir, filename, note }),
  });
}

/** 从所选空间删除一条笔记文件。 */
export function deleteNote(dir: string, filename: string) {
  return apiFetch<{ status: string; filename: string }>(
    `/api/notes/delete?dir=${encodeURIComponent(dir)}&filename=${encodeURIComponent(filename)}`,
    { method: 'DELETE' },
  );
}

/** 把 localStorage 里的旧笔记一次性迁移到所选空间。 */
export function migrateNotes(dir: string, notes: NoteFile[]) {
  return apiFetch<{ dir: string; results: { id: string; filename: string }[]; count: number }>(
    '/api/notes/migrate',
    { method: 'POST', body: JSON.stringify({ dir, notes }) },
  );
}

/** 把所选空间根目录下遗留的旧 .md 笔记移动到 QuickNote 子目录。 */
export function moveLegacyNotes(dir: string) {
  return apiFetch<{ dir: string; moved: number }>('/api/notes/move-legacy', {
    method: 'POST',
    body: JSON.stringify({ dir }),
  });
}
