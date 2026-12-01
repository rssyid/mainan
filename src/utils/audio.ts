export type SoundStyle =
  | 'playful'
  | 'sweet'
  | 'warm'
  | 'robot'
  | 'adventure'
  | 'panda'
  | 'cat'
  | 'dog'
  | 'elephant'
  | 'rabbit'
  | 'pig'
  | 'monkey'
  | 'bird'
  | 'dino';

type ToneOptions = {
  freqStart: number;
  freqEnd?: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  volume?: number;
};

class ToyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private unlockBound = false;
  private cachedIdVoice: SpeechSynthesisVoice | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindUnlock();
      this.initVoices();
    }
  }

  private bindUnlock() {
    if (this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {
          // Ignore resume errors before user gesture
        });
      }
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  private initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      this.cachedIdVoice =
        voices.find((v) => v.lang.toLowerCase() === 'id-id' && /female|gadis|damayanti|google/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        null;
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancel issues
      }
    }
  }

  private playTone(opts: ToneOptions) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(40, opts.freqStart), now);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);
    }

    const vol = opts.volume ?? 0.16;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.02, opts.duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  private getPitchScale(style: SoundStyle = 'playful'): number {
    switch (style) {
      case 'sweet':
      case 'rabbit':
        return 1.18;
      case 'cat':
        return 1.12;
      case 'warm':
      case 'panda':
        return 0.92;
      case 'elephant':
        return 0.8;
      case 'dog':
        return 1.04;
      case 'robot':
        return 1.08;
      case 'bird':
        return 1.24;
      case 'monkey':
        return 1.14;
      case 'pig':
        return 0.96;
      case 'dino':
        return 0.84;
      case 'adventure':
        return 0.98;
      default:
        return 1.0;
    }
  }

  /**
   * Plays a cute procedural signature toy sound for specific animal styles.
   * Returns true if a dedicated animal sound played, false otherwise.
   */
  public playAnimalSound(style: SoundStyle): boolean {
    if (this.muted) return false;
    switch (style) {
      case 'cat': {
        // Sweet rising-then-falling toy "Meong!" glide
        this.playTone({
          freqStart: 560,
          freqEnd: 920,
          duration: 0.15,
          type: 'sine',
          volume: 0.16,
        });
        this.playTone({
          freqStart: 920,
          freqEnd: 600,
          duration: 0.24,
          delay: 0.13,
          type: 'triangle',
          volume: 0.14,
        });
        this.playTone({
          freqStart: 1120,
          freqEnd: 740,
          duration: 0.18,
          delay: 0.14,
          type: 'sine',
          volume: 0.06,
        });
        return true;
      }
      case 'dog': {
        // Cheerful playful double-yip "Guk! Guk!"
        this.playTone({
          freqStart: 310,
          freqEnd: 560,
          duration: 0.08,
          type: 'triangle',
          volume: 0.19,
        });
        this.playTone({
          freqStart: 520,
          freqEnd: 290,
          duration: 0.08,
          delay: 0.07,
          type: 'triangle',
          volume: 0.15,
        });
        this.playTone({
          freqStart: 350,
          freqEnd: 630,
          duration: 0.08,
          delay: 0.2,
          type: 'triangle',
          volume: 0.19,
        });
        this.playTone({
          freqStart: 580,
          freqEnd: 320,
          duration: 0.09,
          delay: 0.27,
          type: 'triangle',
          volume: 0.15,
        });
        return true;
      }
      case 'elephant': {
        // Friendly warm baby-elephant trumpet "Paa-paaa!"
        this.playTone({
          freqStart: 280,
          freqEnd: 560,
          duration: 0.16,
          type: 'triangle',
          volume: 0.2,
        });
        this.playTone({
          freqStart: 560,
          freqEnd: 740,
          duration: 0.2,
          delay: 0.14,
          type: 'sawtooth',
          volume: 0.07,
        });
        this.playTone({
          freqStart: 540,
          freqEnd: 680,
          duration: 0.24,
          delay: 0.14,
          type: 'triangle',
          volume: 0.17,
        });
        this.playTone({
          freqStart: 680,
          freqEnd: 580,
          duration: 0.15,
          delay: 0.35,
          type: 'sine',
          volume: 0.12,
        });
        return true;
      }
      case 'rabbit': {
        // Bouncy cute double bunny hop-squeak
        this.playTone({
          freqStart: 480,
          freqEnd: 940,
          duration: 0.11,
          type: 'sine',
          volume: 0.16,
        });
        this.playTone({
          freqStart: 620,
          freqEnd: 1120,
          duration: 0.12,
          delay: 0.12,
          type: 'sine',
          volume: 0.15,
        });
        return true;
      }
      case 'panda': {
        // Warm woody bamboo-marimba pentatonic sparkle
        const notes = [440, 523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
          this.playTone({
            freqStart: freq,
            freqEnd: freq * 1.01,
            duration: 0.14,
            delay: idx * 0.07,
            type: 'triangle',
            volume: 0.15,
          });
        });
        return true;
      }
      case 'pig': {
        // Cute double bouncy piggy "Oink! Oink!" snort-pop
        this.playTone({
          freqStart: 190,
          freqEnd: 275,
          duration: 0.09,
          type: 'triangle',
          volume: 0.19,
        });
        this.playTone({
          freqStart: 275,
          freqEnd: 165,
          duration: 0.08,
          delay: 0.08,
          type: 'sawtooth',
          volume: 0.06,
        });
        this.playTone({
          freqStart: 205,
          freqEnd: 300,
          duration: 0.09,
          delay: 0.21,
          type: 'triangle',
          volume: 0.19,
        });
        this.playTone({
          freqStart: 300,
          freqEnd: 175,
          duration: 0.09,
          delay: 0.29,
          type: 'sawtooth',
          volume: 0.06,
        });
        return true;
      }
      case 'monkey': {
        // Cheeky playful "Uuu-aaa!" bouncy monkey chirp
        this.playTone({
          freqStart: 380,
          freqEnd: 640,
          duration: 0.12,
          type: 'sine',
          volume: 0.17,
        });
        this.playTone({
          freqStart: 540,
          freqEnd: 880,
          duration: 0.11,
          delay: 0.14,
          type: 'triangle',
          volume: 0.16,
        });
        this.playTone({
          freqStart: 880,
          freqEnd: 620,
          duration: 0.12,
          delay: 0.24,
          type: 'sine',
          volume: 0.14,
        });
        return true;
      }
      case 'bird': {
        // Cheerful bright melodic "Cuit-cuit!" bird whistle
        this.playTone({
          freqStart: 1100,
          freqEnd: 1620,
          duration: 0.1,
          type: 'sine',
          volume: 0.13,
        });
        this.playTone({
          freqStart: 1620,
          freqEnd: 1260,
          duration: 0.08,
          delay: 0.09,
          type: 'sine',
          volume: 0.11,
        });
        this.playTone({
          freqStart: 1240,
          freqEnd: 1820,
          duration: 0.11,
          delay: 0.21,
          type: 'sine',
          volume: 0.13,
        });
        this.playTone({
          freqStart: 1820,
          freqEnd: 1440,
          duration: 0.09,
          delay: 0.31,
          type: 'sine',
          volume: 0.1,
        });
        return true;
      }
      case 'dino': {
        // Friendly playful baby-dino mini-roar rumble-pop
        this.playTone({
          freqStart: 240,
          freqEnd: 140,
          duration: 0.16,
          type: 'triangle',
          volume: 0.2,
        });
        this.playTone({
          freqStart: 150,
          freqEnd: 270,
          duration: 0.18,
          delay: 0.14,
          type: 'triangle',
          volume: 0.18,
        });
        this.playTone({
          freqStart: 180,
          freqEnd: 125,
          duration: 0.22,
          delay: 0.08,
          type: 'sawtooth',
          volume: 0.055,
        });
        return true;
      }
      default:
        return false;
    }
  }

  public playCharacterIntro(style: SoundStyle = 'playful') {
    if (!this.playAnimalSound(style)) {
      this.playWhoosh();
    }
  }

  public playPop(style: SoundStyle = 'playful') {
    const s = this.getPitchScale(style);
    this.playTone({
      freqStart: 420 * s,
      freqEnd: 780 * s,
      duration: 0.11,
      type: 'sine',
      volume: 0.17,
    });
  }

  public playBoing(style: SoundStyle = 'playful') {
    const s = this.getPitchScale(style);
    this.playTone({
      freqStart: 220 * s,
      freqEnd: 620 * s,
      duration: 0.18,
      type: 'triangle',
      volume: 0.2,
    });
    this.playTone({
      freqStart: 620 * s,
      freqEnd: 380 * s,
      duration: 0.16,
      delay: 0.14,
      type: 'sine',
      volume: 0.14,
    });
    this.playTone({
      freqStart: 380 * s,
      freqEnd: 540 * s,
      duration: 0.12,
      delay: 0.28,
      type: 'sine',
      volume: 0.1,
    });
  }

  public playGiggleChime(style: SoundStyle = 'playful') {
    if (this.playAnimalSound(style)) {
      return;
    }
    const s = this.getPitchScale(style);
    const notes =
      style === 'robot'
        ? [587.3, 783.9, 1046.5, 880, 1174.6]
        : [523.25, 659.25, 783.99, 1046.5];
    const oscType: OscillatorType = style === 'robot' ? 'triangle' : 'sine';
    notes.forEach((n, idx) => {
      this.playTone({
        freqStart: n * s,
        freqEnd: n * s * 1.03,
        duration: 0.14,
        delay: idx * 0.065,
        type: oscType,
        volume: 0.14,
      });
    });
  }

  public playDanceMelody(style: SoundStyle = 'playful') {
    const s = this.getPitchScale(style);
    const melody: Array<[number, number]> = [
      [523.25, 0.0],
      [659.25, 0.12],
      [783.99, 0.24],
      [659.25, 0.36],
      [880.0, 0.48],
      [783.99, 0.62],
      [1046.5, 0.76],
    ];
    melody.forEach(([freq, delay]) => {
      this.playTone({
        freqStart: freq * s,
        duration: 0.15,
        delay,
        type: style === 'robot' || style === 'panda' ? 'triangle' : 'sine',
        volume: 0.13,
      });
    });
  }

  public playLullaby(style: SoundStyle = 'playful') {
    const s = this.getPitchScale(style);
    const notes: Array<[number, number]> = [
      [659.25, 0.0],
      [587.33, 0.28],
      [523.25, 0.56],
      [440.0, 0.88],
      [392.0, 1.24],
    ];
    notes.forEach(([freq, delay]) => {
      this.playTone({
        freqStart: freq * s,
        duration: 0.36,
        delay,
        type: 'sine',
        volume: 0.1,
      });
    });
  }

  public playWhoosh() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.playTone({
      freqStart: 280,
      freqEnd: 740,
      duration: 0.2,
      type: 'sine',
      volume: 0.12,
    });
    this.playTone({
      freqStart: 560,
      freqEnd: 920,
      duration: 0.16,
      delay: 0.07,
      type: 'triangle',
      volume: 0.08,
    });
  }

  public speakGreeting(text: string, style: SoundStyle = 'playful') {
    if (this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      if (this.cachedIdVoice) {
        utterance.voice = this.cachedIdVoice;
      }

      switch (style) {
        case 'sweet':
        case 'cat':
        case 'rabbit':
          utterance.pitch = 1.32;
          utterance.rate = 0.96;
          break;
        case 'warm':
        case 'panda':
          utterance.pitch = 0.96;
          utterance.rate = 0.94;
          break;
        case 'elephant':
          utterance.pitch = 0.88;
          utterance.rate = 0.92;
          break;
        case 'dog':
          utterance.pitch = 1.22;
          utterance.rate = 1.02;
          break;
        case 'robot':
          utterance.pitch = 1.15;
          utterance.rate = 1.02;
          break;
        case 'bird':
          utterance.pitch = 1.38;
          utterance.rate = 1.0;
          break;
        case 'monkey':
          utterance.pitch = 1.28;
          utterance.rate = 1.04;
          break;
        case 'pig':
          utterance.pitch = 1.18;
          utterance.rate = 0.96;
          break;
        case 'dino':
          utterance.pitch = 0.92;
          utterance.rate = 0.94;
          break;
        case 'adventure':
          utterance.pitch = 1.08;
          utterance.rate = 0.98;
          break;
        default:
          utterance.pitch = 1.2;
          utterance.rate = 0.98;
      }
      utterance.volume = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis may be unavailable on some devices; SFX still plays
    }
  }
}

export const toyAudio = new ToyAudioEngine();
