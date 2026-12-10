import { StateMachine } from './stateMachine';
import { StateId } from './types';

export class KeyboardController {
  private readonly handleKeyDown: (e: KeyboardEvent) => void;

  constructor(stateMachine: StateMachine) {
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      const num = Number(e.key);
      if (num >= 1 && num <= 5) {
        stateMachine.setState(num as StateId);
      }
    };

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
