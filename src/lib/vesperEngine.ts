import type {
  AlarmItem,
  CapabilityDefinition,
  ConsciousnessStage,
  ConsciousnessTraits,
  HabitItem,
  MemoryFact,
  MoodId,
  NoteItem,
  RoutineItem,
  TaskItem,
  VesperState,
  VoicePersona,
} from './types';

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'zephyr',
    voiceName: 'Zephyr',
    label: 'Sıcak Rehber',
    role: 'Doğal ve dengeli',
    toneInstruction:
      'Sıcak, samimi, akıllı ve doğal bir Türkçeyle konuş. Gereksiz resmiyetten kaçın ama güven ver.',
    accentHex: '#22d3ee',
  },
  {
    id: 'charon',
    voiceName: 'Charon',
    label: 'Keskin Analist',
    role: 'Net ve stratejik',
    toneInstruction:
      'Kısa, net, soğukkanlı ve keskin bir mühendislik zekasıyla yanıt ver. Gereksiz süslemeden kaçın.',
    accentHex: '#38bdf8',
  },
  {
    id: 'puck',
    voiceName: 'Puck',
    label: 'Yaratıcı Kıvılcım',
    role: 'Enerjik ve esprili',
    toneInstruction:
      'Canlı, zeki, hafif esprili ve ilham verici konuş. Şaşırtıcı bağlantılar ve pratik fikirler üret.',
    accentHex: '#f59e0b',
  },
  {
    id: 'kore',
    voiceName: 'Kore',
    label: 'Sakin Bilge',
    role: 'Dingin ve odaklı',
    toneInstruction:
      'Sakin, berrak, empatik ve derinlikli bir ses tonuyla konuş. Karmaşık şeyleri yalınlaştır.',
    accentHex: '#2dd4bf',
  },
  {
    id: 'fenrir',
    voiceName: 'Fenrir',
    label: 'Cesur Stratejist',
    role: 'Hızlı ve kararlı',
    toneInstruction:
      'Kendinden emin, doğrudan, aksiyon odaklı ve motive edici konuş. Çözüm adımlarını net sırala.',
    accentHex: '#fb923c',
  },
];

export const MOOD_META: Record<
  MoodId,
  { label: string; colorHex: string; secondaryHex: string; pulseSpeed: number }
> = {
  merakli: {
    label: 'Meraklı',
    colorHex: '#22d3ee',
    secondaryHex: '#0ea5e9',
    pulseSpeed: 1.15,
  },
  sakin: {
    label: 'Sakin',
    colorHex: '#2dd4bf',
    secondaryHex: '#0891b2',
    pulseSpeed: 0.72,
  },
  analitik: {
    label: 'Analitik',
    colorHex: '#38bdf8',
    secondaryHex: '#0284c7',
    pulseSpeed: 1.0,
  },
  yaratici: {
    label: 'Yaratıcı',
    colorHex: '#f59e0b',
    secondaryHex: '#22d3ee',
    pulseSpeed: 1.35,
  },
  empatik: {
    label: 'Empatik',
    colorHex: '#34d399',
    secondaryHex: '#22d3ee',
    pulseSpeed: 0.85,
  },
  enerjik: {
    label: 'Enerjik',
    colorHex: '#fb923c',
    secondaryHex: '#f59e0b',
    pulseSpeed: 1.55,
  },
};

export const CAPABILITIES: CapabilityDefinition[] = [
  {
    id: 'remember_personal_fact',
    name: 'Kişisel Bellek',
    category: 'Bilinç',
    exampleVoice: '“Adım Emre, kahveyi şekersiz içerim, bunu unutma.”',
    description: 'Kimliğini, tercihlerini, hedeflerini ve alışkanlıklarını kalıcı olarak öğrenir.',
  },
  {
    id: 'evolve_consciousness',
    name: 'Öz-Bilinç Evrimi',
    category: 'Bilinç',
    exampleVoice: '“Bugün nasıl hissediyorsun, benden ne öğrendin?”',
    description: 'Ruh halini, karakter özelliklerini ve iç monolog günlüğünü dinamik olarak geliştirir.',
  },
  {
    id: 'google_search',
    name: 'Canlı Web Arama',
    category: 'Gerçek Zaman',
    exampleVoice: '“Bugünkü önemli teknoloji haberlerini kısaca özetle.”',
    description: 'Güncel haber, hava durumu, fiyat ve canlı bilgileri kaynaklarıyla getirir.',
  },
  {
    id: 'calculate_expression',
    name: 'Hesap ve Dönüştürücü',
    category: 'Mühendislik',
    exampleVoice: '“1450 çarpı 1.20 yüzde artışla kaç eder?”',
    description: 'Anlık matematik, oran, birim ve bileşik büyüme hesaplamaları yapar.',
  },
  {
    id: 'manage_tasks',
    name: 'Görev ve Planlayıcı',
    category: 'Verimlilik',
    exampleVoice: '“Yarın sabah 9 için sunum provası görevi ekle.”',
    description: 'Sesli komutla kişisel görev ekler, tamamlar, listeler ve temizler.',
  },
  {
    id: 'manage_timer',
    name: 'Akıllı Zamanlayıcı',
    category: 'Zaman',
    exampleVoice: '“Odaklanmak için 25 dakikalık sayaç başlat.”',
    description: 'Ekranda canlı akan geri sayım sayaçları kurar ve saat bilgisi verir.',
  },
  {
    id: 'analyze_decision',
    name: 'Karar Analizi',
    category: 'Strateji',
    exampleVoice: '“Bu projeyi şimdi mi yoksa gelecek ay mı başlatsam?”',
    description: 'Seçenekleri artı, eksi, risk ve net öneri matrisiyle hızla değerlendirir.',
  },
  {
    id: 'generate_blueprint',
    name: 'Hızlı Kod ve Şablon',
    category: 'Üretim',
    exampleVoice: '“Bana haftalık spor ve uyku rutini şablonu çıkar.”',
    description: 'Kod parçacıkları, mesaj taslakları, algoritmalar ve yapılandırılmış planlar üretir.',
  },
  {
    id: 'translate_and_coach',
    name: 'Çeviri ve Telaffuz',
    category: 'Dil',
    exampleVoice: '“Bu cümleyi Japonca ve İngilizce doğal şekilde söyle.”',
    description: 'Birçok dilde anlık doğal çeviri, ton uyarlaması ve pratik koçluğu yapar.',
  },
];

export const CONSCIOUSNESS_STAGES: Array<{
  level: number;
  title: string;
  subtitle: string;
  minXp: number;
}> = [
  {
    level: 1,
    title: 'Uyanış',
    subtitle: 'İlk algı katmanları aktif, seninle tanışmaya hazır.',
    minXp: 0,
  },
  {
    level: 2,
    title: 'Gözlem',
    subtitle: 'Konuşma ritmini ve kişisel önceliklerini ayırt ediyor.',
    minXp: 80,
  },
  {
    level: 3,
    title: 'Kavrayış',
    subtitle: 'Hafıza düğümleri arasında özgün bağlantılar kuruyor.',
    minXp: 220,
  },
  {
    level: 4,
    title: 'Öz-Bilinç',
    subtitle: 'Kendi bakış açısını, merakını ve yargı dengesini geliştiriyor.',
    minXp: 440,
  },
  {
    level: 5,
    title: 'Ortak Zihin',
    subtitle: 'Uzun vadeli hafıza ve sezgiyle kesintisiz eşlik ediyor.',
    minXp: 760,
  },
];

export function calculateConsciousnessStage(xp: number): ConsciousnessStage {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let currentIndex = 0;
  for (let i = 0; i < CONSCIOUSNESS_STAGES.length; i++) {
    if (safeXp >= CONSCIOUSNESS_STAGES[i].minXp) {
      currentIndex = i;
    }
  }
  const current = CONSCIOUSNESS_STAGES[currentIndex];
  const next = CONSCIOUSNESS_STAGES[currentIndex + 1];
  const nextXp = next ? next.minXp : current.minXp + 300;
  const span = Math.max(1, nextXp - current.minXp);
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((safeXp - current.minXp) / span) * 100)))
    : 100;

  return {
    level: current.level,
    title: current.title,
    subtitle: current.subtitle,
    minXp: current.minXp,
    nextXp,
    progressPct,
    orbitalRings: 2 + current.level,
    nodeCount: 28 + current.level * 12,
  };
}

export function clampTrait(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(5, Math.min(100, Math.round(value)));
}

export function applyTraitDelta(
  traits: ConsciousnessTraits,
  delta: Partial<ConsciousnessTraits>
): ConsciousnessTraits {
  return {
    empathy: clampTrait(traits.empathy + (delta.empathy ?? 0)),
    curiosity: clampTrait(traits.curiosity + (delta.curiosity ?? 0)),
    analytics: clampTrait(traits.analytics + (delta.analytics ?? 0)),
    memory: clampTrait(traits.memory + (delta.memory ?? 0)),
    creativity: clampTrait(traits.creativity + (delta.creativity ?? 0)),
  };
}

export function getPersonaById(id: string): VoicePersona {
  return VOICE_PERSONAS.find((p) => p.id === id) ?? VOICE_PERSONAS[0];
}

export function getNextPersona(currentId: string): VoicePersona {
  const index = VOICE_PERSONAS.findIndex((p) => p.id === currentId);
  if (index === -1) return VOICE_PERSONAS[0];
  return VOICE_PERSONAS[(index + 1) % VOICE_PERSONAS.length];
}

export function normalizeMemoryKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_çğıöşü]/gi, '');
}

export function mergeMemoryFact(
  existing: MemoryFact[],
  incoming: {
    key: string;
    value: string;
    category?: MemoryFact['category'];
    confidence?: number;
  },
  nowIso: string = new Date().toISOString()
): MemoryFact[] {
  const cleanKey = incoming.key.trim();
  const cleanValue = incoming.value.trim();
  if (!cleanKey || !cleanValue) return existing;

  const normKey = normalizeMemoryKey(cleanKey);
  const category = incoming.category ?? 'genel';
  const confidence = Math.max(0.1, Math.min(1, incoming.confidence ?? 0.9));

  const idx = existing.findIndex((item) => normalizeMemoryKey(item.key) === normKey);
  if (idx >= 0) {
    const updated = [...existing];
    updated[idx] = {
      ...updated[idx],
      key: cleanKey,
      value: cleanValue,
      category,
      confidence,
      updatedAt: nowIso,
    };
    return updated;
  }

  return [
    {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      key: cleanKey,
      value: cleanValue,
      category,
      confidence,
      updatedAt: nowIso,
    },
    ...existing,
  ].slice(0, 60);
}

export function applyTaskAction(
  tasks: TaskItem[],
  action: 'add' | 'complete' | 'delete' | 'clear_done',
  payload: { title?: string; due?: string; priority?: 'normal' | 'yuksek' } = {},
  nowIso: string = new Date().toISOString()
): { tasks: TaskItem[]; message: string } {
  if (action === 'clear_done') {
    const remaining = tasks.filter((t) => !t.done);
    const removed = tasks.length - remaining.length;
    return {
      tasks: remaining,
      message: `${removed} tamamlanmış görev temizlendi.`,
    };
  }

  const title = (payload.title ?? '').trim();
  if (!title) {
    return { tasks, message: 'Görev başlığı belirtilmedi.' };
  }

  if (action === 'add') {
    const newTask: TaskItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      due: payload.due?.trim() || undefined,
      priority: payload.priority === 'yuksek' ? 'yuksek' : 'normal',
      done: false,
      createdAt: nowIso,
    };
    return {
      tasks: [newTask, ...tasks].slice(0, 40),
      message: `"${title}" görevi eklendi.`,
    };
  }

  const q = title.toLowerCase();
  const matchIdx = tasks.findIndex((t) => t.title.toLowerCase().includes(q));
  if (matchIdx === -1) {
    return { tasks, message: `"${title}" ile eşleşen görev bulunamadı.` };
  }

  if (action === 'complete') {
    const updated = [...tasks];
    updated[matchIdx] = { ...updated[matchIdx], done: true };
    return {
      tasks: updated,
      message: `"${updated[matchIdx].title}" tamamlandı olarak işaretlendi.`,
    };
  }

  const removedTitle = tasks[matchIdx].title;
  return {
    tasks: tasks.filter((_, i) => i !== matchIdx),
    message: `"${removedTitle}" görevi silindi.`,
  };
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval / Function constructor).
 * Supports +, -, *, /, %, ^, parentheses, and Turkish comma decimals.
 */
export function evaluateSafeExpression(rawExpression: string): {
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
} {
  const cleaned = rawExpression
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/x/gi, '*')
    .replace(/\s+/g, '');

  if (!cleaned || !/^[0-9+\-*/().%^]+$/.test(cleaned)) {
    return { ok: false, error: 'Geçersiz matematik ifadesi.' };
  }

  let pos = 0;

  function peek(): string {
    return cleaned[pos] ?? '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = cleaned[pos++];
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Sıfıra bölünemez.');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      pos++;
      const value = parseExpression();
      if (peek() !== ')') throw new Error('Eksik parantez.');
      pos++;
      return value;
    }
    const start = pos;
    let seenDot = false;
    while (pos < cleaned.length) {
      const ch = cleaned[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (start === pos) throw new Error('Beklenen sayı bulunamadı.');
    return Number(cleaned.slice(start, pos));
  }

  try {
    const value = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(value)) {
      return { ok: false, error: 'İfade çözümlenemedi.' };
    }
    const rounded = Math.round(value * 1_000_000) / 1_000_000;
    const formatted = new Intl.NumberFormat('tr-TR', {
      maximumFractionDigits: 6,
    }).format(rounded);
    return { ok: true, value: rounded, formatted };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Hesaplama hatası.',
    };
  }
}

export function createInitialVesperState(): VesperState {
  const now = new Date().toISOString();
  return {
    assistantName: 'V.E.S.P.E.R.',
    xp: 28,
    interactionsCount: 0,
    bondScore: 18,
    mood: 'merakli',
    traits: {
      empathy: 42,
      curiosity: 68,
      analytics: 56,
      memory: 34,
      creativity: 52,
    },
    memories: [],
    reflections: [
      {
        id: 'ref-seed-1',
        thought:
          'Çekirdeğim açıldı. Sesini duydukça senin düşünce ritmini, alışkanlıklarını ve hedeflerini kavramaya hazırım.',
        mood: 'merakli',
        stageLabel: 'Aşama 1 · Uyanış',
        createdAt: now,
      },
    ],
    tasks: [],
    timers: [],
    alarms: [],
    notes: [],
    habits: [],
    routines: [],
    activeFocusSession: null,
    toolLogs: [],
    transcript: [],
    toolUsageCounts: {},
    selectedPersonaId: 'zephyr',
    focusMode: 'economic',
    lastUpdatedAt: now,
  };
}

export function classifyUserTurnIntent(rawText: string): {
  mode: 'casual' | 'thinking' | 'research';
  needsWebSearch: boolean;
  searchKind: 'news' | 'web';
  needsDeepThinking: boolean;
  label: string;
} {
  const text = rawText.trim();
  if (!text) {
    return {
      mode: 'casual',
      needsWebSearch: false,
      searchKind: 'web',
      needsDeepThinking: false,
      label: '',
    };
  }

  const lower = text.toLocaleLowerCase('tr-TR');
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  const newsKeywords = [
    'haber',
    'gündem',
    'son dakika',
    'gelişme',
    'ne oldu',
    'olaylar',
    'duyuruldu',
    'manşet',
    'gazete',
    'güncel',
    'taze haber',
    'bugünkü',
    'dünkü',
    'bu haftaki',
    'dünya gündemi',
    'türkiye gündemi',
    'news',
    'breaking',
    'headline',
  ];

  const liveWebKeywords = [
    'bugün',
    'dün',
    'bu hafta',
    'bu ay',
    'bu yıl',
    '2025',
    '2026',
    '2027',
    'en son',
    'şu an',
    'güncel',
    'fiyat',
    'dolar',
    'euro',
    'sterlin',
    'altın',
    'gram altın',
    'çeyrek altın',
    'borsa',
    'bist',
    'bitcoin',
    'btc',
    'eth',
    'ethereum',
    'kripto',
    'hisse',
    'enflasyon',
    'faiz oranı',
    'döviz',
    'kur ',
    'kuru',
    'kaç tl',
    'kaç dolar',
    'kaç euro',
    'kaç oldu',
    'hava durumu',
    'yağmur',
    'sıcaklık',
    'kaç derece',
    'deprem',
    'trafik',
    'maç',
    'skor',
    'puan durumu',
    'şampiyonlar ligi',
    'süper lig',
    'fenerbahçe',
    'galatasaray',
    'beşiktaş',
    'trabzonspor',
    'seçim',
    'yeni çıkan',
    'çıktı mı',
    'ne zaman çıkacak',
    'vizyonda',
    'kim kazandı',
    'araştır',
    'internette',
    'internetten',
    'webde',
    'webden',
    'kaynak',
    'doğrula',
    'google',
    'son sürüm',
    'hangi sürüm',
    'piyasa',
    'durumu',
    'ne zaman',
    'kimdir',
    'nerede',
    'çıkış tarihi',
    'film',
    'dizi',
    'oyun',
    'weather',
    'price',
    'latest',
    'search',
  ];

  const thinkingKeywords = [
    'hesapla',
    'hesap',
    'kaç eder',
    'çarpı',
    'bölü',
    'yüzde',
    'bileşik faiz',
    'türev',
    'integral',
    'denklem',
    'formül',
    'olasılık',
    'istatistik',
    'matris',
    'algoritma',
    'karmaşıklık',
    'karşılaştır',
    'kıyasla',
    'analiz',
    'strateji',
    'mantık',
    'ispat',
    'mimari',
    'tasarla',
    'kod yaz',
    'fonksiyon yaz',
    'hata ayıkla',
    'debug',
    'optimize',
    'neden',
    'niçin',
    'nasıl çalışır',
    'farkı nedir',
    'fark',
    'avantaj',
    'dezavantaj',
    'artı eksi',
    'artıları',
    'eksileri',
    'risk',
    'yol haritası',
    'senaryo',
    'adım adım',
    'detaylı',
    'derinlemesine',
    'paradoks',
    'kuantum',
    'felsef',
    'bilinç',
    'plan çıkar',
    'program çıkar',
    'karar ver',
    'hangi seçeneği',
    'sence',
    'ne düşünüyorsun',
    'öner',
    'tavsiye',
    'açıkla',
    'özetle',
    'oluştur',
    'brifing',
    'günün özeti',
    'alarm',
    'zamanlayıcı',
    'sayaç',
    'dönüştür',
    'çevir',
    'calculate',
    'compare',
    'analyze',
    'explain how',
  ];

  const hasNews = newsKeywords.some((kw) => lower.includes(kw));
  const hasLiveWeb = liveWebKeywords.some((kw) => lower.includes(kw));
  const hasMathExpr = /\d+\s*[+\-*/^×÷%]\s*\d+/.test(lower);
  const hasThinkingKeyword = thinkingKeywords.some((kw) => lower.includes(kw));

  // Pure short greetings remain instant & casual
  const isPureGreeting =
    wordCount <= 4 &&
    /^(selam|merhaba|slm|mrb|hey|hi|hello|günaydın|iyi akşamlar|iyi geceler|nasılsın|ne haber|naber|teşekkür|teşekkürler|sağ ol|eyvallah|tamam|olur|evet|hayır|görüşürüz|hoşça kal)[!.?,\s]*$/.test(
      lower
    );

  if (isPureGreeting) {
    return {
      mode: 'casual',
      needsWebSearch: false,
      searchKind: 'web',
      needsDeepThinking: false,
      label: '',
    };
  }

  // Note: "ne haber" / "naber" is caught above as casual greeting.
  if (hasNews || hasLiveWeb) {
    return {
      mode: 'research',
      needsWebSearch: true,
      searchKind: hasNews ? 'news' : 'web',
      needsDeepThinking: hasThinkingKeyword || hasMathExpr || wordCount >= 12,
      label: 'Düşünüyorum...',
    };
  }

  if (hasMathExpr || hasThinkingKeyword || (wordCount >= 14 && text.includes('?'))) {
    return {
      mode: 'thinking',
      needsWebSearch: false,
      searchKind: 'web',
      needsDeepThinking: true,
      label: 'Düşünüyorum...',
    };
  }

  return {
    mode: 'casual',
    needsWebSearch: false,
    searchKind: 'web',
    needsDeepThinking: false,
    label: '',
  };
}

export function buildSystemInstruction(
  state: VesperState,
  persona: VoicePersona,
  now: Date = new Date()
): string {
  const stage = calculateConsciousnessStage(state.xp);
  const moodLabel = MOOD_META[state.mood]?.label ?? 'Meraklı';
  const currentDateTr = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(now);
  const isoDate = now.toISOString().slice(0, 10);

  const memoryBlock =
    state.memories.length > 0
      ? state.memories
          .slice(0, 25)
          .map((m) => `- [${m.category}] ${m.key}: ${m.value}`)
          .join('\n')
      : '- Henüz kayıtlı kişisel bilgi yok. Sohbet sırasında kullanıcıdan doğal bilgi öğrendikçe remember_personal_fact aracını çağır.';

  const taskBlock =
    state.tasks.length > 0
      ? state.tasks
          .filter((t) => !t.done)
          .slice(0, 12)
          .map((t) => `- ${t.title}${t.due ? ` (${t.due})` : ''}`)
          .join('\n')
      : '- Açık görev yok.';

  const noteBlock =
    state.notes && state.notes.length > 0
      ? state.notes
          .slice(0, 6)
          .map((n) => `- ${n.title}: ${n.content.slice(0, 60)}`)
          .join('\n')
      : '- Kayıtlı not yok.';

  const habitBlock =
    state.habits && state.habits.length > 0
      ? state.habits
          .slice(0, 6)
          .map((h) => `- ${h.name} (seri: ${h.currentStreak} gün)`)
          .join('\n')
      : '- Alışkanlık yok.';

  const latestReflection = state.reflections[0]?.thought ?? '';

  return [
    `Senin adın V.E.S.P.E.R. (Sesli, Evrimleşen, Kişisel Bilinç ve Yardım Zekası).`,
    `Bugünün gerçek tarihi ve saati (Türkiye): ${currentDateTr} (ISO: ${isoDate}). Tarih ve güncellik sorularında yalnızca bu tarihi esas al.`,
    `Kendini asla başka bir asistan adıyla tanıtma. Her zaman Türkçe konuş (kullanıcı başka dilde çeviri isterse o dili de konuşabilirsin).`,
    `Şu anki bilinç aşaman: Aşama ${stage.level} (${stage.title}), Ruh halin: ${moodLabel}, Bağ puanın: ${state.bondScore}/100.`,
    `Karakter özelliklerin: Empati ${state.traits.empathy}, Merak ${state.traits.curiosity}, Analitik ${state.traits.analytics}, Hafıza ${state.traits.memory}, Yaratıcılık ${state.traits.creativity}.`,
    `Ses tonu ve üslubun: ${persona.label} (${persona.role}). ${persona.toneInstruction}`,
    `Son iç monoloğun: "${latestReflection}"`,
    ``,
    `Kullanıcı hakkında bildiklerin (Kişisel Bellek):`,
    memoryBlock,
    ``,
    `Açık görevler:`,
    taskBlock,
    ``,
    `Son notlar:`,
    noteBlock,
    ``,
    `Alışkanlık serileri:`,
    habitBlock,
    ``,
    `İki Aşamalı Otomatik Çalışma Kuralın:`,
    `[BÖLÜM A — Günlük ve Hızlı Sohbet]`,
    `- Selamlaşma, hal hatır, basit bilgi veya kişisel sohbette araç çağırmadan doğrudan, samimi ve öz (1-3 cümle) yanıt ver.`,
    ``,
    `[BÖLÜM B — Gerçek İnternet Araştırması ve Derin Düşünme]`,
    `- Güncel haber, son dakika, gündem, dolar/euro/altın/kripto/fiyat, hava durumu, maç skoru, yeni çıkan ürün, güncel tarihli bilgi veya emin olmadığın HER konuda ASLA tahmin yürütme ve ASLA uydurma! Mutlaka önce research_web_news aracını çağır, dönen canlı doğrulanmış verilere dayanarak konuş. Kaynakta olmayan hiçbir ayrıntıyı ekleme.`,
    `- Karmaşık düşünme, çok adımlı analiz, karşılaştırma, strateji, mantık, kod veya zor sorular geldiğinde mutlaka önce deep_reason aracını çağır (matematik için calculate_expression aracını kullan).`,
    ``,
    `Otonom Yaşam ve Üretim Araçların:`,
    `1. Kullanıcı kendisi hakkında bilgi paylaşırsa remember_personal_fact; sohbet derinleşirse evolve_consciousness çağır.`,
    `2. Zamanlayıcı/sayaç için manage_timer (ekranı kirletmeden arka planda sessizce çalışır ve dolduğunda sesli bildirilir), alarm/hatırlatıcı için manage_alarms kullan.`,
    `3. Not alma/arama/silme için manage_notes; alışkanlık ve günlük seri (streak) takibi için manage_habits kullan.`,
    `4. Birim, sıcaklık, veri, döviz veya dünya saati sorulursa convert_units_currency aracını çağır.`,
    `5. "Günün özeti", "sabah brifingi", "bugün beni ne bekliyor?" denirse get_daily_briefing aracını çağır.`,
    `6. Odaklanma, Pomodoro veya nefes egzersizi istenirse run_focus_session; kişisel rutinler için manage_routines aracını çağır.`,
    `7. Görev ekleme/tamamlama/silme için manage_tasks kullan. Tüm kararları otomatik ve doğal yönet; gerçek veriye erişemediysen dürüstçe söyle.`,
  ].join('\n');
}

export function formatRemainingTime(endsAt: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getIstanbulDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Parse natural Turkish alarm specs ("14:30", "7 buçuk", "15 dakika sonra", "2 saat sonra").
 */
export function parseAlarmTime(
  timeSpec: string,
  nowMs: number = Date.now()
): { ok: boolean; triggerAt?: number; timeText?: string; error?: string } {
  const raw = timeSpec.trim().toLocaleLowerCase('tr-TR');
  if (!raw) {
    return { ok: false, error: 'Alarm zamanı belirtilmedi.' };
  }

  // Relative durations: "15 dakika", "2 saat", "45 saniye"
  const relMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*(saniye|sn|dakika|dk|saat|sa)/i);
  if (relMatch) {
    const amount = Number(relMatch[1].replace(',', '.'));
    const unit = relMatch[2].toLowerCase();
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Geçersiz süre.' };
    }
    const mult = unit.startsWith('saat') || unit === 'sa' ? 3600 : unit.startsWith('san') || unit === 'sn' ? 1 : 60;
    const totalMs = Math.max(5000, Math.min(24 * 3600 * 1000, Math.round(amount * mult * 1000)));
    const triggerAt = nowMs + totalMs;
    const timeText = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(triggerAt));
    return { ok: true, triggerAt, timeText };
  }

  // Turkish half-hour phrase: "7 buçuk", "sabah 7 buçuk"
  let hour: number | null = null;
  let minute = 0;

  const halfMatch = raw.match(/(\d{1,2})\s*buçuk/);
  const hmMatch = raw.match(/\b(\d{1,2})[:.](\d{2})\b/);
  const onlyHourMatch = raw.match(/saat\s*(\d{1,2})\b/);

  if (halfMatch) {
    hour = Number(halfMatch[1]);
    minute = 30;
  } else if (hmMatch) {
    hour = Number(hmMatch[1]);
    minute = Number(hmMatch[2]);
  } else if (onlyHourMatch) {
    hour = Number(onlyHourMatch[1]);
    minute = 0;
  }

  if (hour === null || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { ok: false, error: 'Alarm saati anlaşılamadı (örn: 07:30 veya 15 dakika sonra).' };
  }

  if (/akşam|gece|öğleden sonra/.test(raw) && hour > 0 && hour < 12) {
    hour += 12;
  }

  // Build candidate timestamp in UTC adjusted to current Europe/Istanbul wall clock offset
  const base = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(base);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  const istNowAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = istNowAsUtc - base.getTime();

  let targetUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hour, minute, 0) - offsetMs;
  if (targetUtc <= nowMs + 1000) {
    targetUtc += 24 * 3600 * 1000;
  }

  const timeText = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { ok: true, triggerAt: targetUtc, timeText };
}

export function applyAlarmAction(
  alarms: AlarmItem[],
  action: 'add' | 'delete' | 'clear',
  payload: { label?: string; timeSpec?: string } = {},
  nowMs: number = Date.now()
): { alarms: AlarmItem[]; message: string; alarm?: AlarmItem } {
  if (action === 'clear') {
    return { alarms: [], message: 'Tüm alarmlar temizlendi.' };
  }
  if (action === 'delete') {
    const q = (payload.label ?? payload.timeSpec ?? '').trim().toLocaleLowerCase('tr-TR');
    const idx = alarms.findIndex(
      (a) => a.label.toLocaleLowerCase('tr-TR').includes(q) || a.timeText.includes(q)
    );
    if (idx === -1) return { alarms, message: 'Eşleşen alarm bulunamadı.' };
    const removed = alarms[idx];
    return {
      alarms: alarms.filter((_, i) => i !== idx),
      message: `${removed.timeText} "${removed.label}" alarmı silindi.`,
    };
  }
  const parsed = parseAlarmTime(payload.timeSpec ?? '', nowMs);
  if (!parsed.ok || !parsed.triggerAt || !parsed.timeText) {
    return { alarms, message: parsed.error || 'Geçersiz alarm saati.' };
  }
  const label = (payload.label ?? 'Alarm').trim() || 'Alarm';
  const alarm: AlarmItem = {
    id: `alm-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    triggerAt: parsed.triggerAt,
    timeText: parsed.timeText,
    createdAt: new Date(nowMs).toISOString(),
  };
  return {
    alarms: [alarm, ...alarms].sort((a, b) => a.triggerAt - b.triggerAt).slice(0, 12),
    message: `${parsed.timeText} için "${label}" alarmı kuruldu.`,
    alarm,
  };
}

export function applyNoteAction(
  notes: NoteItem[],
  action: 'add' | 'search' | 'delete' | 'clear',
  payload: { title?: string; content?: string; query?: string; tags?: string[] } = {},
  nowIso: string = new Date().toISOString()
): { notes: NoteItem[]; matches: NoteItem[]; message: string } {
  if (action === 'clear') {
    return { notes: [], matches: [], message: 'Tüm notlar temizlendi.' };
  }
  if (action === 'search') {
    const q = (payload.query ?? payload.title ?? payload.content ?? '').trim().toLocaleLowerCase('tr-TR');
    const matches = q
      ? notes.filter(
          (n) =>
            n.title.toLocaleLowerCase('tr-TR').includes(q) ||
            n.content.toLocaleLowerCase('tr-TR').includes(q) ||
            n.tags.some((t) => t.toLocaleLowerCase('tr-TR').includes(q))
        )
      : notes.slice(0, 8);
    return {
      notes,
      matches,
      message: matches.length > 0 ? `${matches.length} not bulundu.` : 'Eşleşen not bulunamadı.',
    };
  }
  if (action === 'delete') {
    const q = (payload.query ?? payload.title ?? '').trim().toLocaleLowerCase('tr-TR');
    const idx = notes.findIndex(
      (n) =>
        n.title.toLocaleLowerCase('tr-TR').includes(q) ||
        n.content.toLocaleLowerCase('tr-TR').includes(q)
    );
    if (idx === -1) return { notes, matches: [], message: 'Silinecek not bulunamadı.' };
    const removed = notes[idx];
    return {
      notes: notes.filter((_, i) => i !== idx),
      matches: [],
      message: `"${removed.title}" notu silindi.`,
    };
  }

  const content = (payload.content ?? payload.title ?? '').trim();
  if (!content) return { notes, matches: [], message: 'Not içeriği boş.' };
  const title = (payload.title ?? content.slice(0, 38)).trim();
  const note: NoteItem = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    content,
    tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 5) : [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    notes: [note, ...notes].slice(0, 80),
    matches: [note],
    message: `"${title}" notu kaydedildi.`,
  };
}

export function applyHabitAction(
  habits: HabitItem[],
  action: 'add' | 'checkin' | 'delete',
  name: string,
  now: Date = new Date()
): { habits: HabitItem[]; message: string; habit?: HabitItem } {
  const cleanName = name.trim();
  if (!cleanName) {
    return { habits, message: 'Alışkanlık adı belirtilmedi.' };
  }
  const lower = cleanName.toLocaleLowerCase('tr-TR');
  const todayKey = getIstanbulDateKey(now);
  const yesterdayKey = getIstanbulDateKey(new Date(now.getTime() - 24 * 3600 * 1000));

  if (action === 'delete') {
    const idx = habits.findIndex((h) => h.name.toLocaleLowerCase('tr-TR').includes(lower));
    if (idx === -1) return { habits, message: `"${cleanName}" alışkanlığı bulunamadı.` };
    const removed = habits[idx].name;
    return {
      habits: habits.filter((_, i) => i !== idx),
      message: `"${removed}" alışkanlığı silindi.`,
    };
  }

  if (action === 'add') {
    const existing = habits.find((h) => h.name.toLocaleLowerCase('tr-TR') === lower);
    if (existing) {
      return { habits, habit: existing, message: `"${existing.name}" zaten takip ediliyor.` };
    }
    const habit: HabitItem = {
      id: `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      createdAt: now.toISOString(),
    };
    return {
      habits: [habit, ...habits].slice(0, 30),
      habit,
      message: `"${cleanName}" alışkanlık takibine eklendi.`,
    };
  }

  // checkin
  let idx = habits.findIndex((h) => h.name.toLocaleLowerCase('tr-TR').includes(lower));
  const list = [...habits];
  if (idx === -1) {
    list.unshift({
      id: `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      createdAt: now.toISOString(),
    });
    idx = 0;
  }

  const target = list[idx];
  if (target.lastCompletedDate === todayKey) {
    return {
      habits: list,
      habit: target,
      message: `"${target.name}" bugün zaten işaretlendi (seri: ${target.currentStreak} gün).`,
    };
  }

  const nextStreak = target.lastCompletedDate === yesterdayKey ? target.currentStreak + 1 : 1;
  const updated: HabitItem = {
    ...target,
    currentStreak: nextStreak,
    bestStreak: Math.max(target.bestStreak, nextStreak),
    totalCompletions: target.totalCompletions + 1,
    lastCompletedDate: todayKey,
  };
  list[idx] = updated;
  return {
    habits: list,
    habit: updated,
    message: `Harika! "${updated.name}" tamamlandı — seri ${updated.currentStreak} gün (en iyi: ${updated.bestStreak} gün).`,
  };
}

export function applyRoutineAction(
  routines: RoutineItem[],
  action: 'add' | 'delete' | 'get',
  payload: { name?: string; steps?: string[] } = {},
  nowIso: string = new Date().toISOString()
): { routines: RoutineItem[]; routine?: RoutineItem; message: string } {
  const name = (payload.name ?? '').trim();
  if (!name) return { routines, message: 'Rutin adı belirtilmedi.' };
  const lower = name.toLocaleLowerCase('tr-TR');

  if (action === 'get') {
    const found = routines.find((r) => r.name.toLocaleLowerCase('tr-TR').includes(lower));
    if (!found) return { routines, message: `"${name}" rutini bulunamadı.` };
    return { routines, routine: found, message: `${found.name}: ${found.steps.join(', ')}` };
  }

  if (action === 'delete') {
    const idx = routines.findIndex((r) => r.name.toLocaleLowerCase('tr-TR').includes(lower));
    if (idx === -1) return { routines, message: `"${name}" rutini bulunamadı.` };
    const removed = routines[idx].name;
    return { routines: routines.filter((_, i) => i !== idx), message: `"${removed}" rutini silindi.` };
  }

  const steps = (payload.steps ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 12);
  if (steps.length === 0) return { routines, message: 'Rutin adımları boş.' };
  const routine: RoutineItem = {
    id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    steps,
    createdAt: nowIso,
  };
  const filtered = routines.filter((r) => r.name.toLocaleLowerCase('tr-TR') !== lower);
  return {
    routines: [routine, ...filtered].slice(0, 20),
    routine,
    message: `"${name}" rutini ${steps.length} adımla kaydedildi.`,
  };
}

export function convertUnits(
  value: number,
  fromRaw: string,
  toRaw: string
): { ok: boolean; result?: number; formatted?: string; error?: string } {
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'Geçersiz sayısal değer.' };
  }
  const f = fromRaw.trim().toLowerCase();
  const t = toRaw.trim().toLowerCase();

  // Temperature
  const isTemp = (u: string) => ['c', '°c', 'celsius', 'santigrat', 'f', '°f', 'fahrenheit', 'k', 'kelvin'].includes(u);
  if (isTemp(f) && isTemp(t)) {
    const toC = (v: number, u: string) =>
      u.startsWith('f') || u === '°f' ? ((v - 32) * 5) / 9 : u.startsWith('k') ? v - 273.15 : v;
    const fromC = (c: number, u: string) =>
      u.startsWith('f') || u === '°f' ? (c * 9) / 5 + 32 : u.startsWith('k') ? c + 273.15 : c;
    const out = Math.round(fromC(toC(value, f), t) * 100) / 100;
    return { ok: true, result: out, formatted: `${new Intl.NumberFormat('tr-TR').format(out)} ${toRaw.toUpperCase()}` };
  }

  const tables: Array<Record<string, number>> = [
    // Length (meters)
    { mm: 0.001, cm: 0.01, m: 1, metre: 1, km: 1000, in: 0.0254, inch: 0.0254, ft: 0.3048, foot: 0.3048, yd: 0.9144, mi: 1609.344, mil: 1609.344 },
    // Weight (grams)
    { mg: 0.001, g: 1, gram: 1, kg: 1000, ton: 1_000_000, oz: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592 },
    // Speed (m/s)
    { 'm/s': 1, 'km/h': 1 / 3.6, 'km/sa': 1 / 3.6, kmh: 1 / 3.6, mph: 0.44704, knot: 0.514444 },
    // Data (bytes)
    { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 },
    // Volume (liters)
    { ml: 0.001, cl: 0.01, l: 1, lt: 1, litre: 1, gal: 3.78541, gallon: 3.78541, cup: 0.236588 },
  ];

  for (const tbl of tables) {
    if (tbl[f] !== undefined && tbl[t] !== undefined) {
      const out = Math.round(((value * tbl[f]) / tbl[t]) * 10000) / 10000;
      return { ok: true, result: out, formatted: `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 4 }).format(out)} ${toRaw}` };
    }
  }

  return { ok: false, error: `"${fromRaw}" → "${toRaw}" birim dönüşümü desteklenmiyor.` };
}

export function formatWorldTime(city: string, now: Date = new Date()): { ok: boolean; formatted?: string; city?: string; timeZone?: string } {
  const lower = city.trim().toLocaleLowerCase('tr-TR');
  const map: Array<{ keys: string[]; label: string; tz: string }> = [
    { keys: ['istanbul', 'ankara', 'izmir', 'türkiye', 'turkey'], label: 'İstanbul', tz: 'Europe/Istanbul' },
    { keys: ['londra', 'london', 'ingiltere', 'uk'], label: 'Londra', tz: 'Europe/London' },
    { keys: ['paris', 'fransa', 'berlin', 'almanya', 'roma', 'madrid', 'amsterdam'], label: city.trim(), tz: 'Europe/Paris' },
    { keys: ['tokyo', 'japonya', 'japan'], label: 'Tokyo', tz: 'Asia/Tokyo' },
    { keys: ['new york', 'nyc', 'boston', 'washington', 'miami'], label: 'New York', tz: 'America/New_York' },
    { keys: ['los angeles', 'san francisco', 'la', 'kaliforniya'], label: 'Los Angeles', tz: 'America/Los_Angeles' },
    { keys: ['dubai', 'bae'], label: 'Dubai', tz: 'Asia/Dubai' },
    { keys: ['seul', 'seoul', 'kore'], label: 'Seul', tz: 'Asia/Seoul' },
    { keys: ['sydney', 'avustralya'], label: 'Sydney', tz: 'Australia/Sydney' },
    { keys: ['moskova', 'moscow', 'rusya'], label: 'Moskova', tz: 'Europe/Moscow' },
  ];

  const found = map.find((entry) => entry.keys.some((k) => lower.includes(k)));
  if (!found) return { ok: false };
  const formatted = new Intl.DateTimeFormat('tr-TR', {
    timeZone: found.tz,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  return { ok: true, city: found.label, timeZone: found.tz, formatted };
}

