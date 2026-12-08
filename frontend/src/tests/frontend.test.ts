import { beforeEach, describe, expect, it } from 'vitest';
import { simulateRiscPipeline } from '../../../backend/src/engine/pipelineSimulator';
import { LOCAL_PRESETS, localSimulateFallback } from '../services/localFallbackEngine';
import { usePipelineStore } from '../store/usePipelineStore';

describe('Frontend Engine Parity & Zustand Store', () => {
  beforeEach(() => {
    usePipelineStore.getState().resetSim();
  });

  it('maintains 100% parity between localFallbackEngine and backend pipelineSimulator', () => {
    for (const preset of LOCAL_PRESETS) {
      const localRes = localSimulateFallback(preset.sourceCode, preset.config);
      const backendRes = simulateRiscPipeline(preset.sourceCode, preset.config);
      expect(localRes).toEqual(backendRes);
    }
  });

  it('steps cycles forward, backward, and resets cleanly in Zustand store', () => {
    const store = usePipelineStore.getState();
    expect(store.currentCycle).toBe(1);

    store.stepForward();
    expect(usePipelineStore.getState().currentCycle).toBe(2);
    expect(usePipelineStore.getState().maxReachedCycle).toBe(2);

    store.stepBack();
    expect(usePipelineStore.getState().currentCycle).toBe(1);

    store.resetSim();
    expect(usePipelineStore.getState().currentCycle).toBe(1);
    expect(usePipelineStore.getState().maxReachedCycle).toBe(1);
  });

  it('scores quiz predictions accurately against the next cycle snapshot', () => {
    const store = usePipelineStore.getState();
    const nextSnap = store.simulation.cycles[1];
    const expectedGuess = nextSnap.hasFlush
      ? 'FLUSH'
      : nextSnap.hasStall
      ? 'STALL'
      : nextSnap.activeForwarding
      ? 'FORWARD'
      : 'FLOW';

    store.submitQuizGuess(expectedGuess);
    const updated = usePipelineStore.getState();
    expect(updated.currentCycle).toBe(2);
    expect(updated.quizScore).toEqual({ correct: 1, total: 1 });
    expect(updated.lastQuizFeedback?.isCorrect).toBe(true);
  });
});