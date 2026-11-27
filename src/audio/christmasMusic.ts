// Procedural polyphonic Web Audio API Christmas music-box & warm harp medley
// Works 100% offline inside a single standalone index.html with zero external audio files.

export interface MusicStateSnapshot {
  playing: boolean;
  awaitingGesture: boolean;
  isCustom: boolean;
  trackLabel: string;
}

type MusicStateListener = (state: MusicStateSnapshot) => void;
type MusicErrorListener = (message: string) => void;

interface ScheduledNote {
  beatOffset: number;
  durationBeats: number;
  midi: number;
  velocity: number;
  voice: 'celesta' | 'harp' | 'pad';
}

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToMidi(noteName: string): number {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(noteName.trim());
  if (!match) return 60;
  const [, pitch, octStr] = match;
  const octave = parseInt(octStr, 10);
  return (octave + 1) * 12 + (NOTE_SEMITONES[pitch] ?? 0);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Builds a dreamy looping Christmas medley (~52 seconds per full cycle)
 * arranged for celesta lead, gentle harp arpeggios, and soft warm bass pads.
 */
function buildChristmasMedley(): { notes: ScheduledNote[]; totalSeconds: number } {
  const notes: ScheduledNote[] = [];
  let cursorSec = 0;

  const addPhrase = (
    bpm: number,
    melody: Array<[string | null, number]>,
    chords: Array<[number, string[]]>,
  ) => {
    const secPerBeat = 60 / bpm;
    let beatPos = 0;

    // Schedule celesta melody
    for (const [note, beats] of melody) {
      if (note) {
        notes.push({
          beatOffset: cursorSec + beatPos * secPerBeat,
          durationBeats: Math.max(0.35, beats * secPerBeat * 1.15),
          midi: noteToMidi(note),
          velocity: 0.24,
          voice: 'celesta',
        });
      }
      beatPos += beats;
    }

    // Schedule soft harp arpeggios & warm pad bass
    for (const [chordStartBeat, chordNotes] of chords) {
      const startSec = cursorSec + chordStartBeat * secPerBeat;
      if (chordNotes.length > 0) {
        notes.push({
          beatOffset: startSec,
          durationBeats: 2.6 * secPerBeat,
          midi: noteToMidi(chordNotes[0]),
          velocity: 0.085,
          voice: 'pad',
        });
      }
      chordNotes.slice(1).forEach((cn, idx) => {
        notes.push({
          beatOffset: startSec + idx * 0.16 * secPerBeat,
          durationBeats: 1.8 * secPerBeat,
          midi: noteToMidi(cn),
          velocity: 0.095,
          voice: 'harp',
        });
      });
    }

    cursorSec += beatPos * secPerBeat;
  };

  // 1. We Wish You a Merry Christmas (Warm 3/4 Music Box Waltz, 114 BPM)
  addPhrase(
    114,
    [
      ['G4', 1],
      ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5],
      ['A4', 1], ['A4', 1], ['A4', 1],
      ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5],
      ['B4', 1], ['G4', 1], ['G4', 1],
      ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5],
      ['C5', 1], ['A4', 1], ['G4', 0.5], ['G4', 0.5],
      ['A4', 1], ['D5', 1], ['B4', 1],
      ['C5', 2.5], [null, 0.5],
    ],
    [
      [1, ['C3', 'G3', 'C4', 'E4']],
      [4, ['F3', 'C4', 'F4', 'A4']],
      [7, ['D3', 'A3', 'D4', 'F#4']],
      [10, ['G3', 'B3', 'D4', 'G4']],
      [13, ['C3', 'G3', 'C4', 'E4']],
      [16, ['F3', 'C4', 'F4', 'A4']],
      [19, ['G3', 'D4', 'G4', 'B4']],
      [22, ['C3', 'G3', 'E4', 'G4']],
    ],
  );

  // 2. Jingle Bells Chorus (Sparkling Celesta, 126 BPM, 4/4)
  addPhrase(
    126,
    [
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5],
      ['E5', 3.5], [null, 0.5],
      ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
      ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
      ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1],
      ['D5', 2], ['G5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5],
      ['E5', 3.5], [null, 0.5],
      ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
      ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
      ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1],
      ['C5', 3.5], [null, 0.5],
    ],
    [
      [0, ['C3', 'G3', 'C4', 'E4']],
      [4, ['C3', 'G3', 'E4', 'G4']],
      [8, ['C3', 'G3', 'C4', 'E4']],
      [12, ['C3', 'G3', 'B3', 'E4']],
      [16, ['F3', 'C4', 'F4', 'A4']],
      [20, ['C3', 'G3', 'C4', 'E4']],
      [24, ['D3', 'A3', 'D4', 'F#4']],
      [28, ['G3', 'D4', 'G4', 'B4']],
      [32, ['C3', 'G3', 'C4', 'E4']],
      [36, ['C3', 'G3', 'E4', 'G4']],
      [40, ['C3', 'G3', 'C4', 'E4']],
      [44, ['C3', 'G3', 'B3', 'E4']],
      [48, ['F3', 'C4', 'F4', 'A4']],
      [52, ['C3', 'G3', 'C4', 'E4']],
      [56, ['G3', 'D4', 'G4', 'B4']],
      [60, ['C3', 'G3', 'C4', 'E4']],
    ],
  );

  // 3. Silent Night Dreamy Lullaby Bridge (Gentle 3/4, 88 BPM)
  addPhrase(
    88,
    [
      ['G4', 1.5], ['A4', 0.5], ['G4', 1],
      ['E4', 3],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1],
      ['E4', 3],
      ['D5', 2], ['D5', 1],
      ['B4', 3],
      ['C5', 2], ['C5', 1],
      ['G4', 3],
      ['A4', 2], ['A4', 1],
      ['C5', 1.5], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1],
      ['E4', 3],
      ['D5', 2], ['D5', 1],
      ['F5', 1.5], ['D5', 0.5], ['B4', 1],
      ['C5', 3],
      ['E5', 3],
      ['C5', 1], ['G4', 1], ['E4', 1],
      ['G4', 1.5], ['F4', 0.5], ['D4', 1],
      ['C4', 3.5], [null, 0.5],
    ],
    [
      [0, ['C3', 'G3', 'C4', 'E4']],
      [3, ['C3', 'G3', 'E4', 'G4']],
      [6, ['C3', 'G3', 'C4', 'E4']],
      [9, ['C3', 'G3', 'E4', 'G4']],
      [12, ['G3', 'D4', 'G4', 'B4']],
      [15, ['G3', 'D4', 'F4', 'B4']],
      [18, ['C3', 'G3', 'C4', 'E4']],
      [21, ['C3', 'G3', 'E4', 'G4']],
      [24, ['F3', 'C4', 'F4', 'A4']],
      [27, ['F3', 'C4', 'F4', 'A4']],
      [30, ['C3', 'G3', 'C4', 'E4']],
      [33, ['C3', 'G3', 'E4', 'G4']],
      [36, ['G3', 'D4', 'G4', 'B4']],
      [39, ['G3', 'D4', 'F4', 'B4']],
      [42, ['C3', 'G3', 'C4', 'E4']],
      [45, ['A2', 'E3', 'A3', 'C4']],
      [48, ['F3', 'C4', 'E4', 'A4']],
      [51, ['G3', 'D4', 'F4', 'B4']],
      [54, ['C3', 'G3', 'C4', 'E4']],
    ],
  );

  notes.sort((a, b) => a.beatOffset - b.beatOffset);
  return { notes, totalSeconds: cursorSec + 0.6 };
}

export class ChristmasMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private medley = buildChristmasMedley();

  private timerId: number | null = null;
  private loopStartCtxTime = 0;
  private nextNoteIndex = 0;
  private loopCycle = 0;

  private userPaused = false;
  private awaitingGesture = false;
  private disposed = false;
  private onStateChange?: MusicStateListener;
  private onError?: MusicErrorListener;

  // Optional user-uploaded file or streaming audio URL
  private customAudio: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private trackLabel = '内置圣诞八音盒';

  private unlockHandler = () => {
    void this.tryUnlockAndPlay();
  };

  constructor(onStateChange?: MusicStateListener, onError?: MusicErrorListener) {
    this.onStateChange = onStateChange;
    this.onError = onError;
  }

  public start(): void {
    if (this.disposed) return;
    this.userPaused = false;
    this.bindUnlockListeners();
    void this.tryUnlockAndPlay();
  }

  public toggle(): void {
    if (this.disposed) return;
    if (this.isPlaying()) {
      this.userPaused = true;
      this.pauseAudio();
    } else {
      this.userPaused = false;
      this.bindUnlockListeners();
      void this.tryUnlockAndPlay();
    }
  }

  public async setCustomFile(file: File): Promise<void> {
    if (this.disposed) return;
    const objectUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '') || '自定义音频';
    await this.loadCustomSource(objectUrl, cleanName, true);
  }

  public async setCustomUrl(rawUrl: string): Promise<void> {
    if (this.disposed) return;
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('仅支持 http/https 音频流链接');
      }
    } catch {
      this.onError?.('请输入有效的音频流链接（以 https:// 或 http:// 开头）。');
      return;
    }

    const fileSegment = parsed.pathname.split('/').pop() || parsed.hostname;
    const label = decodeURIComponent(fileSegment).slice(0, 28) || '流媒体音乐';
    await this.loadCustomSource(parsed.toString(), label, false);
  }

  public resetToDefault(): void {
    if (this.disposed) return;
    this.clearCustomAudio();
    this.trackLabel = '内置圣诞八音盒';
    this.userPaused = false;
    this.bindUnlockListeners();
    void this.tryUnlockAndPlay();
  }

  public isPlaying(): boolean {
    if (this.userPaused) return false;
    if (this.customAudio) {
      return !this.customAudio.paused;
    }
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  private emitState(): void {
    this.onStateChange?.({
      playing: this.isPlaying(),
      awaitingGesture: this.awaitingGesture && !this.userPaused,
      isCustom: Boolean(this.customAudio),
      trackLabel: this.trackLabel,
    });
  }

  private clearCustomAudio(): void {
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.onerror = null;
      this.customAudio.onplay = null;
      this.customAudio.onpause = null;
      this.customAudio.removeAttribute('src');
      this.customAudio.load();
      this.customAudio = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
  }

  private async loadCustomSource(src: string, label: string, isObjectUrl: boolean): Promise<void> {
    // Pause synth immediately while custom track loads
    this.stopSynthTimerAndGain();
    this.clearCustomAudio();

    if (isObjectUrl) {
      this.customObjectUrl = src;
    }

    const audio = new Audio();
    audio.src = src;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.75;
    audio.setAttribute('playsinline', '');

    this.customAudio = audio;
    this.trackLabel = label;
    this.userPaused = false;

    audio.onplay = () => {
      this.awaitingGesture = false;
      this.unbindUnlockListeners();
      this.emitState();
    };
    audio.onpause = () => {
      this.emitState();
    };
    audio.onerror = () => {
      if (this.customAudio !== audio) return;
      this.clearCustomAudio();
      this.trackLabel = '内置圣诞八音盒';
      this.onError?.('无法加载该音频文件或流媒体链接（需为可直接播放的音频流地址）。已切回内置音乐。');
      void this.tryUnlockAndPlay();
    };

    try {
      await audio.play();
      this.awaitingGesture = false;
      this.unbindUnlockListeners();
    } catch {
      this.awaitingGesture = true;
      this.bindUnlockListeners();
    }
    this.emitState();
  }

  private bindUnlockListeners(): void {
    window.addEventListener('pointerdown', this.unlockHandler, { capture: true, passive: true });
    window.addEventListener('touchstart', this.unlockHandler, { capture: true, passive: true });
    window.addEventListener('keydown', this.unlockHandler, { capture: true, passive: true });
  }

  private unbindUnlockListeners(): void {
    window.removeEventListener('pointerdown', this.unlockHandler, { capture: true });
    window.removeEventListener('touchstart', this.unlockHandler, { capture: true });
    window.removeEventListener('keydown', this.unlockHandler, { capture: true });
  }

  private ensureAudioGraph(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    // Warm low-pass filter to keep celesta/bells gentle & atmospheric
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(3600, ctx.currentTime);
    warmthFilter.Q.setValueAtTime(0.6, ctx.currentTime);
    warmthFilter.connect(masterGain);

    // Delicate starry-night echo delay
    const delay = ctx.createDelay(1.0);
    delay.delayTime.setValueAtTime(0.29, ctx.currentTime);
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.setValueAtTime(0.24, ctx.currentTime);
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(1950, ctx.currentTime);
    const delayWet = ctx.createGain();
    delayWet.gain.setValueAtTime(0.26, ctx.currentTime);

    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(delayWet);
    delayWet.connect(warmthFilter);

    const musicBus = ctx.createGain();
    musicBus.gain.setValueAtTime(1.0, ctx.currentTime);
    musicBus.connect(warmthFilter);
    musicBus.connect(delay);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.musicBus = musicBus;
    return ctx;
  }

  private async tryUnlockAndPlay(): Promise<void> {
    if (this.disposed || this.userPaused) return;

    if (this.customAudio) {
      try {
        await this.customAudio.play();
        this.awaitingGesture = false;
        this.unbindUnlockListeners();
      } catch {
        this.awaitingGesture = true;
      }
      this.emitState();
      return;
    }

    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.masterGain) return;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // Browser blocked autoplay before user gesture
    }

    if (ctx.state === 'running' && !this.userPaused) {
      this.awaitingGesture = false;
      this.unbindUnlockListeners();

      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.42, now + 0.6);

      if (this.timerId === null) {
        this.loopStartCtxTime = now + 0.08;
        this.nextNoteIndex = 0;
        this.loopCycle = 0;
        this.timerId = window.setInterval(this.scheduleTick, 110);
        this.scheduleTick();
      }
    } else {
      this.awaitingGesture = true;
    }

    this.emitState();
  }

  private stopSynthTimerAndGain(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
      void this.ctx.suspend().catch(() => {});
    }
  }

  private pauseAudio(): void {
    if (this.customAudio) {
      this.customAudio.pause();
      this.emitState();
      return;
    }
    if (!this.ctx || !this.masterGain) {
      this.emitState();
      return;
    }
    this.stopSynthTimerAndGain();
    this.emitState();
  }

  private scheduleTick = (): void => {
    if (!this.ctx || !this.musicBus || this.userPaused || this.ctx.state !== 'running') return;

    const lookAheadSec = 0.42;
    const horizonTime = this.ctx.currentTime + lookAheadSec;
    const { notes, totalSeconds } = this.medley;

    while (true) {
      if (this.nextNoteIndex >= notes.length) {
        this.nextNoteIndex = 0;
        this.loopCycle += 1;
      }

      const item = notes[this.nextNoteIndex];
      const scheduledTime =
        this.loopStartCtxTime + this.loopCycle * totalSeconds + item.beatOffset;

      if (scheduledTime > horizonTime) {
        break;
      }

      if (scheduledTime >= this.ctx.currentTime - 0.04) {
        this.triggerNote(item, Math.max(scheduledTime, this.ctx.currentTime + 0.005));
      }
      this.nextNoteIndex += 1;
    }
  };

  private triggerNote(note: ScheduledNote, startTime: number): void {
    if (!this.ctx || !this.musicBus) return;
    const freq = midiToFreq(note.midi);
    const dur = note.durationBeats;

    if (note.voice === 'celesta') {
      // Crystal music-box bell: pure sine + gentle octave harmonic shimmer
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      const gain2 = this.ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      gain1.gain.setValueAtTime(0.0001, startTime);
      gain1.gain.linearRampToValueAtTime(note.velocity, startTime + 0.012);
      gain1.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.32);

      gain2.gain.setValueAtTime(0.0001, startTime);
      gain2.gain.linearRampToValueAtTime(note.velocity * 0.16, startTime + 0.008);
      gain2.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(0.32, dur * 0.6));

      osc1.connect(gain1);
      osc2.connect(gain2);
      gain1.connect(this.musicBus);
      gain2.connect(this.musicBus);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + dur + 0.36);
      osc2.stop(startTime + dur + 0.36);
    } else if (note.voice === 'harp') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(note.velocity, startTime + 0.024);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.25);

      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.28);
    } else {
      // Soft warm felt bass pad
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(note.velocity, startTime + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.45);

      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.5);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.unbindUnlockListeners();
    this.clearCustomAudio();
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.musicBus = null;
  }
}
