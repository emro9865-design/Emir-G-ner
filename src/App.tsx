import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
} from 'lucide-react';
import type {
  AssistantState,
  TurnComplexity,
  VesperState,
} from './lib/types';
import { createInitialVesperState } from './lib/vesperEngine';
import { MicStreamer, PcmAudioPlayer, playChime } from './lib/audioEngine';
import { SiriShader } from './components/SiriShader';

const LOCAL_CACHE_KEY = 'vesper_state_cache_v1';
const MIN_THINK_MS = 2000; // Guarantee the spinning fluid-dots wheel shows at least 2s before every reply
const MIN_DEEP_THINK_MS = 4000; // Guarantee full wheel-center -> simultaneous emergence -> continuous "Düşünüyorum..." hold

interface LiveSource {
  url: string;
  title?: string;
}

export default function App() {
  const [vesperState, setVesperState] = useState<VesperState>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_CACHE_KEY);
      if (cached) {
        return { ...createInitialVesperState(), ...JSON.parse(cached) };
      }
    } catch {
      // Ignore corrupt cache
    }
    return createInitialVesperState();
  });

  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [thinkingMode, setThinkingMode] = useState<TurnComplexity>('casual');
  const [thinkingLabel, setThinkingLabel] = useState<string>('Düşünüyorum...');
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveCaption, setLiveCaption] = useState('');
  const [liveSources, setLiveSources] = useState<LiveSource[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicStreamer | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const energyRef = useRef<number>(0);
  const isSpeakingRef = useRef<boolean>(false);
  const isMutedRef = useRef<boolean>(false);

  // 2s casual / 4s deep thinking & research minimum gate refs + merge-before-wave handoff
  const thinkGateUntilRef = useRef<number>(0);
  const pendingAudioRef = useRef<string[]>([]);
  const pendingCaptionRef = useRef<string>('');
  const pendingSourcesRef = useRef<LiveSource[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const mergeWaitTimerRef = useRef<number | null>(null);
  const awaitingMergeRef = useRef<boolean>(false);
  const turnAwaitingReplyRef = useRef<boolean>(false);
  const turnHasDeepModeRef = useRef<boolean>(false);
  const turnCompletedRef = useRef<boolean>(false);
  const announcedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Sync state cache silently
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(vesperState));
    } catch {
      // Ignore storage quota errors
    }
  }, [vesperState]);

  // Respect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Load persisted state silently on mount
  useEffect(() => {
    let active = true;
    fetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.state) {
          setVesperState(data.state);
        }
      })
      .catch(() => {
        // Offline transient
      });
    return () => {
      active = false;
    };
  }, []);

  const clearPendingPlayback = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (mergeWaitTimerRef.current !== null) {
      window.clearTimeout(mergeWaitTimerRef.current);
      mergeWaitTimerRef.current = null;
    }
    awaitingMergeRef.current = false;
    pendingAudioRef.current = [];
    pendingCaptionRef.current = '';
    pendingSourcesRef.current = [];
    turnAwaitingReplyRef.current = false;
    turnHasDeepModeRef.current = false;
    turnCompletedRef.current = false;
    thinkGateUntilRef.current = 0;
  }, []);

  const releaseBufferedReplyNow = useCallback(() => {
    if (mergeWaitTimerRef.current !== null) {
      window.clearTimeout(mergeWaitTimerRef.current);
      mergeWaitTimerRef.current = null;
    }
    awaitingMergeRef.current = false;
    const chunks = pendingAudioRef.current;
    pendingAudioRef.current = [];

    if (chunks.length > 0 && playerRef.current) {
      if (pendingSourcesRef.current.length > 0) {
        setLiveSources(pendingSourcesRef.current.slice(0, 4));
        pendingSourcesRef.current = [];
      }
      if (pendingCaptionRef.current) {
        setLiveCaption(pendingCaptionRef.current);
      }
      turnAwaitingReplyRef.current = false;
      turnHasDeepModeRef.current = false;
      turnCompletedRef.current = false;
      setThinkingMode('casual');
      setAssistantState('speaking');
      for (const chunk of chunks) {
        playerRef.current.playPcmChunk(chunk);
      }
      return;
    }

    if (turnCompletedRef.current) {
      if (pendingSourcesRef.current.length > 0) {
        setLiveSources(pendingSourcesRef.current.slice(0, 4));
        pendingSourcesRef.current = [];
      }
      if (pendingCaptionRef.current) {
        setLiveCaption(pendingCaptionRef.current);
      }
      turnAwaitingReplyRef.current = false;
      turnHasDeepModeRef.current = false;
      turnCompletedRef.current = false;
      setThinkingMode('casual');
      setAssistantState(wsRef.current?.readyState === WebSocket.OPEN ? 'listening' : 'idle');
    }
  }, []);

  const handleMergeComplete = useCallback(() => {
    if (awaitingMergeRef.current) {
      releaseBufferedReplyNow();
    }
  }, [releaseBufferedReplyNow]);

  const flushPendingReply = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }

    // If the gate was extended while we were waiting, reschedule strictly instead of exiting early
    const remaining = thinkGateUntilRef.current - Date.now();
    if (remaining > 0) {
      flushTimerRef.current = window.setTimeout(() => {
        flushPendingReply();
      }, remaining);
      return;
    }

    const hasBufferedReply =
      pendingAudioRef.current.length > 0 || (turnCompletedRef.current && Boolean(pendingCaptionRef.current));
    if (!hasBufferedReply) {
      return;
    }

    // If we were in deep thinking/research mode, let "Düşünüyorum..." merge BACK into the centered wheel first!
    if (turnHasDeepModeRef.current && !awaitingMergeRef.current) {
      awaitingMergeRef.current = true;
      setThinkingMode('casual');
      // Keep assistantState on 'thinking' (fluid-dots) during the 640ms merge back into center
      if (mergeWaitTimerRef.current !== null) {
        window.clearTimeout(mergeWaitTimerRef.current);
      }
      mergeWaitTimerRef.current = window.setTimeout(() => {
        releaseBufferedReplyNow();
      }, reducedMotion ? 40 : 760);
      return;
    }

    if (!awaitingMergeRef.current) {
      releaseBufferedReplyNow();
    }
  }, [releaseBufferedReplyNow, reducedMotion]);

  const scheduleFlush = useCallback(
    (delayMs: number) => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
      flushTimerRef.current = window.setTimeout(() => {
        flushPendingReply();
      }, Math.max(0, delayMs));
    },
    [flushPendingReply]
  );

  const armThinkGate = useCallback(
    (minMs: number, deepMode?: 'thinking' | 'research') => {
      const now = Date.now();
      const target = now + minMs;
      if (target > thinkGateUntilRef.current) {
        thinkGateUntilRef.current = target;
      }
      if (mergeWaitTimerRef.current !== null) {
        window.clearTimeout(mergeWaitTimerRef.current);
        mergeWaitTimerRef.current = null;
      }
      awaitingMergeRef.current = false;
      turnAwaitingReplyRef.current = true;
      if (deepMode) {
        if (!turnHasDeepModeRef.current) {
          setLiveCaption('');
          setLiveSources([]);
          pendingCaptionRef.current = '';
          pendingSourcesRef.current = [];
          turnCompletedRef.current = false;
        }
        turnHasDeepModeRef.current = true;
        setThinkingMode(deepMode);
        setThinkingLabel('Düşünüyorum...');
        setAssistantState(deepMode === 'research' ? 'tool' : 'thinking');
      } else if (!turnHasDeepModeRef.current) {
        setAssistantState('thinking');
      }
      if (
        flushTimerRef.current !== null ||
        pendingAudioRef.current.length > 0 ||
        pendingCaptionRef.current
      ) {
        scheduleFlush(thinkGateUntilRef.current - now);
      }
    },
    [scheduleFlush]
  );

  const queueOrPlayAudioChunk = useCallback(
    (base64Pcm: string) => {
      const now = Date.now();

      if (!turnAwaitingReplyRef.current && !isSpeakingRef.current) {
        turnAwaitingReplyRef.current = true;
        thinkGateUntilRef.current = now + (turnHasDeepModeRef.current ? MIN_DEEP_THINK_MS : MIN_THINK_MS);
        setAssistantState(turnHasDeepModeRef.current ? 'tool' : 'thinking');
      }

      const remaining = thinkGateUntilRef.current - now;
      if (remaining > 0 || awaitingMergeRef.current) {
        pendingAudioRef.current.push(base64Pcm);
        if (remaining > 0) {
          scheduleFlush(remaining);
        }
        return;
      }

      if (pendingSourcesRef.current.length > 0) {
        setLiveSources(pendingSourcesRef.current.slice(0, 4));
        pendingSourcesRef.current = [];
      }
      setThinkingMode('casual');
      turnHasDeepModeRef.current = false;
      playerRef.current?.playPcmChunk(base64Pcm);
    },
    [scheduleFlush]
  );

  // Invisible background timer / alarm / focus watcher (zero screen clutter — announces via chime + voice!)
  useEffect(() => {
    const announceProactive = (text: string) => {
      setLiveCaption(text);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'text',
            text: `[SİSTEM BİLDİRİMİ — Kullanıcıya hemen kısa ve doğal Türkçe olarak sesli duyur: "${text}"]`,
          })
        );
        return;
      }
      void fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.audioBase64 && playerRef.current) {
            void playerRef.current.playWavBase64(data.audioBase64);
          }
        })
        .catch(() => {});
    };

    const interval = window.setInterval(() => {
      const now = Date.now();
      const expiredTimers = (vesperState.timers ?? []).filter(
        (t) => t.endsAt <= now && !announcedIdsRef.current.has(t.id)
      );
      const expiredAlarms = (vesperState.alarms ?? []).filter(
        (a) => a.triggerAt <= now && !announcedIdsRef.current.has(a.id)
      );
      const focus = vesperState.activeFocusSession;
      const focusExpired = Boolean(
        focus && focus.endsAt <= now && !announcedIdsRef.current.has(focus.id)
      );

      if (expiredTimers.length === 0 && expiredAlarms.length === 0 && !focusExpired) {
        return;
      }

      const timerIds = expiredTimers.map((t) => t.id);
      const alarmIds = expiredAlarms.map((a) => a.id);
      timerIds.forEach((id) => announcedIdsRef.current.add(id));
      alarmIds.forEach((id) => announcedIdsRef.current.add(id));
      if (focus && focusExpired) announcedIdsRef.current.add(focus.id);

      const parts: string[] = [];
      if (expiredTimers.length > 0) {
        playChime('timer');
        parts.push(
          expiredTimers.map((t) => `Süren doldu: ${t.label} tamamlandı.`).join(' ')
        );
      }
      if (expiredAlarms.length > 0) {
        playChime('alarm');
        parts.push(
          expiredAlarms.map((a) => `Alarm vakti geldi: ${a.timeText}, ${a.label}.`).join(' ')
        );
      }
      if (focus && focusExpired) {
        playChime('focus');
        parts.push(`${focus.label} oturumun tamamlandı.`);
      }

      announceProactive(parts.join(' '));

      void fetch('/api/timers/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timerIds, alarmIds, clearFocus: focusExpired }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.state) setVesperState(data.state);
        })
        .catch(() => {});
    }, 1000);

    return () => window.clearInterval(interval);
  }, [vesperState.timers, vesperState.alarms, vesperState.activeFocusSession]);

  // Initialize audio player & amplitude polling loop
  useEffect(() => {
    const player = new PcmAudioPlayer((speaking) => {
      isSpeakingRef.current = speaking;
      if (speaking) {
        setThinkingMode('casual');
      }
      setAssistantState((prev) => {
        if (speaking) return 'speaking';
        if (prev === 'speaking') {
          return wsRef.current?.readyState === WebSocket.OPEN ? 'listening' : 'idle';
        }
        return prev;
      });
    });
    playerRef.current = player;

    let rafId = 0;
    const pollEnergy = () => {
      const outE = player.getEnergy();
      const inE = micRef.current ? micRef.current.getEnergy() : 0;
      energyRef.current = Math.max(outE, inE * 0.92);
      rafId = requestAnimationFrame(pollEnergy);
    };
    rafId = requestAnimationFrame(pollEnergy);

    return () => {
      cancelAnimationFrame(rafId);
      clearPendingPlayback();
      micRef.current?.stop();
      wsRef.current?.close();
      player.dispose();
    };
  }, [clearPendingPlayback]);

  const stopLiveSession = useCallback(() => {
    clearPendingPlayback();
    micRef.current?.stop();
    micRef.current = null;
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    playerRef.current?.stopAll();
    setIsLiveConnected(false);
    setIsMuted(false);
    setLiveCaption('');
    setLiveSources([]);
    setThinkingMode('casual');
    setAssistantState('idle');
  }, [clearPendingPlayback]);

  // Button 1: Start / Stop Live Bidirectional Voice (gemini-4-live + automatic news/web research)
  const handleToggleLiveVoice = useCallback(async () => {
    if (isLiveConnected || assistantState === 'connecting') {
      stopLiveSession();
      return;
    }

    setErrorMsg(null);
    setLiveCaption('');
    setLiveSources([]);
    clearPendingPlayback();
    setAssistantState('connecting');

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            toolName?: string;
            mode?: TurnComplexity;
            label?: string;
            sources?: LiveSource[];
            state?: VesperState;
          };

          if (msg.type === 'ready') {
            setIsLiveConnected(true);
            setThinkingMode('casual');
            setAssistantState('listening');
          } else if (msg.type === 'thinking_mode' && msg.mode) {
            if (msg.mode === 'thinking' || msg.mode === 'research') {
              armThinkGate(MIN_DEEP_THINK_MS, msg.mode);
            } else if (!turnHasDeepModeRef.current && Date.now() >= thinkGateUntilRef.current) {
              setThinkingMode('casual');
            }
          } else if (msg.type === 'audio' && msg.data) {
            queueOrPlayAudioChunk(msg.data);
          } else if (msg.type === 'input_transcript' && msg.text) {
            if (!turnAwaitingReplyRef.current && !turnHasDeepModeRef.current && !isSpeakingRef.current) {
              setAssistantState('listening');
            }
            if (!turnHasDeepModeRef.current) {
              setLiveCaption(msg.text);
            }
          } else if (msg.type === 'output_transcript' && msg.text) {
            const now = Date.now();
            if (!turnAwaitingReplyRef.current && !isSpeakingRef.current) {
              armThinkGate(turnHasDeepModeRef.current ? MIN_DEEP_THINK_MS : MIN_THINK_MS);
            }
            pendingCaptionRef.current = msg.text;
            if (now >= thinkGateUntilRef.current && !awaitingMergeRef.current) {
              setLiveCaption(msg.text);
            } else {
              scheduleFlush(Math.max(0, thinkGateUntilRef.current - now));
            }
          } else if (msg.type === 'research_status') {
            armThinkGate(MIN_DEEP_THINK_MS, 'research');
          } else if (msg.type === 'sources' && Array.isArray(msg.sources)) {
            const cleanSources = msg.sources.slice(0, 4);
            if (Date.now() < thinkGateUntilRef.current || awaitingMergeRef.current) {
              pendingSourcesRef.current = cleanSources;
            } else {
              setLiveSources(cleanSources);
            }
          } else if (msg.type === 'tool_start' && msg.toolName) {
            const isResearch = msg.toolName === 'research_web_news' || msg.toolName === 'get_daily_briefing';
            const isDeep =
              msg.toolName === 'deep_reason' ||
              msg.toolName === 'calculate_expression' ||
              msg.toolName === 'analyze_decision' ||
              msg.toolName === 'convert_units_currency';
            if (isResearch) {
              armThinkGate(MIN_DEEP_THINK_MS, 'research');
            } else if (isDeep) {
              armThinkGate(MIN_DEEP_THINK_MS, 'thinking');
            } else {
              armThinkGate(MIN_THINK_MS);
            }
          } else if (msg.type === 'state_update' && msg.state) {
            setVesperState(msg.state);
          } else if (msg.type === 'interrupted') {
            clearPendingPlayback();
            setThinkingMode('casual');
            playerRef.current?.stopAll();
            setAssistantState('listening');
          } else if (msg.type === 'turn_complete') {
            turnCompletedRef.current = true;
            const remaining = thinkGateUntilRef.current - Date.now();
            if (remaining > 0) {
              scheduleFlush(remaining);
            } else if (pendingAudioRef.current.length > 0 || (turnHasDeepModeRef.current && !awaitingMergeRef.current)) {
              flushPendingReply();
            } else if (!isSpeakingRef.current && !turnAwaitingReplyRef.current && !awaitingMergeRef.current) {
              turnHasDeepModeRef.current = false;
              turnCompletedRef.current = false;
              setThinkingMode('casual');
              setAssistantState('listening');
            }
          } else if (msg.type === 'error') {
            clearPendingPlayback();
            setThinkingMode('casual');
            setErrorMsg(msg.message || 'Canlı ses oturumu başlatılamadı.');
            setAssistantState('error');
            setIsLiveConnected(false);
          } else if (msg.type === 'closed') {
            stopLiveSession();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setErrorMsg('Canlı ses bağlantısı kurulamadı.');
        stopLiveSession();
        setAssistantState('error');
      };

      ws.onclose = () => {
        clearPendingPlayback();
        micRef.current?.stop();
        micRef.current = null;
        setIsLiveConnected(false);
        setAssistantState((prev) => (prev === 'error' ? 'error' : 'idle'));
      };

      ws.addEventListener('open', async () => {
        try {
          const mic = new MicStreamer();
          mic.setMuted(isMutedRef.current);
          micRef.current = mic;
          await mic.start((base64Pcm) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
            }
          });
        } catch {
          setErrorMsg('Mikrofon izni alınamadı.');
          stopLiveSession();
          setAssistantState('error');
        }
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sesli bağlantı hatası.');
      setAssistantState('error');
    }
  }, [
    isLiveConnected,
    assistantState,
    stopLiveSession,
    clearPendingPlayback,
    queueOrPlayAudioChunk,
    flushPendingReply,
    armThinkGate,
    scheduleFlush,
  ]);

  // Button 2: Mute / Unmute Microphone
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      micRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Button 3: Fullscreen Mode Toggle
  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  return (
    <div
      className="h-dvh w-screen overflow-hidden bg-black text-[#f5f5f7] flex flex-col justify-between relative select-none"
      data-assistant-state={assistantState}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      {/* Pure Apple-minimal top wordmark — NO idle "Hazır" text */}
      <header className="relative z-20 pt-7 sm:pt-9 px-6 text-center shrink-0">
        <div className="text-sm font-medium tracking-[0.28em] text-white/90">
          V.E.S.P.E.R.
        </div>
      </header>

      {/* Center Stage — Massive Razor-Sharp Exclusive GLSL Shader */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-4">
        <SiriShader
          assistantState={assistantState}
          energyRef={energyRef}
          thinkingMode={thinkingMode}
          thinkingLabel={thinkingLabel}
          reducedMotion={reducedMotion}
          isFullscreen={isFullscreen}
          focusBreathingActive={Boolean(vesperState.activeFocusSession?.mode === 'breathing')}
          onMergeComplete={handleMergeComplete}
        />

        {/* Caption & live web/news sources appear ONLY during real speech, error, or research */}
        {(errorMsg || liveCaption || liveSources.length > 0) && (
          <div className="w-full max-w-xl mt-3 text-center space-y-2.5 animate-caption">
            {errorMsg ? (
              <p role="alert" className="text-xs sm:text-sm text-rose-300 px-4">
                {errorMsg}
              </p>
            ) : liveCaption ? (
              <p className="text-sm sm:text-base text-white/90 font-normal leading-relaxed px-4 line-clamp-3">
                {liveCaption}
              </p>
            ) : null}

            {liveSources.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-4">
                {liveSources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-white/65 hover:text-white transition-colors max-w-[200px] truncate"
                  >
                    <span className="truncate">{src.title || src.url}</span>
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Apple-minimal Dock — STRICTLY 3 <button> ELEMENTS, ZERO faint helper text */}
      <footer className="relative z-20 shrink-0 px-6 pb-8 sm:pb-12 pt-2 flex items-center justify-center">
        <nav
          aria-label="Ana kontroller"
          className="flex items-center justify-center gap-5 sm:gap-7"
        >
          {/* Button 1: Mikrofon Sessize Al / Aç */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Mikrofonu aç' : 'Mikrofonu sessize al'}
            className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
              isMuted
                ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                : 'apple-glass text-white/90'
            }`}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Button 2: Primary Center Apple Pill — Konuş / Bitir */}
          <button
            type="button"
            onClick={handleToggleLiveVoice}
            aria-pressed={isLiveConnected}
            aria-label={isLiveConnected ? 'Konuşmayı bitir' : 'Canlı sesli konuşmayı başlat'}
            className={`h-14 sm:h-15 min-w-[144px] sm:min-w-[168px] px-7 rounded-full flex items-center justify-center gap-2.5 text-sm sm:text-[15px] font-medium tracking-tight cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 whitespace-nowrap shrink-0 ${
              isLiveConnected ? 'apple-glass-active' : 'apple-glass-primary'
            }`}
          >
            {isLiveConnected ? (
              <>
                <PhoneOff className="w-4 h-4 shrink-0" />
                <span>Bitir</span>
              </>
            ) : (
              <span>{assistantState === 'connecting' ? 'Bağlanıyor' : 'Konuş'}</span>
            )}
          </button>

          {/* Button 3: Tam Ekran Modu */}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-pressed={isFullscreen}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran modunu aç'}
            className="apple-glass w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-white/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {isFullscreen ? (
              <Minimize2 className="w-5 h-5" />
            ) : (
              <Maximize2 className="w-5 h-5" />
            )}
          </button>
        </nav>
      </footer>
    </div>
  );
}
