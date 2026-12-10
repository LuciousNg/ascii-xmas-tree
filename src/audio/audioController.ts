// Gentle Web Audio API music-box / celesta Christmas melody (no external audio files)

interface NoteEvent {
  freq: number;
  beats: number;
  bassFreq?: number;
}

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
};

// "Jingle Bells" chorus in C major (music-box tempo)
const MELODY: readonly NoteEvent[] = [
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 2 },
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 2 },
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.G4, beats: 1 },
  { freq: NOTE_FREQ.C4, beats: 1.5 },
  { freq: NOTE_FREQ.D4, beats: 0.5 },
  { freq: NOTE_FREQ.E4, beats: 4, bassFreq: NOTE_FREQ.C3 },

  { freq: NOTE_FREQ.F4, beats: 1, bassFreq: NOTE_FREQ.F3 },
  { freq: NOTE_FREQ.F4, beats: 1 },
  { freq: NOTE_FREQ.F4, beats: 1.5 },
  { freq: NOTE_FREQ.F4, beats: 0.5 },
  { freq: NOTE_FREQ.F4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 0.5 },
  { freq: NOTE_FREQ.E4, beats: 0.5 },
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.G3 },
  { freq: NOTE_FREQ.D4, beats: 1 },
  { freq: NOTE_FREQ.D4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.D4, beats: 2, bassFreq: NOTE_FREQ.G3 },
  { freq: NOTE_FREQ.G4, beats: 2 },

  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 2 },
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 2 },
  { freq: NOTE_FREQ.E4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.G4, beats: 1 },
  { freq: NOTE_FREQ.C4, beats: 1.5 },
  { freq: NOTE_FREQ.D4, beats: 0.5 },
  { freq: NOTE_FREQ.E4, beats: 4, bassFreq: NOTE_FREQ.C3 },

  { freq: NOTE_FREQ.F4, beats: 1, bassFreq: NOTE_FREQ.F3 },
  { freq: NOTE_FREQ.F4, beats: 1 },
  { freq: NOTE_FREQ.F4, beats: 1.5 },
  { freq: NOTE_FREQ.F4, beats: 0.5 },
  { freq: NOTE_FREQ.F4, beats: 1, bassFreq: NOTE_FREQ.C3 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 1 },
  { freq: NOTE_FREQ.E4, beats: 0.5 },
  { freq: NOTE_FREQ.E4, beats: 0.5 },
  { freq: NOTE_FREQ.G4, beats: 1, bassFreq: NOTE_FREQ.G3 },
  { freq: NOTE_FREQ.G4, beats: 1 },
  { freq: NOTE_FREQ.F4, beats: 1 },
  { freq: NOTE_FREQ.D4, beats: 1 },
  { freq: NOTE_FREQ.C4, beats: 4, bassFreq: NOTE_FREQ.C3 },
];

export class AudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private playing = false;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private noteIndex = 0;
  private readonly beatSec = 0.34; // ~176 eighth-note / gentle 115 BPM feel

  public isPlaying(): boolean {
    return this.playing;
  }

  public async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop();
      return false;
    }
    await this.start();
    return this.playing;
  }

  public async start(): Promise<void> {
    if (this.playing) return;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.22;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.playing = true;
    this.noteIndex = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;

    this.schedulerId = window.setInterval(() => {
      this.scheduleAhead();
    }, 80);
  }

  public stop(): void {
    this.playing = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      window.setTimeout(() => {
        if (!this.playing && this.masterGain && this.ctx) {
          this.masterGain.gain.setValueAtTime(0.22, this.ctx.currentTime);
        }
      }, 180);
    }
  }

  public destroy(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.playing || !this.ctx || !this.masterGain) return;

    while (this.nextNoteTime < this.ctx.currentTime + 0.35) {
      const note = MELODY[this.noteIndex];
      const duration = note.beats * this.beatSec;

      this.playBellNote(note.freq, this.nextNoteTime, Math.min(duration * 1.4, 1.1), 0.35);
      if (note.bassFreq) {
        this.playBassNote(note.bassFreq, this.nextNoteTime, Math.min(duration * 2.2, 1.5), 0.18);
      }

      this.nextNoteTime += duration;
      this.noteIndex = (this.noteIndex + 1) % MELODY.length;
    }
  }

  private playBellNote(freq: number, startTime: number, duration: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    // Subtle music-box shimmer harmonic (octave above, quiet)
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.14, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(gain);
    osc2.connect(osc2Gain);
    osc2Gain.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
  }

  private playBassNote(freq: number, startTime: number, duration: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
