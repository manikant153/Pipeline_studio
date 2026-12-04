import { DEFAULT_CONFIG, PRESET_QUESTIONS, simulateRiscPipeline } from '../engine/pipelineSimulator.js';
export function getHealth(_req, res) {
    res.json({
        status: 'ok',
        service: 'risc-pipeline-backend',
        timestamp: new Date().toISOString(),
    });
}
export function getPresets(_req, res) {
    res.json({ presets: PRESET_QUESTIONS });
}
export function postSimulate(req, res) {
    const body = req.body;
    const sourceCode = typeof body.sourceCode === 'string' ? body.sourceCode : PRESET_QUESTIONS[0].sourceCode;
    const config = { ...DEFAULT_CONFIG, ...(body.config ?? {}) };
    const result = simulateRiscPipeline(sourceCode, config);
    res.json(result);
}
