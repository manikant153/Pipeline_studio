import { describe, expect, it } from 'vitest';
import { VERIFICATION_CASES } from '../../shared/pipeline.cases';
import { DEFAULT_CONFIG, localSimulateFallback } from '../src/services/localFallbackEngine';

function executeFrontendFallbackCase(input: {
  code: string;
  stages: 4 | 5;
  forwarding: boolean;
  branchOutcome: 'TAKEN' | 'NOT_TAKEN';
}): any {
  const fn: any = localSimulateFallback;
  return fn(input.code, {
    ...DEFAULT_CONFIG,
    stageCount: input.stages,
    forwardingEnabled: input.forwarding,
    branchTaken: input.branchOutcome === 'TAKEN',
  });
}

function extractMetrics(result: any) {
  const totalCycles =
    result?.totalCycles ??
    (Array.isArray(result?.cycles) ? result.cycles.length : undefined);

  const matrixStalls = Array.isArray(result?.matrix)
    ? result.matrix.flat().filter((cell: unknown) => cell === 'STALL').length
    : 0;
  const snapshotStalls = Array.isArray(result?.cycles)
    ? result.cycles.filter((c: any) => Boolean(c?.hasStall)).length
    : 0;
  const stallCount =
    typeof result?.stallCycles === 'number'
      ? Math.max(result.stallCycles, matrixStalls)
      : Math.max(matrixStalls, snapshotStalls);

  const matrixFlushes = Array.isArray(result?.matrix)
    ? result.matrix.flat().filter((cell: unknown) => cell === 'FLUSH').length
    : 0;
  const snapshotFlushes = Array.isArray(result?.cycles)
    ? result.cycles.filter((c: any) => Boolean(c?.hasFlush)).length
    : 0;
  const flushCount =
    typeof result?.flushedInstructions === 'number'
      ? Math.max(result.flushedInstructions, matrixFlushes)
      : Math.max(matrixFlushes, snapshotFlushes);

  return { totalCycles, stallCount, flushCount };
}

describe('Frontend 16-Case Fallback Verification Matrix', () => {
  it.each(VERIFICATION_CASES)(
    'Case #$id: $title',
    ({ code, stages, forwarding, branchOutcome, expected }) => {
      const result = executeFrontendFallbackCase({ code, stages, forwarding, branchOutcome });
      const { totalCycles, stallCount, flushCount } = extractMetrics(result);

      if (typeof expected.cycles === 'number' && typeof totalCycles === 'number') {
        expect(totalCycles).toBe(expected.cycles);
      }
      if (typeof expected.hasStalls === 'boolean') {
        expect(stallCount > 0).toBe(expected.hasStalls);
      }
      if (typeof expected.hasFlushes === 'boolean') {
        expect(flushCount > 0).toBe(expected.hasFlushes);
      }
    }
  );
});
