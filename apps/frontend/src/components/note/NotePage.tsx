import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import DOMPurify from 'dompurify';
import { Icon } from '../Icon';
import { renderMarkdown } from '../../lib/previewDocument';
import { pickDirectory } from '../../host';
import { listNotes, saveNote, deleteNote, migrateNotes, moveLegacyNotes, type NoteFile } from '../../api/notes';

type Note = NoteFile;

type NoteFilter = 'all' | 'todo' | 'done';

const KEY = 'ming_quick_notes'; // 旧 localStorage 数据（迁移用）
const SPACE_KEY = 'ming_note_space'; // 所选保存空间路径
const MIGRATED_KEY = 'ming_note_migrated';

const seed: Note[] = [
  {
    id: 'seed-1',
    done: false,
    created: '2026-11-29 14:32',
    updated: '2026-11-29 14:32',
    content:
      '# 随手记功能收尾清单\n\n' +
      '- [x] Markdown 工具栏与编辑/预览切换\n' +
      '- [x] 剪贴板图片粘贴（Ctrl+V）\n' +
      '- [ ] 本地存储容量提示优化\n' +
      '- [ ] 历史记录按状态筛选\n\n' +
      '> 没有时间限制，想到什么记什么。',
  },
  {
    id: 'seed-2',
    done: true,
    created: '2026-11-29 11:08',
    updated: '2026-11-29 11:20',
    content:
      '## 上午的灵感\n\n图片处理工具已经改成和工作台一致的蓝色主题，视觉上统一多了。\n\n`Ctrl+V` 粘贴图片这个交互很顺手，后面可以考虑支持直接拖入文件。',
  },
  {
    id: 'seed-3',
    done: false,
    created: '2026-11-28 17:45',
    updated: '2026-11-28 17:45',
    content:
      '读书笔记：长期主义\n\n**复利**不只是资金，也包括认知和人脉。每天看起来很小的进步，拉长到十年就是巨大的差距。\n\n' +
      '1. 持续做有积累的事\n2. 减少低价值的重复劳动\n3. 定期回顾方向是否正确',
  },
  {
    id: 'seed-4',
    done: true,
    created: '2026-11-28 09:15',
    updated: '2026-11-28 09:31',
    content:
      '## 周会要点\n\n- 首页只保留一个番茄钟入口\n- 日历统一改名为「日程」\n- 压缩 / 去水印 / 抠图 归入工具箱「图片处理」\n\n---\n\n待确认：随手记是否需要同步到云端。',
  },
  {
    id: 'seed-5',
    done: false,
    created: '2026-11-27 20:03',
    updated: '2026-11-27 20:03',
    content:
      '一个想法：把「办公 Agent」和历史随手记打通，让 AI 能从过去的记录里找上下文。\n\n```js\nconst notes = localStorage.getItem("ming_quick_notes");\n// 作为上下文传给 DeepSeek\n```',
  },
];

const now = () =>
  new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-').slice(0, 16);

function noteSummary(md: string) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[图片]')
    .replace(/[#*`>\-\[\]()!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

const FILTERS: { key: NoteFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'todo', label: '未处理' },
  { key: 'done', label: '已完成' },
];

const PREVIEW_OPTS = {
  USE_PROFILES: { html: true } as const,
  FORBID_TAGS: ['style', 'form'],
  FORBID_ATTR: ['style'],
};

export function NotePage({ showToast }: { showToast: (m: string) => void }) {
  const [space, setSpace] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SPACE_KEY);
    } catch {
      return null;
    }
  });
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(false);
  const [migrateAvailable, setMigrateAvailable] = useState(false);
  const [legacyCount, setLegacyCount] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [done, setDone] = useState(false);
  const [preview, setPreview] = useState(false);
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [hint, setHint] = useState('新建随手记 · 无时间限制');
  const taRef = useRef<HTMLTextAreaElement>(null);

  const loadNotes = async () => {
    if (!space) {
      setNotes([]);
      return;
    }
    setLoading(true);
    try {
      const res = await listNotes(space);
      setNotes(res.notes);
      setLegacyCount(res.legacy_count || 0);
    } catch (e) {
      showToast('加载笔记失败：' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // 所选空间变化时重新扫描文件列表，并检测是否有未迁移的本地旧数据
  useEffect(() => {
    loadNotes();
    try {
      const has = !!localStorage.getItem(KEY) && localStorage.getItem(MIGRATED_KEY) !== '1';
      setMigrateAvailable(has);
    } catch {
      setMigrateAvailable(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space]);

  const sorted = useMemo(
    () => [...notes].sort((a, b) => b.updated.localeCompare(a.updated)),
    [notes],
  );
  const visible = useMemo(
    () => (filter === 'all' ? sorted : sorted.filter((n) => (n.done ? 'done' : 'todo') === filter)),
    [sorted, filter],
  );

  const open = (n: Note) => {
    setActive(n.id);
    setDraft(n.content);
    setDone(n.done);
    setPreview(false);
    setHint(`保存于 ${n.updated} · 创建于 ${n.created}`);
  };
  const create = () => {
    setActive('new');
    setDraft('');
    setDone(false);
    setPreview(false);
    setHint('新建随手记 · 无时间限制');
  };
  const save = async () => {
    if (!space) return;
    if (!draft.trim()) {
      showToast('内容为空，未保存');
      return;
    }
    const t = now();
    const existing = active && active !== 'new' ? notes.find((n) => n.id === active) : undefined;
    const id = existing?.id || String(Date.now());
    const note: Note = {
      id,
      content: draft,
      done,
      created: existing?.created || t,
      updated: t,
      filename: existing?.filename,
    };
    try {
      const res = await saveNote(space, existing?.filename || null, note);
      setNotes((prev) => {
        const next = [...prev];
        const idx = next.findIndex((n) => n.id === id);
        const saved = { ...note, filename: res.filename };
        if (idx >= 0) next[idx] = saved;
        else next.unshift(saved);
        return next;
      });
      setActive(null);
      setDraft('');
      setHint(`已保存 · ${t} · 无时间限制`);
      showToast(`已保存到空间：${res.filename}`);
    } catch (e) {
      showToast('保存失败：' + (e as Error).message);
    }
  };
  const cancel = () => {
    setActive(null);
    setDraft('');
    setHint('新建随手记 · 无时间限制');
  };
  const del = async (id: string) => {
    if (!space) return;
    const target = notes.find((n) => n.id === id);
    if (!target?.filename) return;
    try {
      await deleteNote(space, target.filename);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (active === id) cancel();
    } catch (e) {
      showToast('删除失败：' + (e as Error).message);
    }
  };
  const toggle = async (id: string) => {
    if (!space) return;
    const target = notes.find((n) => n.id === id);
    if (!target) return;
    const t = now();
    const updated: Note = { ...target, done: !target.done, updated: t };
    try {
      await saveNote(space, target.filename || null, updated);
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...updated, filename: n.filename } : n)));
      if (active === id) setDone((d) => !d);
    } catch (e) {
      showToast('更新失败：' + (e as Error).message);
    }
  };
  const chooseSpace = async () => {
    try {
      const result = await pickDirectory();
      if (result.status === 'picked' && result.path) {
        localStorage.setItem(SPACE_KEY, result.path);
        setSpace(result.path);
        showToast('已选择保存空间');
      } else if (result.status === 'unavailable') {
        showToast('当前环境无法打开目录选择对话框');
      }
    } catch (e) {
      showToast('选择空间失败：' + (e as Error).message);
    }
  };
  const doMigrate = async () => {
    if (!space) return;
    let legacy: Note[] = [];
    try {
      legacy = JSON.parse(localStorage.getItem(KEY) || 'null') || [];
    } catch {
      legacy = [];
    }
    if (!legacy.length) legacy = seed;
    try {
      const res = await migrateNotes(space, legacy);
      localStorage.setItem(MIGRATED_KEY, '1');
      setMigrateAvailable(false);
      showToast(`已迁移 ${res.count} 条笔记到当前空间`);
      loadNotes();
    } catch (e) {
      showToast('迁移失败：' + (e as Error).message);
    }
  };
  const doMoveLegacy = async () => {
    if (!space) return;
    try {
      const res = await moveLegacyNotes(space);
      setLegacyCount(0);
      showToast(`已移入 ${res.moved} 条笔记到 QuickNote`);
      loadNotes();
    } catch (e) {
      showToast('移入失败：' + (e as Error).message);
    }
  };

  const wrap = (before: string, after: string) => {
    setPreview(false);
    const el = taRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const sel = el.value.slice(s, e) || '文本';
    const next = el.value.slice(0, s) + before + sel + after + el.value.slice(e);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + sel.length);
    });
  };
  const linePrefix = (prefix: string) => {
    setPreview(false);
    const el = taRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const lineStart = el.value.lastIndexOf('\n', s - 1) + 1;
    const next = el.value.slice(0, lineStart) + prefix + el.value.slice(lineStart);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = s + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  };
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const it of Array.from(items)) {
      if (it.type.indexOf('image') === 0) {
        e.preventDefault();
        const file = it.getAsFile();
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const el = taRef.current;
          if (!el) return;
          const tag = `![粘贴图片](${reader.result})`;
          const s = el.selectionStart;
          const en = el.selectionEnd;
          const next = el.value.slice(0, s) + tag + el.value.slice(en);
          setDraft(next);
          requestAnimationFrame(() => {
            el.focus();
            const pos = s + tag.length;
            el.setSelectionRange(pos, pos);
          });
        };
        reader.readAsDataURL(file);
        return;
      }
    }
  };

  const previewHtml = useMemo(() => {
    if (!draft.trim()) return '';
    return DOMPurify.sanitize(renderMarkdown(draft), PREVIEW_OPTS);
  }, [draft]);

  const countLabel =
    filter === 'all' ? `${notes.length} 条` : `${visible.length}/${notes.length} 条`;
  const emptyText =
    filter === 'all'
      ? '还没有随手记，保存后会出现在这里'
      : `没有「${filter === 'done' ? '已完成' : '未处理'}」的随手记`;

  return (
    <section className="page note-page">
      <div className="page-heading">
        <div>
          <h1>随手记</h1>
          <p>一个轻量 Markdown 编辑器，文本与图片可直接粘贴，以 .md 文件保存到所选空间。</p>
        </div>
        {space && (
          <div className="note-space-info">
            <Icon name="folder" small />
            <span className="note-space-path" title={space}>
              {space}
            </span>
            <button className="btn ghost sm" onClick={chooseSpace}>
              更换空间
            </button>
          </div>
        )}
      </div>
      {!space ? (
        <div className="card note-empty-space">
          <div className="note-empty">
            请先选择一个本地空间，随手记将以 .md 文件形式保存在该目录下。
          </div>
          <button className="btn primary" onClick={chooseSpace}>
            <Icon name="folder" />
            选择保存空间
          </button>
        </div>
      ) : (
      <div className={`note-shell ${active ? 'is-editing' : ''}`}>
        {active && (
          <div className="card note-editor">
            <div className="note-actions">
              <button className="btn ghost sm" onClick={create}>
                <Icon name="plus" />
                新建
              </button>
              <button className="btn ghost sm" onClick={() => setDone((d) => !d)}>
                {done ? '标记为未处理' : '标记已完成'}
              </button>
              <span className={`note-badge ${done ? 'done' : ''}`}>
                {done ? '已完成' : '未处理'}
              </span>
            </div>
            <div className="note-toolbar">
              <button type="button" title="加粗" onClick={() => wrap('**', '**')}>
                <b>B</b>
              </button>
              <button type="button" title="斜体" onClick={() => wrap('*', '*')}>
                <i>I</i>
              </button>
              <button type="button" title="行内代码" onClick={() => wrap('`', '`')}>
                <code>{'</>'}</code>
              </button>
              <button type="button" title="链接" onClick={() => wrap('[', '](https://)')}>
                🔗
              </button>
              <span className="sep" />
              <button type="button" title="标题" onClick={() => linePrefix('# ')}>
                <em>H1</em>
              </button>
              <button type="button" title="列表" onClick={() => linePrefix('- ')}>
                ≡
              </button>
              <button type="button" title="引用" onClick={() => linePrefix('> ')}>
                ❝
              </button>
              <span className="sep" />
              <button
                type="button"
                title="粘贴图片（在编辑区按 Ctrl+V）"
                onClick={() => showToast('在编辑区按 Ctrl+V 即可粘贴剪贴板图片')}
              >
                <Icon name="image" small />
              </button>
              <button type="button" title="插入分割线" onClick={() => linePrefix('---')}>
                ―
              </button>
              <div className="tool-state">
                <div className="note-tabs">
                  <button className={!preview ? 'selected' : ''} onClick={() => setPreview(false)}>
                    编辑
                  </button>
                  <button className={preview ? 'selected' : ''} onClick={() => setPreview(true)}>
                    预览
                  </button>
                </div>
              </div>
            </div>
            {preview ? (
              draft.trim() ? (
                <div className="note-preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
              ) : (
                <div className="note-preview">
                  <div className="empty">暂无内容，切换到「编辑」开始记录，或直接 Ctrl+V 粘贴图片。</div>
                </div>
              )
            ) : (
              <textarea
                ref={taRef}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={onPaste}
                placeholder={'# 记录点什么…\n\n支持 Markdown，可直接 Ctrl+V 粘贴图片。'}
              />
            )}
            <div className="note-footer">
              <span>{hint}</span>
              <button className="btn ghost sm" onClick={cancel}>
                取消
              </button>
              <button className="btn primary sm" onClick={save}>
                保存
              </button>
            </div>
          </div>
        )}
        <div className="card note-history">
          <div className="card-title">
            <div className="note-history-head">
              <span>
                历史记录 <small>{countLabel}</small>
              </span>
              <div className="note-filter">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={filter === f.key ? 'on' : ''}
                    onClick={() => setFilter(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn primary sm" onClick={create}>
              <Icon name="plus" />
              新建随手记
            </button>
          </div>
          {migrateAvailable && (
            <div className="note-migrate">
              <span>检测到本地旧笔记，可一键迁移到当前空间。</span>
              <button className="btn primary sm" onClick={doMigrate}>
                迁移
              </button>
            </div>
          )}
          {legacyCount > 0 && (
            <div className="note-migrate">
              <span>检测到 {legacyCount} 条旧笔记在空间根目录，是否移入 QuickNote 文件夹？</span>
              <button className="btn primary sm" onClick={doMoveLegacy}>
                移入
              </button>
            </div>
          )}
          {visible.length === 0 ? (
            <div className="note-empty">{emptyText}</div>
          ) : (
            visible.map((n) => (
              <article
                key={n.id}
                className={`note-card ${active === n.id ? 'active' : ''}`}
                onClick={() => open(n)}
              >
                <header>
                  <b>{n.updated}</b>
                  <div>
                    <button
                      type="button"
                      className="icon-button"
                      title={n.done ? '标记为未处理' : '标记已完成'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(n.id);
                      }}
                    >
                      <Icon name={n.done ? 'check' : 'square'} small />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title="删除"
                      onClick={(e) => {
                        e.stopPropagation();
                        del(n.id);
                      }}
                    >
                      <Icon name="trash" small />
                    </button>
                  </div>
                </header>
                <p>{noteSummary(n.content) || '（图片内容）'}</p>
                <span className={`note-badge ${n.done ? 'done' : ''}`}>
                  {n.done ? '已完成' : '未处理'}
                </span>
              </article>
            ))
          )}
        </div>
      </div>
      )}
    </section>
  );
}
