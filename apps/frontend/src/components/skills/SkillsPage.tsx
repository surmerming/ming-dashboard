import { useEffect, useRef, useState } from 'react';
import { apiBaseUrl, apiFetch } from '../../lib/api';
import { Icon } from '../Icon';

type Installation = { id: string; platform: string; path: string; link: boolean };
const labels = { on: '已开启', manual: '仅手动', off: '已关闭', 'name-only': '仅显示名称', mixed: '多个状态', unknown: '状态未知' };
type Status = keyof typeof labels;
type Setting = { state: Status; options: Status[]; revision?: string };
type Skill = {
  states: Record<string, Setting>;
  installs: Installation[];
  name: string;
  display: string;
  description: string;
  platforms: string[];
};
type Catalog = { items: Skill[]; platforms: string[]; warnings: string[] };
type Selection = { skill: Skill; anchor: DOMRect };

const hints: Record<string, string> = {
  WorkBuddy: '新会话生效，账号同步可能影响其他设备。',
  Claude: '适用于 Claude Code。请在新会话中确认。',
  Qoder: '适用于 Qoder CLI。可运行 /skills reload 刷新。',
  Codex: '重启 Codex 后生效。同名的本地安装会一起更新。',
  豆包: '请先用 ⌘Q 完全退出豆包，保存后重新打开。',
};
function StateMenu({
  skill,
  platform,
  close,
  complete,
}: {
  skill: Skill;
  platform: string;
  close: () => void;
  complete: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { state, options, revision } = skill.states[platform];
  const [next, setNext] = useState<Status>(state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function save() {
    setBusy(true);
    try {
      const response = await fetch(`${await apiBaseUrl()}/api/skills/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: skill.name, platform, state: next, revision }),
      });
      const result = await response.json();
      if (!response.ok || result.state !== next) {
        setError(typeof result.detail === 'string' ? result.detail : '无法保存，请刷新后重试');
        setBusy(false);
        return;
      }
      complete(platform + ' · ' + labels[next] + '。' + (platform === '豆包' ? '请重新打开豆包。' : hints[platform]));
    } catch {
      setError('无法确认保存结果，请刷新检查');
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="skill-menu skill-state-menu"
      aria-labelledby="skill-state-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div>
        <strong id="skill-state-heading">
          {platform} · {skill.display}
        </strong>
        <p>用户级配置 · 当前{labels[state]}</p>
        {options.map((value) => (
          <label key={value}>
            <input type="radio" name="skill-state" checked={next === value} onChange={() => setNext(value)} disabled={busy} />
            <i data-status={value} />
            {labels[value]}
          </label>
        ))}
        <p>{!options.length ? '无法识别配置，暂不支持修改。' : hints[platform]}</p>
        {!!options.length && <small>保存前自动备份已有配置，不修改 SKILL.md。</small>}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} onClick={close}>
            {options.length ? '取消' : '关闭'}
          </button>
          {!!options.length && (
            <button disabled={busy || next === state} onClick={save}>
              {busy ? '保存中…' : '保存'}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}

function SkillDescription({ text }: { text: string }) {
  const preview = useRef<HTMLParagraphElement>(null);
  const [above, setAbove] = useState(false);

  useEffect(() => {
    const el = preview.current!;
    // Fit the literal three dots using the browser's actual wrapping and font metrics.
    const observer = new ResizeObserver(() => {
      el.textContent = text;
      if (el.scrollHeight <= el.clientHeight) return;
      const chars = Array.from(text);
      let low = 0;
      let high = chars.length;
      const shorten = (n: number) => chars.slice(0, n).join('').trimEnd() + '...';
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        el.textContent = shorten(mid);
        if (el.scrollHeight <= el.clientHeight) low = mid;
        else high = mid - 1;
      }
      el.textContent = shorten(low);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  function position(el: HTMLDivElement) {
    const bounds = el.getBoundingClientRect();
    setAbove(bounds.top > el.ownerDocument.documentElement.clientHeight - bounds.bottom);
  }

  return (
    <div
      className="skill-description"
      tabIndex={0}
      aria-label={text}
      onMouseEnter={(e) => position(e.currentTarget)}
      onFocus={(e) => position(e.currentTarget)}
    >
      <p ref={preview} aria-hidden="true" />
      <div role="tooltip" data-above={above}>
        {text}
      </div>
    </div>
  );
}

function UninstallMenu({ skill, close, complete }: { skill: Skill; close: () => void; complete: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  async function uninstall() {
    setBusy(true);
    try {
      const response = await fetch(`${await apiBaseUrl()}/api/skills/uninstall`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: skill.name, ids }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(typeof result.detail === 'string' ? result.detail : '卸载失败，请刷新后重试');
        setBusy(false);
        return;
      }
      complete(`已卸载 ${result.removed} 项` + (result.errors.length ? '，以下目录无法移入备份：' + result.errors.join('、') : ''));
    } catch {
      setError('无法确认卸载结果，请刷新列表检查');
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="skill-menu skill-uninstall"
      aria-labelledby="skill-uninstall-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div>
        <strong id="skill-uninstall-title">卸载「{skill.display}」</strong>
        <p>选择要移除的安装目录。未选中的副本会保留。</p>
        <label className="skill-select-all">
          <input
            type="checkbox"
            disabled={busy}
            ref={(el) => {
              if (el) el.indeterminate = ids.length > 0 && ids.length < skill.installs.length;
            }}
            checked={ids.length === skill.installs.length}
            onChange={(e) => setIds(e.target.checked ? skill.installs.map((item) => item.id) : [])}
          />
          全选所有平台
          <small>
            {ids.length} / {skill.installs.length} 个目录
          </small>
        </label>
        {skill.installs.map(({ id, platform, path, link }) => (
          <label key={id}>
            <input
              type="checkbox"
              disabled={busy}
              checked={ids.includes(id)}
              onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((i) => i !== id))}
            />
            <span>
              {platform}
              {link ? ' · 仅移除链接' : ''}
              <small>{path}</small>
            </span>
          </label>
        ))}
        <p className="skill-backup">所选项将移至 ~/.ming-dashboard/skill-backups/，可手动移回原目录。</p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} onClick={close}>
            取消
          </button>
          <button disabled={busy || !ids.length} onClick={uninstall}>
            {busy ? '卸载中…' : ids.length ? '确认卸载 (' + ids.length + ')' : '确认卸载'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

function SyncMenu({
  selection,
  platforms,
  close,
  complete,
}: {
  selection: Selection;
  platforms: string[];
  close: () => void;
  complete: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { skill, anchor } = selection;
  const [source, setSource] = useState(skill.platforms[0]);
  const [targets, setTargets] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const win = el.ownerDocument.defaultView!;
    function place() {
      el.style.left =
        Math.max(
          8,
          anchor.right + 10 + el.offsetWidth < win.innerWidth
            ? anchor.right + 8
            : Math.min(anchor.right, win.innerWidth - 8) - el.offsetWidth,
        ) + 'px';
      el.style.top = Math.max(8, Math.min(anchor.bottom + 5, win.innerHeight - el.offsetHeight - 10)) + 'px';
    }
    place();
    win.addEventListener('resize', place);
    return () => {
      win.removeEventListener('resize', place);
      el.close();
    };
  }, [anchor]);

  async function sync() {
    setBusy(true);
    try {
      const { errors } = await apiFetch<{ errors: Record<string, string> }>('/api/skills/sync', {
        method: 'POST',
        body: JSON.stringify({ name: skill.name, source, targets }),
      });
      const failures = Object.entries(errors).map(([p, reason]) => p + '：' + reason);
      complete(failures.length ? failures.join('，') : '已同步到 ' + targets.join('、'));
    } catch {
      setError('同步失败，请检查后端连接或刷新后重试');
      setBusy(false);
    }
  }
  return (
    <dialog
      className="skill-menu"
      ref={dialog}
      aria-label="同步平台"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div>
        <strong>同步到其他平台</strong>
        <p>{skill.display}</p>
        <label>
          来源
          <select disabled={busy} value={source} onChange={(e) => setSource(e.target.value)}>
            {skill.platforms.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        {platforms.map((p) => {
          const installed = skill.platforms.includes(p);
          return (
            <label key={p}>
              <input
                type="checkbox"
                disabled={installed || busy}
                checked={installed || targets.includes(p)}
                onChange={(e) => setTargets(e.target.checked ? [...targets, p] : targets.filter((t) => t !== p))}
              />
              {p}
              {installed && <small>已安装</small>}
            </label>
          );
        })}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} onClick={close}>
            取消
          </button>
          <button disabled={busy || !targets.length} onClick={sync}>
            {busy ? '同步中…' : '确认同步'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export function SkillsPage({ showToast }: { showToast: (message: string) => void }) {
  const [data, setData] = useState<Catalog>({ items: [], platforms: [], warnings: [] });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('on');
  const [editing, setEditing] = useState<{ skill: Skill; platform: string } | null>(null);
  const [platform, setPlatform] = useState('');
  const [removing, setRemoving] = useState<Skill | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  function refresh() {
    setLoading(true);
    setError('');
    setRevision((n) => n + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Catalog>('/api/skills', { signal: controller.signal })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setError('无法读取 Skill，请检查后端服务后刷新。');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  const term = query.trim().toLowerCase();
  const matches = data.items.filter((s) => [s.display, s.name].some((n) => n.toLowerCase().includes(term)));
  function matchesPlatform(skill: Skill, p: string) {
    return skill.platforms.some((key) => (!p || p === key) && (!status || skill.states?.[key]?.state === status));
  }
  const filtered = matches.filter((s) => matchesPlatform(s, platform));
  return (
    <section className="skills-page">
      <div className="page-heading">
        <h1>Skill 管理</h1>
        <button disabled={loading} onClick={refresh}>
          <Icon name="sync" small />
          刷新
        </button>
      </div>
      <div className="skill-controls">
        <label>
          <Icon name="search" />
          <input
            type="search"
            placeholder="搜索 Skill 名称"
            aria-label="搜索 Skill 名称"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div>
          <select aria-label="状态筛选" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            {Object.entries(labels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          {['', ...data.platforms].map((p) => (
            <button key={p} aria-pressed={platform === p} onClick={() => setPlatform(p)}>
              {p || '全部'} <span>{matches.filter((s) => matchesPlatform(s, p)).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="skill-legend">
        点击平台标签管理用户级配置
        {(['on', 'manual', 'off', 'unknown'] as const).map((key) => (
          <span key={key}>
            <i data-status={key} />
            {labels[key]}
          </span>
        ))}
      </div>
      {data.warnings.length > 0 && <p role="alert">{data.warnings.join('、')} 部分目录无法读取</p>}
      {error && <p role="alert">{error}</p>}
      {!filtered.length && !error && (
        <p className="skill-empty">{loading ? '正在读取本地 Skill…' : data.items.length ? '没有匹配的 Skill' : '未找到已安装的 Skill'}</p>
      )}
      <div className="skill-grid">
        {filtered.map((skill) => {
          return (
            <article key={skill.name}>
              <header>
                <h2 title={skill.display + ' · ' + skill.name}>{skill.display}</h2>
                <button
                  disabled={loading || skill.platforms.length === data.platforms.length}
                  aria-haspopup="dialog"
                  onClick={(e) => setSelection({ skill, anchor: e.currentTarget.getBoundingClientRect() })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!e.currentTarget.disabled) setSelection({ skill, anchor: e.currentTarget.getBoundingClientRect() });
                  }}
                >
                  <Icon name="sync" small />
                  Sync
                </button>
                <button
                  className="skill-remove"
                  title="卸载 Skill"
                  aria-label={'卸载 ' + skill.display}
                  disabled={loading || !skill.installs?.length}
                  onClick={() => setRemoving(skill)}
                >
                  <Icon name="trash" small />
                </button>
              </header>
              <SkillDescription text={skill.description || '暂无描述'} />
              <footer>
                {skill.platforms.map((p) => {
                  const state = skill.states?.[p]?.state ?? 'unknown';
                  const title = p + ' · ' + labels[state];
                  return (
                    <button
                      key={p}
                      data-platform={p}
                      aria-label={title}
                      title={title}
                      aria-haspopup="dialog"
                      disabled={loading || !skill.states?.[p]}
                      onClick={() => setEditing({ skill, platform: p })}
                    >
                      <i data-status={state} />
                      {p}
                    </button>
                  );
                })}
              </footer>
            </article>
          );
        })}
      </div>
      {editing && (
        <StateMenu
          {...editing}
          close={() => setEditing(null)}
          complete={(message) => {
            setEditing(null);
            refresh();
            showToast(message);
          }}
        />
      )}
      {removing && (
        <UninstallMenu
          skill={removing}
          close={() => setRemoving(null)}
          complete={(message) => {
            setRemoving(null);
            refresh();
            showToast(message);
          }}
        />
      )}
      {selection && (
        <SyncMenu
          selection={selection}
          platforms={data.platforms}
          close={() => setSelection(null)}
          complete={(message) => {
            setSelection(null);
            refresh();
            showToast(message);
          }}
        />
      )}
    </section>
  );
}
