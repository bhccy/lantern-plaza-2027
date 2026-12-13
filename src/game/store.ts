import { useSyncExternalStore } from 'react';
import type { Profile, Wish } from './types';

export interface UiState {
  phase: 'entry' | 'playing';
  demo: boolean;
  soundOn: boolean;
  profile: Profile | null;
  wishes: Wish[];
  cheered: string[];
  myTodayCount: number;
  toast: { id: number; message: string } | null;
}

const initialState: UiState = {
  phase: 'entry',
  demo: true,
  soundOn: false,
  profile: null,
  wishes: [],
  cheered: [],
  myTodayCount: 0,
  toast: null,
};

class GameStore {
  private state: UiState = initialState;
  private listeners = new Set<() => void>();
  private toastTimer = 0;

  getSnapshot = (): UiState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(patch: Partial<UiState> | ((s: UiState) => Partial<UiState>)): void {
    const next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...next };
    this.listeners.forEach((l) => l());
  }

  showToast(message: string, ms = 3000): void {
    window.clearTimeout(this.toastTimer);
    this.set({ toast: { id: Date.now() + Math.random(), message } });
    this.toastTimer = window.setTimeout(() => {
      this.set({ toast: null });
    }, ms);
  }

  clearToast(): void {
    window.clearTimeout(this.toastTimer);
    this.set({ toast: null });
  }
}

export const gameStore = new GameStore();

export function useUi(): UiState {
  return useSyncExternalStore(gameStore.subscribe, gameStore.getSnapshot, gameStore.getSnapshot);
}
