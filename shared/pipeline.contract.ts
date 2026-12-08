export type PipelineStage =
  | 'IF'
  | 'ID'
  | 'EX'
  | 'MEM'
  | 'WB'
  | 'MEM/WB'
  | 'STALL'
  | 'FLUSH'
  | '';

export type PipelineStageCount = 4 | 5;

export interface PipelineConfig {
  stageCount: PipelineStageCount;
  clockNs: number;
  forwardingEnabled: boolean;
  branchTaken: boolean;
  branchResolveStage: 'ID' | 'EX';
}

export interface ParsedInstruction {
  id: string;
  lineNumber: number;
  raw: string;
  label?: string;
  opcode: string;
  category: 'ALU' | 'ALUI' | 'LOAD' | 'STORE' | 'BRANCH' | 'JUMP' | 'NOP';
  destReg: string | null;
  srcRegs: string[];
  imm?: number;
  targetLabel?: string;
}

export interface DependencyEdge {
  fromId: string;
  toId: string;
  register: string;
  distance: number;
  kind: 'LOAD-USE' | 'ALU-ALU' | 'ALU-BRANCH';
  resolution: 'EX-TO-EX FORWARD' | 'MEM-TO-EX FORWARD' | 'STALL + FORWARD' | 'STALL (NO FWD)';
  explanation: string;
}

export interface ForwardingEvent {
  fromInst: string;
  toInst: string;
  reg: string;
  path: 'EX->EX' | 'MEM->EX';
}

export interface CycleSignal {
  tag: string;
  color: string;
  text: string;
}

export interface CycleSnapshot {
  cycle: number;
  timeNs: number;
  badge: string;
  badgeColor: string;
  headline: string;
  explanation: string;
  fetchingLabel: string;
  completedCount: number;
  hasStall: boolean;
  hasFlush: boolean;
  flushedIds: string[];
  activeForwarding: ForwardingEvent | null;
  forwardingEvents: ForwardingEvent[];
  stageOccupants: {
    IF: string;
    ID: string;
    EX: string;
    MEM: string;
    WB: string;
  };
  registers: Record<string, number>;
  memory: Record<number, number>;
  updatedReg: { reg: string; oldVal: number; newVal: number; byInst: string } | null;
  updatedMem: { addr: number; oldVal: number | null; newVal: number; byInst: string } | null;
  signals: CycleSignal[];
}

export interface PipelineSimulationResult {
  config: PipelineConfig;
  instructions: ParsedInstruction[];
  parseErrors: string[];
  dependencies: DependencyEdge[];
  matrix: PipelineStage[][];
  cycles: CycleSnapshot[];
  finalMemory: Record<number, number>;
  totalCycles: number;
  completedInstructions: number;
  flushedInstructions: number;
  stallCycles: number;
  effectiveCPI: number;
  totalTimeNs: number;
}

export interface PresetQuestionDTO {
  id: string;
  title: string;
  description: string;
  config: PipelineConfig;
  sourceCode: string;
}

export interface SimulateRequestDTO {
  sourceCode: string;
  config?: Partial<PipelineConfig>;
}