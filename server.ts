import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";

// Lazy initialize Gemini client to avoid crashes if API_KEY is missing during boot
let aiInstance: GoogleGenAI | null = null;

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not set. Please add it in Settings > Secrets.");
  }
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "20mb" }));

// API Endpoint: Text-to-Speech Synthesis
app.post("/api/generate-tts", async (req, res) => {
  try {
    const { text, voice = "Kore", emotion = "neutral", accent = "American" } = req.body;
    if (!text || text.trim() === "") {
      return res.status(400).json({ error: "Text is required for TTS synthesis." });
    }

    const ai = getAIClient();
    
    // Create a detailed prompt instructing the TTS model on emotional character and accent delivery
    const formattedPrompt = `Say in a ${emotion} voice with an ${accent} accent: ${text}`;

    // Using gemini-3.1-flash-tts-preview
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: formattedPrompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice }, // 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("The TTS model did not return any audio data.");
    }

    res.json({
      success: true,
      audioData: base64Audio,
      sampleRate: 24000,
      format: "pcm_16bit",
      message: `Speech synthesized successfully with ${voice} voice, ${emotion} tone, and ${accent} accent.`
    });
  } catch (err: any) {
    console.error("TTS generation error:", err);
    res.status(500).json({
      error: err.message || "Failed to generate TTS audio content."
    });
  }
});

// API Endpoint: Lyric Generation Engine based on User Themes
app.post("/api/generate-lyrics", async (req, res) => {
  try {
    const { theme, genre = "cyberpunk", mood = "ambient" } = req.body;
    if (!theme || theme.trim() === "") {
      return res.status(400).json({ error: "A theme is required for generating lyrics." });
    }

    const ai = getAIClient();

    const prompt = `Write highly stylized lyrics inspired by the theme: "${theme}". 
The music genre is "${genre}" and the mood is "${mood}".
Structure the song into specific, clearly labeled parts: [Intro], [Verse 1], [Chorus], [Verse 2], [Bridge], [Chorus], and [Outro].
Also, provide:
1. A descriptive title.
2. Emotional descriptions or cues for vocal delivery in each section.
3. Suggested beats per minute (BPM) and scale.

Return the response STRICTLY as a JSON object with this exact shape:
{
  "title": "Song Title",
  "bpm": 120,
  "scale": "C Minor",
  "vocalStyle": "Descriptive vocal energy suggestion",
  "sections": [
    {
      "name": "Intro",
      "lyrics": "Lyrics content here or instrumental cue...",
      "cue": "Musical/vocal timing cue"
    },
    {
      "name": "Verse 1",
      "lyrics": "Lyrics line 1\\nLyrics line 2...",
      "cue": "Low energy, dark and intimate"
    }
  ]
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const outputText = response.text;
    if (!outputText) {
      throw new Error("No lyrical content generated.");
    }

    res.json(JSON.parse(outputText));
  } catch (err: any) {
    console.error("Lyrics generation error:", err);
    res.status(500).json({
      error: err.message || "Failed to generate song lyrics."
    });
  }
});

// API Endpoint: Lyria Word-to-Matrix Synthesis (converts a word into an Audio Matrix pattern description)
app.post("/api/generate-matrix", async (req, res) => {
  try {
    const { word } = req.body;
    if (!word || word.trim() === "") {
      return res.status(400).json({ error: "A word is required for audio matrix mapping." });
    }

    const ai = getAIClient();

    // Map the letters and spirit of the word to synthesis parameters
    const prompt = `Analyze the word "${word}" and synthesize it into a 16-step musical audio matrix.
Translate its emotional, physical, and sonic qualities into precise synthesizer triggers.
You will output musical data for 4 separate layers over a 16-step grid (each step is 1/16th of a bar):
1. Lead Synth melody (notes scaled, e.g. A4, C5, D5, E5, G5, etc.)
2. Bass Synths triggers
3. Kick Drum triggers
4. Snare/Hi-hat triggers

Additionally, determine a recommended BPM (60-150), a synthesizer wave type ('sine', 'square', 'sawtooth', 'triangle'), and filter resonance parameters.

Return the response STRICTLY as a JSON object with this exact structure:
{
  "word": "${word}",
  "bpm": 120,
  "scale": "Pentatonic Minor",
  "synthWaveType": "sawtooth",
  "resonance": 8,
  "cutoff": 1200,
  "leadPattern": [
    {"step": 0, "note": "C5", "trigger": true},
    {"step": 1, "note": "D5", "trigger": false}
  ],
  "bassPattern": [true, false, false, true, false, false, true, false, true, false, false, false, true, false, false, false],
  "kickPattern": [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
  "hihatPattern": [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, true]
}

Ensure the patterns are interesting and match the word's energy (e.g., 'calm' is slow with sine waves and light notes, 'glitch' has sawtooth, rapid bass, and hi-hats, 'heavy' has huge kicks, and 'laser' has saw waves and high cutoff). Make sure there are EXACTLY 16 steps represented for for leadPattern (steps 0 to 15), bassPattern (16 booleans), kickPattern (16 booleans), and hihatPattern (16 booleans).`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const outputText = response.text;
    if (!outputText) {
      throw new Error("No musical matrix schema generated.");
    }

    res.json(JSON.parse(outputText));
  } catch (err: any) {
    console.error("Audio Matrix mapping error:", err);
    res.status(500).json({
      error: err.message || "Failed to synthesize the word into an audio schema."
    });
  }
});

// Vite Middleware for Full-stack Serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express custom server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
