import { create } from 'zustand';
import {
  PipelineConfig,
  PipelineSimulationResult,
  PresetQuestionDTO,
} from '../../../shared/pipeline.contract';
import {
  DEFAULT_CONFIG,
  LOCAL_PRESETS,
  localSimulateFallback,
} from '../services/localFallbackEngine';
import {
  fetchPresetsFromBackend,
  fetchSimulationFromBackend,
} from '../services/pipelineApi';

export type StudioTab =
  | 'visualizer'
  | 'matrix'
  | 'hazards'
  | 'branch'
  | 'metrics';

export type QuizPrediction = 'FLOW' | 'STALL' | 'FORWARD' | 'FLUSH';

interface PipelineState {
  sourceCode: string;
  config: PipelineConfig;
  simulation: PipelineSimulationResult;
  presets: PresetQuestionDTO[];
  engineSource: 'backend-api' | 'local-fallback';
  isLoading: boolean;
  currentCycle: number;
  maxReachedCycle: number;
  revealAll: boolean;
  tutorActive: boolean;
  focusMode: boolean;
  quizMode: boolean;
  quizScore: { correct: number; total: number };
  lastQuizFeedback: { isCorrect: boolean; message: string } | null;
  isPlaying: boolean;
  activeTab: StudioTab;

  appTourOpen: boolean;
  appTourStep: number;

  initStudio: () => Promise<void>;
  setSourceCode: (code: string) => Promise<void>;
  updateConfig: (partial: Partial<PipelineConfig>) => Promise<void>;
  loadPreset: (preset: PresetQuestionDTO) => Promise<void>;
  goToCycle: (cycle: number) => void;
  stepForward: () => void;
  stepBack: () => void;
  resetSim: () => void;
  submitQuizGuess: (guess: QuizPrediction) => void;
  setRevealAll: (reveal: boolean) => void;
  setTutorActive: (active: boolean) => void;
  setFocusMode: (focus: boolean) => void;
  setQuizMode: (quiz: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  setActiveTab: (tab: StudioTab) => void;
  startAppTour: () => void;
  closeAppTour: () => void;
  setAppTourStep: (step: number) => void;
}

let latestSimRequestId = 0;

export const usePipelineStore = create<PipelineState>((set, get) => ({
  sourceCode: LOCAL_PRESETS[0].sourceCode,
  config: DEFAULT_CONFIG,
  simulation: localSimulateFallback(LOCAL_PRESETS[0].sourceCode, DEFAULT_CONFIG),
  presets: LOCAL_PRESETS,
  engineSource: 'local-fallback',
  isLoading: false,
  currentCycle: 1,
  maxReachedCycle: 1,
  revealAll: false,
  tutorActive: true,
  focusMode: true,
  quizMode: false,
  quizScore: { correct: 0, total: 0 },
  lastQuizFeedback: null,
  isPlaying: false,
  activeTab: 'visualizer',
  appTourOpen: false,
  appTourStep: 0,

  initStudio: async () => {
    const reqId = ++latestSimRequestId;
    set({ isLoading: true });
    const [presets, simRes] = await Promise.all([
      fetchPresetsFromBackend(),
      fetchSimulationFromBackend(get().sourceCode, get().config),
    ]);
    if (reqId !== latestSimRequestId) return;
    set({
      presets,
      simulation: simRes.result,
      engineSource: simRes.source,
      isLoading: false,
    });
  },

  setSourceCode: async (code) => {
    const reqId = ++latestSimRequestId;
    set({
      sourceCode: code,
      currentCycle: 1,
      maxReachedCycle: 1,
      lastQuizFeedback: null,
      isPlaying: false,
      isLoading: true,
    });
    const simRes = await fetchSimulationFromBackend(code, get().config);
    if (reqId !== latestSimRequestId) return;
    set({
      simulation: simRes.result,
      engineSource: simRes.source,
      isLoading: false,
    });
  },

  updateConfig: async (partial) => {
    const reqId = ++latestSimRequestId;
    const nextConfig = { ...get().config, ...partial };
    set({
      config: nextConfig,
      currentCycle: 1,
      maxReachedCycle: 1,
      lastQuizFeedback: null,
      isPlaying: false,
      isLoading: true,
    });
    const simRes = await fetchSimulationFromBackend(get().sourceCode, nextConfig);
    if (reqId !== latestSimRequestId) return;
    set({
      simulation: simRes.result,
      engineSource: simRes.source,
      isLoading: false,
    });
  },

  loadPreset: async (preset) => {
    const reqId = ++latestSimRequestId;
    set({
      sourceCode: preset.sourceCode,
      config: preset.config,
      currentCycle: 1,
      maxReachedCycle: 1,
      lastQuizFeedback: null,
      isPlaying: false,
      isLoading: true,
    });
    const simRes = await fetchSimulationFromBackend(preset.sourceCode, preset.config);
    if (reqId !== latestSimRequestId) return;
    set({
      simulation: simRes.result,
      engineSource: simRes.source,
      isLoading: false,
    });
  },

  goToCycle: (cycle) => {
    const max = Math.max(1, get().simulation.totalCycles);
    const clamped = Math.max(1, Math.min(max, cycle));
    set((state) => ({
      currentCycle: clamped,
      maxReachedCycle: Math.max(state.maxReachedCycle, clamped),
      lastQuizFeedback: null,
    }));
  },

  stepForward: () => {
    const { currentCycle, simulation } = get();
    if (currentCycle < simulation.totalCycles) {
      const next = currentCycle + 1;
      set((state) => ({
        currentCycle: next,
        maxReachedCycle: Math.max(state.maxReachedCycle, next),
        lastQuizFeedback: null,
      }));
    } else {
      set({ isPlaying: false });
    }
  },

  stepBack: () => {
    const { currentCycle } = get();
    if (currentCycle > 1) {
      set({ currentCycle: currentCycle - 1, lastQuizFeedback: null });
    }
  },

  resetSim: () =>
    set({
      currentCycle: 1,
      maxReachedCycle: 1,
      revealAll: false,
      lastQuizFeedback: null,
      isPlaying: false,
    }),

  submitQuizGuess: (guess) => {
    const { currentCycle, simulation, quizScore } = get();
    if (currentCycle >= simulation.totalCycles) return;

    const nextSnap = simulation.cycles[currentCycle];
    let actual: QuizPrediction = 'FLOW';
    if (nextSnap.hasFlush) actual = 'FLUSH';
    else if (nextSnap.hasStall) actual = 'STALL';
    else if (nextSnap.activeForwarding) actual = 'FORWARD';

    const isCorrect = guess === actual;
    const labels: Record<QuizPrediction, string> = {
      FLOW: 'Normal Pipeline Shift',
      STALL: '1-Cycle Stall Bubble',
      FORWARD: 'Forwarding Bypass (0 Stalls)',
      FLUSH: 'Branch Taken → Flush',
    };

    const nextCycle = currentCycle + 1;
    set((state) => ({
      currentCycle: nextCycle,
      maxReachedCycle: Math.max(state.maxReachedCycle, nextCycle),
      quizScore: {
        correct: quizScore.correct + (isCorrect ? 1 : 0),
        total: quizScore.total + 1,
      },
      lastQuizFeedback: {
        isCorrect,
        message: isCorrect
          ? `Correct! C${String(nextCycle).padStart(2, '0')} is ${labels[actual]}.`
          : `Not quite — you guessed ${labels[guess]}, but C${String(nextCycle).padStart(2, '0')} is ${labels[actual]}.`,
      },
    }));
  },

  setRevealAll: (revealAll) =>
    set((state) => ({
      revealAll,
      maxReachedCycle: revealAll ? state.simulation.totalCycles : state.maxReachedCycle,
    })),

  setTutorActive: (tutorActive) => set({ tutorActive }),
  setFocusMode: (focusMode) =>
    set((state) => ({
      focusMode,
      tutorActive: focusMode ? true : state.tutorActive,
      activeTab: focusMode ? 'visualizer' : state.activeTab,
    })),
  setQuizMode: (quizMode) =>
    set({
      quizMode,
      revealAll: false,
      isPlaying: false,
      lastQuizFeedback: null,
    }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setActiveTab: (activeTab) => set({ activeTab }),

  startAppTour: () =>
    set({
      appTourOpen: true,
      appTourStep: 0,
      isPlaying: false,
      activeTab: 'visualizer',
    }),
  closeAppTour: () => set({ appTourOpen: false }),
  setAppTourStep: (step) => set({ appTourStep: step }),
}));