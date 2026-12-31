import { ContractState, Lecture, ProofSubmission } from '../types/lms';

const KEYS = {
  CONTRACT_STATE: 'verilisten_contract_state_v1',
  OFFLINE_QUEUE: 'verilisten_offline_queue_v1',
  CUSTOM_LECTURES: 'verilisten_custom_lectures_v1',
  SUBMISSIONS: 'verilisten_submissions_v1',
  DEMO_WALLET: 'verilisten_demo_wallet_v1',
} as const;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export const localPersistence = {
  loadContractState: (fallback: ContractState) => safeRead<ContractState>(KEYS.CONTRACT_STATE, fallback),
  saveContractState: (state: ContractState) => safeWrite(KEYS.CONTRACT_STATE, state),

  loadOfflineQueue: () => safeRead<ProofSubmission[]>(KEYS.OFFLINE_QUEUE, []),
  saveOfflineQueue: (queue: ProofSubmission[]) => safeWrite(KEYS.OFFLINE_QUEUE, queue),

  loadSubmissions: () => safeRead<ProofSubmission[]>(KEYS.SUBMISSIONS, []),
  saveSubmissions: (subs: ProofSubmission[]) => safeWrite(KEYS.SUBMISSIONS, subs),

  loadCustomLectures: () => safeRead<Lecture[]>(KEYS.CUSTOM_LECTURES, []),
  saveCustomLectures: (lectures: Lecture[]) => safeWrite(KEYS.CUSTOM_LECTURES, lectures),

  loadDemoWallet: () => safeRead<string | null>(KEYS.DEMO_WALLET, null),
  saveDemoWallet: (wallet: string) => safeWrite(KEYS.DEMO_WALLET, wallet),
};
