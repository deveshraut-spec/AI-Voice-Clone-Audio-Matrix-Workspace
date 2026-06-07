import React, { useState, useEffect, useRef } from "react";
import { Play, Square, Sparkles, Wand2, Volume2, HelpCircle, Activity, Info, RefreshCw } from "lucide-react";
import { SynthStep, LyriaMatrixSchema } from "../types";
import { playKick, playHihat, playBass, playLead, NOTE_FREQUENCIES } from "../utils/audioEngine";

// Default standard track patterns
const DEFAULT_BPM = 120;
const INITIAL_BASS_PATTERN = [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false];
const INITIAL_KICK_PATTERN = [true, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false];
const INITIAL_HIHAT_PATTERN = [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, true];

// Initial melody scale (Pentatonic Minor in A)
const MELODY_SCALE = ["A3", "C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5", "C6"];

interface AudioMatrixProps {
  audioCtx: AudioContext | null;
  mainDestination: AudioNode | null;
}

export default function AudioMatrix({ audioCtx, mainDestination }: AudioMatrixProps) {
  // Sequencer Settings
  const [bpm, setBpm] = useState<number>(DEFAULT_BPM);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [synthWave, setSynthWave] = useState<"sine" | "square" | "sawtooth" | "triangle">("sawtooth");
  const [resonance, setResonance] = useState<number>(4);
  const [cutoff, setCutoff] = useState<number>(1200);

  // Active Grids (16 steps)
  const [kickGrid, setKickGrid] = useState<boolean[]>(INITIAL_KICK_PATTERN);
  const [hihatGrid, setHihatGrid] = useState<boolean[]>(INITIAL_HIHAT_PATTERN);
  const [bassGrid, setBassGrid] = useState<boolean[]>(INITIAL_BASS_PATTERN);
  
  // Lead melody pattern is an array of SynthSteps
  const [leadGrid, setLeadGrid] = useState<SynthStep[]>(() => {
    return Array.from({ length: 16 }, (_, i) => ({
      step: i,
      note: MELODY_SCALE[Math.floor(Math.random() * (MELODY_SCALE.length - 4)) + 2],
      trigger: i % 4 === 0,
    }));
  });

  // Lyria search parameter
  const [lyriaWord, setLyriaWord] = useState<string>("");
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Refs for real-time play scheduling
  const nextStepTimeRef = useRef<number>(0);
  const stepIntervalRef = useRef<number>(0.125); // 16th note length in seconds
  const currentStepRef = useRef<number>(0);
  const sequencerTimerIdRef = useRef<number | null>(null);

  // Synth channel settings
  const [leadVol, setLeadVol] = useState<number>(0.4);
  const [bassVol, setBassVol] = useState<number>(0.5);
  const [kickVol, setKickVol] = useState<number>(0.8);
  const [hihatVol, setHihatVol] = useState<number>(0.4);

  // Handle step sequencing tick
  const handleTick = (time: number) => {
    if (!audioCtx || !mainDestination) return;

    const step = currentStepRef.current;

    // Trigger synthesizers
    if (kickGrid[step]) {
      const kickGain = audioCtx.createGain();
      kickGain.gain.value = kickVol;
      kickGain.connect(mainDestination);
      playKick(audioCtx, kickGain, time);
    }

    if (hihatGrid[step]) {
      const hihatGain = audioCtx.createGain();
      hihatGain.gain.value = hihatVol;
      hihatGain.connect(mainDestination);
      playHihat(audioCtx, hihatGain, time);
    }

    if (bassGrid[step]) {
      const bassGain = audioCtx.createGain();
      bassGain.gain.value = bassVol;
      bassGain.connect(mainDestination);
      // Play low frequency matched note dynamically
      playBass(audioCtx, bassGain, 55, time, stepIntervalRef.current * 0.9);
    }

    const leadNote = leadGrid[step];
    if (leadNote?.trigger) {
      const leadGain = audioCtx.createGain();
      leadGain.gain.value = leadVol;
      leadGain.connect(mainDestination);
      const freq = NOTE_FREQUENCIES[leadNote.note] || 440;
      playLead(audioCtx, leadGain, freq, time, synthWave, stepIntervalRef.current * 0.95, cutoff, resonance);
    }

    // Step Increment
    React.startTransition(() => {
      setCurrentStep(step);
    });
    currentStepRef.current = (step + 1) % 16;
  };

  // Clock Scheduler for Web Audio API
  useEffect(() => {
    // 16th Note interval duration = (60 / BPM) / 4
    stepIntervalRef.current = 60 / bpm / 4;
  }, [bpm]);

  const scheduleNextStep = () => {
    if (!audioCtx) return;
    const lookahead = 0.1; // 100ms
    const schedulerInterval = 25; // tick every 25ms

    const runScheduler = () => {
      while (nextStepTimeRef.current < audioCtx.currentTime + lookahead) {
        handleTick(nextStepTimeRef.current);
        nextStepTimeRef.current += stepIntervalRef.current;
      }
      sequencerTimerIdRef.current = window.setTimeout(runScheduler, schedulerInterval);
    };

    runScheduler();
  };

  // Start & Stop triggers
  const toggleSequencer = async () => {
    if (!audioCtx) return;

    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }

    if (isPlaying) {
      // Stop
      if (sequencerTimerIdRef.current) {
        clearTimeout(sequencerTimerIdRef.current);
        sequencerTimerIdRef.current = null;
      }
      setIsPlaying(false);
      setCurrentStep(0);
      currentStepRef.current = 0;
    } else {
      // Play
      nextStepTimeRef.current = audioCtx.currentTime;
      setIsPlaying(true);
      scheduleNextStep();
    }
  };

  // Clean-up on unmount
  useEffect(() => {
    return () => {
      if (sequencerTimerIdRef.current) {
        clearTimeout(sequencerTimerIdRef.current);
      }
    };
  }, []);

  // Set toggle points
  const toggleKickCell = (index: number) => {
    const updated = [...kickGrid];
    updated[index] = !updated[index];
    setKickGrid(updated);
  };

  const toggleHihatCell = (index: number) => {
    const updated = [...hihatGrid];
    updated[index] = !updated[index];
    setHihatGrid(updated);
  };

  const toggleBassCell = (index: number) => {
    const updated = [...bassGrid];
    updated[index] = !updated[index];
    setBassGrid(updated);
  };

  const toggleLeadCell = (index: number) => {
    const updated = [...leadGrid];
    updated[index].trigger = !updated[index].trigger;
    setLeadGrid(updated);
  };

  const changeLeadNote = (index: number, newNote: string) => {
    const updated = [...leadGrid];
    updated[index].note = newNote;
    setLeadGrid(updated);
  };

  // Call API for Word synthesis ("Lyria given word")
  const synthesizeWordToMatrix = async () => {
    if (!lyriaWord.trim()) {
      setErrorText("Please write a word first (e.g., Chill, Voltage, Purity).");
      return;
    }

    setIsSynthesizing(true);
    setErrorText("");
    setSuccessMsg("");

    try {
      const response = await fetch("/api/generate-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: lyriaWord }),
      });

      if (!response.ok) {
        throw new Error("Failed to map the word to the synthesiser matrix. Please try again.");
      }

      const decoded: LyriaMatrixSchema = await response.json();
      
      // Update synthesizer settings
      setBpm(decoded.bpm);
      setSynthWave(decoded.synthWaveType);
      setResonance(decoded.resonance || 5);
      setCutoff(decoded.cutoff || 1200);

      // Map track patterns safely
      if (Array.isArray(decoded.kickPattern)) {
        setKickGrid(decoded.kickPattern.slice(0, 16));
      }
      if (Array.isArray(decoded.hihatPattern)) {
        setHihatGrid(decoded.hihatPattern.slice(0, 16));
      }
      if (Array.isArray(decoded.bassPattern)) {
        setBassGrid(decoded.bassPattern.slice(0, 16));
      }

      if (Array.isArray(decoded.leadPattern)) {
        // Map elements and fallback if note details are missing
        const formattedLead: SynthStep[] = Array.from({ length: 16 }, (_, i) => {
          const apiCell = decoded.leadPattern.find(item => item.step === i);
          return {
            step: i,
            note: apiCell && NOTE_FREQUENCIES[apiCell.note] ? apiCell.note : MELODY_SCALE[Math.floor(Math.random() * 6) + 3],
            trigger: apiCell ? apiCell.trigger : false
          };
        });
        setLeadGrid(formattedLead);
      }

      setSuccessMsg(`"${decoded.word}" layout initialized: ${decoded.bpm} BPM, custom scale, ${decoded.synthWaveType} wave!`);
    } catch (err: any) {
      setErrorText(err.message || "Something went wrong during Lyria synthesis.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  const resetAllGrids = () => {
    setKickGrid(Array(16).fill(false));
    setHihatGrid(Array(16).fill(false));
    setBassGrid(Array(16).fill(false));
    setLeadGrid(leadGrid.map(item => ({ ...item, trigger: false })));
    setSuccessMsg("Grid reset successfully.");
  };

  return (
    <div id="audio-matrix-workspace" className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-800 pb-5 gap-4">
        <div>
          <h2 className="text-xl font-sans font-semibold tracking-tight text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-400 animate-pulse" />
            Audio Matrix Workspace
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Build custom electronic rhythms, customize procedural synthesizers, and trace real-time loops.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="matrix-play-btn"
            onClick={toggleSequencer}
            className={`flex items-center gap-2 text-sm font-medium px-5 py-2.5 rounded-xl transition shadow-lg ${
              isPlaying
                ? "bg-rose-500 hover:bg-rose-600 text-white"
                : "bg-emerald-500 hover:bg-emerald-600 text-white"
            }`}
          >
            {isPlaying ? (
              <>
                <Square className="h-4 w-4 fill-white" />
                Stop Loop
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-white" />
                Start Loop
              </>
            )}
          </button>

          <button
            id="matrix-reset-btn"
            onClick={resetAllGrids}
            className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800 hover:bg-slate-700 px-3.5 py-2.5 rounded-xl transition"
            title="Clear sequencer steps"
          >
            Clear Grid
          </button>
        </div>
      </div>

      {/* Lyria with Given Word Segment */}
      <div className="bg-slate-950/60 border border-slate-850 rounded-xl p-4 space-y-3">
        <div className="flex items-start md:items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-indigo-400" />
            <h3 className="text-sm font-medium text-slate-250">Lyria Word-to-Music Composer</h3>
          </div>
          <span className="text-[10px] uppercase font-mono tracking-widest bg-indigo-500/15 text-indigo-300 px-2 py-0.5 rounded-md">
            AI Procedural Sync
          </span>
        </div>
        
        <p className="text-slate-400 text-xs">
          Type an emotional theme or keyword (e.g. <strong>nebula, glitch, serenity, thunderstorm, neon</strong>) to dynamically write complete synth patterns.
        </p>

        <div className="flex items-center gap-2 max-w-lg mt-1">
          <input
            id="lyria-word-input"
            type="text"
            value={lyriaWord}
            onChange={(e) => setLyriaWord(e.target.value)}
            placeholder="Type any word..."
            className="flex-1 text-sm bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
            onKeyDown={(e) => e.key === "Enter" && synthesizeWordToMatrix()}
          />
          <button
            id="lyria-synth-btn"
            disabled={isSynthesizing}
            onClick={synthesizeWordToMatrix}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 transition-all outline-none"
          >
            {isSynthesizing ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin text-slate-100" />
                Composing...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 text-slate-100" />
                Synthesize Word
              </>
            )}
          </button>
        </div>

        {errorText && <div className="text-rose-400 text-xs text-slate-100 mt-1 font-mono">{errorText}</div>}
        {successMsg && <div className="text-emerald-400 text-xs font-mono mt-1">{successMsg}</div>}
      </div>

      {/* Matrix / Sequencer Grid Workspace */}
      <div className="space-y-4">
        {/* Step Numbers & Playhead tracker */}
        <div className="grid gap-1.5 items-center pl-28 pr-1" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
          <span className="col-span-1 text-transparent">Grid</span>
          {Array.from({ length: 16 }).map((_, stepIdx) => (
            <div
              key={stepIdx}
              className={`text-center text-[10px] font-mono rounded ${
                isPlaying && currentStep === stepIdx
                  ? "bg-indigo-500/30 text-indigo-300 font-bold scale-110 border border-indigo-400/40"
                  : "text-slate-500"
              }`}
            >
              {(stepIdx + 1).toString().padStart(2, "0")}
            </div>
          ))}
        </div>

        {/* Lead Melody Synthesizer Channel */}
        <div className="flex flex-col space-y-1">
          <div className="grid gap-1.5 items-center bg-indigo-950/20 hover:bg-indigo-950/35 border border-indigo-900/10 rounded-xl p-2 transition" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
            <div className="col-span-2 flex flex-col justify-center pr-2">
              <span className="text-xs font-semibold text-indigo-300">Lead Melody</span>
              <span className="text-[10px] text-slate-500 font-mono mt-0.5 capitalize">{synthWave} wave</span>
              
              <div className="flex items-center gap-1.5 mt-2">
                <Volume2 className="h-3.5 w-3.5 text-slate-500" />
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(leadVol * 100)}
                  onChange={(e) => setLeadVol(Number(e.target.value) / 100)}
                  className="w-16 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                />
              </div>
            </div>

            {leadGrid.map((cell, stepIdx) => (
              <div key={stepIdx} className="flex flex-col items-center gap-1">
                <button
                  id={`lead-cell-${stepIdx}`}
                  onClick={() => toggleLeadCell(stepIdx)}
                  className={`w-full aspect-square rounded-lg border transition-all ${
                    cell.trigger
                      ? "bg-indigo-500 border-indigo-400 shadow-indigo-500/20 shadow-md scale-95"
                      : "bg-slate-900/40 border-slate-800/85 hover:border-slate-700 hover:bg-slate-800/40"
                  } ${isPlaying && currentStep === stepIdx ? "ring-2 ring-white/20" : ""}`}
                />
                
                {/* Note Dropdown Selection */}
                <select
                  aria-label={`Lead Step ${stepIdx + 1} Note Selection`}
                  value={cell.note}
                  onChange={(e) => changeLeadNote(stepIdx, e.target.value)}
                  className="w-full text-[9px] font-mono bg-slate-950 border border-slate-800 text-slate-400 rounded px-0.5 focus:outline-none text-center outline-none"
                >
                  {MELODY_SCALE.map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Bass Synthesizer Channel */}
        <div className="grid gap-1.5 items-center bg-teal-950/10 hover:bg-teal-950/25 border border-teal-900/10 rounded-xl p-2 transition" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
          <div className="col-span-2 pr-2">
            <span className="text-xs font-semibold text-teal-300">Bassline 55Hz</span>
            <span className="text-[10px] text-slate-500 font-mono block mt-0.5">Heavy sub</span>
            
            <div className="flex items-center gap-1.5 mt-2">
              <Volume2 className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(bassVol * 100)}
                onChange={(e) => setBassVol(Number(e.target.value) / 100)}
                className="w-16 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
              />
            </div>
          </div>

          {bassGrid.map((triggered, stepIdx) => (
            <button
              id={`bass-cell-${stepIdx}`}
              key={stepIdx}
              onClick={() => toggleBassCell(stepIdx)}
              className={`w-full aspect-square rounded-lg border transition-all ${
                triggered
                  ? "bg-teal-500 border-teal-400 shadow-teal-500/20 shadow-md scale-95"
                  : "bg-slate-900/40 border-slate-800/85 hover:border-slate-700 hover:bg-slate-800/40"
              } ${isPlaying && currentStep === stepIdx ? "ring-2 ring-white/20" : ""}`}
            />
          ))}
        </div>

        {/* Kick Drum Channel */}
        <div className="grid gap-1.5 items-center bg-rose-950/10 hover:bg-rose-950/25 border border-rose-900/10 rounded-xl p-2 transition" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
          <div className="col-span-2 pr-2">
            <span className="text-xs font-semibold text-rose-300">Electronic Kick</span>
            <span className="text-[10px] text-slate-500 font-mono block mt-0.5">Procedural bass</span>

            <div className="flex items-center gap-1.5 mt-2">
              <Volume2 className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(kickVol * 100)}
                onChange={(e) => setKickVol(Number(e.target.value) / 100)}
                className="w-16 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-rose-400"
              />
            </div>
          </div>

          {kickGrid.map((triggered, stepIdx) => (
            <button
              id={`kick-cell-${stepIdx}`}
              key={stepIdx}
              onClick={() => toggleKickCell(stepIdx)}
              className={`w-full aspect-square rounded-lg border transition-all ${
                triggered
                  ? "bg-rose-500 border-rose-400 shadow-rose-500/20 shadow-md scale-95"
                  : "bg-slate-900/40 border-slate-800/85 hover:border-slate-700 hover:bg-slate-800/40"
              } ${isPlaying && currentStep === stepIdx ? "ring-2 ring-white/20" : ""}`}
            />
          ))}
        </div>

        {/* Hi-Hat Channel */}
        <div className="grid gap-1.5 items-center bg-amber-950/10 hover:bg-amber-950/25 border border-amber-900/10 rounded-xl p-2 transition" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
          <div className="col-span-2 pr-2">
            <span className="text-xs font-semibold text-amber-300">Metallic Hi-Hat</span>
            <span className="text-[10px] text-slate-500 font-mono block mt-0.5">Highpass noise</span>

            <div className="flex items-center gap-1.5 mt-2">
              <Volume2 className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(hihatVol * 100)}
                onChange={(e) => setHihatVol(Number(e.target.value) / 100)}
                className="w-16 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
            </div>
          </div>

          {hihatGrid.map((triggered, stepIdx) => (
            <button
              id={`hihat-cell-${stepIdx}`}
              key={stepIdx}
              onClick={() => toggleHihatCell(stepIdx)}
              className={`w-full aspect-square rounded-lg border transition-all ${
                triggered
                  ? "bg-amber-500 border-amber-400 shadow-amber-500/20 shadow-md scale-95"
                  : "bg-slate-900/40 border-slate-800/85 hover:border-slate-700 hover:bg-slate-800/40"
              } ${isPlaying && currentStep === stepIdx ? "ring-2 ring-white/20" : ""}`}
            />
          ))}
        </div>
      </div>

      {/* Advanced Global Synthesizer Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-slate-800 pt-5 text-slate-300">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Sequence Tempo (BPM)</label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="60"
              max="180"
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
            />
            <span className="text-sm font-semibold font-mono text-emerald-300 w-12 text-right">{bpm} BPM</span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Lead Filter Cutoff</label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="200"
              max="4000"
              step="50"
              value={cutoff}
              onChange={(e) => setCutoff(Number(e.target.value))}
              className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-400"
            />
            <span className="text-sm font-semibold font-mono text-indigo-300 w-14 text-right">{cutoff}Hz</span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Synthesizer Waveform</label>
          <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-850">
            {(["sine", "square", "sawtooth", "triangle"] as const).map((wave) => (
              <button
                key={wave}
                id={`synth-wave-btn-${wave}`}
                onClick={() => setSynthWave(wave)}
                className={`flex-1 py-1 text-[10px] font-medium font-mono uppercase rounded-lg transition-all ${
                  synthWave === wave
                    ? "bg-slate-800 text-white shadow-sm font-bold"
                    : "text-slate-500 hover:text-slate-300 hover:bg-slate-900/50"
                }`}
              >
                {wave.substring(0, 3)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
