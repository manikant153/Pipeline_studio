import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, PRESET_QUESTIONS, simulatePipeline } from '../src/engine/simulator.js';

describe('Backend RISC Pipeline Engine', () => {
  it('solves the Module 6 question with 13 cycles, 7 completed, CPI 1.86, 26 ns', () => {
    const res = simulatePipeline(PRESET_QUESTIONS[0].sourceCode, DEFAULT_CONFIG);
    expect(res.totalCycles).toBe(13);
    expect(res.completedInstructions).toBe(7);
    expect(res.flushedInstructions).toBe(2);
    expect(res.effectiveCPI).toBe(1.86);
    expect(res.totalTimeNs).toBe(26);
  });
});
