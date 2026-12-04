import React from 'react';
import { motion } from 'framer-motion';
import { usePipelineStore } from '../../store/usePipelineStore';

export const GuidedTourOverlay: React.FC = () => {
  const tutorActive = usePipelineStore((s) => s.tutorActive);
  const setTutorActive = usePipelineStore((s) => s.setTutorActive);
  const simulation = usePipelineStore((s) => s.simulation);
  const currentCycle = usePipelineStore((s) => s.currentCycle);
  const stepForward = usePipelineStore((s) => s.stepForward);
  const stepBack = usePipelineStore((s) => s.stepBack);
  const resetSim = usePipelineStore((s) => s.resetSim);
  const setIsPlaying = usePipelineStore((s) => s.setIsPlaying);
  const isPlaying = usePipelineStore((s) => s.isPlaying);
  const config = usePipelineStore((s) => s.config);

  if (!tutorActive) {
    return (
      <div className="nb-card bg-[#FEF9C3] px-3.5 py-2 flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold">
          🧑‍🏫 Prof. Silicon Cycle Tutor is hidden.
        </span>
        <button
          onClick={() => setTutorActive(true)}
          className="nb-pill bg-[#FFD60A] px-3 py-1 text-xs font-extrabold"
        >
          Show Live Tutor
        </button>
      </div>
    );
  }

  const totalCycles = Math.max(1, simulation.totalCycles);
  const snap = simulation.cycles[currentCycle - 1];
  const nextSnap = currentCycle < totalCycles ? simulation.cycles[currentCycle] : null;

  if (!snap) {
    return (
      <div className="nb-card bg-[#FEF9C3] p-3.5">
        <p className="text-xs font-extrabold">
          Type at least one valid RISC instruction in the editor on the right to start the live cycle-by-cycle Tutor!
        </p>
      </div>
    );
  }

  // Build dynamic, instruction-aware explanations directly from the user's custom code
  const getInstRaw = (id: string) => {
    const found = simulation.instructions.find((x) => x.id === id);
    return found ? `${found.id} (${found.raw})` : id;
  };

  let headerLocation = `CYCLE C${String(currentCycle).padStart(2, '0')} ACTIVE`;
  if (snap.hasFlush) {
    headerLocation = `FLUSHED ${snap.flushedIds.join(', ')}`;
  } else if (snap.hasStall) {
    headerLocation = `STALL BUBBLE IN C${String(currentCycle).padStart(2, '0')}`;
  } else if (snap.activeForwarding) {
    headerLocation = `⚡ ${snap.activeForwarding.path} (${snap.activeForwarding.reg})`;
  } else if (snap.stageOccupants.IF !== 'IDLE') {
    headerLocation = `← FETCHING ${snap.stageOccupants.IF} IN IF`;
  }

  // 1. WHAT IS THIS? (Exact current cycle action on user's instructions)
  let whatText = snap.headline;
  if (snap.hasFlush) {
    whatText = `Branch resolved TAKEN in EX! The processor squashed in-flight instructions (${snap.flushedIds
      .map(getInstRaw)
      .join(', ')}) into FLUSH bubbles and redirected fetch to the target label.`;
  } else if (snap.hasStall) {
    const stalledId = snap.stageOccupants.ID;
    whatText = `A 1-cycle STALL bubble was inserted at C${String(currentCycle).padStart(
      2,
      '0'
    )}! ${getInstRaw(stalledId)} is held back in Decode (ID) because the data it needs from memory is not ready yet.`;
  } else if (snap.activeForwarding) {
    const fwd = snap.activeForwarding;
    whatText = `Data forwarding (${fwd.path}) bypassed register ${fwd.reg} directly from ${getInstRaw(
      fwd.fromInst
    )} into ${getInstRaw(fwd.toInst)}'s Execute (EX) stage—saving a stall cycle!`;
  } else if (snap.stageOccupants.IF !== 'IDLE') {
    const ifInst = getInstRaw(snap.stageOccupants.IF);
    const wbNote = snap.updatedReg
      ? ` Meanwhile, ${snap.updatedReg.byInst} committed ${snap.updatedReg.reg} = ${snap.updatedReg.newVal}.`
      : '';
    whatText = `${ifInst} just entered Instruction Fetch (IF) at C${String(currentCycle).padStart(
      2,
      '0'
    )}, while earlier instructions shifted right across the ${config.stageCount}-stage pipeline.${wbNote}`;
  } else if (snap.updatedReg) {
    whatText = `Pipeline draining: ${getInstRaw(snap.updatedReg.byInst)} completed Writeback and updated ${
      snap.updatedReg.reg
    } from ${snap.updatedReg.oldVal} to ${snap.updatedReg.newVal}.`;
  }

  // 2. WHY IT MATTERS (Architectural rule triggered by user's instructions)
  let whyText = `In a ${config.stageCount}-stage RISC pipeline (${
    config.stageCount === 5 ? 'IF → ID → EX → MEM → WB' : 'IF → ID → EX → MEM/WB'
  }), overlapping instructions boosts throughput toward 1 instruction per ${config.clockNs} ns clock cycle.`;
  if (snap.hasFlush) {
    whyText = `Because branch outcomes are confirmed in EX, instructions fetched sequentially after a taken branch are on the wrong execution path and must be flushed.`;
  } else if (snap.hasStall) {
    whyText = `Even with forwarding ON, a LOAD instruction only produces its memory value at the end of MEM—so an immediately dependent instruction must pause 1 cycle.`;
  } else if (snap.activeForwarding) {
    whyText = `Without ${snap.activeForwarding.path} forwarding wires, ${snap.activeForwarding.toInst} would have stalled waiting for ${snap.activeForwarding.reg} to reach Writeback.`;
  } else if (!config.forwardingEnabled && simulation.dependencies.length > 0) {
    whyText = `Forwarding is currently turned OFF, so any RAW register dependency must wait until the producer writes back to the register file.`;
  }

  // 3. HOW NEXT STEP FLOWS (Preview of Cycle C+1 on user's instructions)
  let howText = `Click "NEXT STEP →" to advance to C${String(currentCycle + 1).padStart(2, '0')}.`;
  if (!nextSnap) {
    howText = `All ${simulation.instructions.length} instructions in your program finished! Total: ${simulation.totalCycles} cycles (${simulation.totalTimeNs} ns) · Effective CPI = ${simulation.effectiveCPI}. Click "↺ RESET" or edit the code to test another program.`;
  } else if (nextSnap.hasFlush) {
    howText = `Click "NEXT STEP →": In C${String(nextSnap.cycle).padStart(
      2,
      '0'
    )}, the branch will resolve TAKEN and flush ${nextSnap.flushedIds.join(', ')}!`;
  } else if (nextSnap.hasStall) {
    howText = `Click "NEXT STEP →": In C${String(nextSnap.cycle).padStart(
      2,
      '0'
    )}, watch a STALL bubble appear because the next instruction depends on a LOAD!`;
  } else if (nextSnap.activeForwarding) {
    howText = `Click "NEXT STEP →": In C${String(nextSnap.cycle).padStart(
      2,
      '0'
    )}, ${nextSnap.activeForwarding.path} will forward ${nextSnap.activeForwarding.reg} from ${
      nextSnap.activeForwarding.fromInst
    } to ${nextSnap.activeForwarding.toInst} with zero stalls!`;
  } else if (nextSnap.stageOccupants.IF !== 'IDLE') {
    howText = `Click "NEXT STEP →": ${getInstRaw(
      nextSnap.stageOccupants.IF
    )} will enter IF while active instructions advance one stage right.`;
  } else {
    howText = `Click "NEXT STEP →": No new instructions left to fetch—remaining instructions will drain through completion.`;
  }

  return (
    <motion.div
      layout
      className="rounded-3xl border-[3px] border-[#18181B] bg-[#FEF9C3] p-3.5 shadow-[6px_6px_0px_#18181B]"
    >
      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="nb-badge bg-[#FFD60A] px-2.5 py-0.5 text-[11px] font-extrabold">
            CYCLE {currentCycle} OF {totalCycles}
          </span>
          <span className="nb-badge bg-white text-[#2563EB] px-2.5 py-0.5 text-[11px] font-extrabold">
            {headerLocation}
          </span>
          <span className="nb-badge bg-[#E0F2FE] text-[#18181B] px-2 py-0.5 text-[10px] font-extrabold">
            {simulation.instructions.length} INSTS · {config.stageCount}-STAGE
          </span>
        </div>

        <button
          onClick={() => setTutorActive(false)}
          className="nb-pill bg-white px-3 py-0.5 text-[11px] font-extrabold"
        >
          ✕ HIDE TUTOR
        </button>
      </div>

      {/* Avatar + Dynamic Headline + 3-Part Lesson */}
      <div className="flex items-start gap-3">
        <div className="shrink-0 flex flex-col items-center">
          <div className="w-12 h-12 rounded-2xl border-[3px] border-[#18181B] bg-[#A78BFA] flex items-center justify-center text-2xl shadow-[3px_3px_0px_#18181B]">
            🧑‍🏫
          </div>
          <span className="nb-badge bg-[#FFD60A] px-2 py-0.5 text-[9px] font-extrabold -mt-1.5">
            PROF.
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-sm md:text-[15px] font-extrabold tracking-tight uppercase mb-2 text-[#18181B]">
            CYCLE C{String(currentCycle).padStart(2, '0')}: {snap.headline}
          </h3>

          <div className="rounded-2xl border-2 border-[#18181B] bg-white p-2.5 space-y-1.5 text-xs leading-snug">
            <p>
              <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#38BDF8] font-extrabold text-[10px] mr-1.5">
                WHAT IS THIS?
              </span>
              {whatText}
            </p>
            <p>
              <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#FFD60A] font-extrabold text-[10px] mr-1.5">
                WHY IT MATTERS:
              </span>
              {whyText}
            </p>
            <p>
              <span className="inline-block px-1.5 py-0.5 rounded border border-[#18181B] bg-[#34D399] font-extrabold text-[10px] mr-1.5">
                HOW IT WORKS:
              </span>
              {howText}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
        <div className="flex items-center gap-1.5">
          <button
            disabled={currentCycle <= 1}
            onClick={stepBack}
            className="nb-pill bg-white px-3.5 py-1 text-xs font-extrabold disabled:opacity-40"
          >
            ← BACK
          </button>
          <button onClick={resetSim} className="nb-pill bg-white px-3.5 py-1 text-xs font-extrabold">
            ↺ RESET
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              if (currentCycle >= totalCycles) resetSim();
              setIsPlaying(!isPlaying);
            }}
            className="nb-pill bg-[#34D399] px-3.5 py-1 text-xs font-extrabold"
          >
            {isPlaying ? '❚❚ PAUSE' : '▷ AUTO'}
          </button>
          <button
            disabled={currentCycle >= totalCycles}
            onClick={stepForward}
            className="nb-pill bg-[#FFD60A] px-4 py-1 text-xs font-extrabold disabled:opacity-40"
          >
            {currentCycle >= totalCycles
              ? 'COMPLETED ✓'
              : `NEXT STEP (C${String(currentCycle + 1).padStart(2, '0')}) →`}
          </button>
        </div>
      </div>
    </motion.div>
  );
};