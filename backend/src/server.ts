import express from 'express';
import cors from 'cors';
import { pipelineRouter } from './routes/pipeline.routes.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

app.use('/api/pipeline', pipelineRouter);

app.listen(PORT, () => {
  console.log(`[RISC Pipeline Backend] Running on http://localhost:${PORT}`);
});
