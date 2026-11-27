import { cp, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const adapter = join(root, 'adapters/deepseek-harness');

execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'vite.harness.config.ts'], {
  cwd: join(root, 'apps/frontend'),
  stdio: 'inherit',
});

const out = join(adapter, 'build');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(root, 'apps/frontend/dist'), join(out, 'web-dist'), { recursive: true });
await cp(join(adapter, 'build-client/client.js'), join(out, 'client.js'));
await cp(join(adapter, 'package.json'), join(out, 'package.json'));
await cp(join(adapter, 'cordis.patch.yml'), join(out, 'cordis.patch.yml'));
await cp(join(adapter, 'lib'), join(out, 'lib'), { recursive: true });
await rm(join(adapter, 'build-client'), { recursive: true, force: true });
console.log(`Harness build ready: ${out}`);
