import { lstat, mkdir, rm, symlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname),
  source = join(root, 'adapters/obsidian/build'),
  dir = process.env.MING_OBSIDIAN_PLUGINS_DIR || '/Users/aiming/Documents/workspace/obsidian/my-obsidian/.obsidian/plugins',
  target = join(dir, process.env.MING_OBSIDIAN_PLUGIN_ID || 'obs-ming-dashboard'),
  unlink = process.argv.includes('--unlink');
try {
  const s = await lstat(target);
  if (!s.isSymbolicLink()) throw Error(`Refusing to replace non-symlink: ${target}`);
  await rm(target);
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
if (!unlink) {
  await mkdir(dir, { recursive: true });
  await symlink(source, target, 'dir');
  console.log(`${target} -> ${source}`);
} else console.log(`Removed ${target}`);
