"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Point {
  x: number;
  y: number;
}

interface PolySegment {
  points: Point[];
  cumulativeLengths: number[];
  totalLength: number;
}

interface SandParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  size: number;
  color: string;
}

const DURATION_MS = 6400; // + 0.45s exit fade ≈ 6.85s total (within 6-8s)
const K_START = 0.65;
const K_DURATION = 2.0;
// Exact timestamp where easeInOutSine((t - K_START) / K_DURATION) reaches 0.60
const HG_START = K_START + (Math.acos(1 - 2 * 0.6) / Math.PI) * K_DURATION;
const HG_DURATION = 1.65;
const SAND_APPEAR_START = HG_START + HG_DURATION;
const SAND_FLOW_START = SAND_APPEAR_START + 0.08;
const SAND_FLOW_DURATION = 2.4;
const SETTLE_START = SAND_FLOW_START + SAND_FLOW_DURATION;

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutSine(t: number): number {
  return 0.5 * (1 - Math.cos(Math.PI * clamp01(t)));
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function buildPolySegment(points: Point[]): PolySegment {
  const cumulativeLengths: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    totalLength += Math.hypot(dx, dy);
    cumulativeLengths.push(totalLength);
  }
  return { points, cumulativeLengths, totalLength };
}

function sampleCubic(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  steps = 40
): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    pts.push({
      x:
        mt2 * mt * p0.x +
        3 * mt2 * t * p1.x +
        3 * mt * t2 * p2.x +
        t2 * t * p3.x,
      y:
        mt2 * mt * p0.y +
        3 * mt2 * t * p1.y +
        3 * mt * t2 * p2.y +
        t2 * t * p3.y,
    });
  }
  return pts;
}

function tracePolySegment(
  ctx: CanvasRenderingContext2D,
  seg: PolySegment,
  progress: number
): Point | null {
  const p = clamp01(progress);
  if (p <= 0 || seg.points.length < 2) return null;

  const targetLen = seg.totalLength * p;
  ctx.beginPath();
  ctx.moveTo(seg.points[0].x, seg.points[0].y);

  let tip: Point = seg.points[0];
  for (let i = 1; i < seg.points.length; i++) {
    const prevLen = seg.cumulativeLengths[i - 1];
    const nextLen = seg.cumulativeLengths[i];
    if (nextLen <= targetLen || p >= 0.9999) {
      ctx.lineTo(seg.points[i].x, seg.points[i].y);
      tip = seg.points[i];
    } else {
      const segSpan = Math.max(nextLen - prevLen, 0.0001);
      const localT = clamp01((targetLen - prevLen) / segSpan);
      tip = {
        x: seg.points[i - 1].x + (seg.points[i].x - seg.points[i - 1].x) * localT,
        y: seg.points[i - 1].y + (seg.points[i].y - seg.points[i - 1].y) * localT,
      };
      ctx.lineTo(tip.x, tip.y);
      break;
    }
  }
  ctx.stroke();
  return tip;
}

function drawSpark(
  ctx: CanvasRenderingContext2D,
  pt: Point | null,
  color: string,
  radius: number,
  alpha = 1
) {
  if (!pt || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius * 3.2);
  glow.addColorStop(0, "#FFFFFF");
  glow.addColorStop(0.35, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, radius * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function SplashScreen() {
  const [isVisible, setIsVisible] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    const startTime = performance.now();

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const size = 360;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const cx = size / 2;
    const cy = size / 2;
    const s = 1.04; // master icon scale

    // Geometry coordinates matched to KAIRO emblem
    const kLeftOuter = cx - 58 * s;
    const kLeftInner = cx - 42 * s;
    const kRightTip = cx + 60 * s;
    const kRightInner = cx + 41 * s;
    const kTopOuter = cy - 55 * s;
    const kTopInner = cy - 43 * s;
    const kBotOuter = cy + 55 * s;
    const kBotInner = cy + 43 * s;
    const kRightWaistOuter = cx + 16 * s;
    const kRightWaistInner = cx + 4.5 * s;

    // 1. Primary outer K frame perimeter (starts top-left, traces clean outer loop)
    const kOuterLoop = buildPolySegment([
      { x: kLeftOuter, y: kTopOuter },
      { x: kRightTip, y: kTopOuter },
      { x: kRightWaistOuter, y: cy },
      { x: kRightTip, y: kBotOuter },
      { x: kLeftOuter, y: kBotOuter },
      { x: kLeftOuter, y: kTopOuter },
    ]);

    // 2. Inner K right structural bevel & spine cutouts
    const kInnerSpine = buildPolySegment([
      { x: kLeftInner, y: kTopInner },
      { x: kLeftInner, y: kBotInner },
    ]);
    const kGreenStripe = buildPolySegment([
      { x: cx - 49.5 * s, y: kTopOuter + 5 * s },
      { x: cx - 49.5 * s, y: kBotOuter - 5 * s },
    ]);
    const kInnerRightV = buildPolySegment([
      { x: kLeftInner, y: kTopInner },
      { x: kRightInner, y: kTopInner },
      { x: kRightWaistInner, y: cy },
      { x: kRightInner, y: kBotInner },
      { x: kLeftInner, y: kBotInner },
    ]);
    const kInnerLeftXTop = buildPolySegment([
      { x: kLeftInner + 2 * s, y: kTopInner },
      { x: cx - 4.5 * s, y: cy },
    ]);
    const kInnerLeftXBot = buildPolySegment([
      { x: kLeftInner + 2 * s, y: kBotInner },
      { x: cx - 4.5 * s, y: cy },
    ]);

    // 3. Hourglass outline (centered slightly right inside K cradle)
    const hgCx = cx + 1.5 * s;
    const hgHalfWidth = 33 * s;
    const hgWaistHalf = 3.2 * s;
    const hgTopY = kTopInner + 0.5 * s;
    const hgBotY = kBotInner - 0.5 * s;

    const hgLeftCurve = buildPolySegment([
      ...sampleCubic(
        { x: hgCx - hgHalfWidth, y: hgTopY },
        { x: hgCx - hgHalfWidth, y: cy - 17 * s },
        { x: hgCx - hgWaistHalf, y: cy - 13 * s },
        { x: hgCx - hgWaistHalf, y: cy },
        36
      ),
      ...sampleCubic(
        { x: hgCx - hgWaistHalf, y: cy },
        { x: hgCx - hgWaistHalf, y: cy + 13 * s },
        { x: hgCx - hgHalfWidth, y: cy + 17 * s },
        { x: hgCx - hgHalfWidth, y: hgBotY },
        36
      ).slice(1),
    ]);

    const hgRightCurve = buildPolySegment([
      ...sampleCubic(
        { x: hgCx + hgHalfWidth, y: hgTopY },
        { x: hgCx + hgHalfWidth, y: cy - 17 * s },
        { x: hgCx + hgWaistHalf, y: cy - 13 * s },
        { x: hgCx + hgWaistHalf, y: cy },
        36
      ),
      ...sampleCubic(
        { x: hgCx + hgWaistHalf, y: cy },
        { x: hgCx + hgWaistHalf, y: cy + 13 * s },
        { x: hgCx + hgHalfWidth, y: cy + 17 * s },
        { x: hgCx + hgHalfWidth, y: hgBotY },
        36
      ).slice(1),
    ]);

    const particles: SandParticle[] = [];
    const purpleShades = ["#F3E8FF", "#DDD6FE", "#C084FC", "#A855F7"];
    let lastFrameTime = startTime;

    const clipHourglassInterior = () => {
      ctx.beginPath();
      ctx.moveTo(hgCx - hgHalfWidth + 1.5, hgTopY);
      ctx.lineTo(hgCx + hgHalfWidth - 1.5, hgTopY);
      ctx.bezierCurveTo(
        hgCx + hgHalfWidth - 1.5,
        cy - 17 * s,
        hgCx + hgWaistHalf - 0.8,
        cy - 13 * s,
        hgCx + hgWaistHalf - 0.8,
        cy
      );
      ctx.bezierCurveTo(
        hgCx + hgWaistHalf - 0.8,
        cy + 13 * s,
        hgCx + hgHalfWidth - 1.5,
        cy + 17 * s,
        hgCx + hgHalfWidth - 1.5,
        hgBotY
      );
      ctx.lineTo(hgCx - hgHalfWidth + 1.5, hgBotY);
      ctx.bezierCurveTo(
        hgCx - hgHalfWidth + 1.5,
        cy + 17 * s,
        hgCx - hgWaistHalf + 0.8,
        cy + 13 * s,
        hgCx - hgWaistHalf + 0.8,
        cy
      );
      ctx.bezierCurveTo(
        hgCx - hgWaistHalf + 0.8,
        cy - 13 * s,
        hgCx - hgHalfWidth + 1.5,
        cy - 17 * s,
        hgCx - hgHalfWidth + 1.5,
        hgTopY
      );
      ctx.closePath();
      ctx.clip();
    };

    const render = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // Master phase timeline
      const dialProgress = easeOutCubic(elapsed / 0.95);
      const kProgress = easeInOutSine((elapsed - K_START) / K_DURATION);

      // Stage 2 strictly starts once K outline hits 60%
      const hgProgress =
        kProgress >= 0.6
          ? easeInOutCubic((elapsed - HG_START) / HG_DURATION)
          : 0;

      // Stage 3 strictly starts once Hourglass outline reaches 100%
      const hgComplete = hgProgress >= 0.999;
      const sandAppear = hgComplete
        ? easeOutCubic((elapsed - SAND_APPEAR_START) / 0.18)
        : 0;
      const sandFlow = hgComplete
        ? easeInOutSine((elapsed - SAND_FLOW_START) / SAND_FLOW_DURATION)
        : 0;
      const settleProgress =
        elapsed >= SETTLE_START
          ? clamp01((elapsed - SETTLE_START) / 0.49)
          : 0;

      // -----------------------------------------------------------
      // A. Deep Radial Violet + Emerald Ambient Aura
      // -----------------------------------------------------------
      const breathing = 0.22 + 0.08 * Math.sin(elapsed * 2.2);
      const auraGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 172);
      auraGrad.addColorStop(
        0,
        `rgba(139, 92, 246, ${0.14 + 0.2 * sandAppear + breathing * 0.25})`
      );
      auraGrad.addColorStop(0.55, `rgba(76, 29, 149, ${0.1 + breathing * 0.2})`);
      auraGrad.addColorStop(
        0.84,
        `rgba(16, 185, 129, ${0.06 * dialProgress + 0.04 * settleProgress})`
      );
      auraGrad.addColorStop(1, "rgba(9, 9, 11, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 172, 0, Math.PI * 2);
      ctx.fill();

      // -----------------------------------------------------------
      // B. Outer Dark Bezel & 60-Tick Green Clock Dial
      // -----------------------------------------------------------
      const bezelR = 148 * s;
      ctx.save();
      ctx.globalAlpha = clamp01(dialProgress * 1.4);

      // Dark metallic dial backdrop
      const faceGrad = ctx.createRadialGradient(cx, cy - 25, 10, cx, cy, bezelR);
      faceGrad.addColorStop(0, "#10121B");
      faceGrad.addColorStop(0.72, "#090A0F");
      faceGrad.addColorStop(1, "#06070B");
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, bezelR, 0, Math.PI * 2);
      ctx.fill();

      // Outer slate-violet bezel sweep
      const bezelGrad = ctx.createLinearGradient(
        cx - bezelR,
        cy - bezelR,
        cx + bezelR,
        cy + bezelR
      );
      bezelGrad.addColorStop(0, "#4B4666");
      bezelGrad.addColorStop(0.5, "#282738");
      bezelGrad.addColorStop(1, "#3B3752");
      ctx.strokeStyle = bezelGrad;
      ctx.lineWidth = 6 * s;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        bezelR - 2,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * dialProgress
      );
      ctx.stroke();

      // Subtle inner bezel rim
      ctx.strokeStyle = "rgba(167, 139, 250, 0.14)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        bezelR - 10 * s,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * dialProgress
      );
      ctx.stroke();

      // 60 precision emerald ticks with cardinal inner dots
      const dialRot = (1 - dialProgress) * -0.42; // smooth 24deg settle
      ctx.translate(cx, cy);
      ctx.rotate(dialRot);

      const totalTicks = 60;
      const tickOuter = 132 * s;
      for (let i = 0; i < totalTicks; i++) {
        const frac = i / totalTicks;
        const tickVis = clamp01((dialProgress - frac * 0.72) / 0.28);
        if (tickVis <= 0) continue;

        const angle = -Math.PI / 2 + frac * Math.PI * 2;
        const isCardinal = i % 15 === 0;
        const isHour = i % 5 === 0;

        const tickLen = isCardinal ? 15 * s : isHour ? 11.5 * s : 7.5 * s;
        const outer = tickOuter;
        const inner = outer - tickLen * tickVis;

        ctx.strokeStyle = isCardinal
          ? `rgba(74, 248, 176, ${0.98 * tickVis})`
          : isHour
          ? `rgba(52, 211, 153, ${0.88 * tickVis})`
          : `rgba(16, 185, 129, ${0.46 * tickVis})`;
        ctx.lineWidth = isCardinal ? 3.1 * s : isHour ? 2.0 * s : 1.25 * s;
        ctx.lineCap = "round";
        ctx.shadowColor = "#00FF9D";
        ctx.shadowBlur = isCardinal ? 8 : isHour ? 4 : 0;

        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();

        // Cardinal green dot inside the tick ring (matches logo)
        if (isCardinal) {
          const dotR = tickOuter - 22.5 * s;
          const pulseDot =
            settleProgress > 0 ? 1 + 0.18 * Math.sin(settleProgress * Math.PI) : 1;
          ctx.fillStyle = `rgba(74, 248, 176, ${tickVis})`;
          ctx.shadowBlur = 7;
          ctx.beginPath();
          ctx.arc(
            Math.cos(angle) * dotR,
            Math.sin(angle) * dotR,
            2.4 * s * tickVis * pulseDot,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      ctx.restore();

      // -----------------------------------------------------------
      // C. Stage 1: Sleek Metallic "K" Frame & Outline
      // -----------------------------------------------------------
      if (kProgress > 0) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Smooth metallic body reveal once outline is underway (0.55 -> 1.0)
        const bodyFillAlpha = easeOutCubic((kProgress - 0.55) / 0.45);
        if (bodyFillAlpha > 0) {
          ctx.save();
          ctx.globalAlpha = bodyFillAlpha;

          // Subtle diagonal cradle struts behind hourglass
          ctx.strokeStyle = "rgba(44, 51, 66, 0.85)";
          ctx.lineWidth = 7 * s;
          ctx.beginPath();
          ctx.moveTo(kLeftInner, kTopInner);
          ctx.lineTo(cx - 2 * s, cy);
          ctx.lineTo(kLeftInner, kBotInner);
          ctx.stroke();

          // Dark beveled metallic K outer minus inner aperture
          const metalGrad = ctx.createLinearGradient(
            kLeftOuter,
            kTopOuter,
            kRightTip,
            kBotOuter
          );
          metalGrad.addColorStop(0, "#2C3340");
          metalGrad.addColorStop(0.5, "#1B2029");
          metalGrad.addColorStop(1, "#2A3240");

          ctx.fillStyle = metalGrad;
          ctx.beginPath();
          // Outer polygon CW
          ctx.moveTo(kLeftOuter, kTopOuter);
          ctx.lineTo(kRightTip, kTopOuter);
          ctx.lineTo(kRightWaistOuter, cy);
          ctx.lineTo(kRightTip, kBotOuter);
          ctx.lineTo(kLeftOuter, kBotOuter);
          ctx.closePath();
          // Inner cavity CCW (even-odd)
          ctx.moveTo(kLeftInner, kTopInner);
          ctx.lineTo(kLeftInner, kBotInner);
          ctx.lineTo(kRightInner, kBotInner);
          ctx.lineTo(kRightWaistInner, cy);
          ctx.lineTo(kRightInner, kTopInner);
          ctx.closePath();
          ctx.fill("evenodd");
          ctx.restore();
        }

        // Crisp outer metallic K outline trace (0.0 -> 0.72)
        const outerTraceP = clamp01(kProgress / 0.72);
        const outlineGrad = ctx.createLinearGradient(
          kLeftOuter,
          kTopOuter,
          kRightTip,
          kBotOuter
        );
        outlineGrad.addColorStop(0, "#94A3B8");
        outlineGrad.addColorStop(0.5, "#64748B");
        outlineGrad.addColorStop(1, "#94A3B8");
        ctx.strokeStyle = outlineGrad;
        ctx.lineWidth = 2.4 * s;
        ctx.shadowColor = "rgba(148, 163, 184, 0.45)";
        ctx.shadowBlur = outerTraceP < 1 ? 8 : 3;
        const outerTip = tracePolySegment(ctx, kOuterLoop, outerTraceP);
        if (outerTraceP > 0 && outerTraceP < 0.995) {
          drawSpark(ctx, outerTip, "#E2E8F0", 3.4 * s);
        }

        // Inner K aperture bevels & rear braces (0.35 -> 0.96)
        const innerTraceP = clamp01((kProgress - 0.35) / 0.61);
        if (innerTraceP > 0) {
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1.6 * s;
          ctx.shadowBlur = 2;
          tracePolySegment(ctx, kInnerSpine, clamp01(innerTraceP * 1.3));
          tracePolySegment(ctx, kInnerRightV, innerTraceP);

          ctx.strokeStyle = "rgba(100, 116, 139, 0.48)";
          ctx.lineWidth = 1.2 * s;
          tracePolySegment(
            ctx,
            kInnerLeftXTop,
            clamp01((innerTraceP - 0.25) / 0.75)
          );
          tracePolySegment(
            ctx,
            kInnerLeftXBot,
            clamp01((innerTraceP - 0.25) / 0.75)
          );
        }

        // Signature emerald vertical accent inside left pillar (0.45 -> 0.98)
        const greenTraceP = clamp01((kProgress - 0.45) / 0.53);
        if (greenTraceP > 0) {
          ctx.strokeStyle = "#34F5A8";
          ctx.lineWidth = 2.0 * s;
          ctx.shadowColor = "#00FF9D";
          ctx.shadowBlur = 9;
          const greenTip = tracePolySegment(ctx, kGreenStripe, greenTraceP);
          if (greenTraceP < 0.995) {
            drawSpark(ctx, greenTip, "#34F5A8", 2.8 * s);
          }
        }

        ctx.restore();
      }

      // -----------------------------------------------------------
      // D. Stage 2: Symmetric Hourglass Outline (Starts at K = 60%)
      // -----------------------------------------------------------
      if (hgProgress > 0) {
        ctx.save();
        ctx.lineCap = "round";

        // Subtle violet internal glass tint once hourglass approaches completion
        if (hgProgress > 0.78) {
          const glassFillAlpha = easeOutCubic((hgProgress - 0.78) / 0.22);
          ctx.save();
          clipHourglassInterior();
          const glassGlow = ctx.createRadialGradient(
            hgCx,
            cy,
            2,
            hgCx,
            cy,
            48 * s
          );
          glassGlow.addColorStop(0, `rgba(139, 92, 246, ${0.26 * glassFillAlpha})`);
          glassGlow.addColorStop(
            0.7,
            `rgba(91, 33, 182, ${0.14 * glassFillAlpha})`
          );
          glassGlow.addColorStop(1, "rgba(17, 12, 34, 0.05)");
          ctx.fillStyle = glassGlow;
          ctx.fillRect(hgCx - 45 * s, hgTopY, 90 * s, hgBotY - hgTopY);
          ctx.restore();
        }

        // Left & right glass wall contours traced symmetrically
        const wallGrad = ctx.createLinearGradient(hgCx, hgTopY, hgCx, hgBotY);
        wallGrad.addColorStop(0, "#A78BFA");
        wallGrad.addColorStop(0.5, "#C4B5FD");
        wallGrad.addColorStop(1, "#8B5CF6");

        ctx.strokeStyle = wallGrad;
        ctx.lineWidth = 2.0 * s;
        ctx.shadowColor = "#A855F7";
        ctx.shadowBlur = hgProgress < 1 ? 10 : 6;

        const leftTip = tracePolySegment(ctx, hgLeftCurve, hgProgress);
        const rightTip = tracePolySegment(ctx, hgRightCurve, hgProgress);

        if (hgProgress < 0.995) {
          drawSpark(ctx, leftTip, "#DDD6FE", 2.8 * s);
          drawSpark(ctx, rightTip, "#DDD6FE", 2.8 * s);
        }

        // Subtle glass specular highlights along inner shoulders (after 80%)
        if (hgProgress > 0.8) {
          const specAlpha = 0.32 * clamp01((hgProgress - 0.8) / 0.2);
          ctx.strokeStyle = `rgba(243, 232, 255, ${specAlpha})`;
          ctx.lineWidth = 1.1 * s;
          ctx.shadowBlur = 0;

          ctx.beginPath();
          ctx.moveTo(hgCx - 25 * s, hgTopY + 5 * s);
          ctx.quadraticCurveTo(hgCx - 21 * s, cy - 18 * s, hgCx - 7 * s, cy - 7 * s);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(hgCx + 24 * s, hgBotY - 5 * s);
          ctx.quadraticCurveTo(hgCx + 20 * s, cy + 18 * s, hgCx + 7 * s, cy + 7 * s);
          ctx.stroke();
        }

        ctx.restore();
      }

      // -----------------------------------------------------------
      // E. Stage 3: Luminous Purple Sand Simulation (Starts at HG = 100%)
      // -----------------------------------------------------------
      if (hgComplete && sandAppear > 0) {
        ctx.save();
        clipHourglassInterior();

        const upperHeight = cy - hgTopY;
        const lowerHeight = hgBotY - cy;

        // 1. Upper chamber draining violet liquid/sand
        const drainFrac = clamp01(sandFlow * 0.88);
        const topSurfaceY = hgTopY + (6 + drainFrac * (upperHeight - 13)) * s;
        const meniscusDip = (3.5 + 4.5 * Math.sin(sandFlow * Math.PI)) * s;

        if (topSurfaceY < cy - 2 * s) {
          ctx.save();
          ctx.globalAlpha = sandAppear;
          const topSandGrad = ctx.createLinearGradient(hgCx, topSurfaceY, hgCx, cy);
          topSandGrad.addColorStop(0, "#A855F7");
          topSandGrad.addColorStop(0.55, "#7E22CE");
          topSandGrad.addColorStop(1, "#C084FC");

          ctx.fillStyle = topSandGrad;
          ctx.beginPath();
          ctx.moveTo(hgCx - hgHalfWidth - 2, topSurfaceY);
          ctx.quadraticCurveTo(
            hgCx,
            topSurfaceY + meniscusDip,
            hgCx + hgHalfWidth + 2,
            topSurfaceY
          );
          ctx.lineTo(hgCx + hgHalfWidth + 2, cy + 2);
          ctx.lineTo(hgCx - hgHalfWidth - 2, cy + 2);
          ctx.closePath();
          ctx.fill();

          // Luminous meniscus rim on upper sand surface
          ctx.strokeStyle = "rgba(233, 213, 255, 0.88)";
          ctx.lineWidth = 1.6 * s;
          ctx.beginPath();
          ctx.moveTo(hgCx - hgHalfWidth, topSurfaceY);
          ctx.quadraticCurveTo(
            hgCx,
            topSurfaceY + meniscusDip,
            hgCx + hgHalfWidth,
            topSurfaceY
          );
          ctx.stroke();
          ctx.restore();
        }

        // 2. Rising bottom chamber purple mound
        const fillAmount = Math.min(sandFlow * 1.05, 1) * (lowerHeight * 0.64);
        const moundCrestY = hgBotY - fillAmount;

        if (fillAmount > 0.5) {
          const botGrad = ctx.createLinearGradient(
            hgCx,
            moundCrestY - 8 * s,
            hgCx,
            hgBotY
          );
          botGrad.addColorStop(0, "#E9D5FF");
          botGrad.addColorStop(0.28, "#C084FC");
          botGrad.addColorStop(0.68, "#8B5CF6");
          botGrad.addColorStop(1, "#4C1D95");

          ctx.fillStyle = botGrad;
          ctx.beginPath();
          ctx.moveTo(hgCx - hgHalfWidth - 2, hgBotY + 2);
          ctx.lineTo(hgCx - hgHalfWidth - 2, hgBotY - fillAmount * 0.28);
          ctx.bezierCurveTo(
            hgCx - 16 * s,
            hgBotY - fillAmount * 0.35,
            hgCx - 12 * s,
            moundCrestY - 4 * s,
            hgCx,
            moundCrestY - 4 * s
          );
          ctx.bezierCurveTo(
            hgCx + 12 * s,
            moundCrestY - 4 * s,
            hgCx + 16 * s,
            hgBotY - fillAmount * 0.35,
            hgCx + hgHalfWidth + 2,
            hgBotY - fillAmount * 0.28
          );
          ctx.lineTo(hgCx + hgHalfWidth + 2, hgBotY + 2);
          ctx.closePath();
          ctx.fill();

          // Soft violet glow cap on mound peak
          const crestGlow = ctx.createRadialGradient(
            hgCx,
            moundCrestY - 1 * s,
            1,
            hgCx,
            moundCrestY + 4 * s,
            24 * s
          );
          crestGlow.addColorStop(0, "rgba(243, 232, 255, 0.72)");
          crestGlow.addColorStop(0.5, "rgba(192, 132, 252, 0.25)");
          crestGlow.addColorStop(1, "rgba(139, 92, 246, 0)");
          ctx.fillStyle = crestGlow;
          ctx.fillRect(hgCx - 28 * s, moundCrestY - 12 * s, 56 * s, 28 * s);
        }

        // 3. Falling sand stream + fine luminous grains (between start & 96% flow)
        const streamActive = elapsed >= SAND_FLOW_START && sandFlow < 0.96;
        const streamHeadT = clamp01((elapsed - SAND_FLOW_START) / 0.16);
        const streamEndY = cy + (moundCrestY - 2 * s - cy) * easeOutCubic(streamHeadT);
        const streamTaper = sandFlow > 0.86 ? clamp01((0.96 - sandFlow) / 0.1) : 1;

        if (streamActive && streamTaper > 0.02) {
          ctx.strokeStyle = `rgba(233, 213, 255, ${0.95 * streamTaper})`;
          ctx.lineWidth = 2.0 * s * streamTaper;
          ctx.shadowColor = "#C084FC";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(hgCx, cy - 1 * s);
          ctx.lineTo(hgCx, streamEndY);
          ctx.stroke();

          // Spawn smooth fine particles
          if (particles.length < 40) {
            for (let k = 0; k < 2; k++) {
              particles.push({
                x: hgCx + (Math.random() - 0.5) * 3.2 * s,
                y: cy + Math.random() * 5 * s,
                vx: (Math.random() - 0.5) * 14,
                vy: (62 + Math.random() * 44) * s,
                alpha: 0.92 * streamTaper,
                size: (0.9 + Math.random() * 1.3) * s,
                color: purpleShades[Math.floor(Math.random() * purpleShades.length)],
              });
            }
          }
        }

        // Update & draw falling sand particles
        for (let p = particles.length - 1; p >= 0; p--) {
          const pt = particles[p];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.alpha -= 1.2 * dt;

          if (pt.alpha <= 0 || pt.y >= moundCrestY - 1) {
            particles.splice(p, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = clamp01(pt.alpha);
          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }

      // -----------------------------------------------------------
      // F. Final Settle Specular Sweep & Dual-Color Radiance Ring
      // -----------------------------------------------------------
      if (settleProgress > 0) {
        ctx.save();
        const pulseCurve = Math.sin(settleProgress * Math.PI);
        const pulseR = 132 * s + 22 * s * settleProgress;

        ctx.strokeStyle = `rgba(168, 85, 247, ${0.32 * pulseCurve})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(52, 245, 168, ${0.24 * pulseCurve})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, pulseR * 1.07, 0, Math.PI * 2);
        ctx.stroke();

        // Clean diagonal glass/metal sheen sweep across the bezel
        ctx.beginPath();
        ctx.arc(cx, cy, bezelR - 3, 0, Math.PI * 2);
        ctx.clip();
        const sweepX = cx - 180 + settleProgress * 360;
        const sweepGrad = ctx.createLinearGradient(
          sweepX - 35,
          cy - 120,
          sweepX + 35,
          cy + 120
        );
        sweepGrad.addColorStop(0, "rgba(255,255,255,0)");
        sweepGrad.addColorStop(0.5, `rgba(233,213,255,${0.14 * pulseCurve})`);
        sweepGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(cx - bezelR, cy - bezelR, bezelR * 2, bezelR * 2);
        ctx.restore();
      }

      if (elapsed * 1000 < DURATION_MS) {
        animationFrameId = requestAnimationFrame(render);
      } else {
        setIsVisible(false);
      }
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="kairo-kinetic-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: "easeInOut" }}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#09090B] select-none cursor-pointer"
          onClick={() => setIsVisible(false)}
          title="Click anywhere to skip"
        >
          <div className="relative flex items-center justify-center">
            <canvas ref={canvasRef} className="block" />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.65, ease: "easeOut" }}
            className="mt-2 text-center"
          >
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[0.45em] text-white pl-[0.45em]">
              K A I R O
            </h1>
            <p className="mt-1.5 text-[11px] sm:text-xs font-semibold tracking-[0.3em] text-[#34F5A8] uppercase drop-shadow-[0_0_8px_rgba(52,245,168,0.45)]">
              Master Your Timeflow
            </p>
          </motion.div>

          <div className="mt-7 w-40 h-[2px] rounded-full bg-[#1C1C22] overflow-hidden">
            <motion.div
              initial={{ width: "0%" }}
              animate={{ width: "100%" }}
              transition={{ duration: 6.3, ease: "linear" }}
              className="h-full bg-gradient-to-r from-[#34F5A8] via-[#A855F7] to-[#DDD6FE] shadow-[0_0_12px_rgba(168,85,247,0.8)]"
            />
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.38 }}
            transition={{ delay: 1.4, duration: 0.6 }}
            className="mt-3 text-[10px] tracking-[0.26em] text-zinc-400 uppercase"
          >
            Tap anywhere to skip
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
