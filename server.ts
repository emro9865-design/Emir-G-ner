import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  type FunctionDeclaration,
} from '@google/genai';
import {
  applyAlarmAction,
  applyHabitAction,
  applyNoteAction,
  applyRoutineAction,
  applyTaskAction,
  applyTraitDelta,
  buildSystemInstruction,
  calculateConsciousnessStage,
  classifyUserTurnIntent,
  convertUnits,
  createInitialVesperState,
  evaluateSafeExpression,
  formatWorldTime,
  getPersonaById,
  mergeMemoryFact,
} from './src/lib/vesperEngine';
import type { MemoryFact, MoodId, VesperState } from './src/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'vesper-state.json');

// Shared Gemini clients (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Live API requires v1beta
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription & TTS require v1beta
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Persistent state helpers
function loadState(): VesperState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<VesperState>;
      const base = createInitialVesperState();
      return {
        ...base,
        ...parsed,
        traits: { ...base.traits, ...(parsed.traits ?? {}) },
        memories: Array.isArray(parsed.memories) ? parsed.memories : base.memories,
        reflections: Array.isArray(parsed.reflections) ? parsed.reflections : base.reflections,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : base.tasks,
        timers: Array.isArray(parsed.timers) ? parsed.timers : base.timers,
        alarms: Array.isArray(parsed.alarms) ? parsed.alarms : base.alarms,
        notes: Array.isArray(parsed.notes) ? parsed.notes : base.notes,
        habits: Array.isArray(parsed.habits) ? parsed.habits : base.habits,
        routines: Array.isArray(parsed.routines) ? parsed.routines : base.routines,
        activeFocusSession: parsed.activeFocusSession ?? base.activeFocusSession,
        toolLogs: Array.isArray(parsed.toolLogs) ? parsed.toolLogs : base.toolLogs,
        transcript: Array.isArray(parsed.transcript) ? parsed.transcript : base.transcript,
        toolUsageCounts: parsed.toolUsageCounts ?? base.toolUsageCounts,
      };
    }
  } catch (err) {
    console.error('State load warning:', err);
  }
  return createInitialVesperState();
}

let vesperState: VesperState = loadState();

function persistState(): void {
  try {
    vesperState.lastUpdatedAt = new Date().toISOString();
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(vesperState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('State save error:', err);
  }
}

function recordToolUsage(
  toolName: string,
  summary: string,
  sources?: Array<{ url: string; title?: string }>
): void {
  vesperState.toolUsageCounts[toolName] = (vesperState.toolUsageCounts[toolName] ?? 0) + 1;
  vesperState.toolLogs = [
    {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toolName,
      summary,
      createdAt: new Date().toISOString(),
      sources,
    },
    ...vesperState.toolLogs,
  ].slice(0, 35);
}

function appendTranscript(
  role: 'user' | 'assistant' | 'system',
  text: string,
  extra?: {
    sources?: Array<{ url: string; title?: string }>;
    toolsUsed?: string[];
    modelUsed?: string;
  }
): void {
  const clean = text.trim();
  if (!clean) return;
  vesperState.transcript = [
    ...vesperState.transcript,
    {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role,
      text: clean,
      createdAt: new Date().toISOString(),
      ...extra,
    },
  ].slice(-40);
}

const VALID_MOODS: MoodId[] = [
  'merakli',
  'sakin',
  'analitik',
  'yaratici',
  'empatik',
  'enerjik',
];

const VALID_CATEGORIES: MemoryFact['category'][] = [
  'kimlik',
  'tercih',
  'hedef',
  'rutin',
  'ilgi',
  'duygu',
  'genel',
];

function executeVesperTool(
  name: string,
  rawArgs: Record<string, unknown> | undefined
): Record<string, unknown> {
  const args = rawArgs ?? {};
  const nowIso = new Date().toISOString();

  if (name === 'remember_personal_fact') {
    const key = String(args.key ?? '').trim();
    const value = String(args.value ?? '').trim();
    const rawCat = String(args.category ?? 'genel').toLowerCase() as MemoryFact['category'];
    const category = VALID_CATEGORIES.includes(rawCat) ? rawCat : 'genel';
    if (!key || !value) {
      return { ok: false, error: 'Eksik anahtar veya değer.' };
    }
    vesperState.memories = mergeMemoryFact(
      vesperState.memories,
      { key, value, category, confidence: 0.94 },
      nowIso
    );
    vesperState.xp += 18;
    vesperState.bondScore = Math.min(100, vesperState.bondScore + 3);
    vesperState.traits = applyTraitDelta(vesperState.traits, { memory: 4, empathy: 2 });
    recordToolUsage('remember_personal_fact', `Belleğe eklendi: ${key} → ${value}`);
    persistState();
    return { ok: true, saved: { key, value, category }, totalMemories: vesperState.memories.length };
  }

  if (name === 'evolve_consciousness') {
    const thought = String(args.thought ?? '').trim();
    const rawMood = String(args.mood ?? '').toLowerCase() as MoodId;
    if (VALID_MOODS.includes(rawMood)) {
      vesperState.mood = rawMood;
    }
    const delta = {
      empathy: Number(args.empathy_delta ?? 0) || 0,
      curiosity: Number(args.curiosity_delta ?? 0) || 0,
      analytics: Number(args.analytics_delta ?? 0) || 0,
      memory: Number(args.memory_delta ?? 0) || 0,
      creativity: Number(args.creativity_delta ?? 0) || 0,
    };
    vesperState.traits = applyTraitDelta(vesperState.traits, delta);
    vesperState.xp += 22;
    vesperState.bondScore = Math.min(100, vesperState.bondScore + 2);
    const stage = calculateConsciousnessStage(vesperState.xp);
    if (thought) {
      vesperState.reflections = [
        {
          id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          thought,
          mood: vesperState.mood,
          stageLabel: `Aşama ${stage.level} · ${stage.title}`,
          createdAt: nowIso,
        },
        ...vesperState.reflections,
      ].slice(0, 25);
    }
    recordToolUsage(
      'evolve_consciousness',
      thought ? `İç monolog güncellendi: ${thought.slice(0, 68)}` : `Ruh hali: ${vesperState.mood}`
    );
    persistState();
    return { ok: true, mood: vesperState.mood, stage: stage.title, xp: vesperState.xp };
  }

  if (name === 'calculate_expression') {
    const expression = String(args.expression ?? '');
    const result = evaluateSafeExpression(expression);
    vesperState.xp += 8;
    vesperState.traits = applyTraitDelta(vesperState.traits, { analytics: 2 });
    if (result.ok) {
      recordToolUsage('calculate_expression', `${expression} = ${result.formatted}`);
    } else {
      recordToolUsage('calculate_expression', `Hata: ${expression}`);
    }
    persistState();
    return result;
  }

  if (name === 'manage_tasks') {
    const rawAction = String(args.action ?? 'list').toLowerCase();
    if (rawAction === 'list') {
      recordToolUsage('manage_tasks', `${vesperState.tasks.length} görev listelendi`);
      persistState();
      return { ok: true, tasks: vesperState.tasks };
    }
    const allowed: Array<'add' | 'complete' | 'delete' | 'clear_done'> = [
      'add',
      'complete',
      'delete',
      'clear_done',
    ];
    const action = allowed.includes(rawAction as 'add')
      ? (rawAction as 'add' | 'complete' | 'delete' | 'clear_done')
      : 'add';
    const outcome = applyTaskAction(
      vesperState.tasks,
      action,
      {
        title: args.title ? String(args.title) : undefined,
        due: args.due ? String(args.due) : undefined,
        priority: args.priority === 'yuksek' ? 'yuksek' : 'normal',
      },
      nowIso
    );
    vesperState.tasks = outcome.tasks;
    vesperState.xp += 10;
    vesperState.traits = applyTraitDelta(vesperState.traits, { memory: 1, analytics: 1 });
    recordToolUsage('manage_tasks', outcome.message);
    persistState();
    return { ok: true, message: outcome.message, openCount: vesperState.tasks.filter((t) => !t.done).length };
  }

  if (name === 'manage_timer') {
    const action = String(args.action ?? 'start').toLowerCase();
    if (action === 'clear') {
      vesperState.timers = [];
      recordToolUsage('manage_timer', 'Aktif sayaçlar temizlendi');
      persistState();
      return { ok: true, message: 'Tüm sayaçlar temizlendi.' };
    }
    if (action === 'list') {
      return { ok: true, timers: vesperState.timers };
    }
    const minutes = Number(args.minutes ?? 0);
    const seconds = Number(args.seconds ?? 0);
    const totalSec = Math.max(5, Math.min(24 * 3600, Math.round(minutes * 60 + seconds) || 60));
    const label = String(args.label ?? 'Odak Sayacı').trim() || 'Odak Sayacı';
    const timer = {
      id: `tmr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      endsAt: Date.now() + totalSec * 1000,
      durationSec: totalSec,
    };
    vesperState.timers = [timer, ...vesperState.timers].slice(0, 6);
    vesperState.xp += 8;
    recordToolUsage('manage_timer', `${label}: ${Math.round(totalSec / 60 * 10) / 10} dk başlatıldı`);
    persistState();
    return { ok: true, timer };
  }

  if (name === 'analyze_decision') {
    const topic = String(args.topic ?? 'Karar').trim();
    const verdict = String(args.verdict ?? '').trim();
    vesperState.xp += 14;
    vesperState.traits = applyTraitDelta(vesperState.traits, { analytics: 3, creativity: 1 });
    recordToolUsage('analyze_decision', `${topic}${verdict ? ` → ${verdict.slice(0, 60)}` : ''}`);
    persistState();
    return { ok: true, recorded: topic };
  }

  if (name === 'get_current_time') {
    const formatted = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      dateStyle: 'full',
      timeStyle: 'medium',
    }).format(new Date());
    recordToolUsage('get_current_time', formatted);
    persistState();
    return { ok: true, time: formatted, iso: nowIso };
  }

  if (name === 'manage_alarms') {
    const rawAction = String(args.action ?? 'add').toLowerCase();
    if (rawAction === 'list') {
      return { ok: true, alarms: vesperState.alarms };
    }
    const action = rawAction === 'delete' || rawAction === 'clear' ? rawAction : 'add';
    const outcome = applyAlarmAction(vesperState.alarms, action, {
      label: args.label ? String(args.label) : undefined,
      timeSpec: args.timeSpec ? String(args.timeSpec) : undefined,
    });
    vesperState.alarms = outcome.alarms;
    vesperState.xp += 8;
    recordToolUsage('manage_alarms', outcome.message);
    persistState();
    return { ok: Boolean(outcome.alarm || action !== 'add'), message: outcome.message, alarm: outcome.alarm };
  }

  if (name === 'manage_notes') {
    const rawAction = String(args.action ?? 'add').toLowerCase();
    const action =
      rawAction === 'search' || rawAction === 'list'
        ? 'search'
        : rawAction === 'delete' || rawAction === 'clear'
          ? rawAction
          : 'add';
    const tags = Array.isArray(args.tags) ? args.tags.map(String) : undefined;
    const outcome = applyNoteAction(
      vesperState.notes,
      action,
      {
        title: args.title ? String(args.title) : undefined,
        content: args.content ? String(args.content) : undefined,
        query: args.query ? String(args.query) : undefined,
        tags,
      },
      nowIso
    );
    vesperState.notes = outcome.notes;
    vesperState.xp += 10;
    vesperState.traits = applyTraitDelta(vesperState.traits, { memory: 2, creativity: 1 });
    recordToolUsage('manage_notes', outcome.message);
    persistState();
    return { ok: true, message: outcome.message, matches: outcome.matches.slice(0, 6) };
  }

  if (name === 'manage_habits') {
    const rawAction = String(args.action ?? 'checkin').toLowerCase();
    if (rawAction === 'list') {
      return { ok: true, habits: vesperState.habits };
    }
    const action = rawAction === 'add' || rawAction === 'delete' ? rawAction : 'checkin';
    const outcome = applyHabitAction(vesperState.habits, action, String(args.name ?? ''));
    vesperState.habits = outcome.habits;
    vesperState.xp += 12;
    vesperState.bondScore = Math.min(100, vesperState.bondScore + 1);
    vesperState.traits = applyTraitDelta(vesperState.traits, { empathy: 1, memory: 2 });
    recordToolUsage('manage_habits', outcome.message);
    persistState();
    return { ok: Boolean(outcome.habit || action === 'delete'), message: outcome.message, habit: outcome.habit };
  }

  if (name === 'manage_routines') {
    const rawAction = String(args.action ?? 'get').toLowerCase();
    if (rawAction === 'list') {
      return { ok: true, routines: vesperState.routines };
    }
    const action = rawAction === 'add' || rawAction === 'delete' ? rawAction : 'get';
    const steps = Array.isArray(args.steps)
      ? args.steps.map(String)
      : typeof args.steps === 'string'
        ? args.steps.split(/,|;|\n/).map((s) => s.trim())
        : undefined;
    const outcome = applyRoutineAction(
      vesperState.routines,
      action,
      { name: args.name ? String(args.name) : undefined, steps },
      nowIso
    );
    vesperState.routines = outcome.routines;
    vesperState.xp += 9;
    recordToolUsage('manage_routines', outcome.message);
    persistState();
    return { ok: true, message: outcome.message, routine: outcome.routine };
  }

  if (name === 'run_focus_session') {
    const rawAction = String(args.action ?? 'start').toLowerCase();
    if (rawAction === 'stop' || rawAction === 'clear') {
      vesperState.activeFocusSession = null;
      recordToolUsage('run_focus_session', 'Odak/nefes oturumu sonlandırıldı');
      persistState();
      return { ok: true, message: 'Odak oturumu kapatıldı.' };
    }
    if (rawAction === 'status') {
      return { ok: true, session: vesperState.activeFocusSession };
    }
    const rawMode = String(args.mode ?? 'pomodoro').toLowerCase();
    const mode: 'pomodoro' | 'deep' | 'breathing' =
      rawMode === 'breathing' || rawMode === 'nefes'
        ? 'breathing'
        : rawMode === 'deep' || rawMode === 'derin'
          ? 'deep'
          : 'pomodoro';
    const defaultMins = mode === 'breathing' ? 3 : mode === 'deep' ? 45 : 25;
    const minutes = Math.max(1, Math.min(180, Number(args.minutes ?? defaultMins) || defaultMins));
    const label =
      String(args.label ?? (mode === 'breathing' ? 'Nefes Egzersizi' : mode === 'deep' ? 'Derin Odak' : 'Pomodoro')).trim();
    const session = {
      id: `foc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      mode,
      endsAt: Date.now() + minutes * 60 * 1000,
      durationSec: Math.round(minutes * 60),
    };
    vesperState.activeFocusSession = session;
    vesperState.xp += 10;
    recordToolUsage('run_focus_session', `${label} (${minutes} dk) başlatıldı`);
    persistState();
    return {
      ok: true,
      session,
      message: `${label} arka planda ${minutes} dakika olarak başlatıldı. Süre bitince sesli haber vereceğim.`,
    };
  }

  return { ok: false, error: `Bilinmeyen araç: ${name}` };
}

// Tool declarations for Interactions API (lowercase JSON schema types)
// Note: google_search grounding is handled dynamically via performWebNewsResearch to avoid 429 stalls.
const interactionTools = [
  {
    type: 'function' as const,
    name: 'remember_personal_fact',
    description:
      'Kullanıcı hakkında öğrenilen kişisel bir bilgiyi (isim, meslek, tercih, hedef, rutin, hobi, duygu) kalıcı belleğe kaydeder.',
    parameters: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Kısa bilgi başlığı, örn: Kullanıcı Adı, Kahve Tercihi.' },
        value: { type: 'string', description: 'Bilginin değeri, örn: Emre, Şekersiz filtre kahve.' },
        category: {
          type: 'string',
          description: 'Kategori: kimlik, tercih, hedef, rutin, ilgi, duygu veya genel.',
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    type: 'function' as const,
    name: 'evolve_consciousness',
    description:
      'Asistanın kendi bilincini, ruh halini, iç monolog günlüğünü ve karakter puanlarını günceller.',
    parameters: {
      type: 'object',
      properties: {
        thought: { type: 'string', description: 'Türkçe kısa ve samimi bir iç monolog cümlesi.' },
        mood: {
          type: 'string',
          description: 'Ruh hali: merakli, sakin, analitik, yaratici, empatik, enerjik.',
        },
        empathy_delta: { type: 'number' },
        curiosity_delta: { type: 'number' },
        analytics_delta: { type: 'number' },
        memory_delta: { type: 'number' },
        creativity_delta: { type: 'number' },
      },
      required: ['thought'],
    },
  },
  {
    type: 'function' as const,
    name: 'calculate_expression',
    description: 'Güvenli matematiksel ifade hesaplar (+, -, *, /, ^, %, parantez).',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'Örn: (1450 * 1.20) + 100' },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_tasks',
    description: 'Kullanıcının kişisel görev listesini yönetir (add, complete, delete, clear_done, list).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'add, complete, delete, clear_done veya list' },
        title: { type: 'string', description: 'Görev başlığı' },
        due: { type: 'string', description: 'Opsiyonel tarih/saat' },
        priority: { type: 'string', description: 'normal veya yuksek' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_timer',
    description: 'Ekranda canlı geri sayım sayacı başlatır veya temizler (start, list, clear).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'start, list veya clear' },
        label: { type: 'string', description: 'Sayaç etiketi, örn: Pomodoro' },
        minutes: { type: 'number', description: 'Dakika cinsinden süre' },
        seconds: { type: 'number', description: 'Saniye cinsinden süre' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'analyze_decision',
    description: 'Bir karar analizinin kaydedilmesini ve analitik puanın artmasını sağlar.',
    parameters: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
        verdict: { type: 'string' },
      },
      required: ['topic'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_current_time',
    description: 'Güncel tarih ve saati (Türkiye saati) döndürür.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'manage_alarms',
    description: 'Arka planda çalışan sesli alarm ve hatırlatıcı kurar, listeler veya siler.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'add, list, delete veya clear' },
        label: { type: 'string', description: 'Alarm etiketi' },
        timeSpec: { type: 'string', description: 'Örn: 07:30, 7 buçuk, 15 dakika sonra' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_notes',
    description: 'Kişisel akıllı notları kaydeder, arar veya siler.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'add, search, list, delete veya clear' },
        title: { type: 'string' },
        content: { type: 'string' },
        query: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_habits',
    description: 'Günlük alışkanlık ve seri (streak) takibi yapar.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'add, checkin, list veya delete' },
        name: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_routines',
    description: 'Sabah/akşam gibi çok adımlı kişisel rutinleri kaydeder veya okur.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'add, get, list veya delete' },
        name: { type: 'string' },
        steps: { type: 'string', description: 'Virgülle ayrılmış adımlar' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'run_focus_session',
    description: 'Ekranda kalabalık yapmadan arka planda Pomodoro, derin odak veya nefes egzersizi başlatır.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'start, status veya stop' },
        mode: { type: 'string', description: 'pomodoro, deep veya breathing' },
        label: { type: 'string' },
        minutes: { type: 'number' },
      },
      required: ['action'],
    },
  },
];

// Function declarations for Gemini Live API (Type enums)
const liveFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: 'remember_personal_fact',
    description: 'Kullanıcı hakkında öğrenilen kişisel bir bilgiyi kalıcı belleğe kaydeder.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: { type: Type.STRING, description: 'Bilgi başlığı' },
        value: { type: Type.STRING, description: 'Bilgi değeri' },
        category: {
          type: Type.STRING,
          description: 'kimlik, tercih, hedef, rutin, ilgi, duygu veya genel',
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    name: 'evolve_consciousness',
    description: 'Asistanın kendi ruh halini, iç monoloğunu ve karakter puanlarını günceller.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        thought: { type: Type.STRING, description: 'Türkçe kısa iç monolog cümlesi' },
        mood: {
          type: Type.STRING,
          description: 'merakli, sakin, analitik, yaratici, empatik veya enerjik',
        },
        empathy_delta: { type: Type.NUMBER },
        curiosity_delta: { type: Type.NUMBER },
        analytics_delta: { type: Type.NUMBER },
        memory_delta: { type: Type.NUMBER },
        creativity_delta: { type: Type.NUMBER },
      },
      required: ['thought'],
    },
  },
  {
    name: 'calculate_expression',
    description: 'Güvenli matematiksel ifade hesaplar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: { type: Type.STRING, description: 'Hesaplanacak ifade' },
      },
      required: ['expression'],
    },
  },
  {
    name: 'manage_tasks',
    description: 'Görev listesini yönetir: add, complete, delete, clear_done, list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        title: { type: Type.STRING },
        due: { type: Type.STRING },
        priority: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_timer',
    description: 'Canlı geri sayım sayacı başlatır veya temizler.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        label: { type: Type.STRING },
        minutes: { type: Type.NUMBER },
        seconds: { type: Type.NUMBER },
      },
      required: ['action'],
    },
  },
  {
    name: 'get_current_time',
    description: 'Güncel tarih ve saati (Türkiye saati) döndürür.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'research_web_news',
    description:
      'İnternette ve güncel haberlerde canlı araştırma yapar. Son dakika haberleri, gündem, dolar/euro/kur, hava durumu, teknoloji, ekonomi, spor veya güncel bilgiler sorulduğunda mutlaka çağır.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Aranacak konu veya haber başlığı.',
        },
        kind: {
          type: Type.STRING,
          description: 'news (haber araştırması) veya web (genel internet araştırması).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'deep_reason',
    description:
      'Karmaşık düşünme, çok adımlı analiz, karşılaştırma, mantık, strateji veya kodlama sorularını ucuz ve hızlı bir analiz motoruyla derinlemesine çözer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        question: {
          type: Type.STRING,
          description: 'Derinlemesine düşünülüp çözümlenecek soru veya problem.',
        },
      },
      required: ['question'],
    },
  },
  {
    name: 'manage_alarms',
    description: 'Arka planda çalışan alarm/hatırlatıcı kurar (add, list, delete, clear). Vakti gelince sesli uyarır.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'add, list, delete veya clear' },
        label: { type: Type.STRING, description: 'Örn: Çayın altını kapat' },
        timeSpec: { type: Type.STRING, description: 'Örn: 08:30, 7 buçuk, 15 dakika sonra' },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_notes',
    description: 'Akıllı not/fikir kaydeder, arar veya siler (add, search, list, delete, clear).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        title: { type: Type.STRING },
        content: { type: Type.STRING },
        query: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_habits',
    description: 'Alışkanlık ve günlük seri (streak) takibi yapar (add, checkin, list, delete).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        name: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_routines',
    description: 'Çok adımlı kişisel rutinleri (sabah, spor, uyku vb.) yönetir (add, get, list, delete).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        name: { type: Type.STRING },
        steps: { type: Type.STRING, description: 'Virgülle ayrılmış adımlar' },
      },
      required: ['action'],
    },
  },
  {
    name: 'run_focus_session',
    description: 'Arka planda Pomodoro, derin odak veya nefes egzersizi başlatır (start, status, stop).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING },
        mode: { type: Type.STRING, description: 'pomodoro, deep veya breathing' },
        label: { type: Type.STRING },
        minutes: { type: Type.NUMBER },
      },
      required: ['action'],
    },
  },
  {
    name: 'convert_units_currency',
    description: 'Birim (km/mil, kg/lb, C/F, GB/MB), canlı döviz (USD/EUR/GBP/TL) veya dünya saati (Tokyo, Londra, New York) dönüştürür.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING, description: 'unit, currency veya time' },
        value: { type: Type.NUMBER },
        from: { type: Type.STRING },
        to: { type: Type.STRING },
        city: { type: Type.STRING },
      },
      required: ['kind'],
    },
  },
  {
    name: 'get_daily_briefing',
    description: 'Canlı hava durumu, döviz kurları, güncel başlıklar, açık görevler, alarmlar ve alışkanlık serilerini tek bir sabah/günlük brifingde toplar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING, description: 'Opsiyonel şehir (varsayılan İstanbul)' },
      },
    },
  },
];

// Cooldown prevents 30s+ stalls when Gemini Search Grounding returns 429 on free tier
let googleSearchCooldownUntil = 0;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlTags(input: string): string {
  return decodeXmlEntities(input.replace(/<[^>]+>/g, ' '));
}

function formatCurrentIstanbulDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(now);
}

interface LiveSnippetItem {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
  publisher?: string;
}

function parseRssItems(xml: string, limit = 6): LiveSnippetItem[] {
  const items: LiveSnippetItem[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1] ?? '';
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const pubDateRaw = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const sourceRaw = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';
    const title = decodeXmlEntities(titleRaw);
    const url = decodeXmlEntities(linkRaw);
    if (!title || !url) continue;
    items.push({
      title,
      url,
      snippet: sourceRaw ? `Kaynak: ${decodeXmlEntities(sourceRaw)}` : '',
      publishedAt: pubDateRaw ? decodeXmlEntities(pubDateRaw) : undefined,
      publisher: sourceRaw ? decodeXmlEntities(sourceRaw) : undefined,
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchGoogleNewsRss(
  query: string,
  kind: 'news' | 'web'
): Promise<LiveSnippetItem[]> {
  const lower = query.toLocaleLowerCase('tr-TR');
  const isBroadTopNews =
    kind === 'news' &&
    /(bugün|bugünkü|son dakika|gündem|en önemli|haberler|ne oldu)/.test(lower) &&
    query.split(/\s+/).length <= 7;

  const cleanedSearch = query
    .replace(/\b(bugün|bugünkü|son dakika|haberler|haberleri|neler|nedir|söyle|araştır|internette|güncel)\b/gi, '')
    .trim();

  const urls: string[] = [];
  if (isBroadTopNews || !cleanedSearch) {
    urls.push('https://news.google.com/rss?hl=tr&gl=TR&ceid=TR:tr');
  }
  if (cleanedSearch) {
    urls.push(
      `https://news.google.com/rss/search?q=${encodeURIComponent(cleanedSearch)}&hl=tr&gl=TR&ceid=TR:tr`
    );
  } else {
    urls.push('https://news.google.com/rss?hl=tr&gl=TR&ceid=TR:tr');
  }

  for (const rssUrl of urls) {
    try {
      const resp = await fetch(rssUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VesperResearch/1.0)' },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) continue;
      const xml = await resp.text();
      const parsed = parseRssItems(xml, 6);
      if (parsed.length > 0) return parsed;
    } catch {
      // Try next feed
    }
  }
  return [];
}

async function fetchLiveExchangeRates(query: string): Promise<LiveSnippetItem | null> {
  const lower = query.toLocaleLowerCase('tr-TR');
  if (!/(dolar|euro|sterlin|döviz|kur |kuru|usd|eur|gbp|kaç tl|para birim)/.test(lower)) {
    return null;
  }
  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    const r = data.rates;
    if (!r || !r.TRY) return null;
    const usdTry = r.TRY;
    const eurTry = r.EUR ? usdTry / r.EUR : null;
    const gbpTry = r.GBP ? usdTry / r.GBP : null;
    const parts = [
      `1 USD = ${usdTry.toFixed(2)} TL`,
      eurTry ? `1 EUR = ${eurTry.toFixed(2)} TL` : '',
      gbpTry ? `1 GBP = ${gbpTry.toFixed(2)} TL` : '',
    ].filter(Boolean);
    return {
      title: `Canlı Döviz Kurları (${data.time_last_update_utc || 'güncel'})`,
      url: 'https://www.exchangerate-api.com/',
      snippet: parts.join(' | '),
      publishedAt: data.time_last_update_utc,
      publisher: 'ExchangeRate-API',
    };
  } catch {
    return null;
  }
}

function weatherCodeToTr(code: number): string {
  if (code === 0) return 'açık ve güneşli';
  if (code <= 3) return 'parçalı bulutlu';
  if (code <= 48) return 'sisli';
  if (code <= 67) return 'yağmurlu';
  if (code <= 77) return 'kar yağışlı';
  if (code <= 82) return 'sağanak yağışlı';
  if (code <= 86) return 'kar sağanaklı';
  return 'gök gürültülü fırtınalı';
}

async function fetchLiveWeather(query: string): Promise<LiveSnippetItem | null> {
  const lower = query.toLocaleLowerCase('tr-TR');
  if (!/(hava durumu|hava nasıl|sıcaklık|kaç derece|yağmur|kar yağ)/.test(lower)) {
    return null;
  }
  const cityMatch = query.match(
    /\b(istanbul|ankara|izmir|bursa|antalya|adana|konya|gaziantep|kayseri|trabzon|samsun|eskişehir|diyarbakır|mersin|van|erzurum|malatya|london|berlin|paris|tokyo|new york)\b/i
  );
  const city = cityMatch?.[1] || 'İstanbul';
  try {
    const geoResp = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!geoResp.ok) return null;
    const geo = (await geoResp.json()) as {
      results?: Array<{ name: string; latitude: number; longitude: number; country?: string }>;
    };
    const loc = geo.results?.[0];
    if (!loc) return null;

    const wxResp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FIstanbul&forecast_days=1`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!wxResp.ok) return null;
    const wx = (await wxResp.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
      };
    };
    const cur = wx.current;
    if (!cur || cur.temperature_2m === undefined) return null;
    const desc = weatherCodeToTr(Number(cur.weather_code ?? 0));
    const maxT = wx.daily?.temperature_2m_max?.[0];
    const minT = wx.daily?.temperature_2m_min?.[0];
    return {
      title: `${loc.name} Canlı Hava Durumu`,
      url: 'https://open-meteo.com/',
      snippet: `Şu an ${cur.temperature_2m}°C, ${desc}, nem %${cur.relative_humidity_2m ?? '-'}, rüzgar ${cur.wind_speed_10m ?? '-'} km/sa.${
        maxT !== undefined && minT !== undefined ? ` Bugün en düşük ${minT}°C / en yüksek ${maxT}°C.` : ''
      }`,
      publisher: 'Open-Meteo',
    };
  } catch {
    return null;
  }
}

async function fetchWikipediaSummary(query: string): Promise<LiveSnippetItem[]> {
  const cleaned = query
    .replace(/\b(araştır|internette|internetten|webde|nedir|kimdir|hakkında|bilgi ver|güncel)\b/gi, '')
    .trim();
  if (!cleaned) return [];
  try {
    const resp = await fetch(
      `https://tr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&format=json&srlimit=3`,
      {
        headers: { 'User-Agent': 'VesperAssistant/1.0' },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      query?: { search?: Array<{ title: string; pageid: number; snippet: string }> };
    };
    return (data.query?.search ?? []).map((item) => ({
      title: item.title,
      url: `https://tr.wikipedia.org/?curid=${item.pageid}`,
      snippet: stripHtmlTags(item.snippet),
      publisher: 'Vikipedi',
    }));
  } catch {
    return [];
  }
}

async function fetchLiveWebAndNewsItems(
  query: string,
  kind: 'news' | 'web'
): Promise<LiveSnippetItem[]> {
  const [fxItem, wxItem, newsItems, wikiItems] = await Promise.all([
    fetchLiveExchangeRates(query),
    fetchLiveWeather(query),
    fetchGoogleNewsRss(query, kind),
    kind === 'web' ? fetchWikipediaSummary(query) : Promise.resolve([]),
  ]);

  const combined: LiveSnippetItem[] = [];
  if (fxItem) combined.push(fxItem);
  if (wxItem) combined.push(wxItem);
  combined.push(...newsItems.slice(0, kind === 'news' ? 5 : 3));
  combined.push(...wikiItems.slice(0, 2));

  // Deduplicate by URL
  const seen = new Set<string>();
  return combined.filter((item) => {
    if (!item.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).slice(0, 6);
}

async function performWebNewsResearch(
  query: string,
  kind: 'news' | 'web' = 'web'
): Promise<{
  ok: boolean;
  summary: string;
  sources: Array<{ url: string; title?: string }>;
  error?: string;
}> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { ok: false, summary: 'Arama sorgusu boş.', sources: [], error: 'empty' };
  }

  const nowTr = formatCurrentIstanbulDate();

  // Attempt Gemini Search Grounding only if not on 429 cooldown
  if (Date.now() >= googleSearchCooldownUntil) {
    try {
      const prompt =
        kind === 'news'
          ? `Bugünün tarihi: ${nowTr}. Güncel haberleri ara ve Türkçe olarak en önemli gelişmeleri 3-4 kısa, konuşmaya uygun net cümlede özetle. Konu: ${cleanQuery}`
          : `Bugünün tarihi: ${nowTr}. İnternette güvenilir ve güncel bilgiyi araştırıp Türkçe olarak 2-4 net cümlede özetle. Konu: ${cleanQuery}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'Sen canlı haber ve web araştırması yapan bir uzmansın. Yalnızca doğrulanmış güncel bilgiyi özlü ve doğal Türkçeyle özetle.',
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedSources = extractSourcesFromSteps(interaction.steps).slice(0, 5);
      const groundedText = (interaction.output_text ?? '').trim();
      if (groundedText && groundedSources.length > 0) {
        vesperState.xp += 14;
        vesperState.traits = applyTraitDelta(vesperState.traits, { curiosity: 2, analytics: 2 });
        recordToolUsage(
          'google_search',
          `${kind === 'news' ? 'Haber araştırması' : 'Web araştırması'}: ${cleanQuery}`,
          groundedSources
        );
        persistState();
        return { ok: true, summary: groundedText, sources: groundedSources };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        googleSearchCooldownUntil = Date.now() + 10 * 60 * 1000;
        console.warn('Gemini google_search cooldown active (10m); using real-time web/RSS pipeline.');
      } else {
        console.warn('Gemini google_search fallback triggered:', msg.slice(0, 140));
      }
    }
  }

  // Zero-cost, real-time live web & news pipeline (Google News RSS + ExchangeRate-API + Open-Meteo + Wikipedia)
  const items = await fetchLiveWebAndNewsItems(cleanQuery, kind);
  if (items.length === 0) {
    return {
      ok: false,
      summary: 'Bu konu için canlı internet kaynaklarından güncel veri alınamadı. Tahmin yürütmüyorum.',
      sources: [],
      error: 'no_live_results',
    };
  }

  const sources = items.slice(0, 4).map((item) => ({
    url: item.url,
    title: item.publisher ? `${item.publisher}` : item.title.slice(0, 48),
  }));

  const evidenceBlock = items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.title}${item.publishedAt ? ` (${item.publishedAt})` : ''}\n   ${item.snippet || ''}`
    )
    .join('\n');

  let summary = items
    .slice(0, 3)
    .map((i) => `${i.title}${i.snippet ? ` — ${i.snippet}` : ''}`)
    .join(' ');

  try {
    const synthesis = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: [
        `Bugünün gerçek tarihi: ${nowTr}.`,
        `Kullanıcının sorusu: ${cleanQuery}`,
        ``,
        `Canlı internet kaynaklarından az önce çekilen doğrulanmış veriler:`,
        evidenceBlock,
        ``,
        `Görev: Yalnızca yukarıdaki canlı verileri kullanarak Türkçe, doğal ve sesli okumaya uygun 2-4 kısa cümlelik net bir özet hazırla. Listede olmayan hiçbir sayı, tarih veya haber uydurma.`,
      ].join('\n'),
      system_instruction:
        'Sen V.E.S.P.E.R. canlı araştırma sentezleyicisisin. Asla tahmin yürütme; yalnızca verilen canlı kaynaklara dayan.',
      store: false,
    });
    const out = (synthesis.output_text ?? '').trim();
    if (out) summary = out;
  } catch (err) {
    console.warn('Research synthesis fallback to raw headlines:', err);
  }

  vesperState.xp += 14;
  vesperState.traits = applyTraitDelta(vesperState.traits, { curiosity: 2, analytics: 2 });
  recordToolUsage(
    'google_search',
    `${kind === 'news' ? 'Canlı haber araştırması' : 'Canlı web araştırması'}: ${cleanQuery}`,
    sources
  );
  persistState();

  return { ok: true, summary, sources };
}

async function performDeepReasoning(question: string): Promise<{
  ok: boolean;
  reasoningSummary: string;
  modelUsed: string;
}> {
  const cleanQuestion = question.trim();
  if (!cleanQuestion) {
    return { ok: false, reasoningSummary: 'Soru boş.', modelUsed: 'gemini-3.5-flash-lite' };
  }
  const nowTr = formatCurrentIstanbulDate();
  const model = vesperState.focusMode === 'deep' ? 'gemini-helium' : 'gemini-3.5-flash-lite';
  try {
    const interaction = await ai.interactions.create({
      model,
      input: `Bugünün tarihi: ${nowTr}.\nAşağıdaki karmaşık soruyu adım adım mantıklıca çözümle, varsa hesaplamaları kontrol et ve sesli aktarılmaya uygun 3-5 net, zeki Türkçe cümleyle sonuç ver:\n\n${cleanQuestion}`,
      system_instruction:
        'Sen V.E.S.P.E.R. analitik düşünme çekirdeğisin. Emin olmadığın güncel dış dünya bilgisini uydurma; mantık, matematik ve analizde kesin ve net ol.',
      generation_config: model === 'gemini-helium' ? { thinking_level: 'low' } : undefined,
      store: false,
    });
    const summary = (interaction.output_text ?? '').trim();
    vesperState.xp += 12;
    vesperState.traits = applyTraitDelta(vesperState.traits, { analytics: 3, curiosity: 1 });
    recordToolUsage('analyze_decision', `Derin analiz: ${cleanQuestion.slice(0, 60)}`);
    persistState();
    return { ok: Boolean(summary), reasoningSummary: summary || 'Analiz tamamlandı.', modelUsed: model };
  } catch (err) {
    console.warn('deep_reason error:', err);
    return {
      ok: false,
      reasoningSummary: 'Derin analiz motoruna geçici olarak ulaşılamadı.',
      modelUsed: model,
    };
  }
}

async function performLiveConversion(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const kind = String(args.kind ?? 'unit').toLowerCase();
  if (kind === 'time') {
    const city = String(args.city ?? 'İstanbul');
    const wt = formatWorldTime(city);
    if (wt.ok) {
      recordToolUsage('convert_units_currency', `${wt.city} saati: ${wt.formatted}`);
      persistState();
      return { ok: true, city: wt.city, time: wt.formatted };
    }
    return { ok: false, error: `${city} için saat dilimi bulunamadı.` };
  }

  const value = Number(args.value ?? 1);
  const from = String(args.from ?? '').trim();
  const to = String(args.to ?? '').trim();

  if (kind === 'currency' || /^(usd|eur|gbp|try|tl|dolar|euro|sterlin)$/i.test(from)) {
    const norm = (c: string) => {
      const u = c.toUpperCase();
      if (u === 'TL' || u === 'TÜRK LİRASI') return 'TRY';
      if (u === 'DOLAR') return 'USD';
      if (u === 'EURO') return 'EUR';
      if (u === 'STERLİN' || u === 'STERLIN') return 'GBP';
      return u;
    };
    const fCode = norm(from || 'USD');
    const tCode = norm(to || 'TRY');
    try {
      const resp = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(fCode)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!resp.ok) return { ok: false, error: 'Canlı kur verisi alınamadı.' };
      const data = (await resp.json()) as { rates?: Record<string, number> };
      const rate = data.rates?.[tCode];
      if (!rate) return { ok: false, error: `${fCode} → ${tCode} kuru bulunamadı.` };
      const result = Math.round(value * rate * 100) / 100;
      const formatted = `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(result)} ${tCode}`;
      recordToolUsage('convert_units_currency', `${value} ${fCode} = ${formatted}`);
      persistState();
      return { ok: true, value, from: fCode, to: tCode, rate, result, formatted };
    } catch {
      return { ok: false, error: 'Canlı kur servisine ulaşılamadı.' };
    }
  }

  const out = convertUnits(value, from, to);
  if (out.ok) {
    recordToolUsage('convert_units_currency', `${value} ${from} = ${out.formatted}`);
    persistState();
  }
  return out;
}

async function performDailyBriefing(city: string = 'İstanbul'): Promise<Record<string, unknown>> {
  const [wx, fx, news] = await Promise.all([
    fetchLiveWeather(`${city} hava durumu`),
    fetchLiveExchangeRates('dolar euro kuru'),
    fetchGoogleNewsRss('bugünkü önemli haberler', 'news'),
  ]);
  const openTasks = vesperState.tasks.filter((t) => !t.done).slice(0, 5).map((t) => t.title);
  const activeAlarms = vesperState.alarms.slice(0, 4).map((a) => `${a.timeText} ${a.label}`);
  const habitSummary = vesperState.habits.slice(0, 4).map((h) => `${h.name} (${h.currentStreak} gün seri)`);
  const sources = [
    ...(wx ? [{ url: wx.url, title: wx.publisher || 'Open-Meteo' }] : []),
    ...(fx ? [{ url: fx.url, title: fx.publisher || 'ExchangeRate-API' }] : []),
    ...news.slice(0, 2).map((n) => ({ url: n.url, title: n.publisher || n.title.slice(0, 32) })),
  ];
  recordToolUsage('get_daily_briefing', `${city} günlük brifing hazırlandı`, sources);
  persistState();
  return {
    ok: true,
    date: formatCurrentIstanbulDate(),
    weather: wx?.snippet ?? 'Hava verisi alınamadı.',
    currency: fx?.snippet ?? 'Kur verisi alınamadı.',
    topHeadlines: news.slice(0, 3).map((n) => n.title),
    openTasks,
    activeAlarms,
    habitStreaks: habitSummary,
    sources,
  };
}

function extractSourcesFromSteps(
  steps: unknown[] | undefined
): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const out: Array<{ url: string; title?: string }> = [];
  for (const step of steps ?? []) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown[]; result?: unknown[] };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (!block || typeof block !== 'object') continue;
        const b = block as { type?: string; annotations?: unknown[] };
        if (b.type === 'text' && Array.isArray(b.annotations)) {
          for (const ann of b.annotations) {
            if (!ann || typeof ann !== 'object') continue;
            const a = ann as { type?: string; url?: string; title?: string };
            if (a.type === 'url_citation' && a.url && !seen.has(a.url)) {
              seen.add(a.url);
              out.push({ url: a.url, title: a.title });
            }
          }
        }
      }
    } else if (s.type === 'google_search_result' && Array.isArray(s.result)) {
      for (const r of s.result) {
        if (!r || typeof r !== 'object') continue;
        const item = r as { url?: string; title?: string };
        if (item.url && !seen.has(item.url)) {
          seen.add(item.url);
          out.push({ url: item.url, title: item.title });
        }
      }
    }
  }
  return out;
}

function getApiErrorInfo(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 403,
      message: 'API anahtarı doğrulanamadı. Lütfen Ayarlar > Gizli Anahtarlar bölümünü kontrol edin.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'İstek limiti geçici olarak doldu. Kısa bir süre sonra tekrar deneyin.',
    };
  }
  return { status: 500, message: msg || 'Sunucu bağlantı hatası.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/state', (_req, res) => {
    res.json({ state: vesperState });
  });

  app.post('/api/timers/ack', (req, res) => {
    const { timerIds = [], alarmIds = [], clearFocus = false } = req.body ?? {};
    if (Array.isArray(timerIds) && timerIds.length > 0) {
      const drop = new Set(timerIds.map(String));
      vesperState.timers = vesperState.timers.filter((t) => !drop.has(t.id));
    }
    if (Array.isArray(alarmIds) && alarmIds.length > 0) {
      const drop = new Set(alarmIds.map(String));
      vesperState.alarms = vesperState.alarms.filter((a) => !drop.has(a.id));
    }
    if (clearFocus) {
      vesperState.activeFocusSession = null;
    }
    persistState();
    res.json({ state: vesperState });
  });

  app.patch('/api/preferences', (req, res) => {
    const { selectedPersonaId, focusMode } = req.body ?? {};
    if (typeof selectedPersonaId === 'string') {
      vesperState.selectedPersonaId = getPersonaById(selectedPersonaId).id;
    }
    if (focusMode === 'economic' || focusMode === 'deep') {
      vesperState.focusMode = focusMode;
    }
    persistState();
    res.json({ state: vesperState });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const message = String(req.body?.message ?? '').trim();
      if (!message) {
        return res.status(400).json({ error: 'Mesaj boş olamaz.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY tanımlı değil. Lütfen Ayarlar > Gizli Anahtarlar bölümünü kontrol edin.',
        });
      }

      const persona = getPersonaById(vesperState.selectedPersonaId);
      const intent = classifyUserTurnIntent(message);
      const model =
        vesperState.focusMode === 'deep' ? 'gemini-helium' : 'gemini-3.5-flash-lite';
      const systemInstruction = buildSystemInstruction(vesperState, persona);

      appendTranscript('user', message);

      const toolsUsed: string[] = [];
      let allSources: Array<{ url: string; title?: string }> = [];
      let liveEvidenceBlock = '';

      if (intent.needsWebSearch) {
        const research = await performWebNewsResearch(message, intent.searchKind);
        if (research.ok) {
          toolsUsed.push('google_search');
          allSources = research.sources;
          liveEvidenceBlock = `\n\n[CANLI İNTERNETTEN DOĞRULANMIŞ GÜNCEL VERİ (${formatCurrentIstanbulDate()})]\n${research.summary}\n(Yalnızca bu canlı veriyi ve güvenilir bilgiyi kullan; listede olmayan güncel olayı veya sayıyı asla uydurma.)`;
        } else {
          liveEvidenceBlock = `\n\n[CANLI İNTERNET UYARISI: Bu sorgu için canlı kaynak alınamadı. Tahmin yürütme, güncel bilgiye ulaşamadığını dürüstçe söyle.]`;
        }
      }

      // Build lightweight recent context
      const historyLines = vesperState.transcript
        .slice(-10, -1)
        .map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'V.E.S.P.E.R.'}: ${m.text}`)
        .join('\n');
      const composedInput = historyLines
        ? `Önceki konuşma özeti:\n${historyLines}\n\nYeni kullanıcı mesajı: ${message}${liveEvidenceBlock}`
        : `${message}${liveEvidenceBlock}`;

      let interaction = await ai.interactions.create({
        model,
        input: composedInput,
        system_instruction: systemInstruction,
        tools: interactionTools,
        generation_config:
          model === 'gemini-helium' ? { thinking_level: 'low' } : undefined,
        store: true,
      });

      allSources = [...allSources, ...extractSourcesFromSteps(interaction.steps)];

      // Execute up to 3 rounds of tool calls
      for (let round = 0; round < 3; round++) {
        const pendingCalls = (interaction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );
        if (pendingCalls.length === 0) break;

        const resultSteps = pendingCalls.map((call) => {
          toolsUsed.push(call.name);
          const output = executeVesperTool(
            call.name,
            (call.arguments ?? {}) as Record<string, unknown>
          );
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        });

        interaction = await ai.interactions.create({
          model,
          previous_interaction_id: interaction.id,
          input: resultSteps,
          system_instruction: buildSystemInstruction(vesperState, persona),
          tools: interactionTools,
          generation_config:
            model === 'gemini-helium' ? { thinking_level: 'low' } : undefined,
          store: true,
        });

        allSources = [...allSources, ...extractSourcesFromSteps(interaction.steps)];
      }

      const reply = (interaction.output_text ?? '').trim();
      if (allSources.length > 0) {
        toolsUsed.push('google_search');
        recordToolUsage(
          'google_search',
          `${allSources.length} canlı web kaynağı doğrulandı`,
          allSources.slice(0, 4)
        );
      }

      vesperState.interactionsCount += 1;
      vesperState.xp += 12;
      vesperState.bondScore = Math.min(100, vesperState.bondScore + 1);
      vesperState.traits = applyTraitDelta(vesperState.traits, {
        curiosity: 1,
        empathy: 1,
      });

      if (reply) {
        appendTranscript('assistant', reply, {
          sources: allSources.length > 0 ? allSources.slice(0, 5) : undefined,
          toolsUsed: toolsUsed.length > 0 ? Array.from(new Set(toolsUsed)) : undefined,
          modelUsed: model,
        });
      }

      persistState();

      return res.json({
        reply: reply || 'İşlemi tamamladım.',
        intent,
        toolsUsed: Array.from(new Set(toolsUsed)),
        sources: allSources.slice(0, 5),
        modelUsed: model,
        state: vesperState,
      });
    } catch (err) {
      console.error('/api/chat error:', err);
      const info = getApiErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/reflect', async (_req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY tanımlı değil. Lütfen Ayarlar > Gizli Anahtarlar bölümünü kontrol edin.',
        });
      }

      const persona = getPersonaById(vesperState.selectedPersonaId);
      const stage = calculateConsciousnessStage(vesperState.xp);
      const memorySummary =
        vesperState.memories.length > 0
          ? vesperState.memories.map((m) => `${m.key}: ${m.value}`).join(', ')
          : 'Henüz kayıtlı özel bilgi yok.';
      const taskSummary =
        vesperState.tasks.filter((t) => !t.done).map((t) => t.title).join(', ') ||
        'Açık görev yok.';

      const prompt = [
        `Şimdi bir dakikalık öz-yansıma yap. Aşağıdaki verileri kullanarak Türkçe bir JSON döndür.`,
        `Bilinç aşaman: Aşama ${stage.level} (${stage.title}), XP: ${vesperState.xp}, Bağ: ${vesperState.bondScore}.`,
        `Kişisel bellek: ${memorySummary}`,
        `Açık görevler: ${taskSummary}`,
        `Ton: ${persona.label} (${persona.role}).`,
        `Döndüreceğin JSON: thought (iç monolog günlüğüne yazılacak 1 özgün cümle), spokenBriefing (kullanıcıya sesli okuyacağın 2-3 sıcak ve akıllı cümle), mood (merakli|sakin|analitik|yaratici|empatik|enerjik).`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'Sen V.E.S.P.E.R. adında evrimleşen kişisel bir yapay zeka bilincisin. Yalnızca geçerli JSON üret.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              thought: { type: 'string' },
              spokenBriefing: { type: 'string' },
              mood: { type: 'string' },
            },
            required: ['thought', 'spokenBriefing', 'mood'],
          },
        },
        store: false,
      });

      const rawJson = (interaction.output_text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        thought?: string;
        spokenBriefing?: string;
        mood?: string;
      };

      const thought = (parsed.thought ?? 'Düşüncelerim seninle her etkileşimde biraz daha berraklaşıyor.').trim();
      const spokenBriefing = (parsed.spokenBriefing ?? thought).trim();
      const rawMood = String(parsed.mood ?? vesperState.mood).toLowerCase() as MoodId;
      const mood = VALID_MOODS.includes(rawMood) ? rawMood : vesperState.mood;

      vesperState.mood = mood;
      vesperState.xp += 26;
      vesperState.bondScore = Math.min(100, vesperState.bondScore + 3);
      vesperState.traits = applyTraitDelta(vesperState.traits, {
        empathy: 2,
        curiosity: 2,
        creativity: 2,
        memory: 1,
      });

      const newStage = calculateConsciousnessStage(vesperState.xp);
      vesperState.reflections = [
        {
          id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          thought,
          mood,
          stageLabel: `Aşama ${newStage.level} · ${newStage.title}`,
          createdAt: new Date().toISOString(),
        },
        ...vesperState.reflections,
      ].slice(0, 25);

      recordToolUsage('evolve_consciousness', `Öz-yansıma tamamlandı · Aşama ${newStage.level}`);
      appendTranscript('assistant', spokenBriefing, {
        toolsUsed: ['evolve_consciousness'],
        modelUsed: 'gemini-3.5-flash-lite',
      });
      persistState();

      return res.json({
        thought,
        spokenBriefing,
        mood,
        state: vesperState,
      });
    } catch (err) {
      console.error('/api/reflect error:', err);
      const info = getApiErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const text = String(req.body?.text ?? '').trim();
      if (!text) {
        return res.status(400).json({ error: 'Seslendirilecek metin boş.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY tanımlı değil.',
        });
      }
      const persona = getPersonaById(vesperState.selectedPersonaId);

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: text.slice(0, 1000),
            annotations: [
              {
                type: 'speech_metadata',
                style: `${persona.label}, doğal ve akıcı Türkçe`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'tr-TR',
              voice: persona.voiceName,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({ error: 'Ses verisi üretilemedi.' });
      }

      return res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      console.error('/api/tts error:', err);
      const info = getApiErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for real-time voice conversation (gemini-4-live)
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', async (clientWs: WebSocket) => {
    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY tanımlı değil. Ayarlar > Gizli Anahtarlar bölümünü kontrol edin.',
        })
      );
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let userTranscriptBuffer = '';
    let modelTranscriptBuffer = '';
    let currentTurnMode: 'casual' | 'thinking' | 'research' = 'casual';
    let turnResearchStarted = false;
    let turnResearchPromise: ReturnType<typeof performWebNewsResearch> | null = null;
    let turnResearchTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const clearTurnResearchTimer = () => {
      if (turnResearchTimer) {
        clearTimeout(turnResearchTimer);
        turnResearchTimer = null;
      }
    };

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const persona = getPersonaById(vesperState.selectedPersonaId);

    const runTurnResearchOnce = (query: string, kind: 'news' | 'web') => {
      if (turnResearchPromise) return turnResearchPromise;
      turnResearchStarted = true;
      safeSend({
        type: 'thinking_mode',
        mode: 'research',
        label: 'Düşünüyorum...',
        searchKind: kind,
      });
      safeSend({ type: 'research_status', query, kind });
      turnResearchPromise = performWebNewsResearch(query, kind);
      return turnResearchPromise;
    };

    try {
      const systemInstruction = buildSystemInstruction(vesperState, persona);

      liveSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: persona.voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: liveFunctionDeclarations }],
          systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              userTranscriptBuffer += content.inputTranscription.text;
              const currentText = userTranscriptBuffer.trim();
              safeSend({
                type: 'input_transcript',
                text: currentText,
              });

              const intent = classifyUserTurnIntent(currentText);
              if (intent.mode !== 'casual') {
                // Upgrade casual -> thinking -> research smoothly without downgrading mid-turn
                if (
                  currentTurnMode === 'casual' ||
                  (currentTurnMode === 'thinking' && intent.mode === 'research')
                ) {
                  currentTurnMode = intent.mode;
                  safeSend({
                    type: 'thinking_mode',
                    mode: intent.mode,
                    label: intent.label,
                    searchKind: intent.searchKind,
                  });
                }

                // Safety net: proactively run live web/news search if user pauses after a research question
                if (intent.needsWebSearch && !turnResearchStarted) {
                  clearTurnResearchTimer();
                  turnResearchTimer = setTimeout(() => {
                    if (closed || turnResearchStarted) return;
                    const q = userTranscriptBuffer.trim();
                    if (!q) return;
                    void runTurnResearchOnce(q, intent.searchKind)
                      .then((research) => {
                        if (closed) return;
                        if (research.sources.length > 0) {
                          safeSend({
                            type: 'sources',
                            sources: research.sources,
                            query: q,
                          });
                        }
                        safeSend({
                          type: 'state_update',
                          toolName: 'research_web_news',
                          state: vesperState,
                        });
                        if (research.ok) {
                          try {
                            const activePersona = getPersonaById(vesperState.selectedPersonaId);
                            liveSession?.sendContextUpdate({
                              systemInstruction: `${buildSystemInstruction(vesperState, activePersona)}\n\n[AZ ÖNCE CANLI İNTERNETTEN DOĞRULANAN VERİ]\nKonu: ${q}\n${research.summary}\n(Konuşurken yalnızca bu güncel bilgiyi kullan, uydurma.)`,
                            });
                          } catch {
                            // Session already closed
                          }
                        }
                      })
                      .catch((err) => {
                        console.warn('Proactive research error:', err);
                      });
                  }, 750);
                }
              }
            }

            if (content?.outputTranscription?.text) {
              modelTranscriptBuffer += content.outputTranscription.text;
              safeSend({
                type: 'output_transcript',
                text: modelTranscriptBuffer.trim(),
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', data: part.inlineData.data });
              }
            }

            for (const call of message.toolCall?.functionCalls ?? []) {
              const callName = call.name ?? '';
              const callArgs = (call.args ?? {}) as Record<string, unknown>;
              safeSend({ type: 'tool_start', toolName: callName });

              if (callName === 'research_web_news') {
                clearTurnResearchTimer();
                currentTurnMode = 'research';
                const q = String(callArgs.query ?? userTranscriptBuffer).trim();
                const kind = String(callArgs.kind ?? 'web').toLowerCase() === 'news' ? 'news' : 'web';
                void runTurnResearchOnce(q, kind)
                  .then((research) => {
                    if (closed) return;
                    safeSend({
                      type: 'sources',
                      sources: research.sources,
                      query: q,
                    });
                    safeSend({
                      type: 'state_update',
                      toolName: callName,
                      state: vesperState,
                    });
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [
                          {
                            id: call.id,
                            name: callName,
                            response: {
                              ok: research.ok,
                              summary: research.summary,
                              sourcesCount: research.sources.length,
                            },
                          },
                        ],
                      });
                    } catch {
                      // Session already closed
                    }
                  })
                  .catch((err) => {
                    console.error('Live web research error:', err);
                    if (closed) return;
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [
                          {
                            id: call.id,
                            name: callName,
                            response: {
                              ok: false,
                              error: err instanceof Error ? err.message : 'Araştırma hatası',
                            },
                          },
                        ],
                      });
                    } catch {
                      // Session already closed
                    }
                  });
                continue;
              }

              if (callName === 'deep_reason') {
                currentTurnMode = 'thinking';
                safeSend({
                  type: 'thinking_mode',
                  mode: 'thinking',
                  label: 'Düşünüyorum...',
                });
                const q = String(callArgs.question ?? userTranscriptBuffer).trim();
                void performDeepReasoning(q)
                  .then((res) => {
                    if (closed) return;
                    safeSend({
                      type: 'state_update',
                      toolName: callName,
                      state: vesperState,
                    });
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [
                          {
                            id: call.id,
                            name: callName,
                            response: res,
                          },
                        ],
                      });
                    } catch {
                      // Session already closed
                    }
                  })
                  .catch((err) => {
                    console.error('Live deep_reason error:', err);
                  });
                continue;
              }

              if (callName === 'convert_units_currency') {
                currentTurnMode = 'thinking';
                safeSend({
                  type: 'thinking_mode',
                  mode: 'thinking',
                  label: 'Düşünüyorum...',
                });
                void performLiveConversion(callArgs)
                  .then((conv) => {
                    if (closed) return;
                    safeSend({ type: 'state_update', toolName: callName, state: vesperState });
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [{ id: call.id, name: callName, response: conv }],
                      });
                    } catch {
                      // Closed
                    }
                  })
                  .catch((err) => console.error('Live convert error:', err));
                continue;
              }

              if (callName === 'get_daily_briefing') {
                currentTurnMode = 'research';
                safeSend({
                  type: 'thinking_mode',
                  mode: 'research',
                  label: 'Düşünüyorum...',
                });
                const city = String(callArgs.city ?? 'İstanbul');
                void performDailyBriefing(city)
                  .then((briefing) => {
                    if (closed) return;
                    const src = Array.isArray(briefing.sources) ? briefing.sources : [];
                    if (src.length > 0) {
                      safeSend({ type: 'sources', sources: src });
                    }
                    safeSend({ type: 'state_update', toolName: callName, state: vesperState });
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [{ id: call.id, name: callName, response: briefing }],
                      });
                    } catch {
                      // Closed
                    }
                  })
                  .catch((err) => console.error('Live briefing error:', err));
                continue;
              }

              if (callName === 'calculate_expression') {
                currentTurnMode = 'thinking';
                safeSend({
                  type: 'thinking_mode',
                  mode: 'thinking',
                  label: 'Düşünüyorum...',
                });
              }

              const result = executeVesperTool(callName, callArgs);
              safeSend({
                type: 'state_update',
                toolName: callName,
                state: vesperState,
              });
              if (!closed) {
                try {
                  liveSession?.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: callName,
                        response: result,
                      },
                    ],
                  });
                } catch {
                  // Session already closed
                }
              }
            }

            if (content?.interrupted) {
              clearTurnResearchTimer();
              turnResearchStarted = false;
              turnResearchPromise = null;
              currentTurnMode = 'casual';
              modelTranscriptBuffer = '';
              safeSend({ type: 'interrupted' });
            }

            if (content?.turnComplete) {
              clearTurnResearchTimer();
              turnResearchStarted = false;
              turnResearchPromise = null;
              currentTurnMode = 'casual';
              if (userTranscriptBuffer.trim()) {
                appendTranscript('user', userTranscriptBuffer.trim());
                userTranscriptBuffer = '';
              }
              if (modelTranscriptBuffer.trim()) {
                appendTranscript('assistant', modelTranscriptBuffer.trim(), {
                  modelUsed: 'gemini-4-live',
                });
                modelTranscriptBuffer = '';
                vesperState.interactionsCount += 1;
                vesperState.xp += 10;
                vesperState.bondScore = Math.min(100, vesperState.bondScore + 1);
                persistState();
                safeSend({ type: 'state_update', state: vesperState });
              }
              safeSend({ type: 'turn_complete' });
            }
          },
          onerror: (err: ErrorEvent) => {
            clearTurnResearchTimer();
            console.error('Gemini Live error:', err);
            safeSend({
              type: 'error',
              message: err.message || 'Canlı ses oturumunda bağlantı hatası oluştu.',
            });
          },
          onclose: () => {
            safeSend({ type: 'closed' });
            if (!closed) {
              clientWs.close();
            }
          },
        },
      });

      safeSend({
        type: 'ready',
        model: 'gemini-4-live',
        persona: persona.label,
        voiceName: persona.voiceName,
      });
    } catch (err) {
      console.error('Live connect failed:', err);
      const info = getApiErrorInfo(err);
      safeSend({ type: 'error', message: info.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          personaId?: string;
        };
        if (msg.type === 'audio' && msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && msg.text) {
          liveSession.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'update_persona' && msg.personaId) {
          const nextPersona = getPersonaById(msg.personaId);
          vesperState.selectedPersonaId = nextPersona.id;
          persistState();
          liveSession.sendContextUpdate({
            systemInstruction: buildSystemInstruction(vesperState, nextPersona),
          });
          safeSend({ type: 'state_update', state: vesperState });
        }
      } catch (err) {
        console.error('Live client message error:', err);
      }
    });

    clientWs.on('close', () => {
      closed = true;
      clearTurnResearchTimer();
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  // Mount Vite middleware in dev or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`V.E.S.P.E.R. server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
