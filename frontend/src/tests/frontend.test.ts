import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, LOCAL_PRESETS, localSimulateFallback } from '../services/localFallbackEngine';

describe('Frontend Fallback & State Engine', () => {
  it('computes identical 13-cycle results when offline', () => {
    const res = localSimulateFallback(LOCAL_PRESETS[0].sourceCode, DEFAULT_CONFIG);
    expect(res.totalCycles).toBe(13);
    expect(res.effectiveCPI).toBe(1.86);
  });
});
