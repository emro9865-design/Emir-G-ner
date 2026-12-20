export type AssistantState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'tool'
  | 'error';

export type DrawerMode = 'none' | 'consciousness' | 'capabilities';

export type FocusMode = 'economic' | 'deep';

export type TurnComplexity = 'casual' | 'thinking' | 'research';

export interface TurnIntent {
  mode: TurnComplexity;
  needsWebSearch: boolean;
  searchKind: 'news' | 'web';
  needsDeepThinking: boolean;
  label: string;
}

export type MoodId =
  | 'merakli'
  | 'sakin'
  | 'analitik'
  | 'yaratici'
  | 'empatik'
  | 'enerjik';

export interface VoicePersona {
  id: string;
  voiceName: string;
  label: string;
  role: string;
  toneInstruction: string;
  accentHex: string;
}

export interface ConsciousnessTraits {
  empathy: number;
  curiosity: number;
  analytics: number;
  memory: number;
  creativity: number;
}

export interface MemoryFact {
  id: string;
  key: string;
  value: string;
  category: 'kimlik' | 'tercih' | 'hedef' | 'rutin' | 'ilgi' | 'duygu' | 'genel';
  confidence: number;
  updatedAt: string;
}

export interface ReflectionEntry {
  id: string;
  thought: string;
  mood: MoodId;
  stageLabel: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  due?: string;
  priority: 'normal' | 'yuksek';
  done: boolean;
  createdAt: string;
}

export interface ActiveTimer {
  id: string;
  label: string;
  endsAt: number;
  durationSec: number;
  announced?: boolean;
}

export interface AlarmItem {
  id: string;
  label: string;
  triggerAt: number;
  timeText: string;
  createdAt: string;
  announced?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HabitItem {
  id: string;
  name: string;
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  lastCompletedDate?: string;
  createdAt: string;
}

export interface RoutineItem {
  id: string;
  name: string;
  steps: string[];
  createdAt: string;
}

export interface FocusSessionItem {
  id: string;
  label: string;
  mode: 'pomodoro' | 'deep' | 'breathing';
  endsAt: number;
  durationSec: number;
}

export interface ToolLogEntry {
  id: string;
  toolName: string;
  summary: string;
  createdAt: string;
  sources?: Array<{ url: string; title?: string }>;
}

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt: string;
  sources?: Array<{ url: string; title?: string }>;
  toolsUsed?: string[];
  modelUsed?: string;
}

export interface CapabilityDefinition {
  id: string;
  name: string;
  category: string;
  exampleVoice: string;
  description: string;
}

export interface VesperState {
  assistantName: string;
  xp: number;
  interactionsCount: number;
  bondScore: number;
  mood: MoodId;
  traits: ConsciousnessTraits;
  memories: MemoryFact[];
  reflections: ReflectionEntry[];
  tasks: TaskItem[];
  timers: ActiveTimer[];
  alarms: AlarmItem[];
  notes: NoteItem[];
  habits: HabitItem[];
  routines: RoutineItem[];
  activeFocusSession: FocusSessionItem | null;
  toolLogs: ToolLogEntry[];
  transcript: TranscriptEntry[];
  toolUsageCounts: Record<string, number>;
  selectedPersonaId: string;
  focusMode: FocusMode;
  lastUpdatedAt: string;
}

export interface ConsciousnessStage {
  level: number;
  title: string;
  subtitle: string;
  minXp: number;
  nextXp: number;
  progressPct: number;
  orbitalRings: number;
  nodeCount: number;
}
