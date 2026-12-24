import { useEffect, useState } from "react";

const JOB_KEY = "creatormind-video-job";
const FORM_KEY = "creatormind-video-form";

const INITIAL_FORM = {
  niche: "",
  topic: "",
  audience: "",
  style: "Cinematic, realistic, soft natural light",
  duration: "45",
  aspectRatio: "9:16",
  voice: "hannah",
  visuals: "images",
};

const VOICES = [
  ["hannah", "Hannah (female)"],
  ["autumn", "Autumn (female)"],
  ["diana", "Diana (female)"],
  ["austin", "Austin (male)"],
  ["daniel", "Daniel (male)"],
  ["troy", "Troy (male)"],
];

function loadForm() {
  try {
    return { ...INITIAL_FORM, ...JSON.parse(localStorage.getItem(FORM_KEY) || "{}"), topic: "" };
  } catch {
    return INITIAL_FORM;
  }
}

async function callApi(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || "The server did not respond. Is CreatorMind running?"), { status: response.status });
  }
  return data;
}

export default function VideoMaker() {
  const [form, setForm] = useState(loadForm);
  const [jobId, setJobId] = useState(() => sessionStorage.getItem(JOB_KEY));
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  const running = Boolean(jobId) && (!job || job.status === "running");
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  useEffect(() => {
    localStorage.setItem(FORM_KEY, JSON.stringify(form));
  }, [form]);

  // Follow the job until it ends. The id is kept so a page refresh does not lose it.
  useEffect(() => {
    if (!jobId) return undefined;
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const data = await callApi(`/api/video/${jobId}`);
        if (stopped) return;
        setJob(data);
        setError(data.error || "");
        if (data.status !== "running") return;
      } catch (pollError) {
        if (stopped) return;
        if (pollError.status === 404) {
          sessionStorage.removeItem(JOB_KEY);
          setJobId(null);
          setJob(null);
          setError(pollError.message);
          return;
        }
        setError("Lost connection to the server. Trying again…");
      }
      timer = window.setTimeout(poll, 2000);
    };
    poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [jobId]);

  async function start(event) {
    event.preventDefault();
    setError("");
    setStarting(true);
    try {
      const data = await callApi("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      sessionStorage.setItem(JOB_KEY, data.id);
      setJob(data);
      setJobId(data.id);
    } catch (startError) {
      setError(startError.message);
    } finally {
      setStarting(false);
    }
  }

  async function cancel() {
    try {
      setJob(await callApi(`/api/video/${jobId}`, { method: "DELETE" }));
    } catch (cancelError) {
      setError(cancelError.message);
    }
  }

  return (
    <section className="visual-studio-page">
      <div className="visual-hero">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> TOPIC TO FINISHED VIDEO</div>
          <h1>Create AI video<span>.</span></h1>
          <p>Enter your niche and topic. CreatorMind writes the script, records an English voiceover, creates AI visuals and adds captions.</p>
        </div>
      </div>

      <div className="visual-layout">
        <form className="panel visual-form-panel" onSubmit={start}>
          <div className="field-block">
            <label className="field-label" htmlFor="video-niche">Your niche</label>
            <input id="video-niche" maxLength="120" value={form.niche} onChange={update("niche")} placeholder="Skincare, history, fitness…" />
          </div>
          <div className="field-block topic-field">
            <label className="field-label" htmlFor="video-topic">Video topic <span className="required-star">*</span></label>
            <textarea id="video-topic" rows="3" required minLength="2" maxLength="500" value={form.topic} onChange={update("topic")} placeholder="Example: 3 mistakes that make oily skin worse" />
          </div>
          <div className="form-two-col">
            <div className="field-block">
              <label className="field-label" htmlFor="video-duration">Length (approx.)</label>
              <select id="video-duration" value={form.duration} onChange={update("duration")}>
                <option value="30">30 seconds</option>
                <option value="45">45 seconds</option>
                <option value="60">60 seconds</option>
                <option value="90">90 seconds</option>
              </select>
            </div>
            <div className="field-block">
              <label className="field-label" htmlFor="video-ratio">Format</label>
              <select id="video-ratio" value={form.aspectRatio} onChange={update("aspectRatio")}>
                <option value="9:16">9:16 — Shorts / Reels</option>
                <option value="16:9">16:9 — YouTube</option>
              </select>
            </div>
            <div className="field-block">
              <label className="field-label" htmlFor="video-voice">Voice</label>
              <select id="video-voice" value={form.voice} onChange={update("voice")}>
                {VOICES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
            <div className="field-block">
              <label className="field-label" htmlFor="video-audience">Target audience</label>
              <input id="video-audience" maxLength="120" value={form.audience} onChange={update("audience")} placeholder="General viewers" />
            </div>
            <div className="field-block full-field">
              <label className="field-label" htmlFor="video-style">Visual style</label>
              <input id="video-style" maxLength="160" value={form.style} onChange={update("style")} />
            </div>
            <div className="field-block full-field">
              <label className="field-label" htmlFor="video-visuals">Visuals</label>
              <select id="video-visuals" value={form.visuals} onChange={update("visuals")}>
                <option value="images">AI images with camera motion — free, any computer</option>
                <option value="clips">AI video clips — needs ComfyUI and a strong GPU</option>
              </select>
              <small className="field-hint">
                {form.visuals === "images"
                  ? "The free image service makes about one image every 45 seconds, so a 45-second video takes around 4 minutes."
                  : "Uses the video workflow you connected in AI Visual Studio."}
              </small>
            </div>
          </div>

          {error && <div className="error-message" role="alert">{error}</div>}
          <div className="visual-generate-row">
            <div className="generate-note"><span className="tiny-spark">✦</span> Check facts before you publish</div>
            <button className="generate-button" type="submit" disabled={running || starting}>
              {running || starting ? <><span className="spinner" /> Creating…</> : <>Create video <span>→</span></>}
            </button>
          </div>
        </form>

        <div className="panel visual-results-panel">
          <div className="output-topline">
            <div><div className="section-kicker">RESULT</div><h2>{job?.storyboard?.title || "Your video"}</h2></div>
          </div>
          {running ? (
            <div className="visual-empty-state">
              <span className="large-spinner" />
              <h3 aria-live="polite">{job?.message || "Starting"}…</h3>
              <progress className="video-progress" max="100" value={job?.progress || 0} aria-label="Video progress" />
              <p>You can use other pages while this runs. Keep the server window open.</p>
              <button className="secondary-action" type="button" onClick={cancel}>Cancel</button>
            </div>
          ) : job?.status === "done" ? (
            <div className="video-result">
              <video src={job.video.url} controls playsInline preload="metadata" />
              <div className="visual-asset-actions">
                <strong>{job.video.seconds} seconds · {(job.video.bytes / 1048576).toFixed(1)} MB</strong>
                <a className="secondary-action" href={job.video.url} download={job.video.filename}>Download MP4</a>
              </div>
            </div>
          ) : (
            <div className="visual-empty-state">
              <div className="visual-empty-art">▶</div>
              <h3>{job?.status === "cancelled" ? "Video cancelled" : "No video yet"}</h3>
              <p>Your finished video will appear here, ready to play and download.</p>
            </div>
          )}
          {job?.storyboard && (
            <details className="generated-prompt-details">
              <summary>View script and visual prompts</summary>
              {job.storyboard.scenes.map((scene, index) => (
                <p key={index}><strong>Scene {index + 1}:</strong> {scene.narration}{"\n"}<em>Visual: {scene.visual}</em></p>
              ))}
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
