import { lstat, mkdir, rm, symlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname),
  source = join(root, 'adapters/deepseek-harness/build'),
  target = join(process.env.MING_HARNESS_DIR || '/Users/aiming/Documents/deepseek-harness/default-workspace', 'dsh-ming-dashboard'),
  unlink = process.argv.includes('--unlink');
try {
  const s = await lstat(target);
  if (!s.isSymbolicLink()) throw Error(`Refusing to replace non-symlink: ${target}`);
  await rm(target);
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
if (!unlink) {
  await mkdir(resolve(target, '..'), { recursive: true });
  await symlink(source, target, 'dir');
  console.log(`${target} -> ${source}`);
} else console.log(`Removed ${target}`);
