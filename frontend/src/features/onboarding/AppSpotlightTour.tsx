import React, { useLayoutEffect, useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePipelineStore } from '../../store/usePipelineStore';

interface TourStepDef {
  targetId: string;
  sectionTag: string;
  title: string;
  what: string;
  why: string;
  how: string;
  focusOnEnter?: boolean;
  tutorOnEnter?: boolean;
  resetTabOnEnter?: boolean;
}

const TOUR_STEPS: TourStepDef[] = [
  {
    targetId: 'tour-arch-switch',
    sectionTag: 'ARCHITECTURE SWITCH',
    title: '4-Stage vs. 5-Stage RISC Architecture Switch',
    what: 'Switches the live CPU simulator between a 4-stage pipeline (IF → ID → EX → MEM/WB) and a classic 5-stage pipeline (IF → ID → EX → MEM → WB).',
    why: 'Comparing 4-stage vs. 5-stage architectures shows how separating Memory (MEM) and Writeback (WB) alters forwarding paths and total cycle count.',
    how: 'Tap this purple pill anytime to rebuild the execution chart and CPI metrics for either pipeline depth.',
    resetTabOnEnter: true,
  },
  {
    targetId: 'tour-focus-toggle',
    sectionTag: 'FOCUS & FULL VIEW',
    title: 'Student Focus Mode vs. Full Studio View',
    what: '"Focus: ON" softly blurs secondary panels so beginners lock onto the Tutor, Diagram, and Code Editor; "Full View" unblurs the entire dashboard at once.',
    why: 'Prevents beginner overwhelm while still letting you tap or hover over any muted panel to read it sharply on demand.',
    how: 'Tap "Focus: ON" to switch to "Full View", or tap any muted card to inspect it clearly.',
    focusOnEnter: true,
  },
  {
    targetId: 'tour-quiz-toggle',
    sectionTag: 'INTERACTIVE QUIZ',
    title: 'Predict-the-Next-Box Quiz Mode',
    what: 'Turns the simulator into an active exam trainer that asks you to predict whether the next clock cycle will Flow, Stall, Forward, or Flush.',
    why: 'Testing your prediction before revealing the next box builds real mastery instead of passive watching.',
    how: 'Tap "Quiz: OFF" to turn it ON, then pick your prediction button before each clock step.',
  },
  {
    targetId: 'tour-tutor-toggle',
    sectionTag: 'LIVE CYCLE TUTOR',
    title: 'Prof. Silicon Live Tutor Toggle',
    what: 'Shows or hides the live cycle-by-cycle instructor card that explains what entered the queue, why stalls happened, and what happens next.',
    why: 'Acts like a personal teaching assistant narrating every single clock tick for any assembly program you write.',
    how: 'Keep "Tutor: ON" while learning, or toggle it OFF once you want pure workspace space.',
    tutorOnEnter: true,
  },
  {
    targetId: 'tour-playback-controls',
    sectionTag: 'TIME-TRAVEL CONTROLS',
    title: 'Clock Cycle & Time-Travel Playback Bar',
    what: 'Displays the live Cycle counter, elapsed nanoseconds (ns), and CPI, paired with BACK, NEXT STEP, AUTO play, and RESET controls.',
    why: 'Lets you step forward one clock tick at a time, rewind backward to inspect hazards, or auto-play the entire lifecycle.',
    how: 'Tap "NEXT STEP ▷" to plot one new column at a time, or "↺ RESET" to clear the boxes back to C01.',
  },
  {
    targetId: 'tour-nav-tabs',
    sectionTag: 'NAVIGATION BAR',
    title: 'Section Navigation Bar (Studio, Matrix, Hazards, Branch, CPI)',
    what: 'Switches the workspace between the live Code Studio, Full Matrix view, RAW Hazards report, Branch Flush report, and CPI Calculator.',
    why: 'Gives you instant deep-dive reports on data dependencies, branch penalties, and performance math without losing your simulation state.',
    how: 'Tap "</> STUDIO" for live coding, "⊞ FULL MATRIX" for the full table, or "⚡ HAZARDS & FWD" for dependency analysis.',
    focusOnEnter: false,
  },
  {
    targetId: 'tour-mode-toggles',
    sectionTag: 'HARDWARE RULES',
    title: 'Plot Mode, Forwarding Bypass & Branch Outcome',
    what: 'Controls whether future cycle boxes stay empty until stepped ("Empty-Box Step" vs "Full Plot"), toggles EX→EX forwarding wires, and sets Branch Taken/Not Taken.',
    why: 'Turning Forwarding OFF or toggling Branch Taken immediately demonstrates how hardware design choices impact stalls and flushes.',
    how: 'Tap "Forwarding: ON/OFF" or "Branch: TAKEN/NOT TAKEN" to see the pipeline react live.',
  },
  {
    targetId: 'tour-tutor-card',
    sectionTag: 'LIVE LIFECYCLE GUIDE',
    title: 'Live Cycle-by-Cycle Tutor Explainer',
    what: 'Updates automatically on every cycle to explain What Happened in the active box, Why It Happened in hardware, and How the Next Step flows.',
    why: 'Translates raw pipeline signals into clear human intuition for every instruction in your program.',
    how: 'Use the "← BACK" and "NEXT STEP →" buttons inside this card or in the playback bar to walk through the lifecycle.',
    focusOnEnter: true,
    tutorOnEnter: true,
  },
  {
    targetId: 'tour-execution-diagram',
    sectionTag: 'CYCLE EXECUTION DIAGRAM',
    title: 'Empty-Box Progressive Execution Diagram',
    what: 'Plots each instruction’s lifecycle across clock cycles (IF, ID, EX, MEM/WB, STALL, FLUSH) one column at a time as you step forward.',
    why: 'Starting with empty future boxes lets you trace how instructions overlap without spoiling the completed chart upfront.',
    how: 'Tap any column header (C01, C02...) to jump directly to that clock cycle, or swipe horizontally on mobile/tablet.',
  },
  {
    targetId: 'tour-stage-boxes',
    sectionTag: 'HARDWARE PIPELINE STAGES',
    title: 'Live Hardware Stage Occupancy Cards',
    what: 'Shows which exact instruction is sitting inside IF (Fetch), ID (Decode), EX (Execute), and MEM/WB right now at the current clock edge.',
    why: 'Mirrors the physical pipeline registers inside a real RISC processor at a single frozen instant in time.',
    how: 'Watch instructions slide across these stage cards as you advance each cycle.',
  },
  {
    targetId: 'tour-code-editor',
    sectionTag: 'RISC EDITOR & REGISTERS',
    title: 'Transactional RISC Assembly Editor & Live Register File',
    what: 'Highlights the exact assembly lines currently executing in the pipeline and lets you edit or paste any number of custom RISC instructions at Cycle C01.',
    why: 'Works dynamically on any custom program you write—updating the diagram, live R0–R20 register values, dependencies, and Tutor explanations automatically.',
    how: 'Tap "✎ Edit / Paste Code" at C01 to write your own instructions, then tap "✓ Lock & Run Pipeline".',
  },
];

const GLIDE_EASE = [0.22, 1, 0.36, 1] as const;
const GLIDE_TRANSITION = {
  duration: 0.4,
  ease: GLIDE_EASE,
};

export const AppSpotlightTour: React.FC = () => {
  const appTourOpen = usePipelineStore((s) => s.appTourOpen);
  const appTourStep = usePipelineStore((s) => s.appTourStep);
  const setAppTourStep = usePipelineStore((s) => s.setAppTourStep);
  const closeAppTour = usePipelineStore((s) => s.closeAppTour);
  const setFocusMode = usePipelineStore((s) => s.setFocusMode);
  const setTutorActive = usePipelineStore((s) => s.setTutorActive);
  const setActiveTab = usePipelineStore((s) => s.setActiveTab);

  const prevStepRef = useRef<number>(appTourStep);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const direction = appTourStep >= prevStepRef.current ? 1 : -1;

  useEffect(() => {
    prevStepRef.current = appTourStep;
  }, [appTourStep]);

  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const [rect, setRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const [cardHeight, setCardHeight] = useState<number>(318);
  const currentDef = TOUR_STEPS[appTourStep] ?? TOUR_STEPS[0];
  const isMobile = viewport.w < 640;

  const syncMeasurements = useCallback(() => {
    if (!appTourOpen) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const step = TOUR_STEPS[appTourStep] ?? TOUR_STEPS[0];
    const el = document.querySelector(`[data-tour-id="${step.targetId}"]`) as HTMLElement | null;
    if (!el) return;

    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const safeBottom = window.innerWidth < 640 ? vh * 0.44 : vh - 12;

    if (r.top < 8 || r.bottom > safeBottom) {
      el.scrollIntoView({ behavior: 'smooth', block: window.innerWidth < 640 ? 'start' : 'nearest' });
    }

    setRect((prev) => {
      if (
        prev &&
        Math.abs(prev.top - r.top) < 0.5 &&
        Math.abs(prev.left - r.left) < 0.5 &&
        Math.abs(prev.width - r.width) < 0.5 &&
        Math.abs(prev.height - r.height) < 0.5
      ) {
        return prev;
      }
      return { top: r.top, left: r.left, width: r.width, height: r.height };
    });

    if (cardRef.current) {
      const ch = cardRef.current.offsetHeight;
      if (ch > 0) setCardHeight(ch);
    }
  }, [appTourOpen, appTourStep]);

  useLayoutEffect(() => {
    if (!appTourOpen) return;
    const step = TOUR_STEPS[appTourStep] ?? TOUR_STEPS[0];
    if (step.resetTabOnEnter) setActiveTab('visualizer');
    if (typeof step.focusOnEnter === 'boolean') setFocusMode(step.focusOnEnter);
    if (typeof step.tutorOnEnter === 'boolean') setTutorActive(step.tutorOnEnter);
    syncMeasurements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appTourOpen, appTourStep]);

  useEffect(() => {
    if (!appTourOpen) return;
    const step = TOUR_STEPS[appTourStep] ?? TOUR_STEPS[0];
    const el = document.querySelector(`[data-tour-id="${step.targetId}"]`) as HTMLElement | null;

    const observer = new ResizeObserver(() => syncMeasurements());
    if (el) observer.observe(el);
    if (cardRef.current) observer.observe(cardRef.current);

    window.addEventListener('resize', syncMeasurements);
    window.addEventListener('scroll', syncMeasurements, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncMeasurements);
      window.removeEventListener('scroll', syncMeasurements);
    };
  }, [appTourOpen, appTourStep, syncMeasurements]);

  useEffect(() => {
    if (!appTourOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAppTour();
      else if (e.key === 'ArrowRight') {
        if (appTourStep < TOUR_STEPS.length - 1) setAppTourStep(appTourStep + 1);
        else closeAppTour();
      } else if (e.key === 'ArrowLeft' && appTourStep > 0) {
        setAppTourStep(appTourStep - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appTourOpen, appTourStep, setAppTourStep, closeAppTour]);

  const isFirst = appTourStep === 0;
  const isLast = appTourStep === TOUR_STEPS.length - 1;
  const progressPct = Math.round(((appTourStep + 1) / TOUR_STEPS.length) * 100);

  const cardWidth = isMobile ? viewport.w - 16 : Math.min(545, viewport.w - 28);
  let targetX = isMobile ? 8 : Math.max(14, viewport.w / 2 - cardWidth / 2);
  let targetY = isMobile
    ? Math.max(12, viewport.h - cardHeight - 10)
    : Math.max(84, viewport.h / 2 - cardHeight / 2);
  let pointerLabel = 'HIGHLIGHTED ON SCREEN';

  if (!isMobile && rect) {
    const pad = 8;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;

    if (spaceBelow >= cardHeight + 24) {
      targetY = rect.top + rect.height + pad + 12;
      targetX = Math.min(viewport.w - cardWidth - 14, Math.max(14, centerX - cardWidth / 2));
      pointerLabel = '↑ HIGHLIGHTED ABOVE';
    } else if (spaceAbove >= cardHeight + 24) {
      targetY = Math.max(14, rect.top - cardHeight - pad - 12);
      targetX = Math.min(viewport.w - cardWidth - 14, Math.max(14, centerX - cardWidth / 2));
      pointerLabel = '↓ HIGHLIGHTED BELOW';
    } else if (rect.left > cardWidth + 28) {
      targetY = Math.min(viewport.h - cardHeight - 14, Math.max(14, centerY - cardHeight / 2));
      targetX = Math.max(14, rect.left - cardWidth - pad - 14);
      pointerLabel = '→ HIGHLIGHTED RIGHT';
    } else {
      targetY = Math.min(viewport.h - cardHeight - 14, Math.max(14, centerY - cardHeight / 2));
      targetX = Math.min(viewport.w - cardWidth - 14, rect.left + rect.width + pad + 14);
      pointerLabel = '← HIGHLIGHTED LEFT';
    }
  } else if (isMobile) {
    pointerLabel = '↑ HIGHLIGHTED ABOVE';
  }

  const holeX = rect ? Math.max(2, rect.left - 6) : 0;
  const holeY = rect ? Math.max(2, rect.top - 6) : 0;
  const holeW = rect ? Math.min(viewport.w - 4, rect.width + 12) : 0;
  const holeH = rect ? rect.height + 12 : 0;

  return (
    <AnimatePresence>
      {appTourOpen && (
        <motion.div
          key="spotlight-tour-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 pointer-events-none"
        >
          {/* Backdrop */}
          <div onClick={closeAppTour} className="fixed inset-0 pointer-events-auto cursor-pointer" />

          {/* GPU-Accelerated Golden Spotlight Ring */}
          {rect && (
            <motion.div
              initial={false}
              animate={{
                x: holeX,
                y: holeY,
                width: holeW,
                height: holeH,
              }}
              transition={GLIDE_TRANSITION}
              style={{
                top: 0,
                left: 0,
                willChange: 'transform, width, height',
                boxShadow:
                  '0 0 0 9999px rgba(15, 23, 42, 0.56), 0 0 0 3px #18181B, 0 0 24px rgba(255, 214, 10, 0.95)',
              }}
              className="fixed rounded-2xl border-[3px] border-[#FFD60A] pointer-events-none z-50"
            />
          )}

          {/* Responsive Guided Tour Card (Glides on Tablet/Desktop, Docks as Bottom Sheet on Mobile) */}
          <motion.div
            ref={cardRef}
            initial={{ opacity: 0, scale: 0.96, x: targetX, y: targetY }}
            animate={{
              opacity: 1,
              scale: 1,
              x: targetX,
              y: targetY,
            }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={GLIDE_TRANSITION}
            style={{
              top: 0,
              left: 0,
              width: cardWidth,
              willChange: 'transform',
            }}
            className="fixed z-50 pointer-events-auto rounded-3xl border-[3px] border-[#18181B] bg-[#FFFBEB] shadow-[6px_6px_0px_#18181B] md:shadow-[8px_8px_0px_#18181B] max-h-[58dvh] sm:max-h-[85dvh] flex flex-col overflow-hidden"
          >
            {/* Top Gradient Progress Ribbon */}
            <div className="h-2 sm:h-2.5 w-full shrink-0 bg-[#18181B]/10 overflow-hidden border-b-2 border-[#18181B]">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.35, ease: GLIDE_EASE }}
                className="h-full bg-gradient-to-r from-[#38BDF8] via-[#FFD60A] to-[#34D399]"
              />
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto flex-1">
              {/* Header Badges */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="nb-badge bg-[#18181B] text-[#FFD60A] px-2.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold">
                    STEP {appTourStep + 1} / {TOUR_STEPS.length}
                  </span>
                  <span className="nb-badge bg-[#E0F2FE] text-[#1D4ED8] px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold">
                    {pointerLabel}
                  </span>
                  <span className="hidden sm:inline-block nb-badge bg-[#F3E8FF] text-[#6D28D9] px-2.5 py-0.5 text-[10px] font-extrabold">
                    {currentDef.sectionTag}
                  </span>
                </div>

                <button
                  onClick={closeAppTour}
                  className="nb-pill bg-white hover:bg-[#FF5A5F] hover:text-white px-2.5 sm:px-3 py-0.5 text-[10px] sm:text-[11px] font-extrabold transition-colors"
                >
                  ✕ SKIP
                </button>
              </div>

              {/* Smooth Simultaneous Cross-Slide Content */}
              <div className="overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={appTourStep}
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ duration: 0.24, ease: GLIDE_EASE }}
                    className="flex items-start gap-2.5 sm:gap-3"
                  >
                    <div className="shrink-0 flex flex-col items-center">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-[2.5px] sm:border-[3px] border-[#18181B] bg-gradient-to-br from-[#A78BFA] to-[#8B5CF6] flex items-center justify-center text-xl sm:text-2xl shadow-[2px_2px_0px_#18181B]">
                        🧑‍🏫
                      </div>
                      <span className="nb-badge bg-[#FFD60A] px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[9px] font-extrabold -mt-1.5">
                        PROF.
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs sm:text-[15px] font-extrabold tracking-tight uppercase mb-1.5 sm:mb-2 text-[#18181B]">
                        {currentDef.title}
                      </h3>

                      <div className="rounded-2xl border-2 border-[#18181B] bg-white p-2.5 sm:p-3 space-y-1.5 text-[11px] sm:text-xs leading-relaxed shadow-[2px_2px_0px_#18181B]">
                        <p>
                          <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#38BDF8] font-extrabold text-[9px] sm:text-[10px] mr-1.5">
                            WHAT IS THIS?
                          </span>
                          {currentDef.what}
                        </p>
                        <p>
                          <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#FFD60A] font-extrabold text-[9px] sm:text-[10px] mr-1.5">
                            WHY IT MATTERS:
                          </span>
                          {currentDef.why}
                        </p>
                        <p>
                          <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#34D399] font-extrabold text-[9px] sm:text-[10px] mr-1.5">
                            HOW TO USE IT:
                          </span>
                          {currentDef.how}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Sticky Footer Controls */}
            <div className="shrink-0 bg-[#FFFBEB] px-3 sm:px-4 py-2.5 border-t-2 border-[#18181B]/15 flex items-center justify-between gap-2">
              <button
                disabled={isFirst}
                onClick={() => setAppTourStep(appTourStep - 1)}
                className="nb-pill bg-white hover:bg-[#EFECE6] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-extrabold disabled:opacity-40 transition-colors"
              >
                ← BACK
              </button>

              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1 bg-[#18181B]/5 px-1.5 sm:px-2 py-1 rounded-full border border-[#18181B]/20">
                  {TOUR_STEPS.map((st, idx) => {
                    const isCurrent = idx === appTourStep;
                    const isDone = idx < appTourStep;
                    return (
                      <button
                        key={st.targetId}
                        onClick={() => setAppTourStep(idx)}
                        title={`Step ${idx + 1}: ${st.sectionTag}`}
                        className={`h-2 sm:h-2.5 rounded-full border border-[#18181B] cursor-pointer transition-all duration-300 ${
                          isCurrent
                            ? 'w-5 sm:w-7 bg-[#FFD60A] shadow-[1px_1px_0px_#18181B]'
                            : isDone
                            ? 'w-2 sm:w-2.5 bg-[#38BDF8] hover:bg-[#FFD60A]'
                            : 'w-2 sm:w-2.5 bg-white hover:bg-[#FEF08A]'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="hidden sm:inline text-[10px] font-extrabold tracking-wide text-slate-600">
                  {progressPct}% COMPLETE · ← / → KEYS
                </span>
              </div>

              <button
                onClick={() => {
                  if (isLast) closeAppTour();
                  else setAppTourStep(appTourStep + 1);
                }}
                className="nb-pill bg-[#FFD60A] hover:bg-[#34D399] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-extrabold transition-colors"
              >
                {isLast ? 'FINISH ✓' : 'NEXT →'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};