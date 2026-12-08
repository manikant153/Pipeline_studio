import { Request, Response } from 'express';
import { PipelineConfig, SimulateRequestDTO } from '../../../shared/pipeline.contract.js';
import { DEFAULT_CONFIG, PRESET_QUESTIONS, simulateRiscPipeline } from '../engine/pipelineSimulator.js';

function sanitizeConfig(raw: unknown): PipelineConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONFIG };
  const input = raw as Partial<PipelineConfig>;

  const stageCount =
    input.stageCount === 4 || input.stageCount === 5 ? input.stageCount : DEFAULT_CONFIG.stageCount;
  const clockNs =
    typeof input.clockNs === 'number' &&
    Number.isFinite(input.clockNs) &&
    input.clockNs > 0 &&
    input.clockNs <= 1000
      ? input.clockNs
      : DEFAULT_CONFIG.clockNs;
  const forwardingEnabled =
    typeof input.forwardingEnabled === 'boolean'
      ? input.forwardingEnabled
      : DEFAULT_CONFIG.forwardingEnabled;
  const branchTaken =
    typeof input.branchTaken === 'boolean' ? input.branchTaken : DEFAULT_CONFIG.branchTaken;
  const branchResolveStage =
    input.branchResolveStage === 'ID' || input.branchResolveStage === 'EX'
      ? input.branchResolveStage
      : DEFAULT_CONFIG.branchResolveStage;

  return {
    stageCount,
    clockNs,
    forwardingEnabled,
    branchTaken,
    branchResolveStage,
  };
}

export function getHealth(_req: Request, res: Response): void {
  res.json({
    status: 'ok',
    service: 'risc-pipeline-backend',
    timestamp: new Date().toISOString(),
  });
}

export function getPresets(_req: Request, res: Response): void {
  res.json({ presets: PRESET_QUESTIONS });
}

export function postSimulate(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Partial<SimulateRequestDTO>;

  if (body.sourceCode !== undefined && typeof body.sourceCode !== 'string') {
    res.status(400).json({ error: 'sourceCode must be a string.' });
    return;
  }

  const sourceCode =
    typeof body.sourceCode === 'string' ? body.sourceCode : PRESET_QUESTIONS[0].sourceCode;
  if (sourceCode.length > 50_000) {
    res.status(400).json({ error: 'sourceCode exceeds maximum allowed size (50KB).' });
    return;
  }

  const config = sanitizeConfig(body.config);
  const result = simulateRiscPipeline(sourceCode, config);
  res.json(result);
}