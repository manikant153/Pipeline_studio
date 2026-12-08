import { describe, expect, it } from 'vitest';
import {
  PRESET_QUESTIONS,
  parseRiscAssembly,
  simulateRiscPipeline,
} from '../src/engine/pipelineSimulator.js';

describe('RISC Pipeline Backend Simulator', () => {
  it('simulates Q1 with 1 load-use stall, forwarding, and 2-instruction EX branch flush', () => {
    const res = simulateRiscPipeline(PRESET_QUESTIONS[0].sourceCode, PRESET_QUESTIONS[0].config);
    expect(res.parseErrors).toEqual([]);
    expect(res.stallCycles).toBe(1);
    expect(res.flushedInstructions).toBe(2);
    expect(res.completedInstructions).toBe(7);
  });

  it('supports branchResolveStage ID (1 flush) vs EX (2 flushes)', () => {
    const idRes = simulateRiscPipeline(PRESET_QUESTIONS[0].sourceCode, {
      ...PRESET_QUESTIONS[0].config,
      branchResolveStage: 'ID',
    });
    const exRes = simulateRiscPipeline(PRESET_QUESTIONS[0].sourceCode, {
      ...PRESET_QUESTIONS[0].config,
      branchResolveStage: 'EX',
    });

    expect(idRes.flushedInstructions).toBe(1);
    expect(exRes.flushedInstructions).toBe(2);
    expect(idRes.totalCycles).toBeLessThan(exRes.totalCycles);
  });

  it('handles load-use stall in Q3 and persists SW result to memory', () => {
    const res = simulateRiscPipeline(PRESET_QUESTIONS[2].sourceCode, PRESET_QUESTIONS[2].config);
    expect(res.parseErrors).toEqual([]);
    expect(res.stallCycles).toBe(1);
    expect(res.completedInstructions).toBe(5);

    // R1 = Mem[100] = 42, R3 = Mem[104] = 18 => R4 = 60, R6 = 24 => R5 = 36 => Mem[108] = 36
    expect(res.finalMemory[108]).toBe(36);
  });

  it('increases stall cycles when forwarding is disabled', () => {
    const fwdOn = simulateRiscPipeline(PRESET_QUESTIONS[1].sourceCode, {
      stageCount: 5,
      forwardingEnabled: true,
    });
    const fwdOff = simulateRiscPipeline(PRESET_QUESTIONS[1].sourceCode, {
      stageCount: 5,
      forwardingEnabled: false,
    });

    expect(fwdOn.stallCycles).toBe(0);
    expect(fwdOff.stallCycles).toBeGreaterThan(0);
  });

  it('keeps R0 hard-wired to 0 even when targeted as destination register', () => {
    const code = `ADDI R0, R0, 99
ADD R1, R0, R0`;
    const res = simulateRiscPipeline(code);
    const lastSnap = res.cycles[res.cycles.length - 1];
    expect(lastSnap.registers['R0']).toBe(0);
    expect(lastSnap.registers['R1']).toBe(0);
  });

  it('reports syntax errors for undefined labels, invalid immediates, and missing jump targets', () => {
    const badCode = `ADDI R1, R0, NOT_A_NUM
BEQ R1, R0, MISSING_TARGET
JMP`;
    const parsed = parseRiscAssembly(badCode);
    expect(parsed.errors.length).toBe(3);
    expect(parsed.errors[0]).toContain('must be a valid number');
    expect(parsed.errors[1]).toContain('requires a target LABEL');
    expect(parsed.errors[2]).toContain('undefined label "MISSING_TARGET"');
  });
});