import test from 'node:test';
import assert from 'node:assert/strict';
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
  formatRemainingTime,
  formatWorldTime,
  getNextPersona,
  mergeMemoryFact,
  parseAlarmTime,
  VOICE_PERSONAS,
} from './vesperEngine';
import { computeThinkingLockupLayout, easeInOutCubic, easeOutQuint } from './thinkingLayout';

test('calculateConsciousnessStage advances smoothly through evolution stages', () => {
  const s1 = calculateConsciousnessStage(0);
  assert.equal(s1.level, 1);
  assert.equal(s1.title, 'Uyanış');
  assert.equal(s1.progressPct, 0);

  const s2 = calculateConsciousnessStage(150);
  assert.equal(s2.level, 2);
  assert.equal(s2.title, 'Gözlem');
  assert.ok(s2.orbitalRings > s1.orbitalRings);

  const s5 = calculateConsciousnessStage(9999);
  assert.equal(s5.level, 5);
  assert.equal(s5.progressPct, 100);
});

test('applyTraitDelta clamps values inside [5, 100]', () => {
  const result = applyTraitDelta(
    { empathy: 96, curiosity: 10, analytics: 50, memory: 40, creativity: 50 },
    { empathy: 15, curiosity: -20, analytics: 5 }
  );
  assert.equal(result.empathy, 100);
  assert.equal(result.curiosity, 5);
  assert.equal(result.analytics, 55);
});

test('mergeMemoryFact deduplicates by normalized key and updates value', () => {
  const initial = mergeMemoryFact([], {
    key: 'Kullanıcı Adı',
    value: 'Emre',
    category: 'kimlik',
  }, '2026-01-01T00:00:00.000Z');

  assert.equal(initial.length, 1);
  assert.equal(initial[0].value, 'Emre');

  const updated = mergeMemoryFact(initial, {
    key: '  kullanıcı adı  ',
    value: 'Emre Kaya',
    category: 'kimlik',
  }, '2026-01-02T00:00:00.000Z');

  assert.equal(updated.length, 1);
  assert.equal(updated[0].value, 'Emre Kaya');
  assert.equal(updated[0].updatedAt, '2026-01-02T00:00:00.000Z');
});

test('applyTaskAction handles add, complete, delete, and clear_done', () => {
  const added = applyTaskAction([], 'add', {
    title: 'Sunum provası yap',
    due: 'Yarın 09:00',
    priority: 'yuksek',
  });
  assert.equal(added.tasks.length, 1);
  assert.equal(added.tasks[0].done, false);

  const completed = applyTaskAction(added.tasks, 'complete', { title: 'sunum' });
  assert.equal(completed.tasks[0].done, true);

  const cleared = applyTaskAction(completed.tasks, 'clear_done');
  assert.equal(cleared.tasks.length, 0);

  const added2 = applyTaskAction([], 'add', { title: 'Kahve al' });
  const deleted = applyTaskAction(added2.tasks, 'delete', { title: 'kahve' });
  assert.equal(deleted.tasks.length, 0);
});

test('evaluateSafeExpression evaluates arithmetic safely and rejects invalid syntax', () => {
  const mul = evaluateSafeExpression('250 * 48');
  assert.equal(mul.ok, true);
  assert.equal(mul.value, 12000);

  const dec = evaluateSafeExpression('(1450 * 1,20) + 100');
  assert.equal(dec.ok, true);
  assert.equal(dec.value, 1840);

  const pow = evaluateSafeExpression('2^10');
  assert.equal(pow.ok, true);
  assert.equal(pow.value, 1024);

  const divZero = evaluateSafeExpression('10 / 0');
  assert.equal(divZero.ok, false);

  const bad = evaluateSafeExpression('alert(1)');
  assert.equal(bad.ok, false);
});

test('getNextPersona cycles cleanly across all personas', () => {
  const first = VOICE_PERSONAS[0];
  const second = getNextPersona(first.id);
  assert.notEqual(first.id, second.id);

  const last = VOICE_PERSONAS[VOICE_PERSONAS.length - 1];
  assert.equal(getNextPersona(last.id).id, first.id);
});

test('buildSystemInstruction includes identity, memories, open tasks, and excludes removed image rules', () => {
  const state = createInitialVesperState();
  state.memories = mergeMemoryFact([], {
    key: 'Meslek',
    value: 'Yazılım Mühendisi',
    category: 'kimlik',
  });
  state.tasks = applyTaskAction([], 'add', { title: 'Kitap oku' }).tasks;

  const prompt = buildSystemInstruction(state, VOICE_PERSONAS[0], new Date('2026-12-20T12:00:00.000Z'));
  assert.ok(prompt.includes('V.E.S.P.E.R.'));
  assert.ok(prompt.includes('Yazılım Mühendisi'));
  assert.ok(prompt.includes('Kitap oku'));
  assert.ok(prompt.includes('2026-12-20'));
  assert.ok(!prompt.includes('generate_image'));
  assert.ok(!prompt.includes('İndirelim mi, çöpe mi atalım?'));
  assert.ok(prompt.includes('research_web_news'));
  assert.ok(prompt.includes('deep_reason'));
});

test('formatRemainingTime formats countdown cleanly', () => {
  assert.equal(formatRemainingTime(100_000, 35_000), '01:05');
  assert.equal(formatRemainingTime(10_000, 50_000), '00:00');
});

test('classifyUserTurnIntent uses capitalized Düşünüyorum... for research and thinking requests', () => {
  const greet = classifyUserTurnIntent('Selam');
  assert.equal(greet.mode, 'casual');
  assert.equal(greet.needsWebSearch, false);
  assert.equal(greet.label, '');

  const casual = classifyUserTurnIntent('Ne haber?');
  assert.equal(casual.mode, 'casual');
  assert.equal(casual.needsWebSearch, false);

  const news = classifyUserTurnIntent('Bugünkü son dakika teknoloji haberleri neler?');
  assert.equal(news.mode, 'research');
  assert.equal(news.needsWebSearch, true);
  assert.equal(news.searchKind, 'news');
  assert.equal(news.label, 'Düşünüyorum...');

  const fx = classifyUserTurnIntent('Dolar şu an kaç TL oldu?');
  assert.equal(fx.mode, 'research');
  assert.equal(fx.needsWebSearch, true);
  assert.equal(fx.searchKind, 'web');

  const math = classifyUserTurnIntent('2450 * 1.20 hesapla');
  assert.equal(math.mode, 'thinking');
  assert.equal(math.needsDeepThinking, true);
  assert.equal(math.label, 'Düşünüyorum...');
});

test('parseAlarmTime and applyAlarmAction parse Turkish relative and explicit alarms', () => {
  const baseNow = new Date('2026-12-20T09:00:00.000Z').getTime();
  const rel = parseAlarmTime('15 dakika sonra', baseNow);
  assert.equal(rel.ok, true);
  assert.equal(rel.triggerAt, baseNow + 15 * 60 * 1000);

  const half = parseAlarmTime('sabah 7 buçuk', baseNow);
  assert.equal(half.ok, true);
  assert.equal(half.timeText, '07:30');
  assert.ok((half.triggerAt ?? 0) > baseNow);

  const added = applyAlarmAction([], 'add', { label: 'Çay', timeSpec: '10 dakika sonra' }, baseNow);
  assert.equal(added.alarms.length, 1);
  const removed = applyAlarmAction(added.alarms, 'delete', { label: 'çay' }, baseNow);
  assert.equal(removed.alarms.length, 0);
});

test('applyNoteAction supports add, search, delete, and clear', () => {
  const a1 = applyNoteAction([], 'add', { title: 'Fikir', content: 'Güneş paneli araştır', tags: ['enerji'] });
  const a2 = applyNoteAction(a1.notes, 'add', { title: 'Kitap', content: 'Dune tekrar oku' });
  assert.equal(a2.notes.length, 2);

  const search = applyNoteAction(a2.notes, 'search', { query: 'enerji' });
  assert.equal(search.matches.length, 1);
  assert.equal(search.matches[0].title, 'Fikir');

  const del = applyNoteAction(a2.notes, 'delete', { query: 'dune' });
  assert.equal(del.notes.length, 1);
});

test('applyHabitAction calculates streaks cleanly and is idempotent per day', () => {
  const day1 = new Date('2026-12-19T12:00:00.000Z');
  const day2 = new Date('2026-12-20T12:00:00.000Z');
  const day4 = new Date('2026-12-22T12:00:00.000Z');

  const c1 = applyHabitAction([], 'checkin', 'Su içmek', day1);
  assert.equal(c1.habit?.currentStreak, 1);

  const c1Again = applyHabitAction(c1.habits, 'checkin', 'Su içmek', day1);
  assert.equal(c1Again.habit?.currentStreak, 1);

  const c2 = applyHabitAction(c1Again.habits, 'checkin', 'Su içmek', day2);
  assert.equal(c2.habit?.currentStreak, 2);
  assert.equal(c2.habit?.bestStreak, 2);

  const c4 = applyHabitAction(c2.habits, 'checkin', 'Su içmek', day4);
  assert.equal(c4.habit?.currentStreak, 1);
  assert.equal(c4.habit?.bestStreak, 2);
});

test('applyRoutineAction saves, reads, and deletes routines', () => {
  const added = applyRoutineAction([], 'add', { name: 'Sabah', steps: ['Su iç', 'Esneme', 'Plan yap'] });
  assert.equal(added.routines.length, 1);
  const fetched = applyRoutineAction(added.routines, 'get', { name: 'sabah' });
  assert.equal(fetched.routine?.steps.length, 3);
  const deleted = applyRoutineAction(added.routines, 'delete', { name: 'sabah' });
  assert.equal(deleted.routines.length, 0);
});

test('convertUnits and formatWorldTime compute accurate conversions', () => {
  const kmMi = convertUnits(10, 'km', 'mi');
  assert.equal(kmMi.ok, true);
  assert.ok(Math.abs((kmMi.result ?? 0) - 6.2137) < 0.01);

  const temp = convertUnits(100, 'C', 'F');
  assert.equal(temp.ok, true);
  assert.equal(temp.result, 212);

  const data = convertUnits(2, 'GB', 'MB');
  assert.equal(data.ok, true);
  assert.equal(data.result, 2048);

  const tokyo = formatWorldTime('Tokyo', new Date('2026-12-20T12:00:00.000Z'));
  assert.equal(tokyo.ok, true);
  assert.equal(tokyo.city, 'Tokyo');
  assert.ok(tokyo.formatted?.includes('21:00'));
});

test('computeThinkingLockupLayout matches wheel and wordmark optically inside both viewports', () => {
  const desktop = computeThinkingLockupLayout(1440, 612, 14);
  assert.ok(desktop.totalWidthPx <= 1440 * 0.92);
  assert.ok(desktop.fontSizePx >= 64, `Expected large desktop Düşünüyorum..., got ${desktop.fontSizePx}px`);
  const desktopRatio = desktop.fontSizePx / desktop.wheelVisualDiameterPx;
  assert.ok(desktopRatio > 0.78 && desktopRatio < 1.05, `Expected height parity, got ratio ${desktopRatio}`);

  const mobile = computeThinkingLockupLayout(390, 358, 14);
  assert.ok(mobile.totalWidthPx <= 390 * 0.92, `Mobile overflow: ${mobile.totalWidthPx}`);
  assert.ok(mobile.fontSizePx >= 24);

  assert.equal(easeOutQuint(0), 0);
  assert.equal(easeOutQuint(1), 1);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
});
