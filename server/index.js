import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateLocal, toolLabels } from "./generator.js";
import { cancelVideoJob, getVideoJob, startVideoJob, validateVideoInput } from "./video.js";
import { checkComfyUI, ensureCreativeFolders, generateComfyImage, generateComfyVideo, saveVideoWorkflow } from "./comfyui.js";

const app = express();

const PORT = Number(process.env.PORT) || 3001;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

app.disable("x-powered-by");
app.use(express.json({ limit: "8mb" }));

// ----------------------------------------
// AI PROVIDER CONFIGURATION
// ----------------------------------------

const providers = {
  openai: {
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
  },

  nvidia: {
    name: "NVIDIA NIM",
    baseURL: "https://integrate.api.nvidia.com/v1",
    apiKey: process.env.NVIDIA_API_KEY,
    model: process.env.NVIDIA_MODEL || "deepseek-ai/deepseek-v4-flash",
  },

  groq: {
    name: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
  },
};

// Select provider through .env
const ACTIVE_PROVIDER = (process.env.GROQ_API_KEY?.trim() ? "groq" : (process.env.AI_PROVIDER || "groq")).toLowerCase();

function getProvider() {
  const provider = providers[ACTIVE_PROVIDER];

  if (!provider) {
    throw new Error(`Unsupported AI provider: ${ACTIVE_PROVIDER}`);
  }

  return provider;
}

// ----------------------------------------
// PROMPT CONFIGURATION
// ----------------------------------------

const instruction = [
  "You are CreatorMind AI, a careful and creative YouTube content planning assistant.",
  "Create specific, useful, original content.",
  "Avoid empty hype, misleading claims, fabricated facts, fake statistics, fake citations, and keyword stuffing.",
  "Use the requested language.",
  "Match the requested audience and tone.",
  "Make scripts easy to speak aloud.",
  "For scene prompts, include timing, visual direction, voiceover, on-screen text, and continuity guidance.",
  "For SEO, provide accurate title options, a natural description, relevant hashtags, and keyword ideas.",
  "For thumbnail ideas, describe clear composition and short readable text.",
  "Do not promise performance or virality.",
  "Use clear headings and plain text.",
].join(" ");

// ----------------------------------------
// GENERIC AI GENERATION FUNCTION
// ----------------------------------------

async function generateWithAI(input) {
  const provider = getProvider();

  if (!provider.apiKey) {
    throw new Error(
      `${provider.name} API key is missing. Check your .env file.`,
    );
  }

  const userInput = [
    `Requested tool: ${toolLabels[input.tool]}`,
    `Topic: ${input.topic}`,
    `Target audience: ${input.audience}`,
    `Tone: ${input.tone}`,
    `Video duration: ${input.duration}`,
    `Language: ${input.language}`,
    "Create a complete, ready-to-use result for this request.",
  ].join("\n");

  const apiResponse = await fetch(`${provider.baseURL}/chat/completions`, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },

    body: JSON.stringify({
      model: provider.model,

      messages: [
        {
          role: "system",
          content: instruction,
        },
        {
          role: "user",
          content: userInput,
        },
      ],

      temperature: 0.7,
      max_tokens: 4000,
      stream: false,
    }),

    signal: AbortSignal.timeout(90000),
  });

  const data = await apiResponse.json().catch(() => ({}));

  if (!apiResponse.ok) {
    const message =
      data?.error?.message ||
      data?.detail ||
      `AI provider returned status ${apiResponse.status}.`;

    const error = new Error(message);
    error.status = apiResponse.status;

    throw error;
  }

  const content = data?.choices?.[0]?.message?.content?.trim();

  if (!content || typeof content !== "string") {
    throw new Error("The AI provider returned an empty response.");
  }

  return {
    content,
    provider: provider.name,
    model: provider.model,
  };
}

// ----------------------------------------
// VISUAL CREATION: GROQ PROMPT WRITING + LOCAL COMFYUI RENDERING
// ----------------------------------------

function validateVisualInput(body = {}) {
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  const niche = typeof body.niche === "string" ? body.niche.trim() : "general";
  const audience = typeof body.audience === "string" ? body.audience.trim() : "general viewers";
  const style = typeof body.style === "string" ? body.style.trim() : "polished, cinematic and clear";
  if (topic.length < 2 || topic.length > 500) {
    throw Object.assign(new Error("Enter a topic between 2 and 500 characters."), { status: 400 });
  }
  if (niche.length > 120 || audience.length > 120 || style.length > 160) {
    throw Object.assign(new Error("One of the visual settings is too long."), { status: 400 });
  }
  return { topic, niche: niche || "general", audience: audience || "general viewers", style: style || "polished, cinematic and clear" };
}

async function createVisualPrompt({ kind, topic, niche, audience, style, duration, aspectRatio }) {
  const provider = getProvider();
  if (!provider.apiKey) {
    throw Object.assign(new Error(`${provider.name} API key is missing. Add GROQ_API_KEY to .env to prepare production-ready prompts.`), { status: 503 });
  }

  const directions = kind === "thumbnail"
    ? "Write one detailed image-generation prompt for a high-quality YouTube thumbnail. Use one dominant subject, a clear visual metaphor for the topic, deliberate empty space for the title which will be added afterward, excellent mobile-size readability, bold lighting and clean depth. Do not ask the image model to draw words, letters, logos, captions or watermarks. The result must accurately represent the topic."
    : kind === "video"
      ? `Write one coherent text-to-video prompt for a ${duration}-second clip. Describe the subject, setting, visible action over time, camera movement, lighting, atmosphere and visual continuity. Keep one continuous coherent shot and avoid relying on written text in the frame. Make the action safe and suitable for the specified audience.`
      : "Write one detailed text-to-image prompt. Describe the subject, setting, composition, lighting, style, colour palette and relevant details. Keep the image clear and visually coherent; do not include text, logos or watermarks.";

  const promptResponse = await fetch(`${provider.baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        {
          role: "system",
          content: "You are a professional visual director and prompt engineer. Return only one production-ready visual prompt in plain text. Be specific, internally consistent and accurate. Do not add explanations or markdown.",
        },
        {
          role: "user",
          content: [
            `Creation type: ${kind}`,
            `Topic: ${topic}`,
            `Niche: ${niche}`,
            `Audience: ${audience}`,
            `Visual style: ${style}`,
            `Aspect ratio: ${aspectRatio || "16:9"}`,
            directions,
          ].join("\n"),
        },
      ],
      temperature: 0.75,
      max_tokens: 900,
      stream: false,
    }),
    signal: AbortSignal.timeout(90000),
  });

  const data = await promptResponse.json().catch(() => ({}));
  if (!promptResponse.ok) {
    const message = data?.error?.message || `Groq returned status ${promptResponse.status}.`;
    throw Object.assign(new Error(message), { status: promptResponse.status });
  }
  const prompt = data?.choices?.[0]?.message?.content?.trim();
  if (!prompt) throw new Error("Groq returned an empty visual prompt.");
  return { prompt, provider: provider.name, model: provider.model };
}

function visualDimensions(aspectRatio, kind) {
  if (kind === "thumbnail") return { width: 1024, height: 576 };
  if (aspectRatio === "9:16") return { width: 576, height: 1024 };
  if (aspectRatio === "1:1") return { width: 768, height: 768 };
  return { width: 1024, height: 576 };
}

function sendCreativeError(response, error, fallback) {
  console.error("[visual-generation]", error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 502;
  response.status(status).json({ error: error.message || fallback });
}

async function assertComfyReady(kind) {
  const status = await checkComfyUI();
  if (!status.connected) {
    throw Object.assign(new Error(`ComfyUI is not reachable at ${status.url}. Start ComfyUI and refresh the connection status.`), { status: 503 });
  }
  if (kind === "video" && !status.videoWorkflowConfigured) {
    throw Object.assign(new Error("Upload a tested ComfyUI video workflow in AI Visual Studio before generating video."), { status: 400 });
  }
  if (kind !== "video" && !status.imageModel && status.checkpointCount === 0) {
    throw Object.assign(new Error("No ComfyUI checkpoint was found. Install a compatible image checkpoint or set COMFYUI_IMAGE_MODEL in .env."), { status: 400 });
  }
  return status;
}

// ----------------------------------------
// HEALTH CHECK
// ----------------------------------------

app.get("/api/health", async (_request, response) => {
  const provider = getProvider();
  const comfy = await checkComfyUI();

  response.json({
    ok: true,
    mode: provider.apiKey ? "ai" : "demo",
    provider: provider.apiKey ? provider.name : "Local Demo",
    model: provider.apiKey ? provider.model : null,
    comfyui: comfy,
  });
});

app.get("/api/creative/status", async (_request, response) => {
  response.json(await checkComfyUI());
});

app.post("/api/creative/workflow/video", async (request, response) => {
  try {
    const result = await saveVideoWorkflow(request.body?.workflow);
    response.json({ ...result, message: "Video workflow saved successfully." });
  } catch (error) {
    sendCreativeError(response, error, "Could not save the video workflow.");
  }
});

app.post("/api/creative/image", async (request, response) => {
  try {
    const input = validateVisualInput(request.body);
    await assertComfyReady("image");
    const { prompt, provider, model } = await createVisualPrompt({ ...input, kind: "image", aspectRatio: request.body?.aspectRatio });
    const { width, height } = visualDimensions(request.body?.aspectRatio, "image");
    const assets = await generateComfyImage({
      prompt,
      negativePrompt: "blurry, low quality, deformed, distorted, extra limbs, text, watermark, logo, oversaturated, cluttered composition",
      width,
      height,
      variations: request.body?.variations,
    });
    response.json({ assets, prompt, mode: "comfyui", textProvider: provider, model });
  } catch (error) {
    sendCreativeError(response, error, "Image generation failed.");
  }
});

app.post("/api/creative/thumbnail", async (request, response) => {
  try {
    const input = validateVisualInput(request.body);
    await assertComfyReady("thumbnail");
    const { prompt, provider, model } = await createVisualPrompt({ ...input, kind: "thumbnail", aspectRatio: "16:9" });
    const assets = await generateComfyImage({
      prompt,
      negativePrompt: "text, letters, typography, logo, watermark, blurry, low quality, distorted subject, clutter, confusing composition",
      width: 1024,
      height: 576,
      variations: request.body?.variations,
    });
    response.json({ assets, prompt, mode: "comfyui", textProvider: provider, model });
  } catch (error) {
    sendCreativeError(response, error, "Thumbnail generation failed.");
  }
});

app.post("/api/creative/video", async (request, response) => {
  try {
    const input = validateVisualInput(request.body);
    await assertComfyReady("video");
    const duration = Math.min(10, Math.max(2, Number(request.body?.duration) || 5));
    const aspectRatio = request.body?.aspectRatio === "9:16" ? "9:16" : "16:9";
    const { prompt, provider, model } = await createVisualPrompt({ ...input, kind: "video", duration, aspectRatio });
    const { width, height } = visualDimensions(aspectRatio, "video");
    const assets = await generateComfyVideo({
      prompt,
      negativePrompt: "flicker, jitter, warped objects, unstable camera, deformed anatomy, text, watermark, logo",
      width,
      height,
      duration,
      fps: 16,
    });
    response.json({ assets, prompt, mode: "comfyui", textProvider: provider, model });
  } catch (error) {
    sendCreativeError(response, error, "Video generation failed.");
  }
});

// ----------------------------------------
// COMPLETE NARRATED VIDEO: SCRIPT + VOICE + AI VISUALS + CAPTIONS
// ----------------------------------------

app.post("/api/video", async (request, response) => {
  try {
    const input = validateVideoInput(request.body);
    const groq = providers.groq;
    if (!groq.apiKey?.trim()) {
      throw Object.assign(new Error("Add GROQ_API_KEY to your .env file and restart CreatorMind to create videos."), { status: 503 });
    }
    if (input.visuals === "clips") await assertComfyReady("video");
    response.status(202).json(startVideoJob(input, {
      ...groq,
      speechModel: process.env.GROQ_SPEECH_MODEL || "canopylabs/orpheus-v1-english",
    }));
  } catch (error) {
    sendCreativeError(response, error, "Could not start the video.");
  }
});

app.get("/api/video/:id", (request, response) => {
  const job = getVideoJob(request.params.id);
  if (!job) return response.status(404).json({ error: "This video job no longer exists. Please start again." });
  return response.json(job);
});

app.delete("/api/video/:id", (request, response) => {
  const job = cancelVideoJob(request.params.id);
  if (!job) return response.status(404).json({ error: "This video job no longer exists." });
  return response.json(job);
});

// ----------------------------------------
// GENERATE CONTENT
// ----------------------------------------

app.post("/api/generate", async (request, response) => {
  try {
    const { tool, topic, audience, tone, duration, language } =
      request.body ?? {};

    if (typeof tool !== "string" || !Object.hasOwn(toolLabels, tool)) {
      return response.status(400).json({
        error: "Please choose a valid content tool.",
      });
    }

    if (typeof topic !== "string" || topic.trim().length < 2) {
      return response.status(400).json({
        error: "Please enter a topic with at least 2 characters.",
      });
    }

    if (
      topic.length > 180 ||
      (audience && String(audience).length > 120) ||
      (tone && String(tone).length > 120)
    ) {
      return response.status(400).json({
        error: "One of your inputs is too long.",
      });
    }

    const input = {
      tool,
      topic: topic.trim(),

      audience:
        typeof audience === "string" ? audience.trim() : "general viewers",

      tone: typeof tone === "string" ? tone.trim() : "friendly and engaging",

      duration: typeof duration === "string" ? duration : "45 seconds",

      language: typeof language === "string" ? language : "English",
    };

    const provider = getProvider();

    // Local demo mode
    if (!provider.apiKey) {
      const content = generateLocal(input);

      return response.json({
        content,
        mode: "demo",
        provider: "Local Demo",
        label: toolLabels[tool],
      });
    }

    // AI mode
    const result = await generateWithAI(input);

    return response.json({
      ...result,
      mode: "ai",
      label: toolLabels[tool],
    });
  } catch (error) {
    console.error("[generate]", error);

    if (error.name === "TimeoutError") {
      return response.status(504).json({
        error: "The AI request took too long. Please try again.",
      });
    }

    return response.status(error.status === 429 ? 429 : 502).json({
      error: error.message || "Something went wrong while generating content.",
    });
  }
});

// Generated media is served from the local project only.
await ensureCreativeFolders();
app.use("/generated", express.static(path.join(projectRoot, "storage", "generated"), {
  maxAge: "7d",
  immutable: true,
}));

// ----------------------------------------
// PRODUCTION: SERVE VITE APP
// ----------------------------------------

const distPath = path.join(projectRoot, "dist");

app.use(express.static(distPath));

app.use((request, response, next) => {
  if (request.method !== "GET" || request.path.startsWith("/api/")) {
    return next();
  }

  response.sendFile(path.join(distPath, "index.html"), (error) => {
    if (error) next();
  });
});

// ----------------------------------------
// START SERVER
// ----------------------------------------

app.listen(PORT, "0.0.0.0", () => {
  const provider = getProvider();

  console.log(`CreatorMind AI running at http://localhost:${PORT}`);

  console.log(`Provider: ${provider.apiKey ? provider.name : "Local Demo"}`);

  console.log(`Model: ${provider.apiKey ? provider.model : "None"}`);
  console.log(`ComfyUI: ${process.env.COMFYUI_URL || "http://127.0.0.1:8188"}`);
});
