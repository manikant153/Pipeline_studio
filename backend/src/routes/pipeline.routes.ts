import { Router } from 'express';
import { getHealth, getPresets, postSimulate } from '../controllers/pipeline.controller.js';

export const pipelineRouter = Router();

pipelineRouter.get('/health', getHealth);
pipelineRouter.get('/presets', getPresets);
pipelineRouter.post('/simulate', postSimulate);
