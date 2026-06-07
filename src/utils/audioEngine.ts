import { SynthStep } from "../types";

// Convert base64 16-bit PCM audio standard from Gemini TTS to browser AudioBuffer
export function pcmToAudioBuffer(ctx: AudioContext, base64PCM: string, sampleRate: number = 24000): AudioBuffer {
  const binaryString = window.atob(base64PCM);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Each 16-bit PCM sample is 2 bytes
  const int16Array = new Int16Array(bytes.buffer);
  const buffer = ctx.createBuffer(1, int16Array.length, sampleRate);
  const channelData = buffer.getChannelData(0);

  for (let i = 0; i < int16Array.length; i++) {
    channelData[i] = int16Array[i] / 32768.0;
  }
  return buffer;
}

// Generate a simple impulse response buffer for a sci-fi space reverb
export function createReverbConvolver(ctx: AudioContext, seconds: number = 1.5): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = rate * seconds;
  const impulse = ctx.createBuffer(2, len, rate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const decay = Math.exp(-i / (rate * 0.5));
    left[i] = (Math.random() * 2 - 1) * decay;
    right[i] = (Math.random() * 2 - 1) * decay;
  }
  return impulse;
}

// Pitch mapping for the 16-step grid melody
export const NOTE_FREQUENCIES: Record<string, number> = {
  "C3": 130.81, "D3": 146.83, "E3": 164.81, "G3": 196.00, "A3": 220.00,
  "C4": 261.63, "D4": 293.66, "E4": 329.63, "G4": 392.00, "A4": 440.00,
  "C5": 523.25, "D5": 587.33, "E5": 659.25, "G5": 783.99, "A5": 880.00,
  "C6": 1046.50, "D6": 1174.66, "E6": 1318.51, "G6": 1567.98, "A6": 1760.00,
};

// Play a synthesized electronic drum sound (Procedural Kick)
export function playKick(ctx: AudioContext, destination: AudioNode, time: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(destination);

  osc.frequency.setValueAtTime(150, time);
  osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.3);

  gain.gain.setValueAtTime(1, time);
  gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);

  osc.start(time);
  osc.stop(time + 0.3);
}

// Play a synthesized electronic snare or metallic click (Procedural Hi-Hat)
export function playHihat(ctx: AudioContext, destination: AudioNode, time: number) {
  const bufferSize = ctx.sampleRate * 0.1;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const biquad = ctx.createBiquadFilter();
  biquad.type = "highpass";
  biquad.frequency.setValueAtTime(7000, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.3, time);
  gain.gain.exponentialRampToValueAtTime(0.01, time + 0.08);

  noise.connect(biquad);
  biquad.connect(gain);
  gain.connect(destination);

  noise.start(time);
  noise.stop(time + 0.1);
}

// Play a deep sub bass note
export function playBass(ctx: AudioContext, destination: AudioNode, frequency: number, time: number, duration: number = 0.25) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.connect(gain);
  gain.connect(destination);

  osc.frequency.setValueAtTime(frequency, time);

  gain.gain.setValueAtTime(0.5, time);
  gain.gain.exponentialRampToValueAtTime(0.01, time + duration);

  osc.start(time);
  osc.stop(time + duration);
}

// Play synth melody lead note
export function playLead(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  time: number,
  waveType: "sine" | "square" | "sawtooth" | "triangle" = "sawtooth",
  duration: number = 0.25,
  cutoff: number = 1000,
  resonance: number = 1
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = waveType;
  osc.frequency.setValueAtTime(frequency, time);

  // Soft glide down on pitch
  osc.frequency.exponentialRampToValueAtTime(frequency * 0.98, time + duration);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, time);
  filter.Q.setValueAtTime(resonance, time);

  gain.connect(destination);
  filter.connect(gain);
  osc.connect(filter);

  gain.gain.setValueAtTime(0.4, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

  osc.start(time);
  osc.stop(time + duration);
}

// Apply real-time effects to an audio buffer source (Voice Modulator)
export function playAudBufferWithEffects(
  ctx: AudioContext,
  buffer: AudioBuffer,
  destination: AudioNode,
  settings: {
    pitchShift: number; // in semitones (-12 to 12)
    speedRate: number; // playback rate (0.5 to 2.0)
    robotic: boolean;
    highpass: number; // in Hz
    reverb: number; // reverb mix
  }
) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // Use playbackRate to shift pitch easily (affects speed too, which creates interesting voice clone styles)
  // Semitone ratio = 2 ^ (semitones / 12)
  const playbackRatio = Math.pow(2, settings.pitchShift / 12) * settings.speedRate;
  source.playbackRate.value = playbackRatio;

  let lastNode: AudioNode = source;

  // Robotic ring modulator using a local wave shaper or sine modulation node
  if (settings.robotic) {
    const modulator = ctx.createOscillator();
    const modGain = ctx.createGain();
    const carrierGain = ctx.createGain();

    modulator.type = "sine";
    modulator.frequency.value = 55; // 55Hz creates classic vintage metallic robot timbre

    modGain.gain.value = 1.0;

    // Bridge node logic: Ring modulate the carrier signals
    lastNode.connect(carrierGain);
    modulator.connect(modGain);
    modGain.connect(carrierGain.gain);

    lastNode = carrierGain;
    modulator.start();
    // Stop modulator when source finishes
    source.onended = () => {
      try { modulator.stop(); } catch (e) {}
    };
  }

  // Highpass filter
  if (settings.highpass > 10) {
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = settings.highpass;
    lastNode.connect(filter);
    lastNode = filter;
  }

  // Echo / delay feedback effect
  const delayNode = ctx.createDelay();
  const delayGain = ctx.createGain();
  delayNode.delayTime.value = 0.35; // 350ms echo
  delayGain.gain.value = 0.35; // feedback volume

  lastNode.connect(delayNode);
  delayNode.connect(delayGain);
  delayGain.connect(delayNode); // feedback loop
  delayGain.connect(destination); // output loop echo to main destination

  // Reverb channel
  if (settings.reverb > 0.05) {
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = createReverbConvolver(ctx, 1.8);
    
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = settings.reverb * 0.8;

    lastNode.connect(reverbNode);
    reverbNode.connect(reverbGain);
    reverbGain.connect(destination);
  }

  // Main direct route
  const mainGain = ctx.createGain();
  mainGain.gain.value = 0.95;
  lastNode.connect(mainGain);
  mainGain.connect(destination);

  source.start(0);
}
