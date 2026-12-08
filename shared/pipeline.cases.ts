export type StageCount = 4 | 5;
export type BranchOutcome = 'TAKEN' | 'NOT_TAKEN';

export interface VerificationCase {
  id: number;
  title: string;
  code: string;
  stages: StageCount;
  forwarding: boolean;
  branchOutcome: BranchOutcome;
  expected: {
    cycles?: number;
    hasStalls?: boolean;
    hasFlushes?: boolean;
    knownQuirk?: string;
  };
}

export const VERIFICATION_CASES: VerificationCase[] = [
  {
    id: 1,
    title: '4-stage basic ALU chain',
    stages: 4,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 2\nADDI R2, R0, 3\nADD  R3, R1, R2\nSUB  R4, R3, R1",
    expected: { hasStalls: false, hasFlushes: false },
  },
  {
    id: 2,
    title: '4-stage RAW hazard with forwarding ON',
    stages: 4,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 5\nADD  R2, R1, R1\nADD  R3, R2, R1",
    expected: { hasFlushes: false },
  },
  {
    id: 3,
    title: '4-stage RAW hazard with forwarding OFF',
    stages: 4,
    forwarding: false,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 5\nADD  R2, R1, R1\nADD  R3, R2, R1",
    expected: { hasFlushes: false },
  },
  {
    id: 4,
    title: '4-stage load-use hazard',
    stages: 4,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "LW   R1, 0(R0)\nADD  R2, R1, R1\nSUB  R3, R2, R1",
    expected: { hasFlushes: false },
  },
  {
    id: 5,
    title: '4-stage branch taken flush',
    stages: 4,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 1\nADDI R2, R0, 1\nBEQ  R1, R2, TARGET\nADD  R3, R1, R2\nTARGET:\nADDI R4, R0, 7",
    expected: { hasFlushes: true },
  },
  {
    id: 6,
    title: '4-stage branch not taken',
    stages: 4,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 1\nADDI R2, R0, 2\nBEQ  R1, R2, TARGET\nADD  R3, R1, R2\nTARGET:\nADDI R4, R0, 7",
    expected: {},
  },
  {
    id: 7,
    title: '5-stage ALU forwarding chain',
    stages: 5,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 4\nADDI R2, R0, 6\nADD  R3, R1, R2\nSUB  R4, R3, R1",
    expected: { hasStalls: false, hasFlushes: false },
  },
  {
    id: 8,
    title: '5-stage load-use stall & forwarding',
    stages: 5,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "LW   R1, 0(R0)\nADD  R2, R1, R1\nADD  R3, R2, R1",
    expected: { hasStalls: true, hasFlushes: false },
  },
  {
    id: 9,
    title: '5-stage load + store forwarding',
    stages: 5,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "LW   R1, 0(R0)\nADDI R2, R1, 5\nSW   R2, 4(R0)",
    expected: { hasStalls: true, hasFlushes: false },
  },
  {
    id: 10,
    title: '5-stage unconditional jump flush',
    stages: 5,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 1\nJ    SKIP\nADDI R2, R0, 2\nSKIP:\nADDI R3, R0, 3",
    expected: { hasFlushes: true },
  },
  {
    id: 11,
    title: '5-stage BNE taken flush & target fetch',
    stages: 5,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 4\nADDI R2, R0, 9\nBNE  R1, R2, SKIP\nADD  R3, R1, R2\nSUB  R4, R3, R1\nSKIP:\nADDI R5, R0, 55",
    expected: { cycles: 11, hasFlushes: true },
  },
  {
    id: 12,
    title: '5-stage BNE with R1==R2 & Branch: NOT TAKEN',
    stages: 5,
    forwarding: true,
    branchOutcome: 'NOT_TAKEN',
    code: "ADDI R1, R0, 4\nADDI R2, R0, 4\nBNE  R1, R2, SKIP\nADD  R3, R1, R2\nSUB  R4, R3, R1\nSKIP:\nADDI R5, R0, 55",
    expected: {
      cycles: 11,
      hasFlushes: false,
      knownQuirk: 'Flushes even when R1==R2 / NOT_TAKEN',
    },
  },
  {
    id: 13,
    title: '5-stage LW immediately before dependent BEQ',
    stages: 5,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "LW   R1, 0(R0)\nADDI R2, R0, 0\nBEQ  R1, R2, TARGET\nADD  R3, R1, R2\nTARGET:\nADDI R4, R0, 99",
    expected: {
      cycles: 11,
      hasStalls: false,
      knownQuirk: 'No stall inserted before BEQ reads LW result',
    },
  },
  {
    id: 14,
    title: '5-stage back-to-back control hazards (BEQ then J)',
    stages: 5,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 2\nADDI R2, R0, 2\nBEQ  R1, R2, SKIP_ONE\nJ    FINAL\nSKIP_ONE:\nADDI R3, R0, 10\nFINAL:\nADDI R4, R0, 20",
    expected: { cycles: 12, hasFlushes: true },
  },
  {
    id: 15,
    title: '5-stage backward loop with flushes & re-entry',
    stages: 5,
    forwarding: true,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 3\nADDI R2, R0, 0\nLOOP:\nADDI R2, R2, 1\nSUBI R1, R1, 1\nBNE  R1, R0, LOOP\nADD  R3, R2, R0",
    expected: { cycles: 26, hasFlushes: true },
  },
  {
    id: 16,
    title: '5-stage Forwarding: OFF on back-to-back ALU RAW chain',
    stages: 5,
    forwarding: false,
    branchOutcome: 'TAKEN',
    code: "ADDI R1, R0, 10\nADD  R2, R1, R1\nSUB  R3, R2, R1\nAND  R4, R3, R2",
    expected: { cycles: 15, hasStalls: true },
  },
];

