import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegStatic from 'ffmpeg-static';
import { generateComfyVideo } from './comfyui.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generatedDirectory = path.join(projectRoot, 'storage', 'generated');

const FPS = 30;
const SAMPLE_RATE = 48000;
const BYTES_PER_FRAME = (SAMPLE_RATE / FPS) * 2; // 16-bit mono audio per video frame
const SCENE_PAUSE_SECONDS = 0.35;
const MAX_SPEECH_CHARS = 200; // Groq Orpheus limit per request
const MAX_RATE_LIMIT_WAIT_SECONDS = 120;

export const VOICES = ['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'];
export const SCENES_BY_DURATION = { 30: 3, 45: 5, 60: 6, 90: 9 };

const jobs = new Map();

// ----------------------------------------
// TEXT HELPERS
// ----------------------------------------

/** Split narration into pieces the speech API accepts, preferring sentence breaks. */
export function splitForSpeech(text, limit = MAX_SPEECH_CHARS) {
  const parts = [];
  let rest = text.replace(/\s+/g, ' ').trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit + 1);
    const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
    const space = head.lastIndexOf(' ');
    const cut = sentenceEnd > 0 ? sentenceEnd + 1 : space > 0 ? space : limit;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Short caption chunks, timed in proportion to their length. */
export function buildCaptions(text, seconds, wordsPerCaption = 4) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  let current = [];
  for (const word of words) {
    current.push(word);
    if (current.length >= wordsPerCaption || /[.!?]$/.test(word)) {
      chunks.push(current.join(' '));
      current = [];
    }
  }
  if (current.length) chunks.push(current.join(' '));

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  let elapsed = 0;
  return chunks.map((chunk) => {
    const start = (elapsed / total) * seconds;
    elapsed += chunk.length;
    return { text: chunk, start, end: (elapsed / total) * seconds };
  });
}

function assTime(seconds) {
  const cs = Math.round(seconds * 100);
  const pad = (value) => String(value).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

function buildAss(captions, { width, height }) {
  const portrait = height > width;
  const lines = captions.map(({ text, start, end }) =>
    `Dialogue: 0,${assTime(start)},${assTime(end)},Main,,0,0,0,,${text.replace(/[{}\\]/g, '')}`);
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV
Style: Main,Arial,${portrait ? 58 : 50},&H00FFFFFF,&H00000000,&H80000000,-1,1,4,1,2,60,60,${portrait ? 300 : 60}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join('\n')}
`;
}

export function parseStoryboard(raw, sceneCount) {
  let data;
  try {
    data = JSON.parse(String(raw).replace(/^\s*```(?:json)?|```\s*$/g, ''));
  } catch {
    throw new Error('Groq returned a script in an unexpected format. Please try again.');
  }
  const scenes = (Array.isArray(data?.scenes) ? data.scenes : [])
    .map((scene) => ({
      narration: typeof scene?.narration === 'string' ? scene.narration.replace(/\s+/g, ' ').trim() : '',
      visual: typeof scene?.visual === 'string' ? scene.visual.replace(/\s+/g, ' ').trim() : '',
    }))
    .filter((scene) => scene.narration && scene.visual)
    .slice(0, sceneCount);
  if (scenes.length < 2) throw new Error('Groq returned an incomplete script. Please try again.');
  return { title: typeof data.title === 'string' ? data.title.trim() : '', scenes };
}

// ----------------------------------------
// NETWORK HELPERS
// ----------------------------------------

function sleep(seconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, seconds * 1000);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Fetch that waits out short free-tier rate limits. Other errors are thrown with the service's own message. */
async function request(url, options, { label, signal, timeoutMs = 90000, attempts = 6 }) {
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(url, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) });
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (attempt >= 3) throw new Error(`${label} could not be reached. Check your internet connection and try again.`);
      await sleep(3, signal);
      continue;
    }
    if (response.ok) return response;

    const retryAfter = Number(response.headers.get('retry-after'));
    const limited = response.status === 429 || (response.status === 402 && retryAfter > 0);
    const body = await response.json().catch(() => ({}));
    const message = body?.error?.message || `HTTP ${response.status}`;

    const wait = limited ? (retryAfter || 20) + 1 : 5;
    const retryable = limited || response.status >= 500;
    if (!retryable || attempt >= attempts || wait > MAX_RATE_LIMIT_WAIT_SECONDS) {
      throw new Error(`${label} failed: ${message}`);
    }
    await sleep(wait, signal);
  }
}

// ----------------------------------------
// PIPELINE STEPS
// ----------------------------------------

async function writeStoryboard(input, groq, signal) {
  const sceneCount = SCENES_BY_DURATION[input.duration];
  const body = {
    model: groq.model,
    messages: [
      {
        role: 'system',
        content: [
          'You write narrated short videos. Return only a JSON object: {"title": string, "scenes": [{"narration": string, "visual": string}]}.',
          'narration is spoken English only: natural, specific, no emojis, no stage directions, no speaker labels.',
          'Scene 1 opens with a hook. The last scene gives the takeaway and a short call to action.',
          'visual is a standalone image prompt of 30 to 50 words describing subject, setting, composition and lighting.',
          'The image model sees each prompt alone, so repeat the full description of any recurring character and the same art style in every visual. Never ask for text, letters, logos or watermarks.',
          'Be accurate. Do not invent statistics, quotes or sources.',
        ].join(' '),
      },
      {
        role: 'user',
        content: [
          `Topic: ${input.topic}`,
          `Channel niche: ${input.niche}`,
          `Audience: ${input.audience}`,
          `Visual style: ${input.style}`,
          `Write exactly ${sceneCount} scenes. Each narration must be 20 to 26 words and under ${MAX_SPEECH_CHARS} characters.`,
        ].join('\n'),
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.7,
    max_tokens: 4000,
  };
  if (groq.model.includes('gpt-oss')) body.reasoning_effort = 'low';

  const response = await request(`${groq.baseURL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groq.apiKey}` },
    body: JSON.stringify(body),
  }, { label: 'Groq script writing', signal });
  const data = await response.json();
  return parseStoryboard(data?.choices?.[0]?.message?.content, sceneCount);
}

async function speak(text, voice, groq, signal) {
  const response = await request(`${groq.baseURL}/audio/speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groq.apiKey}` },
    body: JSON.stringify({ model: groq.speechModel, input: text, voice, response_format: 'wav' }),
  }, { label: 'Groq voiceover', signal });
  return Buffer.from(await response.arrayBuffer());
}

async function drawImage(prompt, { width, height }, seed, signal) {
  const query = new URLSearchParams({ width, height, seed, nologo: 'true' });
  const response = await request(
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 900))}?${query}`,
    {},
    { label: 'AI image service', signal, timeoutMs: 120000, attempts: 8 },
  );
  if (!response.headers.get('content-type')?.startsWith('image/')) {
    throw new Error('AI image service did not return an image. Please try again.');
  }
  return Buffer.from(await response.arrayBuffer());
}

function ffmpeg(args, cwd, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || ffmpegStatic, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd, signal });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
    child.on('error', (error) => reject(signal.aborted ? signal.reason : new Error(`FFmpeg could not start: ${error.message}. Run npm install again.`)));
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg failed: ${stderr.trim() || `exit code ${code}`}`))));
  });
}

async function renderAudio(scene, index, input, groq, dir, signal) {
  const pieces = splitForSpeech(scene.narration);
  const files = [];
  for (const [part, text] of pieces.entries()) {
    const file = `voice-${index}-${part}.wav`;
    await writeFile(path.join(dir, file), await speak(text, input.voice, groq, signal));
    files.push(file);
  }
  const output = `voice-${index}.pcm`;
  await ffmpeg([
    ...files.flatMap((file) => ['-i', file]),
    '-filter_complex', `${files.map((_, i) => `[${i}:a]`).join('')}concat=n=${files.length}:v=0:a=1[a]`,
    '-map', '[a]', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', output,
  ], dir, signal);
  const speech = await readFile(path.join(dir, output));
  if (!speech.length) throw new Error('Groq voiceover returned empty audio. Please try again.');

  // Pad to a whole number of video frames so audio and picture never drift apart.
  const seconds = speech.length / (SAMPLE_RATE * 2);
  const frames = Math.ceil((seconds + SCENE_PAUSE_SECONDS) * FPS);
  const audio = Buffer.alloc(frames * BYTES_PER_FRAME);
  speech.copy(audio);
  return { audio, frames, seconds };
}

function imageMotion(index, frames, { width, height }) {
  const progress = `on/${frames}`;
  const motions = [
    `z='1+0.15*${progress}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2'`,
    `z='1.15-0.15*${progress}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2'`,
    `z=1.15:x='(iw-iw/zoom)*${progress}':y='(ih-ih/zoom)/2'`,
  ];
  // Upscaling first keeps slow zooms smooth instead of jittery.
  return `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${height * 2},`
    + `zoompan=${motions[index % motions.length]}:d=${frames}:s=${width}x${height}:fps=${FPS}`;
}

async function renderScene(scene, index, media, size, dir, signal) {
  await writeFile(path.join(dir, `captions-${index}.ass`), buildAss(buildCaptions(scene.narration, media.seconds), size));
  const picture = media.isClip
    ? `fps=${FPS},scale=${size.width}:${size.height}:force_original_aspect_ratio=increase,crop=${size.width}:${size.height}`
    : imageMotion(index, media.frames, size);
  const output = `scene-${index}.mp4`;
  await ffmpeg([
    ...(media.isClip ? ['-stream_loop', '-1'] : []),
    '-i', media.file,
    '-vf', `${picture},setsar=1,ass=captions-${index}.ass`,
    '-frames:v', String(media.frames), '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    output,
  ], dir, signal);
  return output;
}

async function runPipeline(job, input, groq) {
  const { signal } = job.controller;
  const size = input.aspectRatio === '16:9' ? { width: 1280, height: 720 } : { width: 720, height: 1280 };
  const imageSize = input.aspectRatio === '16:9' ? { width: 1024, height: 576 } : { width: 576, height: 1024 };
  const dir = await mkdtemp(path.join(os.tmpdir(), 'creatormind-'));
  const step = (message, progress) => Object.assign(job, { message, progress });

  try {
    step('Writing the script', 3);
    const storyboard = await writeStoryboard(input, groq, signal);
    job.storyboard = storyboard;
    const { scenes } = storyboard;

    const audio = [];
    for (const [index, scene] of scenes.entries()) {
      step(`Recording voiceover ${index + 1} of ${scenes.length}`, 10 + (15 * index) / scenes.length);
      audio.push(await renderAudio(scene, index, input, groq, dir, signal));
    }

    const clips = [];
    const seed = randomInt(1, 2147483647);
    for (const [index, scene] of scenes.entries()) {
      const { frames, seconds } = audio[index];
      const media = { frames, seconds, isClip: input.visuals === 'clips' };
      step(`Creating AI ${media.isClip ? 'video clip' : 'image'} ${index + 1} of ${scenes.length}`, 25 + (60 * index) / scenes.length);
      if (media.isClip) {
        const assets = await generateComfyVideo({
          prompt: scene.visual,
          negativePrompt: 'flicker, jitter, warped objects, deformed anatomy, text, watermark, logo',
          ...imageSize,
          duration: Math.ceil(frames / FPS),
        });
        signal.throwIfAborted();
        const clip = assets.find((asset) => asset.type === 'video');
        if (!clip) throw new Error('Your ComfyUI workflow did not return a video file. Use a workflow that saves MP4 or WebM.');
        media.file = path.join(generatedDirectory, clip.filename);
      } else {
        media.file = `image-${index}`;
        await writeFile(path.join(dir, media.file), await drawImage(scene.visual, imageSize, seed, signal));
      }
      clips.push(await renderScene(scene, index, media, size, dir, signal));
    }

    step('Joining scenes, voice and captions', 92);
    await writeFile(path.join(dir, 'scenes.txt'), clips.map((file) => `file '${file}'`).join('\n'));
    await writeFile(path.join(dir, 'voice.pcm'), Buffer.concat(audio.map((item) => item.audio)));
    await mkdir(generatedDirectory, { recursive: true });
    const filename = `${Date.now()}-${job.id.slice(0, 8)}.mp4`;
    await ffmpeg([
      '-f', 'concat', '-i', 'scenes.txt',
      '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', 'voice.pcm',
      '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
      '-movflags', '+faststart', 'final.mp4',
    ], dir, signal);
    await writeFile(path.join(generatedDirectory, filename), await readFile(path.join(dir, 'final.mp4')));
    const { size: bytes } = await stat(path.join(generatedDirectory, filename));
    const seconds = audio.reduce((sum, item) => sum + item.frames, 0) / FPS;
    job.video = { url: `/generated/${filename}`, filename, bytes, seconds: Math.round(seconds) };
    step('Your video is ready', 100);
    job.status = 'done';
  } catch (error) {
    if (signal.aborted) {
      job.status = 'cancelled';
      job.message = 'Cancelled';
    } else {
      console.error('[video]', error);
      job.status = 'error';
      job.error = error.message || 'Video creation failed.';
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

// ----------------------------------------
// JOBS
// ----------------------------------------

function clientError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export function validateVideoInput(body = {}) {
  const text = (value, fallback, max, label) => {
    const result = (typeof value === 'string' ? value.trim() : '') || fallback;
    if (result.length > max) throw clientError(`${label} must be ${max} characters or fewer.`);
    return result;
  };
  const topic = text(body.topic, '', 500, 'Topic');
  if (topic.length < 2) throw clientError('Enter a topic for your video.');
  const duration = Number(body.duration) || 45;
  if (!Object.hasOwn(SCENES_BY_DURATION, duration)) throw clientError('Choose a video length of 30, 45, 60 or 90 seconds.');
  return {
    topic,
    niche: text(body.niche, 'general', 120, 'Niche'),
    audience: text(body.audience, 'general viewers', 120, 'Audience'),
    style: text(body.style, 'cinematic, realistic, soft natural light', 160, 'Visual style'),
    duration,
    aspectRatio: body.aspectRatio === '16:9' ? '16:9' : '9:16',
    voice: VOICES.includes(body.voice) ? body.voice : 'hannah',
    visuals: body.visuals === 'clips' ? 'clips' : 'images',
  };
}

export function startVideoJob(input, groq) {
  // Free tiers are shared per account, so parallel videos would only slow each other down.
  if ([...jobs.values()].some((job) => job.status === 'running')) {
    throw clientError('A video is already being created. Wait for it to finish or cancel it first.', 409);
  }
  while (jobs.size >= 20) jobs.delete(jobs.keys().next().value);
  const job = { id: randomUUID(), status: 'running', message: 'Starting', progress: 0, controller: new AbortController() };
  jobs.set(job.id, job);
  runPipeline(job, input, groq).catch((error) => {
    console.error('[video]', error);
    Object.assign(job, { status: 'error', error: error.message });
  });
  return publicJob(job);
}

function publicJob({ controller, ...job }) {
  return job;
}

export function getVideoJob(id) {
  const job = jobs.get(id);
  return job ? publicJob(job) : null;
}

export function cancelVideoJob(id) {
  const job = jobs.get(id);
  if (!job) return null;
  if (job.status === 'running') {
    job.message = 'Cancelling';
    job.controller.abort(new Error('Cancelled'));
  }
  return publicJob(job);
}
