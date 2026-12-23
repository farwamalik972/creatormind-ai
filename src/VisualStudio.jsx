import { useCallback, useEffect, useState } from "react";

const INITIAL_VISUAL_FORM = {
  topic: "",
  niche: "Educational content",
  audience: "Curious viewers aged 8–14",
  style: "Polished 3D animated, cinematic lighting, clear composition",
  aspectRatio: "16:9",
  variations: "1",
  duration: "5",
  headline: "",
};


function wrapCanvasText(context, text, maxWidth) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (line && context.measureText(testLine).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export default function VisualStudio() {
  const [mode, setMode] = useState("thumbnail");
  const [form, setForm] = useState(INITIAL_VISUAL_FORM);
  const [assets, setAssets] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState({
    loading: true,
    connected: false,
    videoWorkflowConfigured: false,
  });
  const [workflowUploading, setWorkflowUploading] = useState(false);

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const refreshStatus = useCallback(async () => {
    setStatus((current) => ({ ...current, loading: true }));
    try {
      const response = await fetch("/api/creative/status");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not read ComfyUI status.");
      setStatus({ ...data, loading: false });
    } catch (statusError) {
      setStatus({
        loading: false,
        connected: false,
        videoWorkflowConfigured: false,
        error: statusError.message,
      });
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function generate(event) {
    event.preventDefault();
    if (form.topic.trim().length < 2) {
      setError("Enter the content topic or niche you want to create.");
      return;
    }
    setError("");
    setNotice("");
    setAssets([]);
    setPrompt("");
    setIsGenerating(true);

    const endpoint = mode === "thumbnail"
      ? "/api/creative/thumbnail"
      : mode === "video"
        ? "/api/creative/video"
        : "/api/creative/image";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: form.topic,
          niche: form.niche,
          audience: form.audience,
          style: form.style,
          aspectRatio: form.aspectRatio,
          variations: Number(form.variations),
          duration: Number(form.duration),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Generation failed. Please check your setup.");
      setAssets(Array.isArray(data.assets) ? data.assets : []);
      setPrompt(data.prompt || "");
      setNotice(mode === "video" ? "Video generation finished." : "Your generated images are ready.");
      refreshStatus();
    } catch (generationError) {
      setError(generationError.message || "Something went wrong while generating.");
      refreshStatus();
    } finally {
      setIsGenerating(false);
    }
  }

  async function uploadVideoWorkflow(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    setWorkflowUploading(true);
    try {
      if (file.size > 8 * 1024 * 1024) {
        throw new Error("The workflow JSON must be smaller than 8 MB.");
      }
      const workflow = JSON.parse(await file.text());
      const response = await fetch("/api/creative/workflow/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflow }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "This workflow could not be saved.");
      setNotice("Video workflow connected. You can now generate video clips.");
      await refreshStatus();
    } catch (uploadError) {
      setError(uploadError.message || "Could not upload this workflow.");
    } finally {
      setWorkflowUploading(false);
      event.target.value = "";
    }
  }

  function effectiveHeadline() {
    return (form.headline.trim() || form.topic.trim()).slice(0, 80);
  }

  async function copyGeneratedPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setNotice("Prompt copied.");
    } catch {
      setError("Clipboard access was blocked by your browser.");
    }
  }

  async function downloadThumbnail(asset, index) {
    try {
      const image = new Image();
      image.src = asset.url;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The generated image could not be opened."));
      });

      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser does not support thumbnail export.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const gradient = context.createLinearGradient(0, 0, 850, 0);
      gradient.addColorStop(0, "rgba(4, 8, 20, 0.91)");
      gradient.addColorStop(0.62, "rgba(4, 8, 20, 0.44)");
      gradient.addColorStop(1, "rgba(4, 8, 20, 0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, canvas.width, canvas.height);

      const title = effectiveHeadline().toUpperCase();
      let fontSize = title.length > 36 ? 66 : title.length > 22 ? 78 : 92;
      context.font = `900 ${fontSize}px Manrope, Arial, sans-serif`;
      let lines = wrapCanvasText(context, title, 680);
      while (lines.length > 3 && fontSize > 48) {
        fontSize -= 6;
        context.font = `900 ${fontSize}px Manrope, Arial, sans-serif`;
        lines = wrapCanvasText(context, title, 680);
      }
      const lineHeight = Math.round(fontSize * 1.12);
      const totalHeight = lines.length * lineHeight;
      let y = Math.max(90, (canvas.height - totalHeight) / 2 + fontSize * 0.82);
      context.textBaseline = "alphabetic";
      context.lineJoin = "round";
      context.lineWidth = Math.max(3, fontSize * 0.08);
      context.strokeStyle = "rgba(0, 0, 0, 0.56)";
      context.fillStyle = "#ffffff";
      context.shadowColor = "rgba(0, 0, 0, 0.42)";
      context.shadowBlur = 16;
      context.shadowOffsetY = 5;
      for (const line of lines) {
        context.strokeText(line, 72, y, 700);
        context.fillText(line, 72, y, 700);
        y += lineHeight;
      }

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 0.96));
      if (!blob) throw new Error("Could not export the thumbnail image.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `creatormind-thumbnail-${index + 1}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice("Thumbnail downloaded as a 1280 × 720 PNG.");
    } catch (downloadError) {
      setError(downloadError.message || "Could not download the thumbnail.");
    }
  }

  const tabs = [
    { id: "thumbnail", label: "YouTube thumbnail", icon: "▧" },
    { id: "image", label: "AI image", icon: "✧" },
    { id: "video", label: "AI video", icon: "▶" },
  ];

  return (
    <section className="visual-studio-page">
      <div className="visual-hero">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> GROQ + LOCAL COMFYUI</div>
          <h1>Visual Studio<span>.</span></h1>
          <p>Write your idea in plain words. Groq shapes the prompt and your local ComfyUI renders the image or video.</p>
        </div>
        <div className="visual-status-card">
          <div className="visual-status-title">
            <span className={`status-dot ${status.connected ? "ai-dot" : ""}`} />
            <strong>{status.loading ? "Checking ComfyUI…" : status.connected ? "ComfyUI connected" : "ComfyUI not connected"}</strong>
          </div>
          <small>{status.connected ? (status.imageModel ? `Local server · ${status.imageModel}` : "Server is running, but no image checkpoint was detected.") : "Start your local ComfyUI server to render media."}</small>
          <button className="text-button" type="button" onClick={refreshStatus}>Refresh connection</button>
        </div>
      </div>

      <div className="visual-tabs" role="tablist" aria-label="Visual creation type">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            className={`visual-tab ${mode === tab.id ? "active" : ""}`}
            onClick={() => { setMode(tab.id); setError(""); setAssets([]); setPrompt(""); }}
          >
            <span>{tab.icon}</span>{tab.label}
          </button>
        ))}
      </div>

      <div className="visual-layout">
        <form className="panel visual-form-panel" onSubmit={generate}>
          <div className="panel-heading">
            <div>
              <div className="section-kicker">DESCRIBE YOUR CREATION</div>
              <h2>{mode === "thumbnail" ? "Create a YouTube thumbnail" : mode === "video" ? "Create a video clip" : "Create an AI image"}</h2>
            </div>
          </div>

          <div className="field-block topic-field">
            <label className="field-label" htmlFor="visual-topic">Topic or content idea <span className="required-star">*</span></label>
            <textarea
              id="visual-topic"
              rows="3"
              maxLength="500"
              value={form.topic}
              onChange={(event) => update("topic", event.target.value)}
              placeholder="Example: A curious child discovering why the Moon changes shape"
            />
          </div>

          <div className="form-two-col">
            <div className="field-block">
              <label className="field-label" htmlFor="visual-niche">Your niche</label>
              <input id="visual-niche" maxLength="120" value={form.niche} onChange={(event) => update("niche", event.target.value)} placeholder="Education, science, Islamic stories…" />
            </div>
            <div className="field-block">
              <label className="field-label" htmlFor="visual-audience">Target audience</label>
              <input id="visual-audience" maxLength="120" value={form.audience} onChange={(event) => update("audience", event.target.value)} />
            </div>
            <div className="field-block full-field">
              <label className="field-label" htmlFor="visual-style">Visual style</label>
              <input id="visual-style" maxLength="160" value={form.style} onChange={(event) => update("style", event.target.value)} placeholder="3D cartoon, realistic, cinematic, minimal…" />
            </div>
          </div>

          {mode === "thumbnail" && (
            <div className="field-block">
              <label className="field-label" htmlFor="thumbnail-headline">Text to show on thumbnail</label>
              <input id="thumbnail-headline" maxLength="80" value={form.headline} onChange={(event) => update("headline", event.target.value)} placeholder="Leave blank to use your topic" />
              <small className="field-hint">CreatorMind adds this title after the image is generated, so the lettering stays sharp and editable.</small>
            </div>
          )}

          {mode !== "thumbnail" && (
            <div className="form-two-col">
              <div className="field-block">
                <label className="field-label" htmlFor="visual-ratio">Aspect ratio</label>
                <select id="visual-ratio" value={form.aspectRatio} onChange={(event) => update("aspectRatio", event.target.value)}>
                  <option value="16:9">16:9 — YouTube landscape</option>
                  <option value="9:16">9:16 — Shorts / Reels</option>
                  {mode === "image" && <option value="1:1">1:1 — Square</option>}
                </select>
              </div>
              {mode === "image" ? (
                <div className="field-block">
                  <label className="field-label" htmlFor="visual-variations">Image variations</label>
                  <select id="visual-variations" value={form.variations} onChange={(event) => update("variations", event.target.value)}>
                    <option value="1">1 image</option><option value="2">2 images</option><option value="3">3 images</option><option value="4">4 images</option>
                  </select>
                </div>
              ) : (
                <div className="field-block">
                  <label className="field-label" htmlFor="visual-duration">Clip duration</label>
                  <select id="visual-duration" value={form.duration} onChange={(event) => update("duration", event.target.value)}>
                    <option value="2">2 seconds</option><option value="3">3 seconds</option><option value="5">5 seconds</option><option value="8">8 seconds</option><option value="10">10 seconds</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {mode === "thumbnail" && (
            <div className="visual-output-note">
              <strong>Thumbnail output</strong>
              <span>16:9 composition · 1280 × 720 PNG export · title overlay is added after generation</span>
            </div>
          )}

          {error && <div className="error-message" role="alert">{error}</div>}
          <div className="visual-generate-row">
            <div className="generate-note"><span className="tiny-spark">✦</span> Groq writes the prompt · ComfyUI renders locally</div>
            <button className="generate-button" type="submit" disabled={isGenerating || workflowUploading}>
              {isGenerating ? <><span className="spinner" /> Rendering…</> : <><span>✧</span> Generate {mode === "thumbnail" ? "thumbnail" : mode === "video" ? "video" : "image"} <span>→</span></>}
            </button>
          </div>
          {mode === "video" && !status.videoWorkflowConfigured && (
            <div className="workflow-warning">
              <strong>Video workflow needs one-time setup.</strong>
              <span>Connect a ComfyUI video workflow below. Image and thumbnail generation use the included workflow.</span>
            </div>
          )}
        </form>

        <div className="panel visual-results-panel">
          <div className="output-topline">
            <div><div className="section-kicker">RENDERED OUTPUT</div><h2>Your creations</h2></div>
            <span className="result-spark">✧</span>
          </div>
          {isGenerating ? (
            <div className="visual-empty-state">
              <span className="large-spinner" />
              <h3>Creating your {mode === "thumbnail" ? "thumbnail" : mode}…</h3>
              <p>Groq is preparing the visual prompt. ComfyUI is rendering on your computer. Keep this page open until the result appears.</p>
            </div>
          ) : assets.length ? (
            <div className="visual-assets-grid">
              {assets.map((asset, index) => (
                <article className="visual-asset-card" key={`${asset.url}-${index}`}>
                  <div className={`visual-asset-preview ${mode === "video" ? "video-preview" : ""}`}>
                    {asset.type === "video" ? (
                      <video src={asset.url} controls playsInline preload="metadata" />
                    ) : (
                      <>
                        <img src={asset.url} alt={`${mode} result ${index + 1}`} />
                        {mode === "thumbnail" && <div className="visual-title-overlay"><span>{effectiveHeadline()}</span></div>}
                      </>
                    )}
                  </div>
                  <div className="visual-asset-actions">
                    <strong>{mode === "thumbnail" ? `Thumbnail ${index + 1}` : mode === "video" ? `Video clip ${index + 1}` : `Image ${index + 1}`}</strong>
                    {mode === "thumbnail" && asset.type !== "video" ? (
                      <button className="secondary-action" type="button" onClick={() => downloadThumbnail(asset, index)}>Download PNG</button>
                    ) : (
                      <a className="secondary-action" href={asset.url} download>Download file</a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="visual-empty-state">
              <div className="visual-empty-art">{mode === "thumbnail" ? "▧" : mode === "video" ? "▶" : "✧"}</div>
              <h3>Nothing rendered yet</h3>
              <p>Enter your topic and settings, then generate. Your local ComfyUI output will appear here.</p>
            </div>
          )}
          {prompt && (
            <details className="generated-prompt-details">
              <summary>View the prompt Groq prepared</summary>
              <p>{prompt}</p>
              <button className="text-button" type="button" onClick={copyGeneratedPrompt}>Copy prompt</button>
            </details>
          )}
        </div>
      </div>

      <section className="panel workflow-setup-panel">
        <div>
          <div className="section-kicker">LOCAL VIDEO ENGINE</div>
          <h2>Connect your ComfyUI video workflow</h2>
          <p>Image generation already has a starter workflow. Video models use different node graphs, so connect the API workflow that matches the video model and nodes installed in your ComfyUI setup.</p>
          <div className="workflow-status-line">
            <span className={`status-dot ${status.videoWorkflowConfigured ? "ai-dot" : ""}`} />
            {status.videoWorkflowConfigured ? "Video workflow saved" : "No video API workflow uploaded yet"}
            {status.videoWorkflowConfigured && <small>— ready to use when ComfyUI is connected</small>}
          </div>
        </div>
        <label className="workflow-upload-button">
          <input type="file" accept=".json,application/json" onChange={uploadVideoWorkflow} disabled={workflowUploading} />
          {workflowUploading ? <><span className="spinner" /> Saving…</> : "Upload API workflow JSON"}
        </label>
        <div className="workflow-help">
          In ComfyUI, open and test your video workflow, then choose <strong>File → Export Workflow (API)</strong>. Upload that downloaded JSON here. The workflow must use standard placeholders such as <code>{"{{PROMPT}}"}</code>, <code>{"{{NEGATIVE_PROMPT}}"}</code>, <code>{"{{WIDTH}}"}</code>, <code>{"{{HEIGHT}}"}</code>, <code>{"{{FRAME_COUNT}}"}</code>, <code>{"{{FPS}}"}</code>, <code>{"{{SEED}}"}</code> where the matching inputs should be filled automatically.
        </div>
      </section>

      {notice && <div className="toast" role="status">✓ {notice}</div>}
    </section>
  );
}
