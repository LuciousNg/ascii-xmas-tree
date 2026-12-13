import { StateId } from './types';

export interface KeyboardHandlers {
  onReset: () => void;
  onToggleDebug: () => void;
  /** Keys 0-7 only act when this is true (debug panel on, or the camera cannot be used). */
  stepKeysOn: () => boolean;
  onDebugState: (id: StateId) => void;
  /** Key L: record 3 s of landmarks to a JSON file. */
  onRecord: () => void;
}

export class KeyboardController {
  private readonly handleKeyDown: (e: KeyboardEvent) => void;

  constructor(handlers: KeyboardHandlers) {
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement) return;

      const key = e.key.toLowerCase();
      if (key === 'd') {
        handlers.onToggleDebug();
      } else if (key === 'r') {
        handlers.onReset();
      } else if (key === 'l') {
        handlers.onRecord();
      } else if (/^[0-7]$/.test(key) && handlers.stepKeysOn()) {
        handlers.onDebugState(Number(key) as StateId);
      }
    };

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
