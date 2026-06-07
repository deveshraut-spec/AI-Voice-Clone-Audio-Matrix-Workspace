import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  StopCircle,
  Upload,
  Play,
  PlayCircle,
  Pause,
  Trash2,
  Sliders,
  Sparkles,
  Music,
  Globe,
  Download,
  Activity,
  ChevronRight,
  RefreshCw,
  HelpCircle,
  Layers,
  Volume2,
} from "lucide-react";
import AudioMatrix from "./components/AudioMatrix";
import { ClonedVoiceData, GeneratedSong, LyricSection } from "./types";
import { pcmToAudioBuffer, playAudBufferWithEffects, createReverbConvolver } from "./utils/audioEngine";

// Preset default vocal carriers in case mic / upload is not available or user wants to test immediately
const PRESET_VOCAL_SAMPLES = [
  { id: "synth-carrier-1", name: "Symphonic Echo Profile" },
  { id: "synth-carrier-2", name: "Cyber Robotic carrier" },
];

export default function App() {
  // Web Audio Context State
  const [audioCtx, setAudioCtx] = useState<AudioContext | null>(null);
  const mainDestinationRef = useRef<AudioNode | null>(null);

  // Voice Cloner States
  const [clonedVoices, setClonedVoices] = useState<ClonedVoiceData[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("");
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingDuration, setRecordingDuration] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string>("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const durationTimerIdRef = useRef<number | null>(null);

  // Active Voice Parameter Sliders (for current selected voice clone)
  const [pitchShift, setPitchShift] = useState<number>(0);
  const [speedRate, setSpeedRate] = useState<number>(1.0);
  const [isRobotic, setIsRobotic] = useState<boolean>(false);
  const [highpassFilter, setHighpassFilter] = useState<number>(0);
  const [voiceReverb, setVoiceReverb] = useState<number>(0);

  // System status & Help modals
  const [showWelcome, setShowWelcome] = useState<boolean>(true);

  // Text-To-Speech (TTS) States
  const [ttsText, setTtsText] = useState<string>("Welcome to the voice cloning matrix. Speak cleanly into your capture module.");
  const [ttsVoice, setTtsVoice] = useState<string>("Kore");
  const [ttsEmotion, setTtsEmotion] = useState<string>("neutral");
  const [ttsAccent, setTtsAccent] = useState<string>("American");
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [synthesizedPhrases, setSynthesizedPhrases] = useState<Array<{
    id: string;
    text: string;
    voice: string;
    emotion: string;
    accent: string;
    timestamp: string;
    audioBuffer: AudioBuffer;
    url: string;
  }>>([]);

  // Lyrics Composer States
  const [lyricsTheme, setLyricsTheme] = useState<string>("Solitary AI explorer searching for ancient organic radio beacons");
  const [songGenre, setSongGenre] = useState<string>("ambient cyberpunk");
  const [songMood, setSongMood] = useState<string>("wistful and cinematic");
  const [isGeneratingLyrics, setIsGeneratingLyrics] = useState<boolean>(false);
  const [generatedSong, setGeneratedSong] = useState<GeneratedSong | null>(null);
  const [lyricsError, setLyricsError] = useState<string>("");

  // Initialize Audio Context on demand / first click
  const ensureAudioContext = async () => {
    if (!audioCtx) {
      const CtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new CtxClass();
      
      // Setup master gain / analyzer Node
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.85, ctx.currentTime);
      masterGain.connect(ctx.destination);
      mainDestinationRef.current = masterGain;

      setAudioCtx(ctx);
      return { ctx, destination: masterGain };
    }
    
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    return { ctx: audioCtx, destination: mainDestinationRef.current };
  };

  // Helper: Create a demo synthetic carrier buffer when Mic is blocked by iframe security
  const generateProceduralCarrier = (ctx: AudioContext, type: "vocal-synth" | "cyber"): AudioBuffer => {
    const rate = ctx.sampleRate;
    const durationSec = 3.5;
    const len = rate * durationSec;
    const buffer = ctx.createBuffer(1, len, rate);
    const channel = buffer.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const time = i / rate;
      // Synthesize an rich layered voice-like vowel carrier ("Ahhh" or "Oohh")
      const baseFreq = 120 + Math.sin(time * 2 * Math.PI) * 4; // subtle vibrato
      const form1 = 500; // first formant
      const form2 = 1500; // second formant

      const fundamental = Math.sin(2 * Math.PI * baseFreq * time);
      const partial1 = 0.5 * Math.sin(2 * Math.PI * (baseFreq * 2) * time);
      const partial2 = 0.25 * Math.sin(2 * Math.PI * form1 * time);
      const partial3 = 0.1 * Math.sin(2 * Math.PI * form2 * time);
      
      let sample = (fundamental + partial1 + partial2 + partial3) / 1.85;

      // Noise component
      sample += (Math.random() * 2 - 1) * 0.02 * (0.5 + 0.5 * Math.cos(2 * Math.PI * 5 * time));

      // Simple amplitude envelope
      let amp = 1.0;
      if (time < 0.4) amp = time / 0.4;
      else if (time > durationSec - 0.5) amp = (durationSec - time) / 0.5;

      channel[i] = sample * amp;
    }
    return buffer;
  };

  // Synchronize Voice state with selected Voice settings
  useEffect(() => {
    if (!selectedVoiceId) return;
    const currentVoice = clonedVoices.find((v) => v.id === selectedVoiceId);
    if (currentVoice) {
      setPitchShift(currentVoice.settings.pitchShift);
      setSpeedRate(currentVoice.settings.speedRate);
      setIsRobotic(currentVoice.settings.robotic);
      setHighpassFilter(currentVoice.settings.highpass);
      setVoiceReverb(currentVoice.settings.reverb);
    }
  }, [selectedVoiceId]);

  // Push parameter edits back to the specific cloned voice
  const applyParametersToSelected = () => {
    if (!selectedVoiceId) return;
    setClonedVoices((prev) =>
      prev.map((v) => {
        if (v.id === selectedVoiceId) {
          return {
            ...v,
            settings: {
              pitchShift,
              speedRate,
              robotic: isRobotic,
              highpass: highpassFilter,
              reverb: voiceReverb,
            },
          };
        }
        return v;
      })
    );
  };

  useEffect(() => {
    applyParametersToSelected();
  }, [pitchShift, speedRate, isRobotic, highpassFilter, voiceReverb]);

  // Audio Recording (Microphone voice cloning capture)
  const startMicRecording = async () => {
    try {
      const { ctx } = await ensureAudioContext();
      if (!ctx) return;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      setRecordingDuration(0);

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/wav" });
        const blobUrl = URL.createObjectURL(audioBlob);

        // Convert Blob to AudioBuffer for Web Audio processing
        const arrayBuffer = await audioBlob.arrayBuffer();
        ctx.decodeAudioData(
          arrayBuffer,
          (decodedBuffer) => {
            const newVoice: ClonedVoiceData = {
              id: `voice-${Date.now()}`,
              name: `Voice Clone #${clonedVoices.length + 1}`,
              blobUrl,
              audioBuffer: decodedBuffer,
              recordedAt: new Date().toLocaleTimeString(),
              duration: decodedBuffer.duration,
              settings: {
                pitchShift: 0,
                speedRate: 1.0,
                robotic: false,
                highpass: 0,
                reverb: 0,
              },
            };
            setClonedVoices((prev) => [newVoice, ...prev]);
            setSelectedVoiceId(newVoice.id);
          },
          (err) => console.error("Decoding audio data failed", err)
        );

        // Stop all mic tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      // Start duration counter
      const startTime = Date.now();
      durationTimerIdRef.current = window.setInterval(() => {
        setRecordingDuration(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);

      mediaRecorder.start();
      setIsRecording(true);
      setUploadError("");
    } catch (err: any) {
      console.warn("Microphone not available or blocked in Iframe:", err);
      setUploadError("Microphone blocked or not supported. Try using 'Trigger Demo Carrier' or 'Upload Local Audio file' below!");
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (durationTimerIdRef.current) {
        clearInterval(durationTimerIdRef.current);
        durationTimerIdRef.current = null;
      }
    }
  };

  // Add default demo procedural voice carriers instantly
  const addDemoVocalProfile = async (type: "symphonic" | "cyber") => {
    const { ctx } = await ensureAudioContext();
    if (!ctx) return;

    const proceduralBuffer = generateProceduralCarrier(ctx, type === "symphonic" ? "vocal-synth" : "cyber");
    const nameStr = type === "symphonic" ? "AI Echo Carrier (Procedural)" : "Modular Pulse Matrix";

    const newVoice: ClonedVoiceData = {
      id: `voice-demo-${Date.now()}`,
      name: nameStr,
      blobUrl: "",
      audioBuffer: proceduralBuffer,
      recordedAt: new Date().toLocaleTimeString(),
      duration: proceduralBuffer.duration,
      settings: {
        pitchShift: type === "cyber" ? -4 : 2,
        speedRate: 1.0,
        robotic: type === "cyber",
        highpass: 350,
        reverb: 0.45,
      },
    };

    setClonedVoices((prev) => [newVoice, ...prev]);
    setSelectedVoiceId(newVoice.id);
  };

  // Upload Local Audio Carrier
  const handleVocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    setUploadError("");

    try {
      const { ctx } = await ensureAudioContext();
      if (!ctx) return;

      const arrayBuffer = await file.arrayBuffer();
      ctx.decodeAudioData(
        arrayBuffer,
        (decodedBuffer) => {
          const newVoice: ClonedVoiceData = {
            id: `voice-upload-${Date.now()}`,
            name: file.name.replace(/\.[^/.]+$/, ""), // strip extension
            blobUrl: URL.createObjectURL(file),
            audioBuffer: decodedBuffer,
            recordedAt: new Date().toLocaleTimeString(),
            duration: decodedBuffer.duration,
            settings: {
              pitchShift: 0,
              speedRate: 1.0,
              robotic: false,
              highpass: 0,
              reverb: 0,
            },
          };
          setClonedVoices((prev) => [newVoice, ...prev]);
          setSelectedVoiceId(newVoice.id);
        },
        (err) => {
          setUploadError("Invalid audio format or codec. Please upload MP3, WAV or AAC.");
        }
      );
    } catch (err: any) {
      setUploadError("Could not decode audio. Make sure it's an audio file.");
    }
  };

  // Play Selected Voice with user effects custom matrix parameters
  const playSelectedVoiceOutput = async () => {
    const voiceObj = clonedVoices.find((v) => v.id === selectedVoiceId);
    if (!voiceObj || !voiceObj.audioBuffer) return;

    const { ctx, destination } = await ensureAudioContext();
    if (!ctx || !destination) return;

    playAudBufferWithEffects(ctx, voiceObj.audioBuffer, destination, voiceObj.settings);
  };

  // Text-To-Speech (TTS) Pipeline triggering
  const generateTtsSpeech = async () => {
    if (!ttsText.trim()) return;

    setIsSynthesizing(true);
    const { ctx, destination } = await ensureAudioContext();

    try {
      const response = await fetch("/api/generate-tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: ttsText,
          voice: ttsVoice,
          emotion: ttsEmotion,
          accent: ttsAccent,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to synthesize TTS transcript.");
      }

      const parsed = await response.json();
      if (!parsed.success || !parsed.audioData) {
        throw new Error(parsed.error || "No audio content returned by the model.");
      }

      if (ctx) {
        // Decode the processed base64 PCM stream returning from Gemini 3.1 TTS server-side model
        const buffer = pcmToAudioBuffer(ctx, parsed.audioData, parsed.sampleRate || 24000);

        // Instantly play
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        if (destination) {
          source.connect(destination);
        }
        source.start(0);

        // Keep it in historical tape ledger
        const blob = new Blob([new Uint8Array(atob(parsed.audioData).split("").map((c) => c.charCodeAt(0)))], {
          type: "audio/pcm",
        });

        const newTape = {
          id: `tts-tape-${Date.now()}`,
          text: ttsText,
          voice: ttsVoice,
          emotion: ttsEmotion,
          accent: ttsAccent,
          timestamp: new Date().toLocaleTimeString(),
          audioBuffer: buffer,
          url: URL.createObjectURL(blob),
        };

        setSynthesizedPhrases((prev) => [newTape, ...prev]);
      }
    } catch (err: any) {
      alert(`TTS Synthesis Error: ${err.message || "Is the GEMINI_API_KEY populated?"}`);
    } finally {
      setIsSynthesizing(false);
    }
  };

  // Play compiled historic tape
  const playTape = async (tape: any) => {
    const { ctx, destination } = await ensureAudioContext();
    if (!ctx || !destination) return;

    const source = ctx.createBufferSource();
    source.buffer = tape.audioBuffer;
    source.connect(destination);
    source.start(0);
  };

  // Convert compiled synthetic tape into a user clone carrier!
  const saveTapeAsVocalClone = (tape: any) => {
    const newVoice: ClonedVoiceData = {
      id: `voice-tape-${Date.now()}`,
      name: `Synthesised ${tape.voice} Tape`,
      blobUrl: tape.url,
      audioBuffer: tape.audioBuffer,
      recordedAt: new Date().toLocaleTimeString(),
      duration: tape.audioBuffer.duration,
      settings: {
        pitchShift: 0,
        speedRate: 1.0,
        robotic: false,
        highpass: 0,
        reverb: 0.15,
      },
    };
    setClonedVoices((prev) => [newVoice, ...prev]);
    setSelectedVoiceId(newVoice.id);
  };

  // Song Lyric Composer Engine based on User Themes
  const generateSongLyrics = async () => {
    if (!lyricsTheme.trim()) return;

    setIsGeneratingLyrics(true);
    setLyricsError("");

    try {
      const response = await fetch("/api/generate-lyrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme: lyricsTheme,
          genre: songGenre,
          mood: songMood,
        }),
      });

      if (!response.ok) {
        throw new Error("Lyrics engine failed to write content. Please try again.");
      }

      const songData: GeneratedSong = await response.json();
      setGeneratedSong(songData);
    } catch (err: any) {
      setLyricsError(err.message || "Failed to compile theme. Please verify connectivity.");
    } finally {
      setIsGeneratingLyrics(false);
    }
  };

  const deleteVoice = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setClonedVoices((prev) => prev.filter((v) => v.id !== id));
    if (selectedVoiceId === id) {
      setSelectedVoiceId("");
    }
  };

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Dynamic Ambient Background Elements */}
      <div className="absolute top-0 left-0 w-full h-[320px] bg-gradient-to-b from-indigo-950/20 to-transparent pointer-events-none" />

      {/* Main HUD Nav bar */}
      <header className="border-b border-slate-900 bg-slate-950/40 backdrop-blur-md sticky top-0 z-50 transition-all">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <Activity className="h-5 w-5 text-indigo-100 animate-pulse" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white font-sans flex items-center gap-2">
                AI Voice Clone & Audio Matrix Workspace
              </h1>
              <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">
                Multimodal synthesis system
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[10px] uppercase font-mono tracking-widest bg-emerald-500/10 text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-500/20 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
              Web Audio Server Connected
            </span>
            <button
              onClick={() => setShowWelcome(!showWelcome)}
              className="text-slate-400 hover:text-slate-200 transition text-xs flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl"
            >
              <HelpCircle className="h-4 w-4" />
              Information Workspace
            </button>
          </div>
        </div>
      </header>

      {/* Primary Layout Frame */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 relative z-10 transition-all">
        {/* System Guidance Box */}
        {showWelcome && (
          <div id="workspace-manual" className="col-span-12 bg-indigo-950/20 border border-indigo-500/20 rounded-2xl p-5 mb-2 relative overflow-hidden backdrop-blur-sm transition">
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <span className="text-[10px] font-mono uppercase bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-md font-bold">
                  Workspace Blueprint
                </span>
                <h3 className="text-base font-semibold text-white">Interactive Synthesizer Instructions</h3>
                <p className="text-slate-300 text-sm max-w-4xl leading-relaxed">
                  Welcome to your voice engineering terminal. This software runs full client-side Audio Buffer processing alongside high performance 
                  synthesizer modules. Try capturing your voice, applying metallic ring modulation, or let the AI procedurally map complex music notation using only a single keyword.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 text-xs text-slate-400">
                  <div className="flex items-start gap-2">
                    <div className="text-indigo-400 font-bold font-mono">01.</div>
                    <span><strong>Voice Clone:</strong> Speak or upload audio blocks, customize pitch multipliers, speed rate, and highpass values.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="text-indigo-400 font-bold font-mono">02.</div>
                    <span><strong>Tone TTS:</strong> Write text and specify character accents or emotional voices. Gemini TTS synthesizes 24kHz master sound files instantly.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="text-indigo-400 font-bold font-mono">03.</div>
                    <span><strong>Lyria Grid:</strong> Type keywords like <em>Glitch</em> or <em>Atmosphere</em>. The matrices map notes and rhythms over 16-step cycles.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="text-indigo-400 font-bold font-mono">04.</div>
                    <span><strong>Theme Lyrics:</strong> Formulate raw themes. The generator outputs clean verses and BPM parameters.</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setShowWelcome(false)}
                className="text-slate-400 hover:text-white text-xs font-mono uppercase border border-slate-800 bg-slate-900/40 hover:bg-slate-900 px-2.5 py-1 rounded"
              >
                Hide Manual
              </button>
            </div>
          </div>
        )}

        {/* LEFT COLUMN: VOICE CLONE MATRIX & CONTROLS (5 Cols) */}
        <section className="lg:col-span-5 space-y-7">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white tracking-wide uppercase font-mono flex items-center gap-2">
                <Mic className="h-4.5 w-4.5 text-indigo-450" />
                Capture voice module
              </h2>
              <span className="text-[10px] text-indigo-400 font-mono">WAV/PCM capture Channel</span>
            </div>

            {/* Mic Capture Dashboard */}
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                To clone a voice, capture standard tone inputs using your mic, or select one of the procedural voices below.
              </p>

              <div className="flex flex-wrap gap-2.5">
                {isRecording ? (
                  <button
                    id="stop-rec-btn"
                    onClick={stopMicRecording}
                    className="flex-1 min-w-[130px] flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white font-medium py-2.5 px-4 rounded-xl transition-all shadow-lg text-sm animate-pulse"
                  >
                    <StopCircle className="h-4 w-4" />
                    Stop ({recordingDuration}s)
                  </button>
                ) : (
                  <button
                    id="start-rec-btn"
                    onClick={startMicRecording}
                    className="flex-1 min-w-[130px] flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2.5 px-4 rounded-xl transition-all shadow-lg text-sm"
                  >
                    <Mic className="h-4 w-4" />
                    Record Mic Input
                  </button>
                )}

                <div className="relative flex-1 min-w-[130px] bg-slate-950 border border-slate-850 hover:border-slate-800 rounded-xl transition-all flex items-center justify-center gap-2 text-slate-300 py-2.5 px-4 cursor-pointer text-sm font-medium">
                  <Upload className="h-4 w-4 text-indigo-400" />
                  <span>Upload wav/mp3</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleVocalUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              {uploadError && <div className="text-rose-400 text-xs text-center font-mono">{uploadError}</div>}

              {/* Instant Procedural Test Templates */}
              <div className="pt-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1.5">No MIC? Trigger Instant Demo carriers</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => addDemoVocalProfile("symphonic")}
                    className="flex-1 bg-slate-950/80 hover:bg-slate-900 border border-slate-850 py-1.5 px-3 rounded-lg text-xs text-indigo-300 transition duration-150"
                  >
                    + Add Echo Profile
                  </button>
                  <button
                    onClick={() => addDemoVocalProfile("cyber")}
                    className="flex-1 bg-slate-950/80 hover:bg-slate-900 border border-slate-850 py-1.5 px-3 rounded-lg text-xs text-teal-300 transition duration-150"
                  >
                    + Add Pulse Carrier
                  </button>
                </div>
              </div>
            </div>

            {/* Vocal profiles database list */}
            <div className="space-y-2">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Recorded / Loaded Carriers</label>
              {clonedVoices.length === 0 ? (
                <div className="border border-dashed border-slate-800 rounded-xl p-6 text-center text-slate-500 text-xs">
                  No active carrier files loaded. Record or drag an audio clip into the engine to begin cloning.
                </div>
              ) : (
                <div className="max-h-[170px] overflow-y-auto space-y-1.5 pr-1">
                  {clonedVoices.map((voice) => (
                    <div
                      key={voice.id}
                      onClick={() => setSelectedVoiceId(voice.id)}
                      className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition ${
                        selectedVoiceId === voice.id
                          ? "bg-indigo-600/10 border-indigo-500/50"
                          : "bg-slate-950 border-slate-850/60 hover:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`h-2 w-2 rounded-full ${selectedVoiceId === voice.id ? "bg-indigo-400 animate-ping" : "bg-slate-600"}`} />
                        <div className="truncate">
                          <p className="text-xs font-semibold text-white truncate">{voice.name}</p>
                          <p className="text-[9px] text-slate-500 font-mono">
                            Duration: {voice.duration.toFixed(2)}s | Added: {voice.recordedAt}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={(e) => deleteVoice(voice.id, e)}
                        className="p-1 text-slate-500 hover:text-slate-300 hover:bg-slate-900 rounded transition"
                        title="Delete profile"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* CLONE ADJUSTMENTS BAR (Only visible if profile exists) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white tracking-wide uppercase font-mono flex items-center gap-2">
                <Sliders className="h-4.5 w-4.5 text-indigo-400" />
                Carrier Mutation Parameters
              </h2>
              <span className="text-[10px] text-indigo-400 font-mono">Web Audio DSP layer</span>
            </div>

            {!selectedVoiceId ? (
              <div className="text-center py-6 text-slate-500 text-xs">
                Select a recorded or demo voice profile card above to enable parameter mutation algorithms.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold block text-indigo-300">Active Profile:</span>
                  <span className="text-xs font-bold font-mono text-white bg-slate-950 px-2 py-0.5 rounded border border-slate-850">
                    {clonedVoices.find((v) => v.id === selectedVoiceId)?.name}
                  </span>
                </div>

                {/* Pitch Multiplication */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono">Pitch Shift (Semiotones)</span>
                    <span className="font-mono text-indigo-300 font-bold">{pitchShift > 0 ? `+${pitchShift}` : pitchShift} st</span>
                  </div>
                  <input
                    type="range"
                    min="-12"
                    max="12"
                    step="1"
                    value={pitchShift}
                    onChange={(e) => setPitchShift(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                  />
                </div>

                {/* Speed Multiplier */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono">Playback Velocity</span>
                    <span className="font-mono text-indigo-300 font-bold">{speedRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.05"
                    value={speedRate}
                    onChange={(e) => setSpeedRate(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                  />
                </div>

                {/* Cutoff frequency */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono">Highpass Filter frequency</span>
                    <span className="font-mono text-indigo-300 font-bold">{highpassFilter} Hz</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1000"
                    step="25"
                    value={highpassFilter}
                    onChange={(e) => setHighpassFilter(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                  />
                </div>

                {/* Reverb spacer */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono">Synthesized Space Reverb</span>
                    <span className="font-mono text-indigo-300 font-bold">{Math.round(voiceReverb * 100)}% mix</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(voiceReverb * 100)}
                    onChange={(e) => setVoiceReverb(Number(e.target.value) / 100)}
                    className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                  />
                </div>

                {/* Robot Shaper */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-850 rounded-xl">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-slate-200">Metallic Ring Modulation</span>
                    <span className="text-[10px] text-slate-500 font-mono">Tear carrier apart with 55Hz wave</span>
                  </div>
                  <button
                    onClick={() => setIsRobotic(!isRobotic)}
                    className={`px-3 py-1.5 text-[10px] uppercase font-bold font-mono rounded-lg border transition ${
                      isRobotic
                        ? "bg-amber-500/20 border-amber-400 text-amber-300"
                        : "bg-slate-900 border-slate-800 text-slate-500"
                    }`}
                  >
                    {isRobotic ? "MODULATOR ACTIVE" : "MODULATOR OFF"}
                  </button>
                </div>

                <button
                  id="vocal-play-voice-btn"
                  onClick={playSelectedVoiceOutput}
                  className="w-full bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-white font-medium py-3 rounded-xl transition flex items-center justify-center gap-2 hover:indigo-glow shadow-md"
                >
                  <PlayCircle className="h-5 w-5 text-indigo-400" />
                  Trigger Carrier Playback
                </button>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: MULTI-SPEAKER TTS ENGINE (7 Cols) */}
        <section className="lg:col-span-7 space-y-7">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white tracking-wide uppercase font-mono flex items-center gap-2">
                <Globe className="h-4.5 w-4.5 text-indigo-400" />
                Multi-Speaker TTS Composer
              </h2>
              <span className="text-[10px] uppercase font-mono tracking-widest bg-violet-500/10 text-violet-300 px-2.5 py-0.5 rounded-md border border-violet-500/25">
                Gemini 3.1 TTS
              </span>
            </div>

            <p className="text-xs text-slate-400">
              Formulate verbal transcripts here. Specify multi-speaker configurations, emotional moods, and accents, and stream them into playable files.
            </p>

            {/* Main TTS Input */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Script Blueprint</label>
                <textarea
                  id="tts-text-input"
                  rows={3}
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  placeholder="Enter script text for voice synthesis..."
                  className="w-full text-sm bg-slate-950 border border-slate-850 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-mono placeholder:text-slate-600 outline-none"
                />
              </div>

              {/* Synthesizer Parameters (Accents & Emotions) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Voice profile */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Speaker Profile</label>
                  <select
                    id="tts-voice-select"
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 text-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  >
                    <option value="Kore">Kore - Calm & Grounded</option>
                    <option value="Puck">Puck - Interactive & Bright</option>
                    <option value="Charon">Charon - Deep & Warm</option>
                    <option value="Fenrir">Fenrir - Resolute & Bold</option>
                    <option value="Zephyr">Zephyr - Soft & Aerial</option>
                  </select>
                </div>

                {/* Emotional Presets */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Tone Delivery</label>
                  <select
                    id="tts-emotion-select"
                    value={ttsEmotion}
                    onChange={(e) => setTtsEmotion(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 text-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  >
                    <option value="neutral">Neutral & Direct</option>
                    <option value="energetic">Energetic / Elevated</option>
                    <option value="whispering">Soft Whisper</option>
                    <option value="warm">Intimate & Warm</option>
                    <option value="professional">Professional Broadcast</option>
                    <option value="angry">Tense & Hostile</option>
                    <option value="cinematic">Heavy & Cinematic</option>
                  </select>
                </div>

                {/* Accent profiles */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Speech Accent</label>
                  <select
                    id="tts-accent-select"
                    value={ttsAccent}
                    onChange={(e) => setTtsAccent(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 text-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  >
                    <option value="American">American Standard</option>
                    <option value="British">British RP</option>
                    <option value="Australian">Australian Tide</option>
                    <option value="Scottish">Scottish Air</option>
                    <option value="Indian">Indian Accentuation</option>
                    <option value="French">Parisian Inflected</option>
                    <option value="Japanese">Zen Accent</option>
                  </select>
                </div>
              </div>

              <button
                id="tts-generate-btn"
                disabled={isSynthesizing}
                onClick={generateTtsSpeech}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-900 border border-indigo-500/20 text-white font-medium py-3 rounded-xl transition flex items-center justify-center gap-2 shadow-lg"
              >
                {isSynthesizing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin text-slate-100" />
                    Generating 24kHz Audio...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4.5 w-4.5 text-slate-150" />
                    Synthesize Speech Blueprint
                  </>
                )}
              </button>
            </div>

            {/* Historic tapes array shelf */}
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <label className="text-[10px] font-semibold text-slate-450 uppercase tracking-wider block">Synthesized Tape Deck Library</label>
              {synthesizedPhrases.length === 0 ? (
                <div className="text-center text-slate-500 text-xs py-5">
                  Your tape deck library is empty. Synthesize a phrase above to store dynamic vocal layers.
                </div>
              ) : (
                <div className="max-h-[175px] overflow-y-auto space-y-2 pr-1">
                  {synthesizedPhrases.map((tape) => (
                    <div
                      key={tape.id}
                      className="bg-slate-950 border border-slate-850/80 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex-1 space-y-1">
                        <p className="text-white font-mono break-words leading-relaxed">"{tape.text}"</p>
                        <div className="flex flex-wrap gap-2 text-[10px] text-slate-450">
                          <span className="bg-indigo-500/10 text-indigo-300 border border-indigo-500/15 py-0.5 px-1.5 rounded-md font-mono">
                            VOICE: {tape.voice}
                          </span>
                          <span className="bg-emerald-500/10 text-emerald-300 border border-emerald-500/15 py-0.5 px-1.5 rounded-md font-mono">
                            TONE: {tape.emotion}
                          </span>
                          <span className="bg-amber-500/10 text-amber-300 border border-amber-500/15 py-0.5 px-1.5 rounded-md font-mono">
                            ACCENT: {tape.accent}
                          </span>
                          <span className="text-slate-550 font-mono py-0.5 px-0.5">{tape.timestamp}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-center">
                        <button
                          onClick={() => playTape(tape)}
                          className="bg-indigo-600/15 hover:bg-indigo-650/30 text-indigo-300 border border-indigo-500/15 px-3 py-2 rounded-xl flex items-center gap-1 font-medium transition"
                          title="Play raw synthesized voice"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Listen
                        </button>
                        <button
                          onClick={() => saveTapeAsVocalClone(tape)}
                          className="bg-emerald-600/15 hover:bg-emerald-650/30 text-emerald-300 border border-emerald-500/15 px-3 py-2 rounded-xl flex items-center gap-1 font-medium transition"
                          title="Clone this tape to carrier mutator panel"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Clone Carrier
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SPANNING BOTTOM CONTAINER - CENTRAL SEQUENCER WORKSPACE (12 Cols) */}
        <div className="col-span-12">
          <AudioMatrix audioCtx={audioCtx} mainDestination={mainDestinationRef.current} />
        </div>

        {/* LYRIC GENERATOR ENGINE HUD MODULE (12 Cols) */}
        <section id="lyric-generation-module" className="col-span-12 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-800 pb-5 gap-4">
            <div>
              <h2 className="text-xl font-sans font-semibold tracking-tight text-white flex items-center gap-2">
                <Music className="h-5 w-5 text-indigo-400 animate-pulse" />
                Theme Lyrical Sync Composer
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Formulate fully structured text lyrics powered by structural song frameworks mapped to user-defined moods.
              </p>
            </div>
            <span className="text-[10px] uppercase font-mono tracking-widest bg-violet-500/10 text-violet-300 px-3 py-1 rounded-md border border-violet-500/20">
              Lyrical Engine Active
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Parameters */}
            <div className="lg:col-span-4 bg-slate-950 p-4 border border-slate-850 rounded-xl space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Lyrical Theme Context</label>
                <textarea
                  id="lyrics-theme-input"
                  rows={3}
                  value={lyricsTheme}
                  onChange={(e) => setLyricsTheme(e.target.value)}
                  placeholder="E.g., Lonely space satellite emitting cosmic synth wave signals..."
                  className="w-full text-xs bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all placeholder:text-slate-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Style Genre</label>
                  <input
                    id="lyrics-genre-input"
                    type="text"
                    value={songGenre}
                    onChange={(e) => setSongGenre(e.target.value)}
                    placeholder="E.g., Synthwave"
                    className="w-full text-xs bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-mono outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Vocal Mood</label>
                  <input
                    id="lyrics-mood-input"
                    type="text"
                    value={songMood}
                    onChange={(e) => setSongMood(e.target.value)}
                    placeholder="E.g., melancholic, angry"
                    className="w-full text-xs bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-mono outline-none"
                  />
                </div>
              </div>

              <button
                id="lyrics-generate-btn"
                disabled={isGeneratingLyrics}
                onClick={generateSongLyrics}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-900 text-white font-medium py-2.5 px-4 rounded-xl text-xs transition duration-150 flex items-center justify-center gap-1.5"
              >
                {isGeneratingLyrics ? (
                  <>
                    <RefreshCw className="h-4.5 w-4.5 animate-spin" />
                    Writing Lyrics...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4.5 w-4.5" />
                    Compose Theme Lyrics
                  </>
                )}
              </button>

              {lyricsError && <div className="text-rose-400 text-[10px] font-mono mt-1 text-center">{lyricsError}</div>}
            </div>

            {/* Right Lyrical View Screen */}
            <div className="lg:col-span-8 bg-slate-950/80 border border-slate-850/80 rounded-xl p-5 min-h-[295px] flex flex-col justify-between">
              {!generatedSong ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-2">
                  <Music className="h-8 w-8 text-slate-600 animate-pulse" />
                  <p className="text-xs">No active lyrical scripts compiled yet.</p>
                  <p className="text-[10px] text-slate-600 max-w-sm">
                    Input a conceptual theme onto the parameters module on the left side to compile styled song layouts.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="border-b border-slate-850 pb-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide uppercase font-mono">
                        {generatedSong.title}
                      </h3>
                      <div className="flex items-center gap-3 text-[10px] text-slate-400 font-mono mt-1 uppercase">
                        <span>Tempo: <strong>{generatedSong.bpm} BPM</strong></span>
                        <span>Key: <strong>{generatedSong.scale}</strong></span>
                        <span>Delivery: <strong>{generatedSong.vocalStyle}</strong></span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        const blob = new Blob(
                          [
                            `Title: ${generatedSong.title}\nBPM: ${generatedSong.bpm}\nKey: ${generatedSong.scale}\n\n` +
                              generatedSong.sections.map((s) => `[${s.name}] (${s.cue})\n${s.lyrics}\n`).join("\n"),
                          ],
                          { type: "text/plain" }
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `${generatedSong.title.toLowerCase().replace(/\s+/g, "_")}_lyrics.txt`;
                        a.click();
                      }}
                      className="bg-slate-900 hover:bg-slate-850 border border-slate-800 px-3 py-1 text-[10px] font-mono rounded flex items-center gap-1.5 transition text-indigo-300"
                      title="Download song sheet"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Save Song Sheet (.txt)
                    </button>
                  </div>

                  {/* Lyrical section cards wrapper */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[350px] overflow-y-auto pr-1">
                    {generatedSong.sections.map((section, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-900/50 border border-slate-850 rounded-xl p-3.5 space-y-2 prose prose-invert max-w-none transition"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase font-bold font-mono text-indigo-300">
                            [{section.name}]
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono text-right italic font-semibold">
                            {section.cue}
                          </span>
                        </div>
                        <p className="text-slate-200 text-xs font-mono whitespace-pre-line leading-relaxed">
                          {section.lyrics}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Aesthetic status foot section */}
      <footer className="border-t border-slate-900 bg-slate-950/20 py-5 text-center text-slate-500 text-[10px] font-mono uppercase tracking-widest">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-2">
          <span>AI Voice Clone & Audio Matrix v1.4.0</span>
          <span>Google AI Studio Antigravity Workspace Node</span>
        </div>
      </footer>
    </div>
  );
}
