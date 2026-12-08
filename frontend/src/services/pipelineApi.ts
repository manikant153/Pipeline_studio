import {
  PipelineConfig,
  PipelineSimulationResult,
  PresetQuestionDTO,
} from '../../../shared/pipeline.contract';
import { localSimulateFallback, LOCAL_PRESETS } from './localFallbackEngine';

const RAW_API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const API_BASE = `${RAW_API_URL}/api/pipeline`;

export async function fetchSimulationFromBackend(
  sourceCode: string,
  config: PipelineConfig
): Promise<{ result: PipelineSimulationResult; source: 'backend-api' | 'local-fallback' }> {
  try {
    const res = await fetch(`${API_BASE}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceCode, config }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as PipelineSimulationResult;
    return { result: data, source: 'backend-api' };
  } catch {
    return {
      result: localSimulateFallback(sourceCode, config),
      source: 'local-fallback',
    };
  }
}

export async function fetchPresetsFromBackend(): Promise<PresetQuestionDTO[]> {
  try {
    const res = await fetch(`${API_BASE}/presets`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { presets: PresetQuestionDTO[] };
    return data.presets;
  } catch {
    return LOCAL_PRESETS;
  }
}