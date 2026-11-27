import { access } from 'node:fs/promises';
const checks = [
  ['frontend', 'apps/frontend'],
  ['backend', 'apps/backend'],
  ['harness target', process.env.MING_HARNESS_DIR || '/Users/aiming/Documents/deepseek-harness/default-workspace'],
  ['obsidian target', process.env.MING_OBSIDIAN_PLUGINS_DIR || '/Users/aiming/Documents/workspace/obsidian/my-obsidian/.obsidian/plugins'],
];
for (const [n, p] of checks) {
  try {
    await access(p);
    console.log(`OK ${n}: ${p}`);
  } catch {
    console.log(`MISS ${n}: ${p}`);
  }
}
