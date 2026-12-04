import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface WelcomeLandingModalProps {
  open: boolean;
  onEnterStudio: () => void;
  onStartGuidedTour: () => void;
  onOpenCustomEditor: () => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const HIDE_WELCOME_KEY = 'risc_studio_skip_welcome_v1';

export const WelcomeLandingModal: React.FC<WelcomeLandingModalProps> = ({
  open,
  onEnterStudio,
  onStartGuidedTour,
  onOpenCustomEditor,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_WELCOME_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Auto-skip on initial mount if user previously opted out
  useEffect(() => {
    if (open && dontShowAgain) {
      onEnterStudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcut: Press ESC or SPACE to instantly dismiss and enter the studio
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTypingField) return;

      if (e.key === 'Escape' || e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        onEnterStudio();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onEnterStudio]);

  const handleToggleDontShow = (checked: boolean) => {
    setDontShowAgain(checked);
    try {
      if (checked) {
        localStorage.setItem(HIDE_WELCOME_KEY, 'true');
      } else {
        localStorage.removeItem(HIDE_WELCOME_KEY);
      }
    } catch {
      // Ignore storage quota / private-mode errors
    }
  };

  const corePillars = [
    {
      badge: '⚙️ 4-STAGE & 5-STAGE',
      title: '4-Stage & 5-Stage Instruction Execution',
      desc: 'Compare IF → ID → EX → MEM/WB (4-stage) vs. IF → ID → EX → MEM → WB (5-stage) live on any number of RISC instructions.',
      accent: 'bg-[#E0F2FE]',
    },
    {
      badge: '🧑‍🏫 LIVE TUTOR',
      title: 'Prof. Silicon Cycle-by-Cycle Tutor',
      desc: 'Narrates every single clock tick in plain intuition—explaining What happened, Why it happened, and How the next box flows.',
      accent: 'bg-[#FEF9C3]',
    },
    {
      badge: '🎯 FOCUS MODE',
      title: 'Student Focus Mode & Hazard Spotlight',
      desc: 'Dims secondary panels so beginners lock onto the active instruction, RAW data stalls, EX→EX forwarding, and branch flushes.',
      accent: 'bg-[#F3E8FF]',
    },
    {
      badge: '🧠 INTERACTIVE STUDIO',
      title: 'Open RISC Editor & Quiz Predictor',
      desc: 'Paste or write your own assembly instructions at Cycle C01, watch live R0–R20 registers update, or test yourself with Quiz Mode.',
      accent: 'bg-[#DCFCE7]',
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-landing-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onEnterStudio}
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto cursor-pointer"
        >
          <motion.div
            key="welcome-landing-card"
            initial={{ opacity: 0, scale: 0.93, y: 22 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.42, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            style={{ willChange: 'transform, opacity' }}
            className="w-full max-w-2xl rounded-3xl border-[3px] border-[#18181B] bg-[#FFFBEB] shadow-[10px_10px_0px_#18181B] overflow-hidden my-auto cursor-default"
          >
            {/* Top Gradient Accent Bar */}
            <div className="h-3 w-full bg-gradient-to-r from-[#38BDF8] via-[#FFD60A] to-[#34D399] border-b-[3px] border-[#18181B]" />

            <div className="p-4 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto">
              {/* Top Pill Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="nb-pill bg-[#18181B] text-[#FFD60A] px-3.5 py-1 text-xs font-extrabold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                    RISC PIPELINE STUDIO
                  </span>
                  <span className="nb-badge bg-[#E0F2FE] text-[#1D4ED8] px-2.5 py-0.5 text-[11px] font-extrabold">
                    INTERACTIVE CPU SIMULATOR
                  </span>
                </div>

                <button
                  onClick={onEnterStudio}
                  className="nb-pill bg-white hover:bg-[#EFECE6] px-3 py-1 text-xs font-extrabold flex items-center gap-1.5"
                  title="Press ESC or SPACE to skip"
                >
                  <span>Skip to Studio →</span>
                  <kbd className="hidden sm:inline-block px-1.5 py-0.2 rounded border border-[#18181B] bg-[#FEF9C3] text-[10px] mono">
                    ESC / SPACE
                  </kbd>
                </button>
              </div>

              {/* Hero Title & Core Purpose */}
              <div className="flex items-start gap-3.5">
                <div className="hidden sm:flex shrink-0 flex-col items-center">
                  <div className="w-14 h-14 rounded-2xl border-[3px] border-[#18181B] bg-gradient-to-br from-[#A78BFA] to-[#8B5CF6] flex items-center justify-center text-3xl shadow-[3px_3px_0px_#18181B]">
                    🧑‍🏫
                  </div>
                  <span className="nb-badge bg-[#FFD60A] px-2 py-0.5 text-[9px] font-extrabold -mt-1.5">
                    PROF. SILICON
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#18181B] leading-tight">
                    Master 4-Stage & 5-Stage RISC Pipelining — One Clock Cycle at a Time.
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed font-medium">
                    <strong>What & Why:</strong> Static textbook tables make hazards, stalls, forwarding, and
                    branch flushes hard to visualize. This interactive studio lets you step forward and backward
                    through real RISC assembly execution with live hardware explanations.
                  </p>
                </div>
              </div>

              {/* 4 Core Feature Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {corePillars.map((item) => (
                  <div
                    key={item.title}
                    className={`rounded-2xl border-2 border-[#18181B] ${item.accent} p-3 shadow-[3px_3px_0px_#18181B] space-y-1`}
                  >
                    <span className="inline-block px-2 py-0.5 rounded-full bg-[#18181B] text-[#FFD60A] text-[10px] font-extrabold">
                      {item.badge}
                    </span>
                    <h2 className="text-xs sm:text-[13px] font-extrabold text-[#18181B]">
                      {item.title}
                    </h2>
                    <p className="text-[11px] text-slate-800 leading-snug">{item.desc}</p>
                  </div>
                ))}
              </div>

              {/* Opt-Out Preference & Keyboard Hint */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-bold text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dontShowAgain}
                    onChange={(e) => handleToggleDontShow(e.target.checked)}
                    className="w-4 h-4 accent-[#18181B] rounded cursor-pointer"
                  />
                  <span>Skip this intro automatically next time (reopen anytime via top-left logo)</span>
                </label>

                <span className="hidden md:inline text-slate-500">
                  Press <strong>Space</strong> or <strong>Esc</strong> to dismiss
                </span>
              </div>

              {/* Bottom Action Bar */}
              <div className="pt-2 border-t-2 border-[#18181B]/15 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  onClick={onStartGuidedTour}
                  className="nb-pill bg-white hover:bg-[#FEF9C3] px-4 py-2 text-xs font-extrabold text-center"
                >
                  ? Take 60s Guided Tour First
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    onClick={onOpenCustomEditor}
                    className="nb-pill bg-[#38BDF8] hover:bg-[#7DD3FC] px-4 py-2 text-xs font-extrabold text-center"
                  >
                    ✎ Type Custom Instructions
                  </button>
                  <button
                    onClick={onEnterStudio}
                    className="nb-pill bg-[#FFD60A] hover:bg-[#34D399] px-5 py-2 text-xs sm:text-sm font-extrabold text-center"
                  >
                    Enter Pipeline Studio →
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};