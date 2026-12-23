import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const generatedDirectory = path.join(projectRoot, 'storage', 'generated');
const workflowsDirectory = path.join(projectRoot, 'workflows');
const comfyUrl = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/+$/, '');
const imageWorkflowPath = path.resolve(
  projectRoot,
  process.env.IMAGE_WORKFLOW_PATH || 'workflows/image-api.json',
);
const videoWorkflowPath = path.resolve(
  projectRoot,
  process.env.VIDEO_WORKFLOW_PATH || 'workflows/video-api.json',
);

function assertWorkflow(workflow, label = 'workflow') {
  if (!workflow || typeof workflow !== 'object' || Array.isArray(workflow)) {
    throw new Error(`${label} must be a ComfyUI API-format JSON object.`);
  }
  const nodes = Object.values(workflow);
  if (!nodes.length || !nodes.every((node) => node && typeof node === 'object' && typeof node.class_type === 'string' && node.inputs && typeof node.inputs === 'object')) {
    throw new Error(
      `${label} is not in ComfyUI API format. Export it using File → Export Workflow (API).`,
    );
  }
  return workflow;
}

async function readWorkflow(filePath, label) {
  let raw;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`${label} is not configured yet. See the Visual Studio setup guide.`);
    }
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${label} JSON is invalid. Re-export it from ComfyUI in API format.`);
  }
  return assertWorkflow(parsed, label);
}

function replaceVariables(value, variables) {
  if (Array.isArray(value)) return value.map((item) => replaceVariables(item, variables));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceVariables(item, variables)]),
    );
  }
  if (typeof value !== 'string') return value;

  const exact = value.match(/^\{\{([A-Z0-9_]+)\}\}$/);
  if (exact && Object.hasOwn(variables, exact[1])) return variables[exact[1]];

  return value.replace(/\{\{([A-Z0-9_]+)\}\}/g, (placeholder, key) =>
    Object.hasOwn(variables, key) ? String(variables[key]) : placeholder,
  );
}

async function fetchJson(url, options, label) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error(`${label} timed out. Check that ComfyUI is running.`);
    throw new Error(`Cannot reach ComfyUI at ${comfyUrl}. Start ComfyUI and check COMFYUI_URL.`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = data?.error?.message || data?.error || data?.detail || `HTTP ${response.status}`;
    throw new Error(`ComfyUI ${label} failed: ${typeof details === 'string' ? details : JSON.stringify(details)}`);
  }
  return data;
}

async function resolveImageModel() {
  const configured = process.env.COMFYUI_IMAGE_MODEL?.trim();
  if (configured) return configured;

  let response;
  try {
    response = await fetch(`${comfyUrl}/models/checkpoints`, {
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error(`Cannot connect to ComfyUI at ${comfyUrl}. Start ComfyUI and check COMFYUI_URL.`);
  }
  if (response.ok) {
    const models = await response.json().catch(() => []);
    if (Array.isArray(models) && models.length) return models[0];
  }

  throw new Error(
    'No checkpoint model was found. Install a compatible checkpoint in ComfyUI/models/checkpoints, or set COMFYUI_IMAGE_MODEL in .env.',
  );
}

async function getStatus() {
  try {
    const [statsResponse, modelsResponse] = await Promise.all([
      fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(5000) }),
      fetch(`${comfyUrl}/models/checkpoints`, { signal: AbortSignal.timeout(5000) }).catch(() => null),
    ]);
    if (!statsResponse.ok) throw new Error(`ComfyUI returned ${statsResponse.status}`);
    const stats = await statsResponse.json();
    const modelList = modelsResponse?.ok ? await modelsResponse.json().catch(() => []) : [];
    const videoWorkflowConfigured = await readFile(videoWorkflowPath, 'utf8')
      .then((raw) => {
        try { assertWorkflow(JSON.parse(raw), 'Video workflow'); return true; }
        catch { return false; }
      })
      .catch(() => false);

    return {
      connected: true,
      url: comfyUrl,
      imageModel: process.env.COMFYUI_IMAGE_MODEL || modelList?.[0] || null,
      checkpointCount: Array.isArray(modelList) ? modelList.length : 0,
      videoWorkflowConfigured,
      device: stats?.devices?.[0]?.name || null,
    };
  } catch (error) {
    return {
      connected: false,
      url: comfyUrl,
      imageModel: process.env.COMFYUI_IMAGE_MODEL || null,
      checkpointCount: 0,
      videoWorkflowConfigured: false,
      error: error.message || 'ComfyUI is not reachable.',
    };
  }
}

async function submitAndWait(workflow, timeoutMs) {
  const queued = await fetchJson(
    `${comfyUrl}/prompt`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: randomUUID() }),
    },
    'queue request',
  );

  const promptId = queued.prompt_id;
  if (!promptId) {
    const problems = queued.node_errors ? JSON.stringify(queued.node_errors) : 'No prompt ID was returned.';
    throw new Error(`ComfyUI rejected the workflow. ${problems}`);
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const history = await fetchJson(`${comfyUrl}/history/${encodeURIComponent(promptId)}`, undefined, 'history request');
    const job = history?.[promptId];
    if (!job) continue;

    const status = job.status || {};
    const statusText = String(status.status_str || '').toLowerCase();
    if (statusText.includes('error') || (Array.isArray(status.messages) && status.messages.some((entry) => JSON.stringify(entry).toLowerCase().includes('execution_error')))) {
      throw new Error(`ComfyUI could not complete this workflow. Check the ComfyUI terminal for the node error. Prompt ID: ${promptId}`);
    }

    if (status.completed || statusText === 'success' || Object.keys(job.outputs || {}).length) {
      return job;
    }
  }

  throw new Error(`ComfyUI generation timed out after ${Math.round(timeoutMs / 60000)} minutes. Reduce the resolution, frame count or model size and try again.`);
}

function getOutputFiles(job) {
  const files = [];
  for (const nodeOutput of Object.values(job.outputs || {})) {
    for (const key of ['images', 'gifs', 'videos']) {
      const entries = nodeOutput?.[key];
      if (!Array.isArray(entries)) continue;
      for (const item of entries) {
        if (item && typeof item.filename === 'string') {
          files.push({
            filename: item.filename,
            subfolder: item.subfolder || '',
            type: item.type || 'output',
          });
        }
      }
    }
  }
  return files;
}

function safeExtension(filename, contentType) {
  const ext = path.extname(filename || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm', '.mov'].includes(ext)) return ext;
  if (contentType?.includes('png')) return '.png';
  if (contentType?.includes('jpeg')) return '.jpg';
  if (contentType?.includes('webp')) return '.webp';
  if (contentType?.includes('gif')) return '.gif';
  if (contentType?.includes('webm')) return '.webm';
  if (contentType?.includes('video')) return '.mp4';
  return '.bin';
}

async function saveComfyFile(file) {
  const query = new URLSearchParams({
    filename: file.filename,
    subfolder: file.subfolder,
    type: file.type,
  });
  let response;
  try {
    response = await fetch(`${comfyUrl}/view?${query}`, { signal: AbortSignal.timeout(120000) });
  } catch {
    throw new Error('ComfyUI finished the job, but its output file could not be downloaded.');
  }
  if (!response.ok) throw new Error(`ComfyUI output download failed with HTTP ${response.status}.`);

  const buffer = Buffer.from(await response.arrayBuffer());
  const ext = safeExtension(file.filename, response.headers.get('content-type'));
  const filename = `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`;
  await mkdir(generatedDirectory, { recursive: true });
  await writeFile(path.join(generatedDirectory, filename), buffer);
  return {
    filename,
    url: `/generated/${filename}`,
    type: ext.match(/^\.(mp4|webm|mov)$/) ? 'video' : 'image',
  };
}

async function runWorkflow(kind, variables, timeoutMs) {
  const workflowPath = kind === 'video' ? videoWorkflowPath : imageWorkflowPath;
  const workflow = await readWorkflow(
    workflowPath,
    kind === 'video' ? 'Video workflow' : 'Image workflow',
  );
  const populated = replaceVariables(workflow, variables);
  const job = await submitAndWait(populated, timeoutMs);
  const outputFiles = getOutputFiles(job);
  if (!outputFiles.length) {
    throw new Error(
      `The ${kind} workflow completed but returned no downloadable media. Ensure its final output node is connected and enabled.`,
    );
  }
  const savedAssets = [];
  for (const file of outputFiles) savedAssets.push(await saveComfyFile(file));
  return savedAssets;
}

export async function checkComfyUI() {
  return getStatus();
}

export async function saveVideoWorkflow(workflow) {
  const validated = assertWorkflow(workflow, 'Video workflow');
  await mkdir(workflowsDirectory, { recursive: true });
  await writeFile(videoWorkflowPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  return { configured: true, path: path.relative(projectRoot, videoWorkflowPath) };
}

export async function generateComfyImage({ prompt, negativePrompt = '', width = 1024, height = 576, variations = 1, steps = 24, cfg = 7 }) {
  const model = await resolveImageModel();
  const variables = {
    PROMPT: prompt,
    NEGATIVE_PROMPT: negativePrompt,
    MODEL: model,
    WIDTH: Number(width),
    HEIGHT: Number(height),
    BATCH_SIZE: Math.min(4, Math.max(1, Number(variations) || 1)),
    SEED: randomInt(1, 2147483647),
    STEPS: Math.min(40, Math.max(10, Number(steps) || 24)),
    CFG: Math.min(12, Math.max(1, Number(cfg) || 7)),
    OUTPUT_PREFIX: `CreatorMind/${Date.now()}`,
  };
  return runWorkflow('image', variables, 10 * 60 * 1000);
}

export async function generateComfyVideo({ prompt, negativePrompt = '', width = 832, height = 480, duration = 5, fps = 16 }) {
  const safeFps = Math.min(30, Math.max(8, Number(fps) || 16));
  const safeDuration = Math.min(10, Math.max(2, Number(duration) || 5));
  const targetFrames = Math.max(17, Math.round(safeDuration * safeFps));
  // Many video latent workflows require 16n + 1 frame counts (for example 17, 33, 49, 65, 81).
  const frameCount = Math.max(17, Math.round((targetFrames - 1) / 16) * 16 + 1);
  const variables = {
    PROMPT: prompt,
    NEGATIVE_PROMPT: negativePrompt,
    WIDTH: Number(width),
    HEIGHT: Number(height),
    SEED: randomInt(1, 2147483647),
    FRAME_COUNT: frameCount,
    FPS: safeFps,
    DURATION: safeDuration,
    OUTPUT_PREFIX: `CreatorMind/${Date.now()}`,
  };
  return runWorkflow('video', variables, 25 * 60 * 1000);
}

export async function ensureCreativeFolders() {
  await mkdir(generatedDirectory, { recursive: true });
  await mkdir(workflowsDirectory, { recursive: true });
}
