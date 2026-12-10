import { StateMachine } from './stateMachine';
import { StateId } from './types';

export class KeyboardController {
  private readonly handleKeyDown: (e: KeyboardEvent) => void;

  constructor(stateMachine: StateMachine) {
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 't' || e.key === 'T') {
        stateMachine.cycleTheme();
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        stateMachine.setState(Number(e.key) as StateId);
      }
    };

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
