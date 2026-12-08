import {
  PipelineConfig,
  PipelineSimulationResult,
  PresetQuestionDTO,
} from '../../../shared/pipeline.contract';
import {
  DEFAULT_CONFIG,
  PRESET_QUESTIONS,
  parseRiscAssembly,
  simulateRiscPipeline,
} from '../../../backend/src/engine/pipelineSimulator';

export { DEFAULT_CONFIG, parseRiscAssembly };

export const LOCAL_PRESETS: PresetQuestionDTO[] = PRESET_QUESTIONS;

export function localSimulateFallback(
  sourceCode: string,
  userConfig?: Partial<PipelineConfig>
): PipelineSimulationResult {
  return simulateRiscPipeline(sourceCode, userConfig);
}