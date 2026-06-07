export interface LyricSection {
  name: string;
  lyrics: string;
  cue: string;
}

export interface GeneratedSong {
  title: string;
  bpm: number;
  scale: string;
  vocalStyle: string;
  sections: LyricSection[];
}

export interface SynthStep {
  step: number;
  note: string;
  trigger: boolean;
}

export interface LyriaMatrixSchema {
  word: string;
  bpm: number;
  scale: string;
  synthWaveType: "sine" | "square" | "sawtooth" | "triangle";
  resonance: number;
  cutoff: number;
  leadPattern: SynthStep[];
  bassPattern: boolean[];
  kickPattern: boolean[];
  hihatPattern: boolean[];
}

export interface AudioChannel {
  name: string;
  volume: number; // 0 to 1
  pan: number; // -1 to 1
  mutate: boolean; // low-pass / robotic shaper activation
  pitchShift: number; // semitones (-12 to 12)
  reverb: number; // 0 to 1
  delay: number; // delay feedback 0 to 1
}

export interface ClonedVoiceData {
  id: string;
  name: string;
  blobUrl: string;
  audioBuffer: AudioBuffer | null;
  recordedAt: string;
  duration: number;
  settings: {
    pitchShift: number; // semitones
    speedRate: number; // 0.5 to 2.0
    robotic: boolean;
    highpass: number; // frequency (0 to 1000)
    reverb: number; // mix (0 to 1)
  };
}
