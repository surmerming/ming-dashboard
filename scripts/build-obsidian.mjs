import { cp, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const adapter = join(root, 'adapters/obsidian');

execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'vite.obsidian.config.ts'], {
  cwd: join(root, 'apps/frontend'),
  stdio: 'inherit',
});

const out = join(adapter, 'build');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(adapter, 'build-output/main.js'), join(out, 'main.js'));
await cp(join(adapter, 'manifest.json'), join(out, 'manifest.json'));
await cp(join(adapter, 'styles.css'), join(out, 'styles.css'));
await rm(join(adapter, 'build-output'), { recursive: true, force: true });
console.log(`Obsidian build ready: ${out}`);
