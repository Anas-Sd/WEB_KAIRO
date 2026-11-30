"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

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
    const DURATION = 3800; // 3.8s total

    // High DPI scaling
    const dpr = window.devicePixelRatio || 1;
    const size = 360;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;

    // Mathematical coordinates mapped from original 1024px logo
    const kLeft = cx - 67.5;
    const kRight = cx + 67.5;
    const topY = cy - 58.5;
    const bottomY = cy + 58.5;
    const waistX = cx;
    const waistY = cy;

    // Sand particles (pure luminous purple & lavender tones only)
    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      alpha: number;
      size: number;
      color: string;
    }
    const particles: Particle[] = [];
    const purpleShades = [
      "#C084FC", // luminous violet
      "#A855F7", // rich purple
      "#9333EA", // deep purple
      "#DDD6FE", // soft lavender highlight
      "#E9D5FF", // glowing pale violet
    ];

    const render = (now: number) => {
      const elapsed = (now - startTime) / 1000; // in seconds
      ctx.clearRect(0, 0, size, size);

      // Phase Progressions
      // 1. Clock dial spinning & forming: 0.0s -> 1.3s
      const dialProgress = Math.min(Math.max(elapsed / 1.3, 0), 1);
      const dialRotation = elapsed * 1.4 * Math.PI;

      // 2. K-Frame lines drawing: 0.35s -> 1.7s
      const frameProgress = Math.min(Math.max((elapsed - 0.35) / 1.35, 0), 1);

      // 3. Sand falling: 0.7s -> 3.2s
      const sandActive = elapsed >= 0.7 && elapsed <= 3.2;
      const sandRatio = Math.min(Math.max((elapsed - 0.7) / 2.3, 0), 1);

      // 4. Glow pulse & settlement: 2.2s -> 3.6s
      const glowSettle = Math.min(Math.max((elapsed - 2.2) / 1.0, 0), 1);

      // -------------------------------------------------------------
      // A. Ambient Radial Glow (Deep Violet & Emerald aura)
      // -------------------------------------------------------------
      const ambientPulse = 0.22 + 0.14 * Math.sin(elapsed * 3.5);
      const glowGrad = ctx.createRadialGradient(cx, cy, 15, cx, cy, 165);
      glowGrad.addColorStop(0, `rgba(168, 85, 247, ${ambientPulse * 1.2})`);
      glowGrad.addColorStop(0.55, `rgba(90, 69, 255, ${ambientPulse * 0.6})`);
      glowGrad.addColorStop(0.85, `rgba(0, 255, 157, ${ambientPulse * 0.22})`);
      glowGrad.addColorStop(1, "transparent");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 165, 0, Math.PI * 2);
      ctx.fill();

      // -------------------------------------------------------------
      // B. Clock Dial: Spinning & Assembling Emerald Ticks
      // -------------------------------------------------------------
      const totalTicks = 48;
      const visibleTicks = Math.floor(dialProgress * totalTicks);
      const outerR = 140;
      const innerR = 126;
      const cardinalInnerR = 118;

      ctx.save();
      ctx.translate(cx, cy);
      const currentRotation = dialRotation * (1 - dialProgress * 0.78);
      ctx.rotate(currentRotation);

      for (let i = 0; i < visibleTicks; i++) {
        const angle = (i * 2 * Math.PI) / totalTicks;
        const isCardinal = i % 12 === 0;
        const isMinorCardinal = i % 6 === 0;

        const currentInner = isCardinal
          ? cardinalInnerR
          : isMinorCardinal
          ? innerR - 4
          : innerR;

        const x1 = Math.cos(angle) * currentInner;
        const y1 = Math.sin(angle) * currentInner;
        const x2 = Math.cos(angle) * outerR;
        const y2 = Math.sin(angle) * outerR;

        ctx.strokeStyle = isCardinal
          ? "#00FF9D"
          : isMinorCardinal
          ? "#10B981"
          : "rgba(16, 185, 129, 0.45)";
        ctx.lineWidth = isCardinal ? 3.2 : isMinorCardinal ? 2.2 : 1.2;
        ctx.shadowColor = "#00FF9D";
        ctx.shadowBlur = isCardinal ? 10 : 4;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Cardinal dots outside dial at 12, 3, 6, 9
        if (isCardinal) {
          const dotR = outerR + 6.5;
          ctx.fillStyle = "#00FF9D";
          ctx.beginPath();
          ctx.arc(Math.cos(angle) * dotR, Math.sin(angle) * dotR, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // -------------------------------------------------------------
      // C. Unified Geometric "K" + Hourglass (Bridge the Distance)
      // -------------------------------------------------------------
      if (frameProgress > 0) {
        ctx.save();

        // 1. Left Vertical Pillar (K Spine) - metallic frame + green laser stripe
        const spineHeight = (bottomY - topY) * Math.min(frameProgress * 1.4, 1);

        // Dark metallic frame backing
        ctx.strokeStyle = "#383742";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(kLeft, topY);
        ctx.lineTo(kLeft, topY + spineHeight);
        ctx.stroke();

        // Neon emerald vertical stripe on the left edge
        ctx.strokeStyle = "#00FF9D";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#00FF9D";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(kLeft - 1.5, topY);
        ctx.lineTo(kLeft - 1.5, topY + spineHeight);
        ctx.stroke();

        // 2. Top and Bottom Structural Rails (Connecting left spine to right wing)
        if (frameProgress > 0.2) {
          const railProg = Math.min((frameProgress - 0.2) * 1.7, 1);
          ctx.strokeStyle = "#474556";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.shadowBlur = 0;

          // Top rail: from kLeft to kRight
          ctx.beginPath();
          ctx.moveTo(kLeft, topY);
          ctx.lineTo(kLeft + (kRight - kLeft) * railProg, topY);
          ctx.stroke();

          // Bottom rail: from kLeft to kRight
          ctx.beginPath();
          ctx.moveTo(kLeft, bottomY);
          ctx.lineTo(kLeft + (kRight - kLeft) * railProg, bottomY);
          ctx.stroke();
        }

        // 3. Hourglass & K Diagonals (Unified Hourglass X meeting all 4 corners)
        if (frameProgress > 0.35) {
          const armProg = Math.min((frameProgress - 0.35) * 1.8, 1);

          ctx.strokeStyle = "#5A45FF";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.shadowColor = "#5A45FF";
          ctx.shadowBlur = 8;

          // Top-Left Diagonal: connects left spine top directly to waist
          ctx.beginPath();
          ctx.moveTo(kLeft, topY);
          ctx.lineTo(
            kLeft + (waistX - kLeft) * armProg,
            topY + (waistY - topY) * armProg
          );
          ctx.stroke();

          // Bottom-Left Diagonal: connects left spine bottom directly to waist
          ctx.beginPath();
          ctx.moveTo(kLeft, bottomY);
          ctx.lineTo(
            kLeft + (waistX - kLeft) * armProg,
            bottomY + (waistY - bottomY) * armProg
          );
          ctx.stroke();

          // Top-Right Diagonal: branches from waist to top-right
          ctx.beginPath();
          ctx.moveTo(waistX, waistY);
          ctx.lineTo(
            waistX + (kRight - waistX) * armProg,
            waistY + (topY - waistY) * armProg
          );
          ctx.stroke();

          // Bottom-Right Diagonal: branches from waist to bottom-right
          ctx.beginPath();
          ctx.moveTo(waistX, waistY);
          ctx.lineTo(
            waistX + (kRight - waistX) * armProg,
            waistY + (bottomY - waistY) * armProg
          );
          ctx.stroke();

          // Subtle Curved Glass Silhouette Contours
          ctx.strokeStyle = "rgba(192, 132, 252, 0.45)";
          ctx.lineWidth = 1.6;
          ctx.shadowColor = "#C084FC";
          ctx.shadowBlur = 6;

          // Top left glass contour
          ctx.beginPath();
          ctx.moveTo(kLeft + 18, topY + 2);
          ctx.quadraticCurveTo(cx - 24, cy - 28, waistX - 2, waistY);
          ctx.stroke();

          // Top right glass contour
          ctx.beginPath();
          ctx.moveTo(kRight - 18, topY + 2);
          ctx.quadraticCurveTo(cx + 24, cy - 28, waistX + 2, waistY);
          ctx.stroke();

          // Bottom left glass contour
          ctx.beginPath();
          ctx.moveTo(kLeft + 18, bottomY - 2);
          ctx.quadraticCurveTo(cx - 24, cy + 28, waistX - 2, waistY);
          ctx.stroke();

          // Bottom right glass contour
          ctx.beginPath();
          ctx.moveTo(kRight - 18, bottomY - 2);
          ctx.quadraticCurveTo(cx + 24, cy + 28, waistX + 2, waistY);
          ctx.stroke();
        }

        ctx.restore();
      }

      // -------------------------------------------------------------
      // D. Flowing Pure Purple Sand Simulation
      // -------------------------------------------------------------
      if (sandActive || sandRatio > 0) {
        ctx.save();

        const glassTopY = topY + 4;
        const glassWaistY = waistY;
        const glassBottomY = bottomY - 4;

        // 1. Top chamber purple sand (smooth fluid draining)
        const topFillHeight = Math.max(34 * (1 - sandRatio * 0.9), 2);
        const topGrad = ctx.createLinearGradient(cx, glassTopY, cx, glassWaistY);
        topGrad.addColorStop(0, "#7E22CE");
        topGrad.addColorStop(0.5, "#9333EA");
        topGrad.addColorStop(1, "#A855F7");

        ctx.fillStyle = topGrad;
        ctx.shadowColor = "#A855F7";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(cx - 38, glassTopY + (34 - topFillHeight));
        ctx.quadraticCurveTo(
          cx,
          glassTopY + (34 - topFillHeight) + 6,
          cx + 38,
          glassTopY + (34 - topFillHeight)
        );
        ctx.quadraticCurveTo(cx + 20, cy - 18, cx + 4, glassWaistY - 3);
        ctx.lineTo(cx - 4, glassWaistY - 3);
        ctx.quadraticCurveTo(cx - 20, cy - 18, cx - 38, glassTopY + (34 - topFillHeight));
        ctx.closePath();
        ctx.fill();

        // 2. Pure purple glowing sand stream flowing through the waist
        if (sandActive && sandRatio < 0.98) {
          ctx.strokeStyle = "#E9D5FF";
          ctx.lineWidth = 2.2;
          ctx.shadowColor = "#C084FC";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(cx, glassWaistY - 3);
          ctx.lineTo(cx, glassBottomY - 6);
          ctx.stroke();

          // Spawn strictly purple/lavender glowing grains
          for (let k = 0; k < 3; k++) {
            particles.push({
              x: cx + (Math.random() - 0.5) * 4,
              y: glassWaistY + Math.random() * 6,
              vx: (Math.random() - 0.5) * 1.2,
              vy: 3.5 + Math.random() * 3,
              alpha: 1,
              size: 1.4 + Math.random() * 1.6,
              color: purpleShades[Math.floor(Math.random() * purpleShades.length)],
            });
          }
        }

        // 3. Bottom chamber purple sand dune (rising organically)
        const bottomFillHeight = Math.min(34 * sandRatio, 32);
        const bottomGrad = ctx.createLinearGradient(
          cx,
          glassBottomY - bottomFillHeight,
          cx,
          glassBottomY
        );
        bottomGrad.addColorStop(0, "#C084FC");
        bottomGrad.addColorStop(0.5, "#A855F7");
        bottomGrad.addColorStop(1, "#6B21A8");

        ctx.fillStyle = bottomGrad;
        ctx.shadowColor = "#C084FC";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(cx - 42, glassBottomY);
        ctx.quadraticCurveTo(
          cx,
          glassBottomY - bottomFillHeight - 6,
          cx + 42,
          glassBottomY
        );
        ctx.closePath();
        ctx.fill();

        // Update and draw glowing purple sand particles
        for (let p = particles.length - 1; p >= 0; p--) {
          const pt = particles[p];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.alpha -= 0.035;

          if (pt.alpha <= 0 || pt.y > glassBottomY - 2) {
            particles.splice(p, 1);
            continue;
          }

          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 8;
          ctx.globalAlpha = pt.alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.restore();
      }

      // -------------------------------------------------------------
      // E. Radiant Glow Pulse Settlement (Pure Vector Glow, No Square Box!)
      // -------------------------------------------------------------
      if (glowSettle > 0) {
        ctx.save();
        const pulseR = 100 + 35 * Math.sin(glowSettle * Math.PI);
        const pulseAlpha = 0.3 * Math.sin(glowSettle * Math.PI);

        ctx.strokeStyle = `rgba(168, 85, 247, ${pulseAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(0, 255, 157, ${pulseAlpha * 0.7})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, pulseR * 1.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (elapsed * 1000 < DURATION) {
        animationFrameId = requestAnimationFrame(render);
      } else {
        setIsVisible(false);
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="kairo-kinetic-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: "easeInOut" }}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#09090B] select-none cursor-pointer"
          onClick={() => setIsVisible(false)}
          title="Click to skip"
        >
          {/* Main Kinetic Canvas */}
          <div className="relative flex items-center justify-center">
            <canvas ref={canvasRef} className="block" />
          </div>

          {/* Typography fading in as the mark completes */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.6, duration: 0.8, ease: "easeOut" }}
            className="mt-2 text-center"
          >
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[0.45em] text-white pl-[0.45em]">
              K A I R O
            </h1>
            <p className="mt-1.5 text-[11px] sm:text-xs font-semibold tracking-[0.3em] text-[#00FF9D] uppercase drop-shadow-[0_0_8px_rgba(0,255,157,0.5)]">
              Master Your Timeflow
            </p>
          </motion.div>

          {/* Sleek bottom countdown progress */}
          <div className="mt-8 w-36 h-[2px] rounded-full bg-[#1C1C20] overflow-hidden">
            <motion.div
              initial={{ width: "0%" }}
              animate={{ width: "100%" }}
              transition={{ duration: 3.5, ease: "linear" }}
              className="h-full bg-gradient-to-r from-[#00FF9D] via-[#A855F7] to-[#C5C0FF] shadow-[0_0_12px_rgba(168,85,247,0.8)]"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
