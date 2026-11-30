"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export function SplashScreen() {
  const [isVisible, setIsVisible] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Show splash for 3.5 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
    }, 3500);

    return () => clearTimeout(timer);
  }, []);

  if (!mounted) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="kairo-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#09090B] select-none cursor-default"
          onClick={() => setIsVisible(false)}
        >
          {/* Ambient Background Glow (Purple & Emerald aura) */}
          <motion.div
            animate={{
              scale: [1, 1.15, 1],
              opacity: [0.35, 0.65, 0.35],
            }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="absolute w-[340px] h-[340px] rounded-full blur-[90px] pointer-events-none"
            style={{
              background:
                "radial-gradient(circle, rgba(90,69,255,0.45) 0%, rgba(16,185,129,0.2) 60%, transparent 100%)",
            }}
          />

          <div className="relative z-10 flex flex-col items-center">
            {/* Logo with entrance scale, breathing effect, and glow */}
            <motion.div
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{
                scale: [0.75, 1.02, 1],
                opacity: 1,
              }}
              transition={{
                duration: 1.1,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center"
            >
              <motion.img
                src="/kairo_logo.png"
                alt="KAIRO Logo"
                className="w-full h-full object-contain drop-shadow-[0_0_35px_rgba(90,69,255,0.4)]"
                animate={{
                  scale: [1, 1.03, 1],
                }}
                transition={{
                  duration: 2.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
            </motion.div>

            {/* Typography */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.7, ease: "easeOut" }}
              className="mt-6 text-center"
            >
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[0.45em] text-white pl-[0.45em]">
                K A I R O
              </h1>
              <p className="mt-2 text-[11px] sm:text-xs font-medium tracking-[0.25em] text-[#918EA2] uppercase">
                Master Your Timeflow
              </p>
            </motion.div>

            {/* Smooth Glowing Progress Indicator */}
            <div className="mt-9 w-36 h-[2.5px] rounded-full bg-[#1C1C20] overflow-hidden">
              <motion.div
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{
                  duration: 3.2,
                  ease: "easeInOut",
                }}
                className="h-full bg-gradient-to-r from-[#10B981] via-[#5A45FF] to-[#C5C0FF] shadow-[0_0_12px_rgba(90,69,255,0.8)]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
