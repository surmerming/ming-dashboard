import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Topbar } from './components/layout/Topbar';
import { Toast } from './components/Toast';
import { HomePage } from './components/home/HomePage';
import { TodoPage } from './components/todo/TodoPage';
import { CalendarPage } from './components/calendar/CalendarPage';
import { SearchPage } from './components/search/SearchPage';
import { AgentPage } from './components/agent/AgentPage';
import { FocusPage } from './components/focus/FocusPage';
import { SkillsPage } from './components/skills/SkillsPage';
import { AudioPage } from './components/audio/AudioPage';
import { ImagePage } from './components/image/ImagePage';
import { NotePage } from './components/note/NotePage';
import { ServicesPage } from './components/services/ServicesPage';
import { SettingsModal } from './components/settings/SettingsModal';
import { useAgentChat } from './hooks/useAgentChat';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useNow } from './hooks/useNow';
import { useSchedules } from './hooks/useSchedules';
import { useTodos } from './hooks/useTodos';
import { useToast } from './hooks/useToast';
import { pickFiles } from './host';
import type { FileSearchResult, PageId, TodoActions } from './types';

const WoolPage = lazy(() => import('./components/wool/WoolPage'));

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('home');
  const [is24Hour, setIs24Hour] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const contentRef = useRef<HTMLElement>(null);
  const todoSectionRef = useRef<HTMLElement>(null);

  const now = useNow();
  const { message: toastMessage, showToast } = useToast();
  const completeFocus = useCallback(() => showToast('专注完成，休息一下吧'), [showToast]);
  const focus = useFocusTimer(completeFocus);
  const { todos, actions } = useTodos(showToast);
  const { schedules, sortedSchedules, add: addSchedule, update: updateSchedule, remove: removeSchedule } = useSchedules(showToast);
  const agent = useAgentChat();

  const todoActions: TodoActions = {
    ...actions,
    remove: (id) => {
      actions.remove(id);
      showToast('待办已删除');
    },
  };

  function navigate(page: PageId) {
    setActivePage(page);
    contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function toggleFocus() {
    focus.toggle();
    showToast(focus.running ? '番茄钟已暂停' : '番茄钟已开始');
  }

  function addToAgent(file: FileSearchResult) {
    agent.attach({ name: file.name, path: file.path });
    showToast(`已添加 ${file.name}，可在办公 Agent 中处理`);
    navigate('agent');
  }

  async function pickAgentFiles() {
    const result = await pickFiles();
    if (result.status === 'picked') {
      result.paths.forEach((path) => {
        const name = path.split(/[\\/]/).filter(Boolean).pop() || path;
        agent.attach({ name, path, kind: 'file' });
      });
      showToast(
        result.paths.length > 1
          ? `已添加 ${result.paths.length} 个文件`
          : `已添加 ${result.paths[0].split(/[\\/]/).pop() || result.paths[0]}`,
      );
    } else if (result.status === 'unavailable') {
      showToast('无法打开本地文件选择，请确认本地后端服务已启动');
    }
  }

  function continueImageInChat() {
    showToast('已切到办公 Agent，可在对话里继续处理图片');
    navigate('agent');
  }

  function startNewAgentConversation() {
    if (!agent.startNewConversation()) {
      showToast('请先停止当前任务，再新建对话');
      return;
    }
    navigate('agent');
  }

  return (
    <div className="app-shell">
      <div className="main-shell">
        <Topbar
          activePage={activePage}
          onNavigate={navigate}
          onOpenSettings={() => setSettingsOpen(true)}
          onNewConversation={startNewAgentConversation}
        />

        <main className="content" ref={contentRef}>
          {activePage === 'home' && (
            <HomePage
              now={now}
              is24Hour={is24Hour}
              onToggleFormat={() => setIs24Hour((value) => !value)}
              focusSeconds={focus.seconds}
              focusRunning={focus.running}
              onToggleFocus={toggleFocus}
              onResetFocus={focus.reset}
              todos={todos}
              todoActions={todoActions}
              sortedSchedules={sortedSchedules}
              onNavigate={navigate}
              todoSectionRef={todoSectionRef}
            />
          )}
          {activePage === 'todo' && <TodoPage todos={todos} actions={todoActions} now={now} />}
          {activePage === 'search' && <SearchPage onAddToAgent={addToAgent} showToast={showToast} />}
          {activePage === 'agent' && (
            <AgentPage
              messages={agent.messages}
              files={agent.files}
              model={agent.model}
              sending={agent.sending}
              activeTaskId={agent.activeTaskId}
              conversations={agent.conversations}
              conversationsLoading={agent.conversationsLoading}
              conversationsError={agent.conversationsError}
              activeConversationId={agent.activeConversationId}
              activeConversation={agent.activeConversation}
              onModelChange={agent.setModel}
              onSend={(prompt) => void agent.send(prompt)}
              onRemoveFile={agent.removeFile}
              onPickFiles={() => void pickAgentFiles()}
              onAttachGroup={agent.attach}
              onNotice={showToast}
              onCancel={() => void agent.cancel()}
              onOpenConversation={agent.openConversation}
              onRefreshConversations={() => void agent.refreshConversations()}
            />
          )}
          {activePage === 'note' && <NotePage showToast={showToast} />}
          {activePage === 'calendar' && (
            <CalendarPage
              now={now}
              schedules={schedules}
              onAddSchedule={addSchedule}
              onUpdateSchedule={updateSchedule}
              onDeleteSchedule={removeSchedule}
              showToast={showToast}
            />
          )}
          {activePage === 'focus' && <FocusPage timer={focus} onToggle={toggleFocus} />}
          {activePage === 'wool' && (
            <Suspense fallback={<p role="status">正在加载羊毛情报…</p>}>
              <WoolPage />
            </Suspense>
          )}
          {activePage === 'audio' && <AudioPage />}
          {activePage === 'skills' && <SkillsPage showToast={showToast} />}
          {activePage === 'image' && <ImagePage onContinueInChat={continueImageInChat} />}
          {activePage === 'services' && <ServicesPage showToast={showToast} />}
        </main>
      </div>

      <Toast message={toastMessage} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={() => showToast('设置已保存')} />
    </div>
  );
}
