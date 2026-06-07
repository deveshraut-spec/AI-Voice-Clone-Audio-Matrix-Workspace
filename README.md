# 🎙️ AI Voice Clone & Audio Matrix Workspace

Welcome to your ultimate web-based sound design and music playground! This workspace is tailored for developers, sound designers, and audio creators who want to explore real-time DSP (Digital Signal Processing), natural voices, lyric design, and generative loop matrices.

Instead of just serving pre-baked static audio files, this workspace sits right at the intersection of programmatic **Web Audio API mechanics** and **Gemini Multimodal APIs**. 

Here, you can capture your own voice, warp it using custom wave-shapers, convert raw scripts into multiple accents and moods, and compose complex 16-step modular electronic rhythms using simple theme words.

---

## 🔥 What Makes This Workspace Awesome? (Why Use It?)

Most web applications that use AI audio are passive: you click a button, a loading spinner spins, and you listen to a generic, flat audio clip. 

This project flips that completely on its head. It is **highly interactive, dynamic, and stateful**:

* **Infinite Custom Soundscapes:** Use the 16-step sequencer matrix to craft bespoke synth leads, basslines, punchy synthesized kicks, and metallic hats. You have tactile control over volume, BPM, cutoff filters, and oscillators.
* **Low-Latency Synthesis:** Rather than compiling heavy media files on servers and downloading them over slow pipes, we utilize Gemini to generate lightweight, ultra-compact audio streams that are decoded instantly on your local hardware.
* **A True Sound Laboratory:** You don't need expensive local audio gear. Bring your computer microphone or upload a basic audio sample, and immediately start turning it into robotic whispers, low-frequency drones, or cosmic chants.
* **No Artificial Music Skill Required:** Don't know music theory? No problem. The built-in intelligence translates simple mood keywords like *"glitch"* or *"nebula"* into beautifully matched synthesizer scales and drum configurations for you.

---

## 🛠️ The Tech Stack & Architecture

This is a full-stack Node.js & React application. Here is a breakdown of the structural components and the files that make them work:

### 1. The Core Audio Engine (`/src/utils/audioEngine.ts`)
We bypass standard `<audio>` tags in favor of the browser’s native **Web Audio API**. This gives us precise, sample-accurate scheduling for musical playback.
* **Base64 PCM Decoder:** Gemini yields high-fidelity 24kHz raw 16-bit PCM arrays. We constructed the `pcmToAudioBuffer` handler to read binary strings and convert them into floating-point numbers inside a standard `AudioBuffer` for the browser to play instantly.
* **Procedural Synthesis:** Drums and hi-hats are generated from scratch mathematically:
  * *The Kick* uses an exponential pitch sweep starting at 150Hz down to almost 0Hz over 300 milliseconds.
  * *The Hi-hat* generates white noise via `Math.random()`, filtered with a steep high-pass cutoff at 7kHz.
* **Voice Modulation Rack:** Features a **Ring Modulator** that splits your incoming vocal carrier and multiplies it with a high-speed (55Hz) sine wave for that classic Sci-Fi Dalek sound. It also contains automated lowpass guides and a custom feedback Echo Delay network.

### 2. The 16-Step Sequencer Matrix (`/src/components/AudioMatrix.tsx`)
* Runs a lookahead scheduler using a fast `setTimeout` interval (25ms) matched against the precision clock of the browser's audio graph. This ensures your musical loop never stutters, even if the main page is busy rendering UI elements.
* Supports active channel volume controls for independent instrument leveling.

### 3. Server Endpoints (`/server.ts`)
* **Gemini 3.1 TTS Engine:** Mounts standard voices like `Kore`, `Puck`, `Charon`, or `Fenrir` via `@google/genai` request modalities. We parse emotional cues and accent requirements to generate customized vocal waveforms.
* **Theme Lyrics Engine:** Assembles comprehensive song blueprints containing dynamic section markers (`[Intro]`, `[Chorus]`, etc.) alongside rhythmic BPM suggestions.

---

## 🚀 Step-by-Step Interactive Guide: How to Use It

### 🎙️ Component 1: The Voice Capture & Modulation Screen
1. **Load a Vocal Profile:**
   * Click **"Record Mic Input"** and grant microphone privileges to capture a short voice sample.
   * If you don't have a working microphone or are running inside an iframe, don't worry! Click **"Add Echo Profile"** or **"Add Pulse Carrier"** to load pre-configured procedural synthetic human voices instantly.
   * Alternatively, drag any MP3 or WAV file from your computer using the **"Upload wav/mp3"** button.
2. **Mutate the Signal:**
   * Select your loaded profile.
   * Drag the **Pitch Shift** slider up to sound like a cyber-chipmunk, or slide it down for deep, rumbling vocal layers.
   * Drag **Highpass Filter** to cut out bass frequencies for an intimate, telephone-line feel.
   * Turn on **"Metallic Ring Modulation"** to apply physical analog-style synth shaping to your voice.
   * Click **"Trigger Carrier Playback"** to hear your output instantly change!

### 🌍 Component 2: Multi-Speaker TTS Composer
1. Type any phrase in the **Script Blueprint** textarea.
2. Select a speaker character (for example, *Kore* for clean, quiet narrative or *Puck* for high-energy prompts).
3. Swap the **Tone Delivery** (e.g., Whispering, Warm, Cinematic) and **Speech Accent** (e.g., British RP, Parisian, Scottish Air).
4. Click **"Synthesize Speech Blueprint"** to stream the synthesized phrase from Gemini.
5. Hit **"Listen"** on your compiled Tape Deck shelf, or click **"Clone Carrier"** to automatically insert that specific synthesized speech file back into your modulator workspace to apply real-time filters!

### 🎹 Component 3: Audio Loop Sequencer Matrix
1. Click **"Start Loop"** to launch the sequencer sequencer clock. You will see a green light sweep across the steps.
2. Click any of the grid cells for **Lead Melody**, **Bassline**, **Electronic Kick**, or **Metallic Hi-Hat** to create custom patterns.
3. Use the dropdown boxes on the **Lead Melody** lane to choose notes for individual steps.
4. Adjust the **BPM slider**, **Lead Filter Cutoff**, or swap the **Synthesizer Waveform** between Sine, Square, Sawtooth, and Triangle on the fly.
5. **Let the AI Compose for you:** Type themes like *"Voltage"*, *"Warm Sunrise"*, *"Cyberpunk Glitch"*, or *"Deep Space"* in the **Lyria Word-to-Music Composer** input field, and hit **"Synthesize Word"**. The matrix sequencer will automatically map out beautiful patterns, choose optimized notes, set perfect BPM values, and adapt wave shapes to fit your theme.

### 📝 Component 4: Lyrical Sync Engine
1. Input a topic details (e.g. *"A lonely deep-water sub looking for a lost golden city"*).
2. Choose a music Genre and a Vocal Mood.
3. Click **"Compose Theme Lyrics"**.
4. The system outputs structured verses and musical markers, pairing vocal cues and section arrangements dynamically.

---

## 🛠️ Running the Application Locally

Follow these quick commands to spin up the developer server on your local workspace:

### 1. Set Up Your Environment Variables
Create a `.env` file in your root workspace (or copy the settings from `.env.example`):
```env
GEMINI_API_KEY="YOUR_ACTUAL_GEMINI_API_KEY_HERE"
```

### 2. Install Project Dependencies
Use NPM to install all necessary dependencies:
```bash
npm install
```

### 3. Launch the App
Run the local full-stack server running TypeScript natively:
```bash
npm run dev
```
Open a browser tab to `http://localhost:3000` to start composing!

---

## 🧠 Behind the Curtains (A Quick Look at Our Voice Modulation Code)

Here is a glimpse of how we split carriers and perform high-speed voice ring modulation in the client's DSP layer using raw Web Audio API nodes:

```typescript
// From /src/utils/audioEngine.ts

if (settings.robotic) {
  // Creating a high-speed 55Hz audio-frequency modulator
  const modulator = ctx.createOscillator();
  const modGain = ctx.createGain();
  const carrierGain = ctx.createGain();

  modulator.type = "sine";
  modulator.frequency.value = 55; // Traditional metallic robotic timbre

  modGain.gain.value = 1.0;

  // Intercept the direct vocal sequence and route into our modulation matrix
  lastNode.connect(carrierGain);
  modulator.connect(modGain);
  modGain.connect(carrierGain.gain);

  // Set the modified carrier node as the active channel route
  lastNode = carrierGain;
  modulator.start();
  
  source.onended = () => {
    try { modulator.stop(); } catch (e) {}
  };
}
```

This ensures we deliver a genuine hardware-emulation experience entirely within standard modern browsers!

---

Enjoy synthesizing in the workspace! Feel free to plug in a headset, turn up the feedback controls, and record your custom voice clones. 🎧
