"use client";

import React, { useState, useRef, useEffect } from "react";
import { Copy, Check } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  className?: string;
  iconClassName?: string;
}

export function CopyButton({
  text,
  label = "Copy",
  className = "",
  iconClassName = "w-3.5 h-3.5",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement("textarea");
        el.value = text;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Copied!" : label}
      aria-label={copied ? "Copied" : label}
      className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
        copied
          ? "text-[#68DBA9] bg-[#68DBA9]/10"
          : "text-[#918EA2] hover:text-white hover:bg-[#252529]"
      } ${className}`}
    >
      {copied ? (
        <Check className={iconClassName} />
      ) : (
        <Copy className={iconClassName} />
      )}
    </button>
  );
}
