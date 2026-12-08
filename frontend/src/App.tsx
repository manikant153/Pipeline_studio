import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePipelineStore, StudioTab, QuizPrediction } from './store/usePipelineStore';
import { GuidedTourOverlay } from './features/onboarding/GuidedTourOverlay';
import { AppSpotlightTour } from './features/onboarding/AppSpotlightTour';
import { WelcomeLandingModal } from './features/onboarding/WelcomeLandingModal';

type ZoomedPanel = 'matrix' | 'editor' | null;

export function App() {
  const {
    sourceCode,
    config,
    simulation,
    presets,
    engineSource,
    currentCycle,
    maxReachedCycle,
    revealAll,
    tutorActive,
    focusMode,
    quizMode,
    quizScore,
    lastQuizFeedback,
    isPlaying,
    activeTab,
    initStudio,
    setSourceCode,
    updateConfig,
    loadPreset,
    goToCycle,
    stepForward,
    stepBack,
    resetSim,
    submitQuizGuess,
    setRevealAll,
    setTutorActive,
    setFocusMode,
    setQuizMode,
    setIsPlaying,
    setActiveTab,
    startAppTour,
  } = usePipelineStore();

  const [isEditingCode, setIsEditingCode] = useState(false);
  const [draftCode, setDraftCode] = useState(sourceCode);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(true);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const [playSpeed, setPlaySpeed] = useState<0.5 | 1 | 2>(1);

  const [midRunBlockModal, setMidRunBlockModal] = useState(false);
  const [lockNoticeToast, setLockNoticeToast] = useState<string | null>(null);
  const [zoomedPanel, setZoomedPanel] = useState<ZoomedPanel>(null);

  useEffect(() => {
    void initStudio();
  }, [initStudio]);

  useEffect(() => {
    setDraftCode(sourceCode);
  }, [sourceCode]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = playSpeed === 0.5 ? 2400 : playSpeed === 2 ? 650 : 1350;
    const id = setInterval(() => {
      stepForward();
    }, intervalMs);
    return () => clearInterval(id);
  }, [isPlaying, playSpeed, stepForward]);

  useEffect(() => {
    document.title = `C${String(currentCycle).padStart(2, '0')}/C${String(
      simulation.totalCycles
    ).padStart(2, '0')} · RISC Pipeline Studio`;
  }, [currentCycle, simulation.totalCycles]);

  useEffect(() => {
    if (!lockNoticeToast) return;
    const t = setTimeout(() => setLockNoticeToast(null), 4500);
    return () => clearTimeout(t);
  }, [lockNoticeToast]);

  useEffect(() => {
    if (!zoomedPanel) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomedPanel(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomedPanel]);

  const isPipelineMidRun = isPlaying || currentCycle > 1;

  const handleRequestEdit = () => {
    if (isPipelineMidRun) {
      setIsPlaying(false);
      setMidRunBlockModal(true);
      return;
    }
    setDraftCode(sourceCode);
    setIsEditingCode(true);
  };

  const handleResetAndUnlock = () => {
    resetSim();
    setMidRunBlockModal(false);
    setDraftCode(sourceCode);
    setIsEditingCode(true);
    setLockNoticeToast('Pipeline reset to Cycle C01. Editor is now unlocked for changes.');
  };

  const handleCommitAndLock = async () => {
    await setSourceCode(draftCode);
    resetSim();
    setIsEditingCode(false);
    setLockNoticeToast(
      'Program compiled & locked at Cycle C01! Do not edit instructions while stepping through the pipeline.'
    );
  };

  const handleCopyLabReport = async () => {
    const report = [
      `=== RISC PIPELINE STUDIO LAB REPORT ===`,
      `Architecture: ${config.stageCount}-Stage RISC | Forwarding: ${
        config.forwardingEnabled ? 'ON' : 'OFF'
      } | Branch: ${config.branchTaken ? 'TAKEN' : 'NOT TAKEN'} (${config.branchResolveStage})`,
      `Instructions: ${simulation.instructions.length} | Total Cycles: ${simulation.totalCycles} | Effective CPI: ${simulation.effectiveCPI} | Time: ${simulation.totalTimeNs} ns`,
      `RAW Dependencies: ${simulation.dependencies.length} | Flushed Insts: ${simulation.flushedInstructions}`,
      `--- ASSEMBLY CODE ---`,
      sourceCode.trim(),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(report);
      setLockNoticeToast('Lab Report (CPI, Cycles, Hazards & Code) copied to clipboard!');
    } catch {
      setLockNoticeToast('Could not access clipboard — copy manually from Metrics tab.');
    }
  };

  const snap = simulation.cycles[currentCycle - 1];
  const visibleCycleLimit = revealAll ? simulation.totalCycles : maxReachedCycle;

  const activeStageByLine = new Map<number, { instId: string; stage: string }>();
  if (snap) {
    simulation.instructions.forEach((inst, rIdx) => {
      const cell = simulation.matrix[rIdx]?.[currentCycle - 1] ?? '';
      if (cell !== '') {
        activeStageByLine.set(inst.lineNumber, { instId: inst.id, stage: cell });
      }
    });
  }

  const activeForwardingList =
    snap?.forwardingEvents ?? (snap?.activeForwarding ? [snap.activeForwarding] : []);

  const activeDependencies = simulation.dependencies.filter((d) => {
    if (!snap) return false;
    const isFwdNow = activeForwardingList.some(
      (f) => f.fromInst === d.fromId && f.toInst === d.toId
    );
    const isStallNow =
      snap.hasStall && (snap.stageOccupants.ID === d.toId || snap.stageOccupants.MEM === d.fromId);
    const isProducerInFlight =
      snap.stageOccupants.ID === d.fromId ||
      snap.stageOccupants.EX === d.fromId ||
      snap.stageOccupants.MEM === d.fromId;
    const isConsumerInFlight =
      snap.stageOccupants.IF === d.toId ||
      snap.stageOccupants.ID === d.toId ||
      snap.stageOccupants.EX === d.toId;
    return isFwdNow || isStallNow || (isProducerInFlight && isConsumerInFlight);
  });

  const hasSpecialConditionNow = Boolean(
    snap?.hasStall || activeForwardingList.length > 0 || snap?.hasFlush || activeDependencies.length > 0
  );

  const getConditionSpotlightClass = () => {
    if (!focusMode) return '';
    if (snap?.hasFlush) return 'focus-hazard-flush';
    if (snap?.hasStall) return 'focus-hazard-stall';
    if (activeForwardingList.length > 0) return 'focus-hazard-fwd';
    if (activeDependencies.length > 0) return 'focus-spotlight';
    return 'focus-muted';
  };

  const getRegisterSpotlightClass = () => {
    if (!focusMode) return '';
    if (snap?.updatedReg || snap?.updatedMem) return 'focus-hazard-fwd';
    return 'focus-muted';
  };

  const getStageBadgeStyle = (stage: string) => {
    if (stage === 'IF') return 'bg-[#38BDF8] text-[#18181B]';
    if (stage === 'ID') return 'bg-[#FFD60A] text-[#18181B]';
    if (stage === 'EX') return 'bg-[#A78BFA] text-[#18181B]';
    if (stage === 'MEM') return 'bg-[#34D399] text-[#18181B]';
    if (stage === 'WB') return 'bg-[#2DD4BF] text-[#18181B]';
    if (stage === 'MEM/WB') return 'bg-[#34D399] text-[#18181B]';
    if (stage === 'STALL') return 'bg-[#FED7AA] text-[#18181B]';
    if (stage === 'FLUSH') return 'bg-[#FF5A5F] text-white';
    return 'bg-[#EFECE6] text-[#18181B]';
  };

  const appendInstructionSnippet = (snippet: string) => {
    const trimmed = draftCode.trimEnd();
    const nextCode = trimmed ? `${trimmed}\n${snippet}` : snippet;
    setDraftCode(nextCode);
  };

  const sourceLines = sourceCode.split(/\r?\n/);

  const renderMatrixTable = (forceFull = false, isZoomed = false) => {
    const revealUpTo = forceFull ? simulation.totalCycles : visibleCycleLimit;

    return (
      <div className="space-y-2">
        <div
          className={`w-full overflow-x-auto touch-pan-x pb-1 ${
            isZoomed ? 'max-h-[66vh] overflow-y-auto' : ''
          }`}
        >
          <table
            className={`w-full min-w-[640px] border-collapse mono ${
              isZoomed ? 'text-xs sm:text-sm' : 'text-[10px] md:text-[11px]'
            }`}
          >
            <thead>
              <tr>
                <th
                  className={`sticky left-0 top-0 z-20 border-2 border-[#18181B] bg-[#18181B] text-white text-left whitespace-nowrap ${
                    isZoomed ? 'px-3 py-2.5' : 'px-2 py-1.5'
                  }`}
                >
                  INST ({simulation.instructions.length})
                </th>
                {simulation.cycles.map((c) => {
                  const isCurrent = c.cycle === currentCycle;
                  const isRevealed = c.cycle <= revealUpTo;
                  return (
                    <th
                      key={c.cycle}
                      onClick={(e) => {
                        e.stopPropagation();
                        goToCycle(c.cycle);
                      }}
                      className={`sticky top-0 z-10 cursor-pointer border-2 border-[#18181B] text-center transition-colors ${
                        isZoomed ? 'min-w-[52px] px-2 py-2' : 'min-w-[40px] px-1 py-1'
                      } ${
                        isCurrent
                          ? 'bg-[#FFD60A] text-[#18181B] font-extrabold'
                          : isRevealed
                          ? 'bg-[#EFECE6] text-[#18181B] font-bold hover:bg-[#E2DDD2]'
                          : 'bg-[#F8FAFC] text-slate-400 hover:bg-[#EFECE6]'
                      }`}
                    >
                      C{String(c.cycle).padStart(2, '0')}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {simulation.instructions.map((inst, rIdx) => {
                const currentCell = simulation.matrix[rIdx]?.[currentCycle - 1] ?? '';
                const isRowActiveNow = currentCell !== '';

                return (
                  <tr key={inst.id} className={isRowActiveNow ? 'bg-[#FEF9C3]/60' : 'bg-white'}>
                    <td
                      className={`sticky left-0 z-10 border-2 border-[#18181B] font-bold whitespace-nowrap ${
                        isZoomed ? 'px-3 py-2' : 'px-2 py-1'
                      } ${
                        isRowActiveNow ? 'bg-[#FEF9C3] text-[#18181B]' : 'bg-[#FFFDF9] text-[#18181B]'
                      }`}
                    >
                      <span className="text-[#2563EB] mr-1">{inst.id}:</span>
                      <span>{inst.raw}</span>
                    </td>
                    {simulation.cycles.map((c, cIdx) => {
                      const cNum = c.cycle;
                      const isRevealed = cNum <= revealUpTo;
                      const rawCell = simulation.matrix[rIdx]?.[cIdx] ?? '';
                      const displayCell = isRevealed ? rawCell : '';
                      const isCurrentCol = cNum === currentCycle;

                      let cellClasses = 'bg-white text-transparent';
                      if (displayCell === 'IF') cellClasses = 'bg-[#38BDF8] text-[#18181B]';
                      else if (displayCell === 'ID') cellClasses = 'bg-[#FFD60A] text-[#18181B]';
                      else if (displayCell === 'EX') cellClasses = 'bg-[#A78BFA] text-[#18181B]';
                      else if (displayCell === 'MEM') cellClasses = 'bg-[#34D399] text-[#18181B]';
                      else if (displayCell === 'WB') cellClasses = 'bg-[#2DD4BF] text-[#18181B]';
                      else if (displayCell === 'MEM/WB') cellClasses = 'bg-[#34D399] text-[#18181B]';
                      else if (displayCell === 'STALL') cellClasses = 'bg-[#FED7AA] text-[#18181B]';
                      else if (displayCell === 'FLUSH') cellClasses = 'bg-[#FF5A5F] text-white';

                      return (
                        <td
                          key={cIdx}
                          onClick={(e) => {
                            e.stopPropagation();
                            goToCycle(cNum);
                          }}
                          className={`cursor-pointer border-2 border-[#18181B] text-center font-extrabold ${
                            isZoomed ? 'min-w-[52px] px-2 py-2' : 'min-w-[40px] px-1 py-1'
                          } ${cellClasses} ${
                            isCurrentCol && displayCell !== '' ? 'tutor-focus-cell cell-pop' : ''
                          } ${isCurrentCol && displayCell === '' ? 'bg-[#FEF9C3]/40' : ''}`}
                        >
                          {displayCell}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!forceFull && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-700">
            <span>
              {revealAll ? (
                <>
                  Showing all <strong>{simulation.totalCycles}</strong> cycles ({simulation.instructions.length}{' '}
                  instructions · {config.stageCount}-Stage).
                </>
              ) : (
                <>
                  Plotted <strong>C01 → C{String(visibleCycleLimit).padStart(2, '0')}</strong> (
                  {config.stageCount}-Stage; click any cycle or cell to jump).
                </>
              )}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setRevealAll(!revealAll);
              }}
              className="underline font-extrabold text-[#18181B] hover:text-[#2563EB] cursor-pointer"
            >
              {revealAll ? 'Switch to Empty-Box Step Mode' : 'Fill All Boxes (Full Plot)'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderCodeEditorBody = (isZoomed = false) => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${isZoomed ? 'text-sm' : 'text-xs'} font-extrabold text-[#FFD60A]`}>
            {isEditingCode
              ? '✎ DRAFT MODE'
              : isPipelineMidRun
              ? '🔒 LOCKED (IN FLIGHT)'
              : '🔒 READY (C01)'}
          </span>

          {isEditingCode ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                void handleCommitAndLock();
              }}
              className={`nb-badge bg-[#34D399] text-[#18181B] font-extrabold cursor-pointer ${
                isZoomed ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[10px]'
              }`}
            >
              ✓ Lock & Run Pipeline
            </button>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleRequestEdit();
              }}
              className={`nb-badge font-extrabold cursor-pointer ${
                isZoomed ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[10px]'
              } ${
                isPipelineMidRun
                  ? 'bg-[#FF5A5F] text-white'
                  : 'bg-[#FFFDF9] text-[#18181B]'
              }`}
            >
              {isPipelineMidRun ? '🔓 Unlock (Reset C01)' : '✎ Edit / Paste Code'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((p, idx) => (
            <button
              key={p.id}
              onClick={(e) => {
                e.stopPropagation();
                setIsEditingCode(false);
                void loadPreset(p);
              }}
              className={`nb-badge bg-[#FFD60A] text-[#18181B] font-extrabold cursor-pointer ${
                isZoomed ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
              }`}
            >
              Q{idx + 1}
            </button>
          ))}

          {!isZoomed && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setZoomedPanel('editor');
              }}
              title="Double-click editor or click here to maximize in center"
              className="nb-badge bg-[#38BDF8] text-[#18181B] px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
            >
              ⤢ Zoom
            </button>
          )}
        </div>
      </div>

      {isEditingCode && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
          <span className="text-[11px] text-slate-400 font-bold mr-1">Insert:</span>
          <button
            onClick={() => appendInstructionSnippet('ADD R3, R1, R2')}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs mono text-[#38BDF8] cursor-pointer"
          >
            + ADD
          </button>
          <button
            onClick={() => appendInstructionSnippet('LW R1, 0(R2)')}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs mono text-[#FFD60A] cursor-pointer"
          >
            + LW
          </button>
          <button
            onClick={() => appendInstructionSnippet('SUB R5, R3, R4')}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs mono text-[#A78BFA] cursor-pointer"
          >
            + SUB
          </button>
          <button
            onClick={() => appendInstructionSnippet('BEQ R1, R0, TARGET\nTARGET:\nADD R6, R7, R8')}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs mono text-[#34D399] cursor-pointer"
          >
            + BEQ
          </button>
          <button
            onClick={() => setDraftCode('')}
            className="px-2.5 py-1 rounded bg-red-950 hover:bg-red-900 border border-red-700 text-xs mono text-red-300 cursor-pointer ml-auto"
          >
            Clear
          </button>
        </div>
      )}

      {isEditingCode ? (
        <textarea
          value={draftCode}
          onChange={(e) => setDraftCode(e.target.value)}
          rows={isZoomed ? 16 : 8}
          spellCheck={false}
          placeholder="Type or paste any number of RISC instructions, then tap '✓ Lock & Run Pipeline'"
          className={`w-full bg-[#111827] text-[#34D399] mono p-3 rounded-xl border border-[#FFD60A] focus:outline-none ${
            isZoomed ? 'text-sm leading-relaxed' : 'text-xs'
          }`}
        />
      ) : (
        <div
          onClick={(e) => {
            if (!isZoomed) return;
            e.stopPropagation();
            handleRequestEdit();
          }}
          className={`overflow-y-auto rounded-xl border bg-[#111827] p-2 mono space-y-1 transition-colors ${
            isZoomed ? 'max-h-[60vh] text-xs sm:text-sm' : 'max-h-[210px] text-[11px]'
          } ${
            isPipelineMidRun
              ? 'border-slate-700 cursor-not-allowed'
              : 'border-slate-700 hover:border-[#FFD60A] cursor-pointer'
          }`}
        >
          {sourceLines.map((line, i) => {
            const lineNum = i + 1;
            const activeInfo = activeStageByLine.get(lineNum);
            const isComment = line.trim().startsWith(';') || line.trim().startsWith('//');

            return (
              <div
                key={lineNum}
                className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded transition-all ${
                  activeInfo
                    ? 'bg-[#1E293B] border-l-4 border-[#FFD60A] text-white font-bold'
                    : isComment
                    ? 'text-slate-500 italic'
                    : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <span
                    className={`${
                      isZoomed ? 'text-xs w-5' : 'text-[10px] w-3.5'
                    } text-slate-500 text-right select-none`}
                  >
                    {lineNum}
                  </span>
                  <span className="truncate">{line || ' '}</span>
                </div>

                {activeInfo && (
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded font-extrabold ${
                      isZoomed ? 'text-xs' : 'text-[10px]'
                    } ${getStageBadgeStyle(activeInfo.stage)}`}
                  >
                    {activeInfo.instId} → {activeInfo.stage}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {simulation.parseErrors.length > 0 && (
        <div className="mt-2 p-2.5 rounded-xl bg-red-950/90 border border-[#FF5A5F] text-xs text-[#FCA5A5] font-bold">
          ⚠️ Syntax Error: {simulation.parseErrors[0]}
        </div>
      )}
    </>
  );

  const tabs: { id: StudioTab; label: string }[] = [
    { id: 'visualizer', label: '</> STUDIO' },
    { id: 'matrix', label: '⊞ FULL MATRIX' },
    { id: 'hazards', label: '⚡ HAZARDS & FWD' },
    { id: 'branch', label: '⚑ BRANCH & FLUSH' },
    { id: 'metrics', label: '∑ CPI & METRICS' },
  ];

  const stageBoxes =
    config.stageCount === 5
      ? [
          { key: 'IF', label: '1. IF (FETCH)', occ: snap?.stageOccupants.IF ?? 'IDLE', accent: '#38BDF8' },
          { key: 'ID', label: '2. ID (DECODE)', occ: snap?.stageOccupants.ID ?? 'IDLE', accent: '#FFD60A' },
          { key: 'EX', label: '3. EX (EXECUTE)', occ: snap?.stageOccupants.EX ?? 'IDLE', accent: '#A78BFA' },
          { key: 'MEM', label: '4. MEM (MEMORY)', occ: snap?.stageOccupants.MEM ?? 'IDLE', accent: '#34D399' },
          { key: 'WB', label: '5. WB (WRITEBACK)', occ: snap?.stageOccupants.WB ?? 'IDLE', accent: '#2DD4BF' },
        ]
      : [
          { key: 'IF', label: '1. IF (FETCH)', occ: snap?.stageOccupants.IF ?? 'IDLE', accent: '#38BDF8' },
          { key: 'ID', label: '2. ID (DECODE)', occ: snap?.stageOccupants.ID ?? 'IDLE', accent: '#FFD60A' },
          { key: 'EX', label: '3. EX (EXECUTE)', occ: snap?.stageOccupants.EX ?? 'IDLE', accent: '#A78BFA' },
          { key: 'MEM', label: '4. MEM / WB', occ: snap?.stageOccupants.MEM ?? 'IDLE', accent: '#34D399' },
        ];

  const usedRegs = new Set<string>(['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7']);
  simulation.instructions.forEach((inst) => {
    if (inst.destReg) usedRegs.add(inst.destReg);
    inst.srcRegs.forEach((r) => usedRegs.add(r));
  });
  const registerKeys = Array.from(usedRegs).sort(
    (a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''))
  );
  const memoryEntries = Object.entries(snap?.memory ?? simulation.finalMemory ?? {});

  const quizButtons: { id: QuizPrediction; label: string; color: string }[] = [
    { id: 'FLOW', label: 'Normal Flow (Shift)', color: 'bg-[#38BDF8]' },
    { id: 'STALL', label: '1-Cycle Stall Bubble', color: 'bg-[#FED7AA]' },
    { id: 'FORWARD', label: '⚡ Forwarding Bypass', color: 'bg-[#34D399]' },
    { id: 'FLUSH', label: 'Branch Taken → Flush', color: 'bg-[#FF5A5F] text-white' },
  ];

  return (
    <div className="min-h-dvh p-2 sm:p-3 md:p-3.5 pb-24 md:pb-4 flex flex-col gap-2.5 max-w-[1600px] mx-auto">
      <WelcomeLandingModal
        open={welcomeOpen}
        onEnterStudio={() => setWelcomeOpen(false)}
        onStartGuidedTour={() => {
          setWelcomeOpen(false);
          startAppTour();
        }}
        onOpenCustomEditor={() => {
          setWelcomeOpen(false);
          setActiveTab('visualizer');
          handleRequestEdit();
        }}
      />

      <AppSpotlightTour />

      {/* SPOTLIGHT ZOOM MODAL FOR EXECUTION MATRIX OR CODE EDITOR */}
      <AnimatePresence>
        {zoomedPanel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomedPanel(null)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 14 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 14 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-6xl rounded-3xl border-[3px] border-[#18181B] p-4 sm:p-6 shadow-[10px_10px_0px_#18181B] ${
                zoomedPanel === 'editor'
                  ? 'bg-[#18181B] text-white max-w-4xl'
                  : 'bg-[#FFFDF9] text-[#18181B]'
              }`}
            >
              {zoomedPanel === 'matrix' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="nb-badge bg-[#FFD60A] text-[#18181B] px-3 py-1 text-xs font-extrabold">
                        ⤢ SPOTLIGHT VIEW · {config.stageCount}-STAGE EXECUTION MATRIX
                      </span>
                      <span className="nb-badge bg-[#FEF9C3] px-2.5 py-1 mono text-xs font-extrabold">
                        C{String(currentCycle).padStart(2, '0')}/C
                        {String(simulation.totalCycles).padStart(2, '0')} · CPI {simulation.effectiveCPI}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        disabled={currentCycle <= 1}
                        onClick={stepBack}
                        className="nb-pill bg-white px-2.5 py-1 text-xs font-extrabold"
                      >
                        ◁ BACK
                      </button>
                      <button
                        disabled={currentCycle >= simulation.totalCycles || isEditingCode}
                        onClick={stepForward}
                        className="nb-pill bg-[#38BDF8] px-3 py-1 text-xs font-extrabold"
                      >
                        NEXT ▷
                      </button>
                      <button
                        disabled={isEditingCode}
                        onClick={() => {
                          if (currentCycle >= simulation.totalCycles) resetSim();
                          setIsPlaying(!isPlaying);
                        }}
                        className="nb-pill bg-[#34D399] px-3 py-1 text-xs font-extrabold"
                      >
                        {isPlaying ? '❚❚ PAUSE' : '▷ AUTO'}
                      </button>
                      <button
                        onClick={resetSim}
                        className="nb-pill bg-white px-2.5 py-1 text-xs font-extrabold"
                      >
                        ↺
                      </button>
                      <button
                        onClick={() => setZoomedPanel(null)}
                        className="nb-pill bg-[#FF5A5F] text-white px-3 py-1 text-xs font-extrabold ml-1"
                      >
                        ✕ Exit Zoom (Esc)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                      <span className="px-2 py-0.5 rounded bg-[#38BDF8] border border-[#18181B]">IF</span>
                      <span className="px-2 py-0.5 rounded bg-[#FFD60A] border border-[#18181B]">ID</span>
                      <span className="px-2 py-0.5 rounded bg-[#A78BFA] border border-[#18181B]">EX</span>
                      {config.stageCount === 5 ? (
                        <>
                          <span className="px-2 py-0.5 rounded bg-[#34D399] border border-[#18181B]">MEM</span>
                          <span className="px-2 py-0.5 rounded bg-[#2DD4BF] border border-[#18181B]">WB</span>
                        </>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#34D399] border border-[#18181B]">MEM/WB</span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[#FED7AA] border border-[#18181B]">STALL</span>
                      <span className="px-2 py-0.5 rounded bg-[#FF5A5F] text-white border border-[#18181B]">
                        FLUSH
                      </span>
                    </div>

                    <span className="text-[11px] font-bold text-slate-600">
                      Click blurred backdrop or press Esc to return
                    </span>
                  </div>

                  {renderMatrixTable(activeTab === 'matrix', true)}
                </div>
              )}

              {zoomedPanel === 'editor' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="nb-badge bg-[#38BDF8] text-[#18181B] px-3 py-1 text-xs font-extrabold">
                      ⤢ SPOTLIGHT VIEW · RISC ASSEMBLY CODE EDITOR
                    </span>
                    <button
                      onClick={() => setZoomedPanel(null)}
                      className="nb-pill bg-[#FF5A5F] text-white px-3 py-1 text-xs font-extrabold"
                    >
                      ✕ Exit Zoom (Esc)
                    </button>
                  </div>

                  {renderCodeEditorBody(true)}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {midRunBlockModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 12 }}
              className="max-w-md w-full rounded-3xl border-[3px] border-[#18181B] bg-[#FFFBEB] p-4 sm:p-5 shadow-[8px_8px_0px_#18181B] space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="nb-badge bg-[#FF5A5F] text-white px-3 py-1 text-[11px] font-extrabold">
                  🔒 PIPELINE EXECUTION LOCKED
                </span>
                <button
                  onClick={() => setMidRunBlockModal(false)}
                  className="nb-pill bg-white px-2.5 py-0.5 text-xs font-extrabold"
                >
                  ✕
                </button>
              </div>

              <h3 className="text-sm sm:text-base font-extrabold uppercase text-[#18181B]">
                Cannot Edit Instructions Mid-Pipeline (Cycle C{String(currentCycle).padStart(2, '0')})
              </h3>

              <p className="text-xs leading-relaxed text-slate-800 bg-white p-3 rounded-2xl border-2 border-[#18181B]">
                Instructions are currently in flight across the pipeline stages. Editing or deleting an
                instruction mid-run would corrupt active hazards, forwarding paths, and register state.
                <br />
                <br />
                <strong>To modify the program:</strong> Reset the pipeline back to <strong>Cycle C01</strong>{' '}
                first so all stages recompile cleanly from the initial state.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => setMidRunBlockModal(false)}
                  className="nb-pill bg-white px-3.5 py-1.5 text-xs font-extrabold"
                >
                  Keep Running C{String(currentCycle).padStart(2, '0')}
                </button>
                <button
                  onClick={handleResetAndUnlock}
                  className="nb-pill bg-[#FFD60A] hover:bg-[#34D399] px-3.5 py-1.5 text-xs font-extrabold transition-colors"
                >
                  ↺ Reset to C01 & Unlock Editor
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lockNoticeToast && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:top-4 z-[60] sm:max-w-sm rounded-2xl border-[3px] border-[#18181B] bg-[#34D399] text-[#18181B] px-3.5 py-2.5 shadow-[5px_5px_0px_#18181B] flex items-start justify-between gap-3"
          >
            <div className="text-xs font-extrabold leading-snug">
              <span className="block text-[10px] uppercase tracking-wider mb-0.5">
                ✓ STUDIO STATUS
              </span>
              {lockNoticeToast}
            </div>
            <button
              onClick={() => setLockNoticeToast(null)}
              className="nb-badge bg-white px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="nb-card px-3 sm:px-3.5 py-2 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 relative z-30">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => setWelcomeOpen(true)}
            title="Show Studio Overview Card"
            className="nb-pill bg-[#18181B] text-[#FFD60A] px-3 py-1 font-extrabold text-xs sm:text-sm flex items-center gap-2"
          >
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#34D399]" />
            RISC PIPELINE STUDIO
          </button>

          <button
            onClick={startAppTour}
            className="nb-pill bg-[#FFD60A] text-[#18181B] px-2.5 sm:px-3 py-1 font-extrabold text-[11px] sm:text-xs flex items-center gap-1"
            title="Start interactive step-by-step spotlight tour of every section on this page"
          >
            ? Guided Tour
          </button>

          <button
            data-tour-id="tour-arch-switch"
            onClick={() => void updateConfig({ stageCount: config.stageCount === 4 ? 5 : 4 })}
            className="nb-pill bg-[#A78BFA] text-[#18181B] px-2.5 sm:px-3 py-1 font-extrabold text-[11px] sm:text-xs"
          >
            ⚙️ {config.stageCount}-Stage
          </button>

          <button
            data-tour-id="tour-focus-toggle"
            onClick={() => setFocusMode(!focusMode)}
            className={`nb-pill px-2.5 sm:px-3 py-1 font-extrabold text-[11px] sm:text-xs ${
              focusMode ? 'bg-[#FEF9C3]' : 'bg-[#FFFDF9]'
            }`}
          >
            {focusMode ? '🎯 Focus: ON' : '🖥️ Full View'}
          </button>

          <button
            data-tour-id="tour-quiz-toggle"
            onClick={() => setQuizMode(!quizMode)}
            className={`nb-pill px-2.5 sm:px-3 py-1 font-extrabold text-[11px] sm:text-xs ${
              quizMode ? 'bg-[#34D399]' : 'bg-[#FFFDF9]'
            }`}
          >
            🧠 Quiz: {quizMode ? `${quizScore.correct}/${quizScore.total}` : 'OFF'}
          </button>

          <button
            data-tour-id="tour-tutor-toggle"
            onClick={() => setTutorActive(!tutorActive)}
            className={`nb-pill px-2.5 sm:px-3 py-1 font-extrabold text-[11px] sm:text-xs ${
              tutorActive ? 'bg-[#38BDF8]' : 'bg-[#FFFDF9]'
            }`}
          >
            🧑‍🏫 Tutor: {tutorActive ? 'ON' : 'OFF'}
          </button>
        </div>

        <div
          data-tour-id="tour-playback-controls"
          className="hidden md:flex flex-wrap items-center gap-1.5"
        >
          <div className="nb-badge bg-[#FEF9C3] px-3 py-1 mono text-xs font-extrabold">
            CYCLE: <span className="text-[#2563EB]">C{String(currentCycle).padStart(2, '0')}</span>/C
            {String(simulation.totalCycles).padStart(2, '0')} · {snap?.timeNs ?? 0} ns · CPI:{' '}
            <span className="text-[#059669]">{simulation.effectiveCPI}</span>
          </div>

          <button
            disabled={currentCycle <= 1}
            onClick={stepBack}
            className="nb-pill bg-[#FFFDF9] px-3 py-1 font-extrabold text-xs"
          >
            ◁ BACK
          </button>

          <button
            disabled={currentCycle >= simulation.totalCycles || isEditingCode}
            onClick={stepForward}
            className="nb-pill bg-[#38BDF8] px-3.5 py-1 font-extrabold text-xs"
          >
            NEXT STEP ▷
          </button>

          <button
            disabled={isEditingCode}
            onClick={() => {
              if (currentCycle >= simulation.totalCycles) resetSim();
              setIsPlaying(!isPlaying);
            }}
            className="nb-pill bg-[#34D399] px-3.5 py-1 font-extrabold text-xs"
          >
            {isPlaying ? '❚❚ PAUSE' : '▷ AUTO'}
          </button>

          <button
            onClick={() => setPlaySpeed(playSpeed === 1 ? 2 : playSpeed === 2 ? 0.5 : 1)}
            title="Cycle auto-play speed"
            className="nb-pill bg-[#E0F2FE] px-2.5 py-1 font-extrabold text-xs"
          >
            {playSpeed}x
          </button>

          <button onClick={resetSim} className="nb-pill bg-[#FFFDF9] px-3 py-1 font-extrabold text-xs">
            ↺ RESET
          </button>

          <button
            onClick={() => void handleCopyLabReport()}
            title="Copy formatted CPI & cycle summary for lab reports"
            className="nb-pill bg-[#FEF9C3] px-3 py-1 font-extrabold text-xs"
          >
            📋 Copy Report
          </button>
        </div>
      </header>

      {showWelcomeBanner && (
        <div className="nb-card bg-gradient-to-r from-[#E0F2FE] via-[#FEF9C3] to-[#DCFCE7] px-3 sm:px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="nb-badge bg-[#18181B] text-[#FFD60A] px-2.5 py-0.5 text-[10px] font-extrabold">
              NEW HERE? START IN 10 SECONDS
            </span>
            <span className="font-bold text-[#18181B]">
              Double-click the <strong>Execution Diagram</strong> or <strong>Code Editor</strong> anytime to
              spotlight & zoom it!
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={startAppTour}
              className="nb-pill bg-[#FFD60A] px-2.5 sm:px-3 py-0.5 text-[10px] sm:text-[11px] font-extrabold"
            >
              ▶ Explain UI
            </button>
            <button
              onClick={() => {
                setActiveTab('visualizer');
                handleRequestEdit();
              }}
              className="nb-pill bg-[#34D399] px-2.5 sm:px-3 py-0.5 text-[10px] sm:text-[11px] font-extrabold"
            >
              ✎ Custom Code
            </button>
            <button
              onClick={() => setShowWelcomeBanner(false)}
              className="nb-pill bg-white px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <nav
        className={`flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 rounded-2xl p-0.5 ${
          focusMode ? 'focus-muted' : ''
        }`}
      >
        <div
          data-tour-id="tour-nav-tabs"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                if (focusMode && t.id !== 'visualizer') setFocusMode(false);
                setActiveTab(t.id);
              }}
              className={`shrink-0 nb-pill px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
                activeTab === t.id ? 'bg-[#FFD60A]' : 'bg-[#FFFDF9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          data-tour-id="tour-mode-toggles"
          className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-extrabold"
        >
          <span className="nb-badge bg-white px-2.5 py-1 text-[10px] sm:text-[11px]">
            {engineSource === 'backend-api' ? '🟢 API :4000' : '🟡 Live Local Engine'}
          </span>
          <button
            onClick={() => setRevealAll(!revealAll)}
            className={`nb-pill px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
              revealAll ? 'bg-[#38BDF8]' : 'bg-[#FFFDF9]'
            }`}
          >
            {revealAll ? 'Mode: Full Plot' : 'Mode: Step Box'}
          </button>
          <button
            onClick={() => void updateConfig({ forwardingEnabled: !config.forwardingEnabled })}
            className={`nb-pill px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
              config.forwardingEnabled ? 'bg-[#34D399]' : 'bg-[#FF5A5F] text-white'
            }`}
          >
            Forwarding: {config.forwardingEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => void updateConfig({ branchTaken: !config.branchTaken })}
            className={`nb-pill px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
              config.branchTaken ? 'bg-[#A78BFA]' : 'bg-[#FFFDF9]'
            }`}
          >
            Branch: {config.branchTaken ? 'TAKEN' : 'NOT TAKEN'}
          </button>
        </div>
      </nav>

      {quizMode && (
        <div className="nb-card bg-[#FEF9C3] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 focus-spotlight">
          <div>
            <span className="nb-badge bg-[#18181B] text-[#FFD60A] px-2.5 py-0.5 text-[10px] font-extrabold mr-2">
              PREDICT C{String(Math.min(simulation.totalCycles, currentCycle + 1)).padStart(2, '0')}
            </span>
            <span className="text-xs font-extrabold">
              {currentCycle >= simulation.totalCycles
                ? `Quiz Finished! Score: ${quizScore.correct} / ${quizScore.total}`
                : 'What happens on the next clock tick?'}
            </span>
            {lastQuizFeedback && (
              <div
                className={`text-xs font-extrabold mt-1 ${
                  lastQuizFeedback.isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {lastQuizFeedback.message}
              </div>
            )}
          </div>

          {currentCycle < simulation.totalCycles && (
            <div className="flex flex-wrap items-center gap-1.5">
              {quizButtons.map((btn) => (
                <button
                  key={btn.id}
                  onClick={() => submitQuizGuess(btn.id)}
                  className={`nb-pill ${btn.color} px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 items-start">
        <section className="lg:col-span-7 flex flex-col gap-3 min-w-0">
          <div data-tour-id="tour-tutor-card" className={focusMode ? 'focus-spotlight rounded-3xl' : ''}>
            <GuidedTourOverlay />
          </div>

          <div
            data-tour-id="tour-execution-diagram"
            onDoubleClick={() => setZoomedPanel('matrix')}
            title="Double-click anywhere on this diagram to spotlight & zoom"
            className={`nb-card p-3 cursor-zoom-in transition-shadow hover:shadow-[6px_6px_0px_#18181B] ${
              focusMode ? 'focus-spotlight' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-extrabold uppercase">
                {config.stageCount}-Stage Execution Diagram ({simulation.instructions.length} Insts)
              </span>
              <div className="flex flex-wrap items-center gap-1 text-[10px] font-extrabold">
                <span className="px-1.5 py-0.5 rounded bg-[#38BDF8] border border-[#18181B]">IF</span>
                <span className="px-1.5 py-0.5 rounded bg-[#FFD60A] border border-[#18181B]">ID</span>
                <span className="px-1.5 py-0.5 rounded bg-[#A78BFA] border border-[#18181B]">EX</span>
                {config.stageCount === 5 ? (
                  <>
                    <span className="px-1.5 py-0.5 rounded bg-[#34D399] border border-[#18181B]">MEM</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#2DD4BF] border border-[#18181B]">WB</span>
                  </>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-[#34D399] border border-[#18181B]">MEM/WB</span>
                )}
                <span className="px-1.5 py-0.5 rounded bg-[#FED7AA] border border-[#18181B]">STALL</span>
                <span className="px-1.5 py-0.5 rounded bg-[#FF5A5F] text-white border border-[#18181B]">FLUSH</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomedPanel('matrix');
                  }}
                  title="Maximize Execution Diagram in Center"
                  className="ml-1 px-2 py-0.5 rounded-full bg-[#18181B] text-[#FFD60A] border border-[#18181B] cursor-pointer"
                >
                  ⤢ Zoom
                </button>
              </div>
            </div>
            {renderMatrixTable(false, false)}
          </div>

          <div data-tour-id="tour-stage-boxes" className={`nb-card p-3 ${getConditionSpotlightClass()}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="nb-badge px-2.5 py-0.5 text-[11px] font-extrabold"
                  style={{
                    backgroundColor: snap?.badgeColor ?? '#38BDF8',
                    color: snap?.badgeColor === '#FF5A5F' ? '#FFFFFF' : '#18181B',
                  }}
                >
                  {snap?.badge ?? 'READY'}
                </span>
                {activeForwardingList.map((fwd, idx) => (
                  <span
                    key={`${fwd.fromInst}-${fwd.toInst}-${fwd.reg}-${idx}`}
                    className="nb-badge bg-[#34D399] px-2.5 py-0.5 text-[11px] font-extrabold"
                  >
                    ⚡ {fwd.path} ({fwd.reg})
                  </span>
                ))}
              </div>
              <span className="mono text-xs font-bold">Clock = {config.clockNs} ns</span>
            </div>

            <div
              className={`grid grid-cols-2 ${
                config.stageCount === 5 ? 'sm:grid-cols-3 md:grid-cols-5' : 'sm:grid-cols-4'
              } gap-2`}
            >
              {stageBoxes.map((st) => {
                const isOccupied = st.occ !== 'IDLE';
                const instObj = simulation.instructions.find((x) => x.id === st.occ);
                return (
                  <motion.div
                    key={st.key}
                    layout
                    style={{ backgroundColor: isOccupied ? st.accent : '#F1F5F9' }}
                    className={`rounded-2xl border-2 border-[#18181B] p-2 transition-all ${
                      isOccupied ? 'shadow-[3px_3px_0px_#18181B]' : 'opacity-65'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wide truncate">
                      {st.label}
                    </div>
                    <div className="mono text-sm font-extrabold mt-0.5">{st.occ}</div>
                    <div className="mono text-[10px] font-bold truncate mt-0.5">
                      {instObj ? instObj.raw : 'Empty'}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 flex flex-col gap-3 min-w-0">
          {activeTab === 'visualizer' && (
            <>
              <div
                data-tour-id="tour-code-editor"
                onDoubleClick={() => setZoomedPanel('editor')}
                title="Double-click anywhere on the Code Editor to spotlight & zoom"
                className={`nb-card bg-[#18181B] text-white p-3 cursor-zoom-in transition-shadow hover:shadow-[6px_6px_0px_#FFD60A] ${
                  focusMode ? 'focus-spotlight' : ''
                }`}
              >
                {renderCodeEditorBody(false)}
              </div>

              <div className={`nb-card p-3 space-y-2.5 ${getRegisterSpotlightClass()}`}>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <span className="text-xs font-extrabold uppercase">
                      🗄️ Live Register File (C{String(currentCycle).padStart(2, '0')})
                    </span>
                    {snap?.updatedReg && (
                      <span className="px-2 py-0.5 rounded-full bg-[#34D399] border border-[#18181B] text-[10px] font-extrabold">
                        {snap.updatedReg.byInst}: {snap.updatedReg.reg} = {snap.updatedReg.newVal}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mono text-[11px]">
                    {registerKeys.map((reg) => {
                      const val = snap?.registers?.[reg] ?? 0;
                      const isUpdatedNow = snap?.updatedReg?.reg === reg;
                      return (
                        <div
                          key={reg}
                          className={`px-2 py-1 rounded-lg border-2 border-[#18181B] flex items-center justify-between ${
                            isUpdatedNow ? 'bg-[#34D399] font-extrabold cell-pop' : 'bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="text-[#2563EB] font-bold">{reg}</span>
                          <span className="font-extrabold">{val}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-300 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                    <span className="text-[11px] font-extrabold uppercase">
                      💾 Data Memory Words
                    </span>
                    {snap?.updatedMem && (
                      <span className="px-2 py-0.5 rounded-full bg-[#A78BFA] border border-[#18181B] text-[10px] font-extrabold">
                        {snap.updatedMem.byInst}: Mem[{snap.updatedMem.addr}] = {snap.updatedMem.newVal}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mono text-[11px]">
                    {memoryEntries.map(([addr, val]) => {
                      const isMemUpdated = snap?.updatedMem?.addr === Number(addr);
                      return (
                        <div
                          key={addr}
                          className={`px-2 py-0.5 rounded-lg border-2 border-[#18181B] flex items-center gap-1.5 ${
                            isMemUpdated ? 'bg-[#A78BFA] font-extrabold cell-pop' : 'bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="text-slate-600 font-bold">[{addr}]</span>
                          <span className="font-extrabold">{val}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={`nb-card p-3 ${getConditionSpotlightClass()}`}>
                <div className="flex flex-wrap items-center justify-between mb-1.5 gap-2">
                  <span className="text-xs font-extrabold uppercase">
                    ⚡ Dependencies ({simulation.dependencies.length})
                  </span>
                  {hasSpecialConditionNow && (
                    <span className="px-2 py-0.5 rounded-full bg-[#18181B] text-[#FFD60A] text-[10px] font-extrabold">
                      ACTIVE IN C{String(currentCycle).padStart(2, '0')}
                    </span>
                  )}
                </div>
                {simulation.dependencies.length === 0 ? (
                  <p className="text-xs text-slate-600">No RAW data dependencies in this program.</p>
                ) : (
                  <div className="space-y-1.5 max-h-[145px] overflow-y-auto pr-1">
                    {simulation.dependencies.map((d, idx) => {
                      const isFwdNow = activeForwardingList.some(
                        (f) => f.fromInst === d.fromId && f.toInst === d.toId
                      );
                      const isStallNow =
                        snap?.hasStall &&
                        (snap.stageOccupants.ID === d.toId || snap.stageOccupants.MEM === d.fromId);
                      const isOpenAwaiting = activeDependencies.includes(d) && !isFwdNow && !isStallNow;

                      return (
                        <div
                          key={idx}
                          className={`p-2 rounded-xl border-2 border-[#18181B] text-[11px] transition-all ${
                            isStallNow
                              ? 'bg-[#FED7AA] font-bold shadow-[3px_3px_0px_#18181B]'
                              : isFwdNow
                              ? 'bg-[#DCFCE7] font-bold shadow-[3px_3px_0px_#18181B]'
                              : isOpenAwaiting
                              ? 'bg-[#FEF9C3] font-bold shadow-[2px_2px_0px_#18181B]'
                              : 'bg-[#FFFDF9]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 font-extrabold">
                            <span>
                              {d.fromId} ──({d.register})──▶ {d.toId}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-white border border-[#18181B] text-[10px]">
                              {isStallNow
                                ? 'HELD / AWAITING'
                                : isFwdNow
                                ? 'BYPASS ACTIVE'
                                : isOpenAwaiting
                                ? 'OPEN DEPENDENCY'
                                : d.resolution}
                            </span>
                          </div>
                          <p className="text-[11px] font-normal mt-0.5 leading-snug">{d.explanation}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={`nb-card p-3 ${getConditionSpotlightClass()}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-extrabold uppercase">
                    Cycle C{String(currentCycle).padStart(2, '0')} Hardware Signals
                  </span>
                  {snap?.hasStall && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FED7AA] border border-[#18181B] text-[10px] font-extrabold">
                      STALL / HOLD
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 text-xs max-h-[130px] overflow-y-auto">
                  {snap?.signals.map((s, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl border-2 border-[#18181B] bg-[#F8FAFC] flex items-start gap-2"
                    >
                      <span
                        className="shrink-0 px-2 py-0.5 rounded border border-[#18181B] text-[10px] font-extrabold"
                        style={{
                          backgroundColor: s.color,
                          color: s.color === '#FF5A5F' ? '#fff' : '#18181B',
                        }}
                      >
                        {s.tag}
                      </span>
                      <span className="leading-snug font-semibold">{s.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'matrix' && (
            <div
              onDoubleClick={() => setZoomedPanel('matrix')}
              title="Double-click anywhere on this matrix to spotlight & zoom"
              className="nb-card p-3 sm:p-4 overflow-x-auto cursor-zoom-in"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="font-extrabold text-sm sm:text-base">Complete Generated Pipeline Matrix</h3>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomedPanel('matrix');
                  }}
                  className="nb-pill bg-[#FFD60A] px-2.5 py-0.5 text-xs font-extrabold cursor-pointer"
                >
                  ⤢ Zoom Matrix
                </button>
              </div>
              {renderMatrixTable(true, false)}
            </div>
          )}

          {activeTab === 'hazards' && (
            <div className="nb-card p-3 sm:p-4 space-y-2">
              <h3 className="font-extrabold text-sm sm:text-base">
                Detected RAW Data Dependencies ({simulation.dependencies.length})
              </h3>
              {simulation.dependencies.map((d, idx) => (
                <div key={idx} className="p-3 rounded-xl border-2 border-[#18181B] bg-[#FEF9C3] text-xs space-y-1">
                  <div className="font-extrabold">
                    {d.fromId} → {d.toId} (Register {d.register}) · {d.kind} [{d.resolution}]
                  </div>
                  <p>{d.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'branch' && (
            <div className="nb-card p-3 sm:p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm sm:text-base">Control Hazard & Branch Resolution Report</h3>
                <button
                  onClick={() =>
                    void updateConfig({
                      branchResolveStage: config.branchResolveStage === 'EX' ? 'ID' : 'EX',
                    })
                  }
                  className="nb-pill bg-[#FFD60A] px-3 py-1 text-xs font-extrabold"
                >
                  Resolve Stage: {config.branchResolveStage} (Switch to{' '}
                  {config.branchResolveStage === 'EX' ? 'ID' : 'EX'})
                </button>
              </div>
              <p>
                <strong>Branch Mode:</strong> {config.branchTaken ? 'TAKEN' : 'NOT TAKEN'} (Resolves at end of{' '}
                <strong>{config.branchResolveStage}</strong> —{' '}
                {config.branchResolveStage === 'ID' ? '1-cycle flush penalty' : '2-cycle flush penalty'})
              </p>
              <p>
                <strong>Flushed Instructions:</strong> {simulation.flushedInstructions} instruction(s) squashed from
                pipeline.
              </p>
            </div>
          )}

          {activeTab === 'metrics' && (
            <div className="nb-card p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm sm:text-base">Dynamic Performance & CPI Calculator</h3>
                <button
                  onClick={() => void handleCopyLabReport()}
                  className="nb-pill bg-[#FFD60A] px-3 py-1 text-xs font-extrabold"
                >
                  📋 Copy Report
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border-2 border-[#18181B] bg-[#FEF9C3]">
                  <div className="text-[11px] font-extrabold">TOTAL CYCLES</div>
                  <div className="text-xl sm:text-2xl font-extrabold mono">{simulation.totalCycles}</div>
                </div>
                <div className="p-3 rounded-xl border-2 border-[#18181B] bg-[#DCFCE7]">
                  <div className="text-[11px] font-extrabold">COMPLETED INSTS</div>
                  <div className="text-xl sm:text-2xl font-extrabold mono">{simulation.completedInstructions}</div>
                </div>
                <div className="p-3 rounded-xl border-2 border-[#18181B] bg-[#E0F2FE]">
                  <div className="text-[11px] font-extrabold">EFFECTIVE CPI</div>
                  <div className="text-xl sm:text-2xl font-extrabold mono">{simulation.effectiveCPI}</div>
                </div>
                <div className="p-3 rounded-xl border-2 border-[#18181B] bg-[#F3E8FF]">
                  <div className="text-[11px] font-extrabold">EXECUTION TIME</div>
                  <div className="text-xl sm:text-2xl font-extrabold mono">{simulation.totalTimeNs} ns</div>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF9]/95 backdrop-blur border-t-[3px] border-[#18181B] px-2.5 py-2 flex items-center justify-between gap-1.5 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
        <div className="nb-badge bg-[#FEF9C3] px-2 py-1 mono text-[10px] font-extrabold shrink-0">
          C{String(currentCycle).padStart(2, '0')}/C{String(simulation.totalCycles).padStart(2, '0')} · CPI{' '}
          {simulation.effectiveCPI}
        </div>

        <div className="flex items-center gap-1">
          <button
            disabled={currentCycle <= 1}
            onClick={stepBack}
            className="nb-pill bg-white px-2.5 py-1 text-[11px] font-extrabold"
          >
            ◁
          </button>
          <button
            disabled={currentCycle >= simulation.totalCycles || isEditingCode}
            onClick={stepForward}
            className="nb-pill bg-[#38BDF8] px-3 py-1 text-[11px] font-extrabold"
          >
            NEXT ▷
          </button>
          <button
            disabled={isEditingCode}
            onClick={() => {
              if (currentCycle >= simulation.totalCycles) resetSim();
              setIsPlaying(!isPlaying);
            }}
            className="nb-pill bg-[#34D399] px-2.5 py-1 text-[11px] font-extrabold"
          >
            {isPlaying ? '❚❚' : '▷'}
          </button>
          <button onClick={resetSim} className="nb-pill bg-white px-2.5 py-1 text-[11px] font-extrabold">
            ↺
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;