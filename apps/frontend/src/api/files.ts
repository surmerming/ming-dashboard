import { apiFetch } from '../lib/api';
import type { FileSearchResult } from '../types';

type FileHitDto = {
  id: string;
  path: string;
  relative_path: string;
  file_name: string;
  extension: string;
  modified_at: string;
  snippet?: string;
};

export type FileRoot = {
  id: string;
  path: string;
};

export type IndexSummary = {
  status: string;
  scanned: number;
  indexed: number;
};

export type DirectoryEntry = {
  name: string;
  path: string;
};

export type DirectoryListing = {
  path: string;
  parent: string | null;
  directories: DirectoryEntry[];
  shortcuts: DirectoryEntry[];
};

export type FilePreview = {
  id: string;
  name: string;
  path: string;
  extension: string;
  content: string;
};

export function shortenHome(directory: string) {
  return directory.replace(/^\/(Users|home)\/[^/]+/, '~');
}

function toFileResult(dto: FileHitDto): FileSearchResult {
  const separator = dto.path.lastIndexOf('/');
  const directory = separator > 0 ? dto.path.slice(0, separator) : dto.path;
  return {
    id: dto.id,
    name: dto.file_name,
    path: dto.path,
    directory: shortenHome(directory),
    extension: dto.extension.replace(/^\./, '').toLowerCase(),
    modifiedAt: dto.modified_at,
    snippet: dto.snippet || '',
  };
}

export async function searchFiles(query: string) {
  const params = new URLSearchParams({ q: query });
  const items = (await apiFetch<FileHitDto[]>(`/api/files/search?${params}`)).map(toFileResult);
  return items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export function listFileRoots() {
  return apiFetch<FileRoot[]>('/api/files/roots');
}

export function browseDirectories(path?: string) {
  const query = path ? `?path=${encodeURIComponent(path)}` : '';
  return apiFetch<DirectoryListing>(`/api/files/directories${query}`);
}

export function chooseDirectoryViaBackend() {
  return apiFetch<{ path: string | null; cancelled: boolean }>('/api/files/choose-directory', { method: 'POST' });
}

export function chooseFilesViaBackend() {
  return apiFetch<{ paths: string[]; cancelled: boolean }>('/api/files/choose-files', { method: 'POST' });
}

export function fetchFilePreview(id: string) {
  return apiFetch<FilePreview>(`/api/files/${encodeURIComponent(id)}/content`);
}

export function openLocalFile(id: string) {
  return apiFetch<{ id: string; status: string }>(`/api/files/${encodeURIComponent(id)}/open`, { method: 'POST' });
}

export function deleteFile(id: string) {
  return apiFetch<{ id: string; status: string }>(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function addFileRoot(path: string) {
  return apiFetch<FileRoot>('/api/files/roots', { method: 'POST', body: JSON.stringify({ path }) });
}

export function removeFileRoot(id: string) {
  return apiFetch<{ id: string; status: string }>(`/api/files/roots/${id}`, { method: 'DELETE' });
}

export function indexFiles() {
  return apiFetch<IndexSummary>('/api/files/index', { method: 'POST' });
}
