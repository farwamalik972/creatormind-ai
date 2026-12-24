# CreatorMind AI — Groq + Local ComfyUI Creator Studio

CreatorMind AI is a local React + Express workspace for planning YouTube content and generating visual assets. Groq remains the text and prompt-writing provider. ComfyUI on your own computer renders images, thumbnails and video clips.

## What is included

### Content studio (existing features)
- Video ideas and Shorts scripts.
- SEO titles, descriptions, hashtags and keyword ideas.
- Thumbnail concepts and scene-by-scene prompts.
- Complete creator pack.
- Recent projects saved in your browser.

### Create AI video (new)
Enter a niche and topic and get a finished MP4 with an English voiceover and captions. No GPU or ComfyUI needed.

1. **Script:** Groq writes the script and one visual prompt per scene.
2. **Voice:** Groq text-to-speech (`canopylabs/orpheus-v1-english`) uses the same `GROQ_API_KEY`. If Groq reports that the model needs terms accepted, open the model once in the [Groq console](https://console.groq.com/playground?model=canopylabs/orpheus-v1-english) and accept them.
3. **Visuals:** AI images from [Pollinations](https://pollinations.ai) with slow camera motion. Its free service needs no key but allows about one image every 45 seconds, so a 45-second video takes around 4 minutes. Images carry a small pollinations.ai mark. Visual prompts are sent to this service, so keep private details out of your topic.
4. **Editing:** FFmpeg (installed by `npm install`) joins scenes, voice and captions. Set `FFMPEG_PATH` to use your own copy.

Choose **AI video clips** under Visuals to use real moving clips from your own ComfyUI video workflow instead of images (see section 5). Groq free-tier limits also apply; CreatorMind waits out short limits and shows an error for daily ones.

### AI Visual Studio
- **AI image:** enter a topic or idea, choose a niche, audience, style and aspect ratio, then render images through your local ComfyUI server.
- **YouTube thumbnail:** enter a topic/niche and optional headline. Groq writes the visual prompt, ComfyUI renders the image, and CreatorMind adds the headline as real text after rendering. Download a 1280 × 720 PNG.
- **AI video:** Groq prepares a video prompt and submits it to your local ComfyUI video workflow. The workflow must match the video model and custom nodes installed in your ComfyUI setup.
- Generated images and video files are stored locally in `storage/generated` and served by the local Express app.

## Important: what actually generates each output

- **Groq** generates scripts and detailed image/video prompts. Groq is not used as an image or video renderer.
- **ComfyUI** runs the actual local image/video models on your computer. No paid image/video API is called by this project.
- The included `workflows/image-api.json` is a starter text-to-image workflow using ComfyUI's standard checkpoint, CLIP, latent sampler, VAE decode and Save Image nodes. It requires a compatible checkpoint model installed in ComfyUI.
- Video generation is model-specific. CreatorMind accepts a tested ComfyUI **API-format** video workflow exported from your own ComfyUI setup. A workflow file cannot install the video model or its custom nodes by itself.
- Local generation is free of per-image/per-video API charges, but it uses your computer's GPU/VRAM, storage and electricity. Performance and supported clip length depend on the installed model and hardware. Start with short clips and modest resolutions until you know what your GPU can handle.

## Requirements

- Windows 10/11 or another OS supported by Node.js and ComfyUI.
- Node.js 20.19+ or 22.12+ and npm.
- ComfyUI installed and running locally for image/video rendering.
- A compatible image checkpoint in `ComfyUI/models/checkpoints`.
- A Groq API key for AI-written content and production-ready visual prompts.

## 1. Preserve your existing Groq key

The updated archive intentionally does **not** include your private `.env` file. Keep the `.env` file from your current project when applying this update. The server prioritizes `GROQ_API_KEY` when it is present, so the existing NVIDIA setting will not replace Groq for text and prompt generation.

For a new installation, copy `.env.example` to `.env` and add your own Groq key:

```env
AI_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
COMFYUI_URL=http://127.0.0.1:8188
```

Do not put API keys in React files or upload your `.env` to a public repository.

## 2. Start ComfyUI

1. Install and start ComfyUI using its own installation instructions.
2. Confirm the ComfyUI page opens at `http://127.0.0.1:8188`.
3. Install a compatible image checkpoint in `ComfyUI/models/checkpoints` and restart/refresh ComfyUI if needed.
4. CreatorMind checks the ComfyUI server and selects the first available checkpoint automatically. To choose a specific one, set `COMFYUI_IMAGE_MODEL` in `.env` to the exact checkpoint filename.

If ComfyUI runs on a different address or port, update `COMFYUI_URL` in `.env`.

## 3. Run CreatorMind AI

On Windows, double-click `START_CreatorMind_AI.bat`.

Or run these commands from the project folder:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Keep both terminal processes running while you use the app. The Express API is available at `http://localhost:3001`.

For a production frontend build:

```bash
npm run build
npm start
```

Then open `http://localhost:3001`.

## 4. Generate a thumbnail or image

1. Open **AI Visual Studio** in the left sidebar.
2. Choose **YouTube thumbnail** or **AI image**.
3. Enter the topic and niche, then set the audience and visual style.
4. Click **Generate**.
5. For thumbnails, edit the headline field and use **Download PNG** to export the composed image at 1280 × 720.

The image workflow uses the checkpoint name selected by ComfyUI. If generation reports that a model is missing, install a checkpoint or set `COMFYUI_IMAGE_MODEL` to its exact filename in `.env`.

## 5. Connect a ComfyUI video workflow (one-time setup)

Video workflows vary between models and node packs, so CreatorMind does not ship a pretend one-size-fits-all workflow. Connect the API export from the video workflow you have already installed and tested:

1. In ComfyUI, install the video model and the node packs required by that model.
2. Open a matching text-to-video or image-to-video workflow and run it once successfully inside ComfyUI.
3. Export it in **API format**, not the regular canvas/save format. The current ComfyUI menu is **File → Export Workflow (API)**. See the [ComfyUI API workflow-format guide](https://github.com/Comfy-Org/docs/blob/main/development/api-development/workflow-api-format.mdx) and [ComfyUI server API routes](https://docs.comfy.org/development/comfyui-server/comms_routes).
4. In CreatorMind, open **AI Visual Studio**, scroll to **Connect your ComfyUI video workflow**, and upload the exported API JSON file.
5. In the workflow JSON, replace the input values you want CreatorMind to fill automatically with the exact placeholders below. Each placeholder must be placed in the relevant node input value.

| Placeholder | Value supplied by CreatorMind |
|---|---|
| `{{PROMPT}}` | Groq-written video prompt |
| `{{NEGATIVE_PROMPT}}` | Negative prompt |
| `{{WIDTH}}` / `{{HEIGHT}}` | Video dimensions selected from aspect ratio |
| `{{FRAME_COUNT}}` | Frame count calculated from clip duration (rounded to a common 16n + 1 frame count) |
| `{{FPS}}` | 16 frames per second |
| `{{DURATION}}` | Requested clip duration in seconds |
| `{{SEED}}` | Random seed for the run |
| `{{OUTPUT_PREFIX}}` | CreatorMind output prefix |

For example, if the workflow uses a text input node, put `{{PROMPT}}` in that node's prompt input. If it uses a frame-count field, put `{{FRAME_COUNT}}` in that field. Leave model-specific settings, model names, sampler configuration and node connections as exported by your working workflow.

The final workflow must expose a video output that ComfyUI records as a video or GIF artifact. A workflow that only returns still images will appear as image output, not a playable video. CreatorMind stores the returned output locally; it does not create a full narrated multi-scene MP4 from one short video clip automatically.

## Troubleshooting

**ComfyUI not connected**
- Start ComfyUI and confirm `http://127.0.0.1:8188` opens.
- Check `COMFYUI_URL` in `.env`.
- Refresh the connection status inside AI Visual Studio.

**No checkpoint model found**
- Install a compatible checkpoint in ComfyUI's `models/checkpoints` folder.
- Set `COMFYUI_IMAGE_MODEL` to the exact visible checkpoint name in `.env`.

**ComfyUI says a node is missing**
- The selected workflow references a custom node pack that is not installed or loaded. Install the required node pack in ComfyUI, restart ComfyUI, test the workflow there, then export/upload the API version again.

**Video workflow is rejected**
- Make sure the uploaded JSON is API format. Normal canvas workflow JSON includes editor layout information and is not the API graph.
- Confirm every node has `class_type` and `inputs`, test it in ComfyUI, then export API format again.
- Make sure placeholders are in valid input fields and the last nodes save a video/GIF output.

**Out of memory / generation fails**
- Start with one image variation, a smaller resolution or a shorter clip.
- Close other GPU-heavy applications. The required VRAM varies by model and workflow.

**Groq errors**
- Confirm `GROQ_API_KEY` is set in the private `.env` file and that the selected `GROQ_MODEL` is available to your Groq account.
- Restart CreatorMind after editing `.env`.

## Project structure

```text
CreatorMind-AI/
├── server/
│   ├── index.js           # Groq text/prompt APIs and Express server
│   ├── video.js           # Script, voice, visuals and captions to MP4
│   ├── generator.js       # Existing local content templates
│   └── comfyui.js         # Local ComfyUI workflow queue, polling and media retrieval
├── src/
│   ├── App.jsx            # Existing content studio and navigation
│   ├── VisualStudio.jsx   # Image, thumbnail and video creation UI
│   ├── main.jsx
│   └── styles.css
├── workflows/
│   └── image-api.json     # Included ComfyUI text-to-image API workflow
├── storage/generated/    # Generated local media output
├── .env.example           # Safe configuration template (no secrets)
├── START_CreatorMind_AI.bat
└── package.json
```

## Notes

- CreatorMind does not publish to your YouTube channel.
- Video generation requires a video model/workflow that is compatible with the hardware and installed ComfyUI nodes.
- Review all AI-generated visuals and scripts before publishing.
