import { useCallback, useEffect, useRef, useState } from 'react';
import type { Variants } from 'framer-motion';
import type { AssistantState } from '../lib/types';
import {
  computeThinkingLockupLayout,
  easeInOutCubic,
  easeOutQuint,
  type ThinkingLockupLayout,
} from '../lib/thinkingLayout';
import { TextEffect } from './ui/text-effect';

/**
 * Razor-sharp, exclusive dual-shader Siri stage on raw WebGL:
 *
 * - `"fluid-dots"` — ONLY during idle, connecting, thinking, or web/news research.
 *                    Driven together with "Düşünüyorum..." by ONE unified 60fps
 *                    requestAnimationFrame loop (zero React re-renders per frame,
 *                    zero CSS filter blur fighting!) so the wheel glides left while
 *                    "Düşünüyorum..." emerges straight out of its spinning core,
 *                    stays optically aligned top-to-bottom, animates continuously,
 *                    and merges smoothly BACK into the centered wheel when done.
 * - `"wave"`       — ONLY during listening or speaking.
 *                    Driven by a continuous JS-accumulated `uDrift` phase so it loops
 *                    infinitely with zero jumps, stutters, or restarts.
 */

const VERTEX_SHADER = `attribute vec2 aPos; void main(){ gl_Position=vec4(aPos,0.0,1.0); }`;

const WAVE_SHADER = `precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform float uDrift;
uniform float uAudio;
const float PI = 3.14159265359;
const float AMPLITUDE   = 0.34;
const float FREQ        = 1.15;
const float ABER_FREQ   = 1.05;
const float WAVE_SCALE  = 0.62;
const float ABERRATION  = 2.65;
const float THICKNESS   = 2.8;
const float INTENSITY   = 2.15;
const float FALLOFF     = 1.65;
const float EDGE_MASK   = 0.4;
const float EDGE_INSET  = 0.0;
const float BAND_FILL   = 30000.0;
const float BAND_THICK  = 0.08;
const float SOFTNESS    = 2.1;
const float LOW_AMP     = 6.5;
const float LOW_INT     = 1.6;
const float MID_ABER    = 0.85;
const float MID_ABAMP   = 0.055;
const float HIGH_ABER   = 0.52;
const float HIGH_ABAMP  = 0.062;
const float RESOLVED    = 1.0;
const float UNRES_SCALE = 0.14;
vec3 spectral4(int s){
    float x = float(s);
    return clamp(vec3(abs(x-3.0)-1.0, 2.0-abs(x-2.0), 2.0-abs(x-4.0)), 0.0, 1.0);
}
void mainImage(out vec4 fragColor, in vec2 fragCoord){
    vec2 R = iResolution.xy;
    float aspect = R.x / R.y;
    vec2 p = (fragCoord + 0.5) * 2.0 / R - 1.0;
    p.x *= aspect;
    float yScreen = p.y;
    p /= max(WAVE_SCALE, 0.1);
    float t = iTime;
    float low  = clamp(0.42 + 0.36*sin(t*0.9)*sin(t*0.45+1.0) + uAudio*0.62, 0.0, 1.15);
    float mid  = clamp(0.36 + 0.32*sin(t*1.8+2.0)*sin(t*0.6) + uAudio*0.52, 0.0, 1.15);
    float high = clamp(0.28 + 0.25*sin(t*2.7+4.0)*sin(t*0.9+2.0) + uAudio*0.45, 0.0, 1.15);
    float res   = clamp(RESOLVED, 0.0, 1.0);
    float drift = uDrift;
    float xN  = p.x / max(aspect, 1.0);
    float env = cos(PI*0.5 * min(abs(0.9*xN), 1.0));
    env *= env;
    float A1    = AMPLITUDE + 0.01*low*LOW_AMP + uAudio*0.14;
    float A2    = A1 + mid*MID_ABAMP + high*HIGH_ABAMP;
    float AB    = (ABERRATION + mid*MID_ABER + high*HIGH_ABER)*res;
    float th    = mix(0.1, 0.01*THICKNESS, res);
    float inten = mix(0.1, 0.01*(INTENSITY + low*LOW_INT), res);
    float soft  = 0.01*res*max(0.0, SOFTNESS + mid*0.4);
    float dUnres = max(length(p) - mix(0.14, UNRES_SCALE, res), 0.0);
    float yMain = A1 * env * res * sin(p.x*FREQ + drift);
    float bandFillTh = max(BAND_THICK, 1e-4);
    float bandAmt    = 1e-4 * BAND_FILL * inten;
    vec3 num = vec3(0.0), den = vec3(0.0);
    for(int s = 0; s < 4; s++){
        vec3 hue = mix(vec3(1.0), spectral4(s), res);
        den += hue;
        float ab = mix(-AB, AB, float(s)/3.0);
        float yL = A2 * env * res * sin(p.x*ABER_FREQ + drift + ab);
        float d   = mix(dUnres, abs(p.y - yL), res);
        float lor = mix(1.0/(1.0 + (0.02*d)*(0.02*d)), 1.0, res);
        float line = inten / (sqrt(d*d + soft*soft) + th);
        float lo = min(yMain, yL), hi = max(yMain, yL);
        float dBand = max(0.0, max(p.y - hi, lo - p.y));
        float band  = bandAmt / (dBand + bandFillTh);
        num += hue * lor * (line + band);
    }
    vec3 col = num / den;
    float dM    = mix(dUnres, abs(p.y - yMain), res);
    float lorM  = mix(1.0/(1.0 + (0.02*dM)*(0.02*dM)), 1.0, res);
    float boost = (1.0 - res) * (14.0*low + 4.0);
    col += 0.5 * inten * (lorM + boost) / (sqrt(dM*dM + soft*soft) + th);
    col = pow(max(col, 0.0), vec3(1.45));
    float emT = clamp((abs(yScreen) - 1.0 + EDGE_INSET) / (-max(EDGE_MASK, 1e-4)), 0.0, 1.0);
    float em  = emT*emT*(3.0 - 2.0*emT);
    float gauss = exp(-pow(xN*FALLOFF, 2.0));
    col *= mix(1.0, em*gauss, res);
    col *= res;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
void main(){ mainImage(gl_FragColor, gl_FragCoord.xy); }`;

const FLUID_DOTS_SHADER = `precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform float uAudio;
const float TAU = 6.28318530718;
const int   N   = 6;
const float SMOOTH_K = 0.085;
const float INTENSITY  = 0.0028;
const float FALLOFF_P  = 1.28;
const float FADE_START = 0.02;
const float FADE_END   = 0.56;
const float ABERR = 0.0045;
const vec3  SPECTRAL = vec3(0.0, 0.5, 1.0) * ABERR;
const float HUE_SPEED = 0.06;
const float COLOR_K   = 0.5;
const float SAT       = 0.03;
const float HUE_SPAN  = 0.667;
const float MERGE_PERIOD = 6.0;
const float STAGGER  = 0.33;
const float HOLD     = 0.0;
const float W = 4.6;
const float L = 3.2;
const float PIERCE  = 0.12;
const float RECOIL  = 0.035;
const float REC_LAG = 0.11;
const float GATHER_PERIOD = 12.0;
const float GATHER_START  = 9.2;
const float GATHER_HOLD   = 0.8;
const float GATHER_R      = 0.016;
const float GATHER_DIM    = 0.88;
const float GATHER_IN     = 1.8;
const float GATHER_IN_L   = 7.5;
const float BURST_W = 6.5;
const float BURST_L = 4.0;
const float CHARGE_T     = 0.30;
const float CHARGE_SHRK  = 0.14;
const float CHARGE_GLOW  = 0.32;
const float FLASH_GAIN   = 0.95;
const float FLASH_DECAY  = 6.8;
float hash11(float n){ return fract(sin(n*127.1 + 311.7)*43758.5453); }
float settleWL(float tau, float w, float l){
    if(tau <= 0.0) return 0.0;
    return 1.0 - exp(-l*tau)*cos(w*tau);
}
float settle(float tau){ return settleWL(tau, W, L); }
float settleCrit(float tau, float l){
    if(tau <= 0.0) return 0.0;
    return 1.0 - exp(-l*tau)*(1.0 + l*tau);
}
float smin(float a, float b, float k){
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h*h*k*0.25;
}
vec3 hue2rgb(float h){
    h = fract(h);
    float r = clamp(abs(h*6.0 - 3.0) - 1.0, 0.0, 1.0);
    float g = clamp(2.0 - abs(h*6.0 - 2.0), 0.0, 1.0);
    float b = clamp(2.0 - abs(h*6.0 - 4.0), 0.0, 1.0);
    return vec3(r, g, b);
}
float dotR(float fi, float seed, float t){
    return 0.042 + uAudio*0.010 + 0.009*sin(t*1.3 + seed*TAU) + 0.004*sin(t*2.4 + fi*1.3);
}
float dotSD(vec2 p, vec2 pos, float r, float t, float fi, float shapeDamp){
    vec2 d = p - pos;
    float sq = 0.072 * (0.5 + 0.5*sin(t*0.9 + fi*2.0)) * shapeDamp;
    float ca = cos(t*0.35 + fi), sa = sin(t*0.35 + fi);
    d = mat2(ca,-sa,sa,ca) * d;
    d *= vec2(1.0+sq, 1.0-sq);
    return length(d) - r;
}
vec3 scene(vec2 p, float t){
    float k  = floor(t/MERGE_PERIOD);
    float u  = fract(t/MERGE_PERIOD);
    float te = u * MERGE_PERIOD;
    float tg = mod(t, GATHER_PERIOD);
    float g  = settleCrit((tg - GATHER_START) * GATHER_IN, GATHER_IN_L)
             - settleWL(tg - GATHER_START - GATHER_HOLD, BURST_W, BURST_L);
    float gC = clamp(g, 0.0, 1.0);
    float tb     = tg - (GATHER_START + GATHER_HOLD);
    float charge = smoothstep(-CHARGE_T, 0.0, min(tb, 0.0)) * gC;
    float flash  = tb > 0.0 ? exp(-tb * FLASH_DECAY) : 0.0;
    float gBright = mix(1.0, GATHER_DIM, gC) * (1.0 + CHARGE_GLOW*charge + FLASH_GAIN*flash);
    vec3  total3 = vec3(1e5);
    vec3  cAcc   = vec3(0.0);
    float wAcc   = 1e-6;
    for(int i=0; i<N; i++){
        float fi   = float(i);
        float seed = hash11(fi);
        float ang = fi/float(N)*TAU + t*0.36;
        vec2 dir  = vec2(cos(ang), sin(ang));
        float R = 0.18 + uAudio*0.022 + 0.009*sin(t*1.0) + 0.006*sin(t*1.3 + seed*TAU);
        float pairId   = mod(fi, 3.0);
        float moverLow = mod(k + pairId, 2.0);
        float isMover  = (fi < 2.5) ? step(moverLow, 0.5) : step(0.5, moverLow);
        float goStart  = pairId * STAGGER;
        float retStart = 3.0*STAGGER + HOLD + pairId * STAGGER;
        float m   = (settle(te - goStart)           - settle(te - retStart))           * isMover;
        float rec = (settle(te - goStart - REC_LAG) - settle(te - retStart - REC_LAG)) * (1.0 - isMover);
        float rSelf = dotR(fi, seed, t);
        rSelf = mix(rSelf, 0.042, gC);
        rSelf *= 1.0 - CHARGE_SHRK * charge;
        float fj    = mod(fi + 3.0, 6.0);
        float rPart = dotR(fj, hash11(fj), t);
        float deep   = -(R + RECOIL) - PIERCE * rPart;
        float radial = mix(R, deep, m) + RECOIL * rec;
        radial = mix(radial, GATHER_R, g);
        vec2  pos    = radial * dir;
        float sdR = dotSD(p - SPECTRAL.r*dir, pos, rSelf, t, fi, 1.0 - gC);
        float sdG = dotSD(p - SPECTRAL.g*dir, pos, rSelf, t, fi, 1.0 - gC);
        float sdB = dotSD(p - SPECTRAL.b*dir, pos, rSelf, t, fi, 1.0 - gC);
        total3 = vec3( smin(total3.r, sdR, SMOOTH_K),
                       smin(total3.g, sdG, SMOOTH_K),
                       smin(total3.b, sdB, SMOOTH_K) );
        float hue = fract(fi/float(N) + t*HUE_SPEED) * HUE_SPAN;
        vec3 dotCol = mix(vec3(1.0), hue2rgb(hue), SAT);
        float w = exp(-sdG * COLOR_K);
        cAcc += w * dotCol;
        wAcc += w;
    }
    // Smooth anti-aliasing floor prevents jagged spikes during gather pinch at t~9.2-11s
    float px = 1.6 / max(min(iResolution.x, iResolution.y), 1.0);
    vec3 sd3    = max(total3, vec3(0.0)) + max(0.0022, px);
    vec3 core3  = clamp(INTENSITY / pow(sd3, vec3(FALLOFF_P)), 0.0, 1.0);
    vec3 edge3  = 1.0 - smoothstep(vec3(FADE_START), vec3(FADE_END), sd3);
    vec3 bright = core3 * edge3 * gBright;
    return bright * (cAcc / wAcc);
}
void mainImage(out vec4 fragColor, in vec2 fragCoord){
    vec2 res = iResolution.xy;
    vec2 p = (2.0*(fragCoord + 0.5) - res) / min(res.x, res.y);
    float t = iTime;
    p /= 1.0 + 0.025*sin(t*1.0);
    vec3 col = scene(p, t);
    col *= 1.0 + 0.04*sin(t*1.0 + 1.0);
    col = pow(max(col, 0.0), vec3(1.0/1.18));
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
void main(){ mainImage(gl_FragColor, gl_FragCoord.xy); }`;

interface SingleShaderProps {
  fragmentSource: string;
  active: boolean;
  energyRef: React.MutableRefObject<number>;
  speedRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  isWave?: boolean;
  onWebglUnavailable: () => void;
  className?: string;
}

const TWO_PI = Math.PI * 2;
const TIME_WRAP_DOTS = 3600;
const TIME_WRAP_WAVE = 40 * Math.PI;

function ShaderCanvas({
  fragmentSource,
  active,
  energyRef,
  speedRef,
  reducedMotion,
  isWave = false,
  onWebglUnavailable,
  className,
}: SingleShaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = useRef(active);
  const reducedRef = useRef(reducedMotion);
  const failCbRef = useRef(onWebglUnavailable);
  const activeUntilRef = useRef<number>(performance.now() + 900);

  if (active && !activeRef.current) {
    activeUntilRef.current = performance.now() + 900;
  } else if (!active && activeRef.current) {
    activeUntilRef.current = performance.now() + 780;
  }
  activeRef.current = active;
  reducedRef.current = reducedMotion;
  failCbRef.current = onWebglUnavailable;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      failCbRef.current();
      return;
    }

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader) ?? 'shader compile error');
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vs || !fs) {
      failCbRef.current();
      return;
    }

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, 'iResolution');
    const uTime = gl.getUniformLocation(program, 'iTime');
    const uDrift = gl.getUniformLocation(program, 'uDrift');
    const uAudio = gl.getUniformLocation(program, 'uAudio');

    let dimW = 640;
    let dimH = 640;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.min(1600, Math.max(320, Math.round(rect.width * dpr)));
      const nextH = Math.min(1600, Math.max(320, Math.round(rect.height * dpr)));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        dimW = nextW;
        dimH = nextH;
        canvas.width = dimW;
        canvas.height = dimH;
        gl.viewport(0, 0, dimW, dimH);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('resize', resize);

    let rafId = 0;
    let t = 0;
    let drift = 0;
    let smoothAudio = 0;
    let lastTs = performance.now();
    let drawnOnce = false;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const shouldRender = activeRef.current || now < activeUntilRef.current || !drawnOnce;

      if (shouldRender) {
        drawnOnce = true;
        const raw = energyRef.current ?? 0;
        smoothAudio += (raw - smoothAudio) * Math.min(1, dt * 10);

        if (!reducedRef.current) {
          const speed = speedRef.current ?? 1;
          t += dt * speed;
          drift = (drift + dt * 2.6 * speed) % TWO_PI;

          if (isWave && t >= TIME_WRAP_WAVE) {
            t -= TIME_WRAP_WAVE;
          } else if (!isWave && t >= TIME_WRAP_DOTS) {
            t -= TIME_WRAP_DOTS;
          }
        }

        gl.uniform2f(uResolution, dimW, dimH);
        gl.uniform1f(uTime, t);
        if (uDrift) gl.uniform1f(uDrift, drift);
        if (uAudio) gl.uniform1f(uAudio, smoothAudio);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, [fragmentSource, energyRef, speedRef, isWave]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

interface SiriShaderProps {
  assistantState: AssistantState;
  energyRef: React.MutableRefObject<number>;
  thinkingMode?: 'casual' | 'thinking' | 'research';
  thinkingLabel?: string;
  reducedMotion?: boolean;
  isFullscreen?: boolean;
  focusBreathingActive?: boolean;
  onMergeComplete?: () => void;
}

function normalizeCapitalizedThinkingLabel(raw: string): string {
  const clean = (raw || 'Düşünüyorum...').trim().replace(/\.+$/, '') || 'Düşünüyorum';
  return clean.charAt(0).toLocaleUpperCase('tr-TR') + clean.slice(1);
}

const FLUID_BLUR_SLIDE_VARIANTS: { container: Variants; item: Variants } = {
  container: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.018,
        delayChildren: 0.01,
      },
    },
    exit: {
      transition: {
        staggerChildren: 0.01,
        staggerDirection: 1,
      },
    },
  },
  item: {
    hidden: {
      opacity: 0,
      y: 16,
      scaleY: 1.18,
      scaleX: 0.96,
      filter: 'blur(14px) brightness(0%)',
    },
    visible: {
      opacity: 1,
      y: 0,
      scaleY: 1,
      scaleX: 1,
      filter: 'blur(0px) brightness(100%)',
      transition: {
        duration: 0.5,
        ease: [0.16, 1, 0.3, 1],
      },
    },
    exit: {
      opacity: 0,
      y: -28,
      scaleY: 1.18,
      scaleX: 0.96,
      filter: 'blur(14px) brightness(0%)',
      transition: {
        duration: 0.38,
        ease: [0.4, 0, 0.2, 1],
      },
    },
  },
};

function ChromaticThinkingWordmark({
  label,
  fontSizePx,
  active,
  reducedMotion,
}: {
  label: string;
  fontSizePx: number;
  active: boolean;
  reducedMotion: boolean;
}) {
  const fullText = `${normalizeCapitalizedThinkingLabel(label)}...`;
  const [pulseVisible, setPulseVisible] = useState(active);

  // Smooth TextEffectWithExit blur-slide choreography:
  // wait cleanly for the exit wave to finish before the next reveal starts (zero doubled text).
  useEffect(() => {
    if (!active) {
      setPulseVisible(false);
      return;
    }

    setPulseVisible(true);
    if (reducedMotion) return;

    let reopenTimer: number | null = null;
    const cycleTimer = window.setInterval(() => {
      setPulseVisible(false);
      reopenTimer = window.setTimeout(() => {
        setPulseVisible(true);
      }, 620);
    }, 3600);

    return () => {
      window.clearInterval(cycleTimer);
      if (reopenTimer !== null) {
        window.clearTimeout(reopenTimer);
      }
    };
  }, [active, reducedMotion]);

  return (
    <div
      data-testid="thinking-wordmark"
      className="font-apple-display relative inline-flex items-baseline font-medium tracking-[-0.032em] leading-[1.0] whitespace-nowrap select-none pt-[0.06em] pb-[0.16em]"
      style={{ fontSize: `${fontSizePx}px` }}
    >
      <div className="relative inline-flex items-baseline">
        {/* Invisible layout lock prevents width collapse during TextEffect exit->enter cycle */}
        <span
          aria-hidden="true"
          className="invisible pointer-events-none inline-flex items-baseline pb-[0.16em] -mb-[0.16em]"
        >
          {fullText}
        </span>

        {/* Single crisp Apple-style TextEffect layer — zero duplicate/ghost text */}
        <TextEffect
          as="span"
          per="char"
          mode="wait"
          className="absolute inset-0 z-10 inline-flex items-baseline"
          itemClassName="apple-thinking-char pb-[0.16em] -mb-[0.16em]"
          variants={FLUID_BLUR_SLIDE_VARIANTS}
          trigger={pulseVisible}
        >
          {fullText}
        </TextEffect>
      </div>
    </div>
  );
}

type ThinkingStage = 'centered' | 'emerging' | 'holding' | 'merging';

export function SiriShader({
  assistantState,
  energyRef,
  thinkingMode = 'casual',
  thinkingLabel = 'Düşünüyorum...',
  reducedMotion = false,
  isFullscreen = false,
  focusBreathingActive = false,
  onMergeComplete,
}: SiriShaderProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wheelFrameRef = useRef<HTMLDivElement | null>(null);
  const wordmarkWrapRef = useRef<HTMLDivElement | null>(null);
  const motionBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [thinkingStage, setThinkingStage] = useState<ThinkingStage>('centered');
  const [layout, setLayout] = useState<ThinkingLockupLayout>(() =>
    computeThinkingLockupLayout(
      typeof window !== 'undefined' ? window.innerWidth : 1280,
      typeof window !== 'undefined' ? Math.min(window.innerWidth * 0.92, window.innerHeight * 0.68, 740) : 600
    )
  );

  const speedRef = useRef<number>(1);
  const waveSpeedRef = useRef<number>(1);
  const layoutRef = useRef<ThinkingLockupLayout>(layout);
  const onMergeCompleteRef = useRef(onMergeComplete);
  onMergeCompleteRef.current = onMergeComplete;

  const normalizedBase = normalizeCapitalizedThinkingLabel(thinkingLabel);

  const handleUnavailable = useCallback(() => {
    setWebglFailed(true);
  }, []);

  // Measure viewport & wheel box accurately so wheel top/bottom === "Düşünüyorum..." top/bottom
  useEffect(() => {
    const updateLayout = () => {
      const boxEl = wheelFrameRef.current;
      const vw = window.innerWidth;
      const boxSize = boxEl ? boxEl.offsetWidth : Math.min(vw * 0.92, window.innerHeight * 0.68, 740);
      const next = computeThinkingLockupLayout(vw, boxSize, normalizedBase.length + 3);
      layoutRef.current = next;
      setLayout(next);
    };
    updateLayout();
    window.addEventListener('resize', updateLayout);
    const ro = new ResizeObserver(updateLayout);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => {
      window.removeEventListener('resize', updateLayout);
      ro.disconnect();
    };
  }, [isFullscreen, normalizedBase.length]);

  const activeMode: 'wave' | 'fluid-dots' =
    assistantState === 'listening' || assistantState === 'speaking'
      ? 'wave'
      : 'fluid-dots';

  const prevModeRef = useRef<'wave' | 'fluid-dots'>(activeMode);
  useEffect(() => {
    if (prevModeRef.current !== activeMode) {
      prevModeRef.current = activeMode;
      setFlashKey((k) => k + 1);
    }
  }, [activeMode]);

  const isBusy =
    assistantState === 'connecting' ||
    assistantState === 'thinking' ||
    assistantState === 'tool';

  const wantsDeepShift =
    activeMode === 'fluid-dots' &&
    (thinkingMode === 'thinking' || thinkingMode === 'research');

  // Unified 60fps rAF choreography engine:
  //   Phase 0 (hold center): wheel spins dead-center (~380ms)
  //   Phase 1 (emerge 0 -> 1): wheel slides left AND "Düşünüyorum..." emerges straight OUT of wheel core simultaneously (~900ms)
  //   Phase 2 (hold p=1): continuous living wordmark beside crisp spinning wheel
  //   Phase 3 (merge 1 -> 0): "Düşünüyorum..." retracts BACK inside wheel AND wheel glides back to dead-center (~640ms)
  const animRef = useRef<{
    wants: boolean;
    reduced: boolean;
    phase: ThinkingStage;
    progress: number;
    holdElapsedMs: number;
    lastTs: number;
  }>({
    wants: wantsDeepShift,
    reduced: reducedMotion,
    phase: 'centered',
    progress: 0,
    holdElapsedMs: 0,
    lastTs: 0,
  });

  useEffect(() => {
    animRef.current.wants = wantsDeepShift;
    animRef.current.reduced = reducedMotion;
    if (wantsDeepShift && animRef.current.phase === 'centered') {
      animRef.current.holdElapsedMs = 0;
    }
  }, [wantsDeepShift, reducedMotion]);

  useEffect(() => {
    let rafId = 0;
    let lastReportedStage: ThinkingStage = 'centered';
    let prevLeftPx = 0;
    let smoothBlurPx = 0;

    const applyTransforms = (p: number, dtMs: number) => {
      const wheelEl = wheelFrameRef.current;
      const wordEl = wordmarkWrapRef.current;
      const blurNode = motionBlurNodeRef.current;
      const L = layoutRef.current;
      const stageEl = stageRef.current;

      const easedWheel = easeOutQuint(p);
      const wheelX = -L.wheelShiftLeftPx * easedWheel;
      const wheelScale = 1 - (1 - L.wheelScale) * easedWheel;

      if (wheelEl) {
        wheelEl.style.transform = `translate3d(${wheelX.toFixed(2)}px, 0, 0) scale(${wheelScale.toFixed(4)})`;
      }

      if (wordEl) {
        // Text emerges smoothly FROM the exact wheel center as the wheel glides left
        const emergeT = Math.max(0, Math.min(1, (p - 0.04) / 0.96));
        const easedText = easeOutQuint(emergeT);
        // Start slightly inside the right half of the wheel core, slide cleanly into final slot
        const startLeft = wheelX + L.wheelVisualDiameterPx * 0.04;
        const currentLeft = startLeft + (L.textFinalLeftFromCenterPx - startLeft) * easedText;
        const textScale = 0.62 + 0.38 * easedText;
        const opacity = Math.max(0, Math.min(1, emergeT * 1.38));

        // Real velocity-coupled directional horizontal motion blur (0px at rest, silky streak in flight)
        const dtSec = Math.max(0.008, dtMs / 1000);
        const rawSpeed = Math.abs(currentLeft - prevLeftPx) / dtSec;
        prevLeftPx = currentLeft;
        const isMoving = p > 0.015 && p < 0.985 && !animRef.current.reduced;
        const targetBlur = isMoving ? Math.min(11, rawSpeed * 0.014) : 0;
        smoothBlurPx += (targetBlur - smoothBlurPx) * Math.min(1, dtSec * 18);
        const appliedBlur = smoothBlurPx > 0.25 ? smoothBlurPx : 0;
        const stretchX = 1 + appliedBlur * 0.008;

        if (blurNode) {
          blurNode.setAttribute('stdDeviation', `${appliedBlur.toFixed(2)} 0`);
        }

        if (p <= 0.015) {
          smoothBlurPx = 0;
          prevLeftPx = wheelX;
          wordEl.style.visibility = 'hidden';
          wordEl.style.opacity = '0';
          wordEl.style.filter = 'none';
          wordEl.style.clipPath = 'inset(-40% 100% -40% -8%)';
          wordEl.style.transform = `translate3d(${wheelX.toFixed(2)}px, -50%, 0) scale(0.62)`;
        } else {
          wordEl.style.visibility = 'visible';
          wordEl.style.opacity = opacity.toFixed(3);
          wordEl.style.filter = appliedBlur > 0 ? 'url(#vesper-motion-blur)' : 'none';
          wordEl.style.clipPath =
            p >= 0.985
              ? 'none'
              : `inset(-40% ${Math.max(-12, (1 - Math.min(1.12, emergeT * 1.18)) * 100).toFixed(2)}% -40% -8%)`;
          wordEl.style.transform = `translate3d(${currentLeft.toFixed(2)}px, -50%, 0) scale(${(textScale * stretchX).toFixed(4)}, ${textScale.toFixed(4)})`;
        }
      }

      if (stageEl) {
        stageEl.dataset.thinkingProgress = p.toFixed(3);
        stageEl.dataset.motionBlur = smoothBlurPx.toFixed(2);
      }
    };

    const tick = (now: number) => {
      const s = animRef.current;
      const dtMs = s.lastTs > 0 ? Math.min(50, Math.max(1, now - s.lastTs)) : 16;
      s.lastTs = now;

      let nextPhase: ThinkingStage = s.phase;

      if (s.reduced) {
        if (s.wants) {
          s.progress = 1;
          nextPhase = 'holding';
        } else {
          if (s.progress > 0) {
            s.progress = 0;
            onMergeCompleteRef.current?.();
          }
          nextPhase = 'centered';
        }
      } else if (s.wants) {
        if (s.phase === 'centered') {
          s.holdElapsedMs += dtMs;
          // Spin dead-center briefly first, then launch synchronized separation
          if (s.holdElapsedMs >= 380) {
            nextPhase = 'emerging';
          }
        } else if (s.phase === 'emerging' || s.phase === 'merging') {
          nextPhase = 'emerging';
          s.progress = Math.min(1, s.progress + dtMs / 920);
          if (s.progress >= 1) {
            nextPhase = 'holding';
          }
        } else {
          s.progress = 1;
          nextPhase = 'holding';
        }
      } else {
        // Reversing back to center: wordmark merges cleanly INTO wheel while wheel returns to x=0
        if (s.progress > 0.001) {
          nextPhase = 'merging';
          // Smooth ease-in-out retraction (slightly brisker than emergence)
          const step = dtMs / 640;
          s.progress = Math.max(0, s.progress - step);
          if (s.progress <= 0.001) {
            s.progress = 0;
            s.holdElapsedMs = 0;
            nextPhase = 'centered';
            onMergeCompleteRef.current?.();
          }
        } else {
          s.progress = 0;
          s.holdElapsedMs = 0;
          nextPhase = 'centered';
        }
      }

      s.phase = nextPhase;
      const visualP = s.phase === 'merging' ? easeInOutCubic(s.progress) : s.progress;
      applyTransforms(visualP, dtMs);

      if (nextPhase !== lastReportedStage) {
        lastReportedStage = nextPhase;
        setThinkingStage(nextPhase);
      }

      rafId = requestAnimationFrame(tick);
    };

    applyTransforms(0, 16);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  const isWheelShifted = thinkingStage !== 'centered';
  const showWordmark = thinkingStage === 'emerging' || thinkingStage === 'holding' || thinkingStage === 'merging';

  speedRef.current =
    thinkingStage === 'emerging' || thinkingStage === 'holding'
      ? 1.95
      : thinkingStage === 'merging'
        ? 1.75
        : isBusy
          ? 1.55
          : 0.94;
  waveSpeedRef.current = assistantState === 'speaking' ? 1.32 : 0.98;

  const sizeClass = isFullscreen
    ? 'w-[min(92vw,76vh,860px)] h-[min(92vw,76vh,860px)]'
    : 'w-[min(92vw,68vh,740px)] h-[min(92vw,68vh,740px)]';

  if (webglFailed) {
    return (
      <div
        data-testid="siri-shader-fallback"
        className={`relative flex items-center justify-center rounded-full ${sizeClass}`}
        aria-label="V.E.S.P.E.R. sesli çekirdek animasyonu"
      >
        <div className="w-2/3 h-2/3 rounded-full bg-gradient-to-tr from-cyan-400/50 via-white/70 to-indigo-400/50 blur-2xl" />
      </div>
    );
  }

  const showWave = activeMode === 'wave';

  return (
    <div
      ref={stageRef}
      data-testid="siri-shader-stage"
      data-active-shader={activeMode}
      data-thinking-shifted={isWheelShifted ? 'true' : 'false'}
      data-thinking-stage={thinkingStage}
      className="relative flex items-center justify-center w-full overflow-hidden"
    >
      {/* Subtle breathing aura when an invisible focus/breathing session is active */}
      {focusBreathingActive && (
        <div
          aria-hidden="true"
          className="animate-focus-breath pointer-events-none absolute w-[min(70vw,460px)] h-[min(70vw,460px)] rounded-full border border-cyan-300/20"
        />
      )}

      {/* Wheel wrapper: driven directly at 60fps by unified rAF transform3d */}
      <div
        ref={wheelFrameRef}
        className={`wheel-raf-frame relative flex items-center justify-center shrink-0 ${sizeClass}`}
        role="img"
        aria-label={
          showWave
            ? 'V.E.S.P.E.R. renkli canlı ses dalgası'
            : isWheelShifted
              ? 'V.E.S.P.E.R. derin düşünüyor ve araştırıyor'
              : 'V.E.S.P.E.R. düşünme ve araştırma çekirdeği'
        }
      >
        {/* Mode A: Razor-sharp Fluid Metaball Dots (Idle / Connecting / Thinking / Research) */}
        <div
          aria-hidden={showWave}
          className="morph-layer absolute inset-0 flex items-center justify-center shader-mask-circle pointer-events-none"
          style={{
            opacity: showWave ? 0 : 1,
            transform: showWave
              ? 'scale(0.28) rotate(32deg)'
              : isBusy
                ? 'scale(1.04) rotate(0deg)'
                : 'scale(1) rotate(0deg)',
          }}
        >
          <ShaderCanvas
            fragmentSource={FLUID_DOTS_SHADER}
            active={!showWave}
            energyRef={energyRef}
            speedRef={speedRef}
            reducedMotion={reducedMotion}
            isWave={false}
            onWebglUnavailable={handleUnavailable}
            className="w-full h-full block bg-black"
          />
        </div>

        {/* Mode B: Razor-sharp Chromatic Voice Waveform (Listening / Speaking) */}
        <div
          aria-hidden={!showWave}
          className="morph-layer absolute inset-0 flex items-center justify-center shader-mask-wave pointer-events-none"
          style={{
            opacity: showWave ? 1 : 0,
            transform: showWave ? 'scale(1.04, 1.04)' : 'scale(0.2, 0.42)',
          }}
        >
          <ShaderCanvas
            fragmentSource={WAVE_SHADER}
            active={showWave}
            energyRef={energyRef}
            speedRef={waveSpeedRef}
            reducedMotion={reducedMotion}
            isWave={true}
            onWebglUnavailable={handleUnavailable}
            className="w-full h-full block bg-black"
          />
        </div>

        {/* Smooth handoff glow pulse during morph */}
        {flashKey > 0 && !reducedMotion && (
          <div
            key={flashKey}
            aria-hidden="true"
            className="animate-morph-flash pointer-events-none absolute w-48 h-48 rounded-full bg-white/45 blur-3xl"
          />
        )}
      </div>

      {/* Hidden directional SVG motion-blur filter (pure horizontal shutter streak in flight, 0 at rest) */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none absolute w-0 h-0 overflow-hidden"
      >
        <defs>
          <filter
            id="vesper-motion-blur"
            x="-35%"
            y="-35%"
            width="170%"
            height="170%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={motionBlurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      {/* Synchronized "Düşünüyorum..." emerging directly out of the spinning wheel core */}
      <div
        ref={wordmarkWrapRef}
        aria-live="polite"
        aria-hidden={!showWordmark}
        className="thinking-raf-wrap pointer-events-none absolute left-1/2 top-1/2 z-20"
        style={{
          visibility: 'hidden',
          opacity: 0,
          transformOrigin: 'left center',
        }}
      >
        <ChromaticThinkingWordmark
          label={thinkingLabel || 'Düşünüyorum...'}
          fontSizePx={layout.fontSizePx}
          active={thinkingStage === 'emerging' || thinkingStage === 'holding'}
          reducedMotion={reducedMotion}
        />
      </div>
    </div>
  );
}
