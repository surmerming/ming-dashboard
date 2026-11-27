import { useEffect, useState } from 'react';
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
import { Icon } from '../Icon';
import { fetchFilePreview, openLocalFile, shortenHome } from '../../api/files';
import type { FileSearchResult } from '../../types';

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

const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown']);
const HTML_EXTENSIONS = new Set(['html', 'htm']);
const LANGUAGE_BY_EXTENSION: Record<string, string> = {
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
const PREVIEWABLE = new Set([...MARKDOWN_EXTENSIONS, ...HTML_EXTENSIONS, ...Object.keys(LANGUAGE_BY_EXTENSION)]);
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

function markdownDocument(markdown: string) {
  const body = marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${githubTheme}${MARKDOWN_STYLE}</style></head><body>${body}</body></html>`;
}

const CODE_STYLE = `
  body { margin: 0; background: #fff; }
  pre { margin: 0; padding: 20px 24px 40px; }
  pre code.hljs { padding: 0; background: transparent; font: 12.5px/1.7 SFMono-Regular, Menlo, Consolas, monospace; tab-size: 2; }
`;

function codeDocument(code: string, extension: string) {
  const highlighted = highlightCode(code, LANGUAGE_BY_EXTENSION[extension] ?? '');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${githubTheme}${CODE_STYLE}</style></head><body><pre><code class="hljs">${highlighted}</code></pre></body></html>`;
}

type Props = {
  file: FileSearchResult;
  onAddToAgent: () => void;
  onNotice: (message: string) => void;
  onClose: () => void;
};

type PreviewState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; extension: string; content: string };

export function FilePreviewModal({ file, onAddToAgent, onNotice, onClose }: Props) {
  const [state, setState] = useState<PreviewState>({ status: 'loading' });
  const [fullscreen, setFullscreen] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (fullscreen) setFullscreen(false);
      else onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [fullscreen, onClose]);

  useEffect(() => {
    if (!PREVIEWABLE.has(file.extension)) {
      setState({ status: 'error', message: '暂不支持预览该文件类型，目前支持 Markdown、HTML、纯文本和常见代码文件。' });
      return;
    }
    let alive = true;
    setState({ status: 'loading' });
    fetchFilePreview(file.id)
      .then((preview) => {
        if (alive) setState({ status: 'ready', extension: preview.extension, content: preview.content });
      })
      .catch(() => {
        if (alive) setState({ status: 'error', message: '预览失败，请确认文件仍然存在后重试。' });
      });
    return () => {
      alive = false;
    };
  }, [file.id, file.extension]);

  const directory = file.path.slice(0, Math.max(file.path.lastIndexOf('/'), 0));
  const documentSource =
    state.status === 'ready'
      ? MARKDOWN_EXTENSIONS.has(state.extension)
        ? markdownDocument(state.content)
        : HTML_EXTENSIONS.has(state.extension)
          ? state.content
          : codeDocument(state.content, state.extension)
      : '';

  async function openInBrowser() {
    if (state.status !== 'ready' || opening) return;
    setOpening(true);
    try {
      await openLocalFile(file.id);
    } catch {
      onNotice('打开失败，请确认文件仍然存在且后端服务已启动');
    } finally {
      setOpening(false);
    }
  }

  return (
    <div
      className={`modal-mask${fullscreen ? ' preview-mask-full' : ''}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`preview-modal${fullscreen ? ' fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-modal-title"
      >
        <header className="modal-header preview-header">
          <div className="preview-title">
            <h2 id="preview-modal-title">{file.name}</h2>
            <p title={file.path}>{shortenHome(directory)}</p>
          </div>
          <div className="preview-actions">
            {state.status === 'ready' && (
              <button className="small-button" title="用本地文件地址在浏览器打开" disabled={opening} onClick={() => void openInBrowser()}>
                {opening ? '打开中…' : '浏览器打开'}
              </button>
            )}
            <button className="small-button" onClick={onAddToAgent}>
              加入 Agent
            </button>
            <button className="small-button" onClick={() => setFullscreen((value) => !value)}>
              {fullscreen ? '退出全屏' : '全屏'}
            </button>
            <button className="icon-button" aria-label="关闭预览" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
        </header>
        <div className="preview-body">
          {state.status === 'loading' && <p className="preview-hint">正在加载预览…</p>}
          {state.status === 'error' && <p className="preview-hint">{state.message}</p>}
          {state.status === 'ready' && <iframe className="preview-frame" title={file.name} sandbox="" srcDoc={documentSource} />}
        </div>
      </section>
    </div>
  );
}
