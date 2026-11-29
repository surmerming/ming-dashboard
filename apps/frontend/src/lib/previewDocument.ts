import { marked } from 'marked';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import yaml from 'highlight.js/lib/languages/yaml';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import java from 'highlight.js/lib/languages/java';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import ini from 'highlight.js/lib/languages/ini';
import githubTheme from 'highlight.js/styles/github.css?inline';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('json', json);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('java', java);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('ini', ini);

export const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown']);
export const HTML_EXTENSIONS = new Set(['html', 'htm']);
export const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  txt: 'plaintext',
  csv: 'plaintext',
  py: 'python',
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'ini',
  sh: 'bash',
  zsh: 'bash',
  css: 'css',
  xml: 'xml',
  sql: 'sql',
  java: 'java',
  go: 'go',
  rs: 'rust',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
};
const LANGUAGE_ALIASES: Record<string, string> = {
  tsx: 'typescript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  yml: 'yaml',
  sh: 'bash',
  zsh: 'bash',
  shell: 'bash',
  console: 'bash',
  terminal: 'bash',
  'shell-session': 'bash',
  toml: 'ini',
  'c++': 'cpp',
  text: 'plaintext',
  none: 'plaintext',
};

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCode(code: string, rawLanguage: string) {
  const candidate = LANGUAGE_ALIASES[rawLanguage.toLowerCase()] ?? rawLanguage.toLowerCase();
  return candidate && hljs.getLanguage(candidate) ? hljs.highlight(code, { language: candidate }).value : escapeHtml(code);
}

marked.use({
  renderer: {
    code({ text, lang }) {
      return `<pre><code class="hljs">${highlightCode(text, lang ?? '')}</code></pre>`;
    },
  },
});

const MARKDOWN_STYLE = `
  body { margin: 0; padding: 28px 32px 48px; color: #202124; background: #fff; font: 14px/1.75 -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
  h1, h2, h3, h4, h5, h6 { margin: 1.4em 0 .6em; line-height: 1.4; font-weight: 600; }
  h1 { font-size: 24px; border-bottom: 1px solid #e8eaed; padding-bottom: .3em; }
  h2 { font-size: 19px; } h3 { font-size: 16px; } h4 { font-size: 14px; }
  h1:first-child, h2:first-child { margin-top: 0; }
  p, ul, ol, blockquote, pre, table { margin: 0 0 1em; }
  a { color: #1a73e8; text-decoration: none; } a:hover { text-decoration: underline; }
  img { max-width: 100%; }
  code { padding: 1px 5px; font: 12px/1.6 SFMono-Regular, Menlo, Consolas, monospace; background: #f1f3f4; border-radius: 4px; }
  pre { padding: 12px 14px; overflow-x: auto; background: #f6f8fa; border-radius: 6px; }
  pre code { padding: 0; background: transparent; }
  .hljs { display: block; overflow-x: auto; padding: 0; color: inherit; background: transparent; }
  pre code.hljs { font: 12px/1.7 SFMono-Regular, Menlo, Consolas, monospace; tab-size: 2; }
  blockquote { margin-left: 0; padding: 2px 14px; color: #5f6368; border-left: 3px solid #dadce0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 7px 10px; text-align: left; border: 1px solid #dadce0; }
  th { background: #f6f8fa; font-weight: 600; }
  hr { height: 1px; margin: 1.6em 0; background: #e8eaed; border: 0; }
  input[type="checkbox"] { margin-right: 6px; }
  li { margin: .2em 0; }
`;

const CODE_STYLE = `
  body { margin: 0; background: #fff; }
  pre { margin: 0; padding: 20px 24px 40px; }
  pre code.hljs { padding: 0; background: transparent; font: 12.5px/1.7 SFMono-Regular, Menlo, Consolas, monospace; tab-size: 2; }
`;

export function renderMarkdown(markdown: string) {
  return marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;
}

function markdownDocument(markdown: string) {
  const body = renderMarkdown(markdown);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${githubTheme}${MARKDOWN_STYLE}</style></head><body>${body}</body></html>`;
}

function codeDocument(code: string, extension: string) {
  const highlighted = highlightCode(code, LANGUAGE_BY_EXTENSION[extension] ?? '');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${githubTheme}${CODE_STYLE}</style></head><body><pre><code class="hljs">${highlighted}</code></pre></body></html>`;
}

export function buildPreviewDocument(extension: string, content: string) {
  if (MARKDOWN_EXTENSIONS.has(extension)) return markdownDocument(content);
  if (HTML_EXTENSIONS.has(extension)) return content;
  return codeDocument(content, extension);
}
