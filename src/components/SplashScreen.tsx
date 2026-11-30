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

    // Sand particles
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
    const colors = ["#C5C0FF", "#A855F7", "#818CF8", "#00FF9D", "#38BDF8"];

    const render = (now: number) => {
      const elapsed = (now - startTime) / 1000; // in seconds
      ctx.clearRect(0, 0, size, size);

      // Phase Progressions
      // 1. Clock dial spinning & forming: 0.0s -> 1.4s
      const dialProgress = Math.min(Math.max(elapsed / 1.4, 0), 1);
      const dialRotation = (elapsed * 1.5) * Math.PI;

      // 2. K-Frame lines drawing: 0.5s -> 1.8s
      const frameProgress = Math.min(Math.max((elapsed - 0.4) / 1.3, 0), 1);

      // 3. Sand falling: 0.8s -> 3.2s
      const sandActive = elapsed >= 0.8 && elapsed <= 3.2;
      const sandRatio = Math.min(Math.max((elapsed - 0.8) / 2.2, 0), 1);

      // 4. Glow pulse burst: 2.6s -> 3.5s
      const pulseProg = Math.min(Math.max((elapsed - 2.5) / 0.8, 0), 1);

      // -------------------------------------------------------------
      // A. Ambient Center Glow
      // -------------------------------------------------------------
      const glowGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 170);
      const glowAlpha = 0.15 + 0.18 * Math.sin(elapsed * 3.5);
      glowGrad.addColorStop(0, `rgba(90, 69, 255, ${glowAlpha})`);
      glowGrad.addColorStop(0.6, `rgba(0, 255, 157, ${glowAlpha * 0.4})`);
      glowGrad.addColorStop(1, "transparent");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 170, 0, Math.PI * 2);
      ctx.fill();

      // -------------------------------------------------------------
      // B. Clock Dial: Spinning & Assembling Ticks
      // -------------------------------------------------------------
      const totalTicks = 48;
      const visibleTicks = Math.floor(dialProgress * totalTicks);
      const outerR = 142;
      const innerR = 128;
      const cardinalInnerR = 120;

      ctx.save();
      ctx.translate(cx, cy);
      // Continuous gentle spin while assembling
      const currentRotation = dialRotation * (1 - dialProgress * 0.7);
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
        ctx.lineWidth = isCardinal ? 3 : isMinorCardinal ? 2 : 1.2;
        ctx.shadowColor = "#00FF9D";
        ctx.shadowBlur = isCardinal ? 10 : 4;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Cardinal dots at 12, 3, 6, 9
        if (isCardinal) {
          const dotR = outerR + 6;
          ctx.fillStyle = "#00FF9D";
          ctx.beginPath();
          ctx.arc(Math.cos(angle) * dotR, Math.sin(angle) * dotR, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // -------------------------------------------------------------
      // C. Geometric "K" / Hourglass Frame (Drawing into existence)
      // -------------------------------------------------------------
      if (frameProgress > 0) {
        ctx.save();
        ctx.shadowColor = "#5A45FF";
        ctx.shadowBlur = 12;

        const kLeft = cx - 72;
        const kRight = cx + 72;
        const kTop = cy - 82;
        const kBottom = cy + 82;
        const kMidY = cy;
        const kMidX = cx - 10;

        // Path 1: Left Vertical Pillar (K Spine)
        ctx.strokeStyle = "#00FF9D";
        ctx.lineWidth = 3.5;
        const leftH = (kBottom - kTop) * Math.min(frameProgress * 1.5, 1);
        ctx.beginPath();
        ctx.moveTo(kLeft, kTop);
        ctx.lineTo(kLeft, kTop + leftH);
        ctx.stroke();

        // Path 2: Top and Bottom Horizontal Rails
        if (frameProgress > 0.25) {
          const railProg = Math.min((frameProgress - 0.25) * 1.6, 1);
          ctx.strokeStyle = "#474556";
          ctx.lineWidth = 2.5;

          // Top rail
          ctx.beginPath();
          ctx.moveTo(kLeft, kTop);
          ctx.lineTo(kLeft + (kRight - kLeft) * railProg, kTop);
          ctx.stroke();

          // Bottom rail
          ctx.beginPath();
          ctx.moveTo(kLeft, kBottom);
          ctx.lineTo(kLeft + (kRight - kLeft) * railProg, kBottom);
          ctx.stroke();
        }

        // Path 3: The Diagonal K Wings and Hourglass Crosses
        if (frameProgress > 0.4) {
          const diagProg = Math.min((frameProgress - 0.4) * 1.8, 1);
          ctx.strokeStyle = "#C5C0FF";
          ctx.lineWidth = 3;

          // Upper diagonal arm: from top-right down to center neck
          ctx.beginPath();
          ctx.moveTo(kRight, kTop);
          ctx.lineTo(
            kRight + (kMidX - kRight) * diagProg,
            kTop + (kMidY - kTop) * diagProg
          );
          ctx.stroke();

          // Lower diagonal arm: from center neck down to bottom-right
          ctx.beginPath();
          ctx.moveTo(kMidX, kMidY);
          ctx.lineTo(
            kMidX + (kRight - kMidX) * diagProg,
            kMidY + (kBottom - kMidY) * diagProg
          );
          ctx.stroke();

          // Hourglass inner glass facets (X-cross contours)
          ctx.strokeStyle = "rgba(168, 85, 247, 0.4)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(kLeft + 8, kTop + 6);
          ctx.lineTo(kLeft + 8 + (kMidX - (kLeft + 8)) * diagProg, kMidY);
          ctx.lineTo(kLeft + 8, kBottom - 6);
          ctx.stroke();
        }

        ctx.restore();
      }

      // -------------------------------------------------------------
      // D. Flowing Neon Sand Simulation (Falling from top to bottom)
      // -------------------------------------------------------------
      if (sandActive || sandRatio > 0) {
        ctx.save();

        const glassTopY = cy - 70;
        const glassWaistY = cy;
        const glassBottomY = cy + 70;

        // 1. Top chamber sand mound (draining)
        const topFillHeight = Math.max(38 * (1 - sandRatio * 0.85), 4);
        ctx.fillStyle = "rgba(168, 85, 247, 0.75)";
        ctx.shadowColor = "#A855F7";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(cx - 40, glassTopY + (38 - topFillHeight));
        ctx.quadraticCurveTo(cx, glassTopY + 22, cx + 40, glassTopY + (38 - topFillHeight));
        ctx.lineTo(cx + 6, glassWaistY - 4);
        ctx.lineTo(cx - 6, glassWaistY - 4);
        ctx.closePath();
        ctx.fill();

        // 2. Continuous flowing sand beam through the waist
        if (sandActive && sandRatio < 0.96) {
          ctx.strokeStyle = "#E0E7FF";
          ctx.lineWidth = 2.5;
          ctx.shadowColor = "#C5C0FF";
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.moveTo(cx, glassWaistY - 8);
          ctx.lineTo(cx, glassBottomY - 10);
          ctx.stroke();

          // Emit sand splash particles
          for (let k = 0; k < 3; k++) {
            particles.push({
              x: cx + (Math.random() - 0.5) * 6,
              y: glassWaistY + Math.random() * 8,
              vx: (Math.random() - 0.5) * 1.8,
              vy: 3.5 + Math.random() * 3,
              alpha: 1,
              size: 1.2 + Math.random() * 1.8,
              color: colors[Math.floor(Math.random() * colors.length)],
            });
          }
        }

        // 3. Bottom chamber sand mound (rising)
        const bottomFillHeight = Math.min(38 * sandRatio, 36);
        ctx.fillStyle = "rgba(192, 132, 252, 0.85)";
        ctx.shadowColor = "#C084FC";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(cx - 46, glassBottomY);
        ctx.lineTo(cx + 46, glassBottomY);
        ctx.quadraticCurveTo(
          cx,
          glassBottomY - bottomFillHeight - 6,
          cx - 46,
          glassBottomY
        );
        ctx.closePath();
        ctx.fill();

        // Update and draw streaming particles
        for (let p = particles.length - 1; p >= 0; p--) {
          const pt = particles[p];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.alpha -= 0.04;

          if (pt.alpha <= 0 || pt.y > glassBottomY - 2) {
            particles.splice(p, 1);
            continue;
          }

          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 6;
          ctx.globalAlpha = pt.alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.restore();
      }

      // -------------------------------------------------------------
      // E. Completion Pulse Burst & Fully Resolved Mark
      // -------------------------------------------------------------
      if (pulseProg > 0) {
        ctx.save();
        const burstRadius = 80 + pulseProg * 110;
        const burstAlpha = Math.max(0, (1 - pulseProg) * 0.55);

        ctx.strokeStyle = `rgba(0, 255, 157, ${burstAlpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, burstRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(168, 85, 247, ${burstAlpha * 0.8})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, burstRadius * 0.85, 0, Math.PI * 2);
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
          {/* Main Kinetic Canvas: forming dial, drawing lines, flowing sand */}
          <div className="relative flex items-center justify-center">
            <canvas ref={canvasRef} className="block" />
          </div>

          {/* Typography fading in as the mark completes */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.8, duration: 0.8, ease: "easeOut" }}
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
              className="h-full bg-gradient-to-r from-[#00FF9D] via-[#5A45FF] to-[#C5C0FF] shadow-[0_0_12px_rgba(0,255,157,0.8)]"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
