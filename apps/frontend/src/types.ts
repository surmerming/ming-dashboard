export type IconName =
  | 'home'
  | 'calendar'
  | 'check'
  | 'search'
  | 'agent'
  | 'chart'
  | 'pen'
  | 'rss'
  | 'clock'
  | 'plus'
  | 'right'
  | 'left'
  | 'down'
  | 'x'
  | 'trash'
  | 'menu'
  | 'pause'
  | 'play'
  | 'folder'
  | 'send'
  | 'settings'
  | 'clip'
  | 'tools'
  | 'shield'
  | 'audio'
  | 'sync'
  | 'skills'
  | 'image'
  | 'upload'
  | 'square'
  | 'server'
  | 'external';

export type Priority = '高' | '中' | '低';

export type PageId = 'home' | 'calendar' | 'todo' | 'search' | 'agent' | 'note' | 'focus' | 'image' | 'audio' | 'skills' | 'wool' | 'services';

export type CalendarCategory = 'work' | 'personal' | 'agent';
export type ScheduleColor = 'blue' | 'green' | 'yellow' | 'red' | 'purple';

export type Todo = {
  id: string;
  title: string;
  priority: Priority;
  start: string;
  end: string;
  done: boolean;
};

export type TodoStage = 'in-progress' | 'upcoming' | 'completed' | 'incomplete';

export type TodoActions = {
  add: (afterId?: string) => Promise<string | null>;
  update: (id: string, patch: Partial<Todo>) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
};

export type Schedule = {
  id: string;
  date: string;
  start: string;
  end: string;
  title: string;
  place: string;
  note: string;
  repeat: string;
  remind: string;
  category: CalendarCategory;
  color: ScheduleColor;
};

export type ScheduleValues = Omit<Schedule, 'id' | 'color'>;

export type FileSearchResult = {
  id: string;
  name: string;
  path: string;
  directory: string;
  extension: string;
  modifiedAt: string;
  snippet: string;
};

export type AgentFile = {
  name: string;
  path: string;
  kind?: 'file' | 'directory';
};

export type AgentMessage = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  files: string[];
  taskId?: string;
  outputFiles?: string[];
  pending?: boolean;
  failed?: boolean;
  cancelled?: boolean;
};

export type EventForm = {
  title: string;
  start: string;
  end: string;
  place: string;
  note: string;
  repeat: string;
  remind: string;
  category: CalendarCategory;
};
