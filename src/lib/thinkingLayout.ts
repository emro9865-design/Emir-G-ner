export interface ThinkingLockupLayout {
  fontSizePx: number;
  textWidthPx: number;
  wheelScale: number;
  wheelVisualDiameterPx: number;
  gapPx: number;
  totalWidthPx: number;
  wheelShiftLeftPx: number;
  textFinalLeftFromCenterPx: number;
}

/**
 * Computes exact optical dimensions so the shifted spinning fluid-dots wheel
 * and the capitalized "Düşünüyorum..." wordmark share the same top-to-bottom
 * visual height and always fit centered inside the viewport without clipping.
 *
 * In FLUID_DOTS_SHADER:
 *   p = (2*(coord+0.5) - res) / min(res.x, res.y)
 *   orbit R = 0.18, dot radius = 0.042 -> core diameter ≈ 0.222 * boxSize
 *   soft luminous rim ≈ 0.258 * boxSize
 */
export const WHEEL_LUMINOUS_RATIO = 0.258;
const WORD_WIDTH_FACTOR = 6.55; // Measured width/em for single-layer Apple display "Düşünüyorum..." (-0.032em tracking)

export function computeThinkingLockupLayout(
  viewportWidth: number,
  boxSize: number,
  textLength: number = 14
): ThinkingLockupLayout {
  const safeViewport = Math.max(300, viewportWidth);
  const safeBox = Math.max(240, boxSize);
  const baseWheelDiameter = safeBox * WHEEL_LUMINOUS_RATIO;
  const widthFactor = WORD_WIDTH_FACTOR * (Math.max(6, textLength) / 14);

  // Target bold, optically matched desktop/mobile height flush with the wheel ring
  const targetWheelScale = safeViewport < 520 ? 0.54 : safeViewport < 900 ? 0.62 : 0.68;
  let wheelVisualDiameterPx = baseWheelDiameter * targetWheelScale;
  let fontSizePx = wheelVisualDiameterPx * 0.96;
  let gapPx = Math.max(12, Math.round(fontSizePx * 0.24));
  let textWidthPx = fontSizePx * widthFactor;

  const maxLockupWidth = safeViewport * 0.86;
  const rawTotal = wheelVisualDiameterPx + gapPx + textWidthPx;

  if (rawTotal > maxLockupWidth) {
    const shrink = maxLockupWidth / rawTotal;
    wheelVisualDiameterPx *= shrink;
    fontSizePx *= shrink;
    gapPx = Math.max(10, Math.round(gapPx * shrink));
    textWidthPx = fontSizePx * widthFactor;
  }

  fontSizePx = Math.max(24, Math.round(fontSizePx));
  wheelVisualDiameterPx = Math.max(38, Math.round(wheelVisualDiameterPx));
  textWidthPx = Math.round(fontSizePx * widthFactor);
  const wheelScale = Math.max(0.32, Math.min(1, wheelVisualDiameterPx / baseWheelDiameter));
  const totalWidthPx = wheelVisualDiameterPx + gapPx + textWidthPx;
  const wheelShiftLeftPx = Math.round(totalWidthPx / 2 - wheelVisualDiameterPx / 2);
  const textFinalLeftFromCenterPx = Math.round(-totalWidthPx / 2 + wheelVisualDiameterPx + gapPx);

  return {
    fontSizePx,
    textWidthPx,
    wheelScale,
    wheelVisualDiameterPx,
    gapPx,
    totalWidthPx,
    wheelShiftLeftPx,
    textFinalLeftFromCenterPx,
  };
}

export function easeOutQuint(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 5);
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}
