import { Request, Response } from 'express';
import { SimulateRequestDTO } from '../../../shared/pipeline.contract.js';
import { DEFAULT_CONFIG, PRESET_QUESTIONS, simulateRiscPipeline } from '../engine/pipelineSimulator.js';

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
  const body = req.body as Partial<SimulateRequestDTO>;
  const sourceCode = typeof body.sourceCode === 'string' ? body.sourceCode : PRESET_QUESTIONS[0].sourceCode;
  const config = { ...DEFAULT_CONFIG, ...(body.config ?? {}) };

  const result = simulateRiscPipeline(sourceCode, config);
  res.json(result);
}