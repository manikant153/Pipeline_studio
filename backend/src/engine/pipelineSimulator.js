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
function parseMemoryOperand(tokens, startIdx) {
    const memOperand = tokens[startIdx];
    if (!memOperand)
        return null;
    const parenMatch = memOperand.match(/^(-?\d+)?\(([^)]+)\)$/);
    if (parenMatch) {
        const imm = parenMatch[1] !== undefined ? Number(parenMatch[1]) : 0;
        const baseReg = normalizeReg(parenMatch[2]);
        if (Number.isNaN(imm) || !baseReg)
            return null;
        return { baseReg, imm };
    }
    if (tokens[startIdx + 1] !== undefined) {
        const baseReg = normalizeReg(memOperand);
        const imm = Number(tokens[startIdx + 1]);
        if (!baseReg || Number.isNaN(imm))
            return null;
        return { baseReg, imm };
    }
    return null;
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
            if (!lbl || !/^[A-Z_][A-Z0-9_]*$/.test(lbl)) {
                errors.push(`Line ${lineNum}: Invalid label "${parts[0].trim()}"`);
                return;
            }
            if (labelToIndex.has(lbl)) {
                errors.push(`Line ${lineNum}: Duplicate label "${lbl}"`);
                return;
            }
            pendingLabel = lbl;
            labelToIndex.set(lbl, instructions.length);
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
            const imm = Number(tokens[3]);
            if (Number.isNaN(imm)) {
                errors.push(`Line ${lineNum}: ${opcode} immediate "${tokens[3]}" must be a valid number`);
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
                imm,
            });
            return;
        }
        if (['LW', 'LD', 'LB'].includes(opcode)) {
            if (tokens.length < 3) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rd, offset(Rs) (e.g., LW R1, 0(R2))`);
                return;
            }
            const destReg = normalizeReg(tokens[1]);
            const parsedMem = parseMemoryOperand(tokens, 2);
            if (!destReg || !parsedMem) {
                errors.push(`Line ${lineNum}: Invalid memory operand in "${rest}" (expected e.g. 0(R2))`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'LOAD',
                destReg,
                srcRegs: [parsedMem.baseReg],
                imm: parsedMem.imm,
            });
            return;
        }
        if (['SW', 'SD', 'SB'].includes(opcode)) {
            if (tokens.length < 3) {
                errors.push(`Line ${lineNum}: ${opcode} requires Rs, offset(Rd) (e.g., SW R5, 8(R2))`);
                return;
            }
            const valReg = normalizeReg(tokens[1]);
            const parsedMem = parseMemoryOperand(tokens, 2);
            if (!valReg || !parsedMem) {
                errors.push(`Line ${lineNum}: Invalid memory operand in "${rest}" (expected e.g. 8(R2))`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'STORE',
                destReg: null,
                srcRegs: [valReg, parsedMem.baseReg],
                imm: parsedMem.imm,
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
            if (tokens.length < 2 || !tokens[1].trim()) {
                errors.push(`Line ${lineNum}: ${opcode} requires a target LABEL`);
                return;
            }
            instructions.push({
                id,
                lineNumber: lineNum,
                raw: rest,
                label,
                opcode,
                category: 'JUMP',
                destReg: null,
                srcRegs: [],
                targetLabel: tokens[1].toUpperCase(),
            });
            return;
        }
        errors.push(`Line ${lineNum}: Unsupported instruction "${opcode}"`);
    });
    for (const inst of instructions) {
        if ((inst.category === 'BRANCH' || inst.category === 'JUMP') && inst.targetLabel) {
            if (!labelToIndex.has(inst.targetLabel)) {
                errors.push(`Line ${inst.lineNumber}: ${inst.opcode} references undefined label "${inst.targetLabel}"`);
            }
        }
    }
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
    regs['R2'] = 100;
    return regs;
}
function serializeMemory(memory) {
    const out = {};
    const sortedAddrs = Array.from(memory.keys()).sort((a, b) => a - b);
    for (const addr of sortedAddrs) {
        out[addr] = memory.get(addr);
    }
    return out;
}
function executeInstructionEffect(inst, regs, memory) {
    const getVal = (r) => (r === 'R0' || r === 'X0' ? 0 : regs[r] ?? 0);
    if (inst.category === 'STORE') {
        const val = getVal(inst.srcRegs[0]);
        const addr = getVal(inst.srcRegs[1]) + (inst.imm ?? 0);
        const oldVal = memory.has(addr) ? memory.get(addr) : null;
        memory.set(addr, val);
        return {
            updatedReg: null,
            updatedMem: { addr, oldVal, newVal: val, byInst: inst.id },
        };
    }
    if (!inst.destReg || inst.destReg === 'R0' || inst.destReg === 'X0') {
        return { updatedReg: null, updatedMem: null };
    }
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
    return {
        updatedReg: { reg: inst.destReg, oldVal, newVal, byInst: inst.id },
        updatedMem: null,
    };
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
            finalMemory: { 100: 42, 104: 18, 108: 99 },
            totalCycles: 0,
            completedInstructions: 0,
            flushedInstructions: 0,
            stallCycles: 0,
            effectiveCPI: 0,
            totalTimeNs: 0,
        };
    }
    const N = instructions.length;
    const maxStageNum = config.stageCount;
    const resolveStageNum = config.branchResolveStage === 'ID' ? 2 : 3;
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
    let prevCycleEndSlots = [];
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
        const forwardingEvents = [];
        let updatedReg = null;
        let updatedMem = null;
        let fetchingLabel = 'IDLE';
        const nextSlots = [];
        for (const slot of activeSlots) {
            if (slot.stageNum < maxStageNum) {
                nextSlots.push({ ...slot });
            }
        }
        const stageBeforeStep = new Map(nextSlots.map((s) => [s.instIdx, s.stageNum]));
        nextSlots.sort((a, b) => b.stageNum - a.stageNum);
        const resolvedBranch = nextSlots.find((s) => {
            const inst = instructions[s.instIdx];
            const isControl = inst.category === 'BRANCH' || inst.category === 'JUMP';
            const isTaken = inst.category === 'JUMP' || config.branchTaken;
            const targetIdx = inst.targetLabel ? labelToIndex.get(inst.targetLabel) : undefined;
            return (s.stageNum === resolveStageNum &&
                isControl &&
                isTaken &&
                targetIdx !== undefined &&
                branchJumpCount < 3);
        });
        let blockedAtStage2 = false;
        for (const slot of nextSlots) {
            const inst = instructions[slot.instIdx];
            const prevStage = stageBeforeStep.get(slot.instIdx) ?? slot.stageNum;
            if (resolvedBranch &&
                slot.instIdx > resolvedBranch.instIdx &&
                prevStage < resolveStageNum) {
                col[slot.instIdx] = 'FLUSH';
                flushedIds.push(inst.id);
                flushedCount++;
                hasFlush = true;
                slot.stageNum = maxStageNum + 1;
                continue;
            }
            if (prevStage === 2) {
                const olderSlots = nextSlots.filter((o) => {
                    const oPrev = stageBeforeStep.get(o.instIdx) ?? o.stageNum;
                    return oPrev > 2 && oPrev <= maxStageNum;
                });
                let mustStall = false;
                for (const older of olderSlots) {
                    const oPrev = stageBeforeStep.get(older.instIdx) ?? older.stageNum;
                    const prod = instructions[older.instIdx];
                    if (!prod.destReg || prod.destReg === 'R0' || prod.destReg === 'X0')
                        continue;
                    if (!inst.srcRegs.includes(prod.destReg))
                        continue;
                    if (!config.forwardingEnabled) {
                        if (oPrev < maxStageNum)
                            mustStall = true;
                    }
                    else {
                        if (prod.category === 'LOAD' && oPrev === 3) {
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
            if (prevStage === 1 && blockedAtStage2) {
                col[slot.instIdx] = 'STALL';
                signals.push({
                    tag: 'IF FREEZE',
                    color: '#FED7AA',
                    text: `${inst.id} (${inst.opcode}) frozen in IF because ID stage is stalled.`,
                });
                continue;
            }
            slot.stageNum += 1;
            const stageLabel = stageNumberToLabel(slot.stageNum);
            col[slot.instIdx] = stageLabel;
            if (slot.stageNum === 3 && config.forwardingEnabled) {
                const matchedRegs = new Set();
                const activeProducers = nextSlots.filter((o) => {
                    const oPrev = stageBeforeStep.get(o.instIdx) ?? o.stageNum;
                    return oPrev === 3 || oPrev === 4;
                });
                for (const prodSlot of activeProducers) {
                    const oPrev = stageBeforeStep.get(prodSlot.instIdx) ?? prodSlot.stageNum;
                    const prod = instructions[prodSlot.instIdx];
                    if (prodSlot.instIdx < slot.instIdx &&
                        prod.destReg &&
                        prod.destReg !== 'R0' &&
                        prod.destReg !== 'X0' &&
                        inst.srcRegs.includes(prod.destReg) &&
                        !matchedRegs.has(prod.destReg)) {
                        matchedRegs.add(prod.destReg);
                        const path = oPrev === 3 && prod.category !== 'LOAD' ? 'EX->EX' : 'MEM->EX';
                        const evt = {
                            fromInst: prod.id,
                            toInst: inst.id,
                            reg: prod.destReg,
                            path,
                        };
                        forwardingEvents.push(evt);
                        signals.push({
                            tag: `FWD ${path}`,
                            color: '#34D399',
                            text: `${prod.id} forwards ${prod.destReg} via ${path} bypass into ${inst.id}'s EX stage.`,
                        });
                    }
                }
                const prevMemProducers = prevCycleEndSlots.filter((o) => o.stageNum === 4);
                for (const prodSlot of prevMemProducers) {
                    const prod = instructions[prodSlot.instIdx];
                    if (prodSlot.instIdx < slot.instIdx &&
                        prod.destReg &&
                        prod.destReg !== 'R0' &&
                        prod.destReg !== 'X0' &&
                        inst.srcRegs.includes(prod.destReg) &&
                        !matchedRegs.has(prod.destReg)) {
                        matchedRegs.add(prod.destReg);
                        const evt = {
                            fromInst: prod.id,
                            toInst: inst.id,
                            reg: prod.destReg,
                            path: 'MEM->EX',
                        };
                        forwardingEvents.push(evt);
                        signals.push({
                            tag: 'FWD MEM->EX',
                            color: '#34D399',
                            text: `${prod.id} forwards ${prod.destReg} via MEM->EX bypass into ${inst.id}'s EX stage.`,
                        });
                    }
                }
            }
            if (slot.stageNum === maxStageNum) {
                completedCount++;
                const effect = executeInstructionEffect(inst, registers, memory);
                if (effect.updatedReg) {
                    updatedReg = effect.updatedReg;
                    signals.push({
                        tag: `WB ${effect.updatedReg.reg}`,
                        color: '#34D399',
                        text: `${inst.id} writes ${effect.updatedReg.reg} = ${effect.updatedReg.newVal} (was ${effect.updatedReg.oldVal}).`,
                    });
                }
                if (effect.updatedMem) {
                    updatedMem = effect.updatedMem;
                    signals.push({
                        tag: `MEM[${effect.updatedMem.addr}]`,
                        color: '#A78BFA',
                        text: `${inst.id} stores ${effect.updatedMem.newVal} into Mem[${effect.updatedMem.addr}].`,
                    });
                }
            }
        }
        if (hasStall)
            stallCycles++;
        if (resolvedBranch) {
            const bInst = instructions[resolvedBranch.instIdx];
            const targetIdx = labelToIndex.get(bInst.targetLabel);
            branchJumpCount++;
            pc = targetIdx;
            signals.unshift({
                tag: 'BRANCH TAKEN',
                color: '#FF5A5F',
                text: `${bInst.id} (${bInst.opcode}) resolved in ${config.branchResolveStage} and jumps to ${bInst.targetLabel}${flushedIds.length ? `; squashed ${flushedIds.join(', ')}` : ''}.`,
            });
        }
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
        prevCycleEndSlots = nextSlots
            .filter((s) => s.stageNum >= 1 && s.stageNum <= maxStageNum)
            .map((s) => ({ ...s }));
        activeSlots = cleanedSlots;
        rawCols.push(col);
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
        const activeForwarding = forwardingEvents[0] ?? null;
        let badge = `CYCLE ${cycle} · PIPELINE FLOW`;
        let badgeColor = '#38BDF8';
        let headline = fetchingLabel !== 'DONE' && fetchingLabel !== 'IDLE'
            ? `${fetchingLabel} fetched into IF; active instructions shift right.`
            : 'Draining remaining instructions through final pipeline stages.';
        const explanation = signals.map((s) => s.text).join(' ');
        if (hasFlush || resolvedBranch) {
            badge = `CYCLE ${cycle} · BRANCH FLUSH`;
            badgeColor = '#FF5A5F';
            headline = flushedIds.length
                ? `Branch Taken (${config.branchResolveStage})! Flushed ${flushedIds.join(', ')} and fetched target.`
                : `Branch Taken (${config.branchResolveStage})! Fetched target instruction.`;
        }
        else if (hasStall) {
            badge = `CYCLE ${cycle} · STALL GAP`;
            badgeColor = '#FED7AA';
            headline = `Data Hazard: 1-cycle stall bubble inserted before EX.`;
        }
        else if (forwardingEvents.length > 0) {
            badge = `CYCLE ${cycle} · ${activeForwarding.path} BYPASS`;
            badgeColor = '#34D399';
            headline =
                forwardingEvents
                    .map((f) => `${f.path} forwards ${f.reg} (${f.fromInst} → ${f.toInst})`)
                    .join(' & ') + ' (0 stalls).';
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
            hasFlush: hasFlush || Boolean(resolvedBranch),
            flushedIds,
            activeForwarding,
            forwardingEvents,
            stageOccupants,
            registers: { ...registers },
            memory: serializeMemory(memory),
            updatedReg,
            updatedMem,
            signals,
        });
    }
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
        finalMemory: serializeMemory(memory),
        totalCycles,
        completedInstructions: completedCount,
        flushedInstructions: flushedCount,
        stallCycles,
        effectiveCPI,
        totalTimeNs: totalCycles * config.clockNs,
    };
}
