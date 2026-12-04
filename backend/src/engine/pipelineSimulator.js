export const DEFAULT_CONFIG = {
    stageCount: 4,
    clockNs: 2,
    forwardingEnabled: true,
    branchTaken: true,
    branchResolveStage: 'EX',
};
export const PRESET_QUESTIONS = [
    {
        id: 'q1-mod6',
        title: 'Q1: Load-Use Stall + EX→EX Fwd + Taken Branch',
        description: 'Classic hazard mix: LW load-use stall, ALU forwarding, and BEQ branch flush.',
        config: {
            stageCount: 4,
            clockNs: 2,
            forwardingEnabled: true,
            branchTaken: true,
            branchResolveStage: 'EX',
        },
        sourceCode: `; Module 6 Question - 4-Stage or 5-Stage RISC Pipeline
LW   R1, 0(R2)
ADD  R3, R1, R4
SUB  R5, R3, R6
OR   R7, R8, R9
BEQ  R10, R0, TARGET
AND  R11, R12, R13
XOR  R14, R15, R16

TARGET:
ADD  R17, R18, R19
SUB  R20, R17, R21`,
    },
    {
        id: 'q2-alu-chain',
        title: 'Q2: Back-to-Back ALU Forwarding Chain',
        description: 'Tests EX→EX and MEM→EX forwarding with zero stall cycles when forwarding is ON.',
        config: {
            stageCount: 5,
            clockNs: 2,
            forwardingEnabled: true,
            branchTaken: false,
            branchResolveStage: 'EX',
        },
        sourceCode: `; Back-to-back RAW data dependency chain
ADDI R1, R0, 12
ADD  R2, R1, R3
SUB  R4, R2, R1
AND  R5, R4, R2
OR   R6, R5, R4`,
    },
    {
        id: 'q3-double-load',
        title: 'Q3: Double Load-Use & Store Sequence',
        description: 'Two LW instructions followed by dependent arithmetic and SW store.',
        config: {
            stageCount: 4,
            clockNs: 2,
            forwardingEnabled: true,
            branchTaken: false,
            branchResolveStage: 'EX',
        },
        sourceCode: `; Double Load-Use Hazard & Memory Store
LW   R1, 0(R2)
LW   R3, 4(R2)
ADD  R4, R1, R3
SUB  R5, R4, R6
SW   R5, 8(R2)`,
    },
];
function normalizeReg(token) {
    return token.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}
export function parseRiscAssembly(sourceCode) {
    const lines = sourceCode.split(/\r?\n/);
    const instructions = [];
    const labelToIndex = new Map();
    const errors = [];
    let pendingLabel;
    lines.forEach((rawLine, zeroIdx) => {
        const lineNum = zeroIdx + 1;
        const noComment = rawLine.split(';')[0].split('//')[0].split('#')[0].trim();
        if (!noComment)
            return;
        let rest = noComment;
        if (rest.includes(':')) {
            const parts = rest.split(':');
            const lbl = parts[0].trim().toUpperCase();
            if (lbl) {
                pendingLabel = lbl;
                labelToIndex.set(lbl, instructions.length);
            }
            rest = parts.slice(1).join(':').trim();
            if (!rest)
                return;
        }
        const tokens = rest
            .replace(/,/g, ' ')
            .split(/\s+/)
            .filter(Boolean);
        const opcode = tokens[0].toUpperCase();
        const id = `I${instructions.length + 1}`;
        const label = pendingLabel;
        pendingLabel = undefined;
        if (opcode === 'NOP') {
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'NOP',
                destReg: null,
                srcRegs: [],
            });
            return;
        }
        if (['ADD', 'SUB', 'MUL', 'AND', 'OR', 'XOR', 'SLT'].includes(opcode)) {
            if (tokens.length < 4) {
                errors.push(`Line ${lineNum}: ${opcode} requires 3 registers (e.g., ${opcode} R3, R1, R2)`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'ALU',
                destReg: normalizeReg(tokens[1]),
                srcRegs: [normalizeReg(tokens[2]), normalizeReg(tokens[3])],
            });
            return;
        }
        if (['ADDI', 'SUBI', 'ANDI', 'ORI', 'XORI'].includes(opcode)) {
            if (tokens.length < 4) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rd, Rs, Imm (e.g., ${opcode} R1, R0, 10)`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'ALUI',
                destReg: normalizeReg(tokens[1]),
                srcRegs: [normalizeReg(tokens[2])],
                imm: Number(tokens[3]) || 0,
            });
            return;
        }
        if (['LW', 'LD', 'LB'].includes(opcode)) {
            if (tokens.length < 3) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rd, offset(Rs) (e.g., LW R1, 0(R2))`);
                return;
            }
            const destReg = normalizeReg(tokens[1]);
            const memOperand = tokens[2];
            const match = memOperand.match(/^(-?\d+)\(([^)]+)\)$/);
            const baseReg = match ? normalizeReg(match[2]) : normalizeReg(tokens[3] ?? memOperand);
            const imm = match ? Number(match[1]) : 0;
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'LOAD',
                destReg,
                srcRegs: baseReg ? [baseReg] : [],
                imm,
            });
            return;
        }
        if (['SW', 'SD', 'SB'].includes(opcode)) {
            if (tokens.length < 3) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rs, offset(Rd) (e.g., SW R5, 8(R2))`);
                return;
            }
            const valReg = normalizeReg(tokens[1]);
            const memOperand = tokens[2];
            const match = memOperand.match(/^(-?\d+)\(([^)]+)\)$/);
            const baseReg = match ? normalizeReg(match[2]) : normalizeReg(tokens[3] ?? memOperand);
            const imm = match ? Number(match[1]) : 0;
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'STORE',
                destReg: null,
                srcRegs: [valReg, ...(baseReg ? [baseReg] : [])],
                imm,
            });
            return;
        }
        if (['BEQ', 'BNE', 'BLT', 'BGE'].includes(opcode)) {
            if (tokens.length < 4) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rs1, Rs2, LABEL`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'BRANCH',
                destReg: null,
                srcRegs: [normalizeReg(tokens[1]), normalizeReg(tokens[2])],
                targetLabel: tokens[3].toUpperCase(),
            });
            return;
        }
        if (['J', 'JMP'].includes(opcode)) {
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'JUMP',
                destReg: null,
                srcRegs: [],
                targetLabel: (tokens[1] ?? '').toUpperCase(),
            });
            return;
        }
        errors.push(`Line ${lineNum}: Unsupported instruction "${opcode}"`);
    });
    return { instructions, labelToIndex, errors };
}
function analyzeDependencies(instructions, config) {
    const edges = [];
    for (let j = 0; j < instructions.length; j++) {
        const consumer = instructions[j];
        for (let i = j - 1; i >= Math.max(0, j - 2); i--) {
            const producer = instructions[i];
            if (!producer.destReg || producer.destReg === 'R0' || producer.destReg === 'X0')
                continue;
            if (consumer.srcRegs.includes(producer.destReg)) {
                const distance = j - i;
                const isLoad = producer.category === 'LOAD';
                const isBranch = consumer.category === 'BRANCH';
                const kind = isLoad
                    ? 'LOAD-USE'
                    : isBranch
                        ? 'ALU-BRANCH'
                        : 'ALU-ALU';
                let resolution = 'EX-TO-EX FORWARD';
                let explanation = '';
                if (!config.forwardingEnabled) {
                    resolution = 'STALL (NO FWD)';
                    explanation = `Forwarding is OFF: ${consumer.id} must stall until ${producer.id} writes ${producer.destReg} back.`;
                }
                else if (isLoad && distance === 1) {
                    resolution = 'STALL + FORWARD';
                    explanation = `${producer.id} loads ${producer.destReg} from memory; ${consumer.id} stalls 1 cycle, then receives ${producer.destReg} via MEM→EX forwarding.`;
                }
                else if (distance === 1) {
                    resolution = 'EX-TO-EX FORWARD';
                    explanation = `${producer.id} computes ${producer.destReg} at the end of EX and forwards directly to ${consumer.id}'s EX stage with 0 stall cycles.`;
                }
                else {
                    resolution = config.stageCount === 5 ? 'MEM-TO-EX FORWARD' : 'EX-TO-EX FORWARD';
                    explanation = `${producer.id} forwards ${producer.destReg} from MEM stage into ${consumer.id}'s EX stage with 0 stall cycles.`;
                }
                edges.push({
                    fromId: producer.id,
                    toId: consumer.id,
                    register: producer.destReg,
                    distance,
                    kind,
                    resolution,
                    explanation,
                });
            }
        }
    }
    return edges;
}
function createInitialRegisters() {
    const regs = {};
    for (let i = 0; i <= 21; i++) {
        regs[`R${i}`] = i === 0 ? 0 : i * 4;
    }
    regs['R2'] = 100; // Base memory pointer
    return regs;
}
function executeInstructionEffect(inst, regs, memory) {
    const getVal = (r) => (r === 'R0' || r === 'X0' ? 0 : regs[r] ?? 0);
    if (inst.category === 'STORE') {
        const val = getVal(inst.srcRegs[0]);
        const addr = getVal(inst.srcRegs[1]) + (inst.imm ?? 0);
        memory.set(addr, val);
        return null;
    }
    if (!inst.destReg || inst.destReg === 'R0' || inst.destReg === 'X0')
        return null;
    const oldVal = getVal(inst.destReg);
    let newVal = oldVal;
    if (inst.category === 'LOAD') {
        const addr = getVal(inst.srcRegs[0]) + (inst.imm ?? 0);
        newVal = memory.get(addr) ?? addr + 16;
    }
    else if (inst.category === 'ALUI') {
        const a = getVal(inst.srcRegs[0]);
        const imm = inst.imm ?? 0;
        if (inst.opcode === 'ADDI')
            newVal = a + imm;
        else if (inst.opcode === 'SUBI')
            newVal = a - imm;
        else if (inst.opcode === 'ANDI')
            newVal = a & imm;
        else if (inst.opcode === 'ORI')
            newVal = a | imm;
        else if (inst.opcode === 'XORI')
            newVal = a ^ imm;
    }
    else if (inst.category === 'ALU') {
        const a = getVal(inst.srcRegs[0]);
        const b = getVal(inst.srcRegs[1]);
        if (inst.opcode === 'ADD')
            newVal = a + b;
        else if (inst.opcode === 'SUB')
            newVal = a - b;
        else if (inst.opcode === 'MUL')
            newVal = a * b;
        else if (inst.opcode === 'AND')
            newVal = a & b;
        else if (inst.opcode === 'OR')
            newVal = a | b;
        else if (inst.opcode === 'XOR')
            newVal = a ^ b;
        else if (inst.opcode === 'SLT')
            newVal = a < b ? 1 : 0;
    }
    regs[inst.destReg] = newVal;
    return { reg: inst.destReg, oldVal, newVal, byInst: inst.id };
}
export function simulateRiscPipeline(sourceCode, userConfig) {
    const config = { ...DEFAULT_CONFIG, ...userConfig };
    const { instructions, labelToIndex, errors } = parseRiscAssembly(sourceCode);
    const dependencies = analyzeDependencies(instructions, config);
    if (instructions.length === 0) {
        return {
            config,
            instructions: [],
            parseErrors: errors.length ? errors : ['Enter at least one valid RISC instruction.'],
            dependencies: [],
            matrix: [],
            cycles: [],
            totalCycles: 0,
            completedInstructions: 0,
            flushedInstructions: 0,
            stallCycles: 0,
            effectiveCPI: 0,
            totalTimeNs: 0,
        };
    }
    const N = instructions.length;
    const maxStageNum = config.stageCount; // 4: IF(1), ID(2), EX(3), MEM/WB(4) | 5: IF(1), ID(2), EX(3), MEM(4), WB(5)
    const stageNumberToLabel = (s) => {
        if (s === 1)
            return 'IF';
        if (s === 2)
            return 'ID';
        if (s === 3)
            return 'EX';
        if (config.stageCount === 4)
            return s === 4 ? 'MEM/WB' : '';
        return s === 4 ? 'MEM' : s === 5 ? 'WB' : '';
    };
    let activeSlots = [];
    let pc = 0;
    let completedCount = 0;
    let flushedCount = 0;
    let stallCycles = 0;
    let branchJumpCount = 0;
    const registers = createInitialRegisters();
    const memory = new Map([
        [100, 42],
        [104, 18],
        [108, 99],
    ]);
    const rawCols = [];
    const cycles = [];
    const MAX_CYCLES = 50;
    for (let cycle = 1; cycle <= MAX_CYCLES; cycle++) {
        if (pc >= N && activeSlots.length === 0)
            break;
        const col = Array(N).fill('');
        const signals = [];
        let hasStall = false;
        let hasFlush = false;
        const flushedIds = [];
        let activeForwarding = null;
        let updatedReg = null;
        let fetchingLabel = 'IDLE';
        // 1. Retire instructions that finished final stage on previous cycle
        const nextSlots = [];
        for (const slot of activeSlots) {
            if (slot.stageNum < maxStageNum) {
                nextSlots.push({ ...slot });
            }
        }
        // Sort oldest instruction first (highest stageNum)
        nextSlots.sort((a, b) => b.stageNum - a.stageNum);
        // Check if an instruction currently in EX (stage 3) is a TAKEN branch resolving at end of EX
        const branchInEx = nextSlots.find((s) => {
            const inst = instructions[s.instIdx];
            return (s.stageNum === 3 &&
                (inst.category === 'BRANCH' || inst.category === 'JUMP') &&
                (inst.category === 'JUMP' || config.branchTaken));
        });
        // Advance instructions from oldest to youngest
        let blockedAtStage2 = false;
        for (const slot of nextSlots) {
            const inst = instructions[slot.instIdx];
            // If branch was in EX last cycle and taken, squash younger instructions in IF (1) and ID (2)
            if (branchInEx && slot.instIdx > branchInEx.instIdx && slot.stageNum <= 2) {
                col[slot.instIdx] = 'FLUSH';
                flushedIds.push(inst.id);
                flushedCount++;
                hasFlush = true;
                slot.stageNum = maxStageNum + 1; // mark squashed
                continue;
            }
            // Check hazard when moving from ID (2) -> EX (3)
            if (slot.stageNum === 2) {
                const olderSlots = nextSlots.filter((o) => o.stageNum > 2 && o.stageNum <= maxStageNum);
                let mustStall = false;
                for (const older of olderSlots) {
                    const prod = instructions[older.instIdx];
                    if (!prod.destReg || prod.destReg === 'R0' || prod.destReg === 'X0')
                        continue;
                    if (!inst.srcRegs.includes(prod.destReg))
                        continue;
                    if (!config.forwardingEnabled) {
                        // Without forwarding, stall until producer finishes WB
                        if (older.stageNum < maxStageNum)
                            mustStall = true;
                    }
                    else {
                        // With forwarding: Load-Use requires 1 stall while LOAD is in EX (stage 3 -> moving to 4)
                        if (prod.category === 'LOAD' && older.stageNum === 3) {
                            mustStall = true;
                        }
                    }
                }
                if (mustStall) {
                    col[slot.instIdx] = 'STALL';
                    hasStall = true;
                    blockedAtStage2 = true;
                    signals.push({
                        tag: 'STALL / HOLD',
                        color: '#FED7AA',
                        text: `${inst.id} (${inst.opcode}) held in stall while waiting for operand dependency.`,
                    });
                    continue;
                }
            }
            // If stage 2 stalled, stage 1 (IF) is also frozen in stall/hold
            if (slot.stageNum === 1 && blockedAtStage2) {
                col[slot.instIdx] = 'STALL';
                signals.push({
                    tag: 'IF FREEZE',
                    color: '#FED7AA',
                    text: `${inst.id} (${inst.opcode}) frozen in IF because ID stage is stalled.`,
                });
                continue;
            }
            // Normal 1-stage advancement
            slot.stageNum += 1;
            const stageLabel = stageNumberToLabel(slot.stageNum);
            col[slot.instIdx] = stageLabel;
            // Detect active forwarding when entering EX (stage 3)
            if (slot.stageNum === 3 && config.forwardingEnabled) {
                const producers = nextSlots.filter((o) => o.stageNum === 4 || o.stageNum === 5);
                for (const prodSlot of producers) {
                    const prod = instructions[prodSlot.instIdx];
                    if (prod.destReg && inst.srcRegs.includes(prod.destReg)) {
                        const path = prodSlot.stageNum === 4 && prod.category !== 'LOAD' ? 'EX->EX' : 'MEM->EX';
                        activeForwarding = {
                            fromInst: prod.id,
                            toInst: inst.id,
                            reg: prod.destReg,
                            path,
                        };
                        signals.push({
                            tag: `FWD ${path}`,
                            color: '#34D399',
                            text: `${prod.id} forwards ${prod.destReg} via ${path} bypass into ${inst.id}'s EX stage.`,
                        });
                        break;
                    }
                }
            }
            // Update live register file when reaching final writeback stage (MEM/WB in 4-stage, WB in 5-stage)
            if (slot.stageNum === maxStageNum) {
                completedCount++;
                const effect = executeInstructionEffect(inst, registers, memory);
                if (effect) {
                    updatedReg = effect;
                    signals.push({
                        tag: `WB ${effect.reg}`,
                        color: '#34D399',
                        text: `${inst.id} writes ${effect.reg} = ${effect.newVal} (was ${effect.oldVal}).`,
                    });
                }
            }
        }
        if (hasStall)
            stallCycles++;
        // Handle branch redirect if branch was in EX last cycle
        if (branchInEx) {
            const bInst = instructions[branchInEx.instIdx];
            const targetIdx = bInst.targetLabel ? labelToIndex.get(bInst.targetLabel) : undefined;
            if (targetIdx !== undefined && branchJumpCount < 3) {
                branchJumpCount++;
                pc = targetIdx;
                signals.unshift({
                    tag: 'BRANCH TAKEN',
                    color: '#FF5A5F',
                    text: `${bInst.id} (${bInst.opcode}) jumps to ${bInst.targetLabel}; squashed ${flushedIds.join(', ')}.`,
                });
            }
        }
        // Fetch next instruction into IF (stage 1) if not stalled
        const cleanedSlots = nextSlots.filter((s) => s.stageNum <= maxStageNum);
        if (!blockedAtStage2 && pc < N) {
            const fetchedInst = instructions[pc];
            cleanedSlots.push({ instIdx: pc, stageNum: 1 });
            col[pc] = 'IF';
            fetchingLabel = `${fetchedInst.id}: ${fetchedInst.opcode}`;
            signals.push({
                tag: 'FETCH (IF)',
                color: '#38BDF8',
                text: `${fetchedInst.id}: ${fetchedInst.raw} fetched into IF.`,
            });
            pc++;
        }
        else if (pc >= N) {
            fetchingLabel = 'DONE';
        }
        activeSlots = cleanedSlots;
        rawCols.push(col);
        // Build stage occupancy map
        const stageOccupants = { IF: 'IDLE', ID: 'IDLE', EX: 'IDLE', MEM: 'IDLE', WB: 'IDLE' };
        for (const s of activeSlots) {
            const instId = instructions[s.instIdx].id;
            if (s.stageNum === 1)
                stageOccupants.IF = instId;
            else if (s.stageNum === 2)
                stageOccupants.ID = instId;
            else if (s.stageNum === 3)
                stageOccupants.EX = instId;
            else if (s.stageNum === 4)
                stageOccupants.MEM = instId;
            else if (s.stageNum === 5)
                stageOccupants.WB = instId;
        }
        let badge = `CYCLE ${cycle} · PIPELINE FLOW`;
        let badgeColor = '#38BDF8';
        let headline = fetchingLabel !== 'DONE' && fetchingLabel !== 'IDLE'
            ? `${fetchingLabel} fetched into IF; active instructions shift right.`
            : 'Draining remaining instructions through final pipeline stages.';
        let explanation = signals.map((s) => s.text).join(' ');
        if (hasFlush) {
            badge = `CYCLE ${cycle} · BRANCH FLUSH`;
            badgeColor = '#FF5A5F';
            headline = `Branch Taken! Flushed ${flushedIds.join(', ')} and fetched target.`;
        }
        else if (hasStall) {
            badge = `CYCLE ${cycle} · STALL GAP`;
            badgeColor = '#FED7AA';
            headline = `Load-Use Hazard: 1-cycle stall bubble inserted before EX.`;
        }
        else if (activeForwarding) {
            badge = `CYCLE ${cycle} · ${activeForwarding.path} BYPASS`;
            badgeColor = '#34D399';
            headline = `${activeForwarding.path} forwards ${activeForwarding.reg} from ${activeForwarding.fromInst} to ${activeForwarding.toInst} (0 stalls).`;
        }
        cycles.push({
            cycle,
            timeNs: cycle * config.clockNs,
            badge,
            badgeColor,
            headline,
            explanation,
            fetchingLabel,
            completedCount,
            hasStall,
            hasFlush,
            flushedIds,
            activeForwarding,
            stageOccupants,
            registers: { ...registers },
            updatedReg,
            signals,
        });
    }
    // Transpose rawCols (cycles x instructions) into matrix (instructions x cycles)
    const totalCycles = rawCols.length;
    const matrix = Array.from({ length: N }, (_, rIdx) => Array.from({ length: totalCycles }, (_, cIdx) => rawCols[cIdx][rIdx] ?? ''));
    const safeCompleted = Math.max(1, completedCount);
    const effectiveCPI = Number((totalCycles / safeCompleted).toFixed(2));
    return {
        config,
        instructions,
        parseErrors: errors,
        dependencies,
        matrix,
        cycles,
        totalCycles,
        completedInstructions: completedCount,
        flushedInstructions: flushedCount,
        stallCycles,
        effectiveCPI,
        totalTimeNs: totalCycles * config.clockNs,
    };
}
