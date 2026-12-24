import { useEffect, useMemo, useState } from "react";
import VideoMaker from "./VideoMaker.jsx";
import VisualStudio from "./VisualStudio.jsx";

const TOOLS = [
  {
    id: "ideas",
    name: "Video ideas",
    description: "Fresh angles for your next upload",
    icon: "✦",
    chip: "IDEAS",
  },
  {
    id: "shorts",
    name: "Shorts scripts",
    description: "Hooks, voiceover and pacing",
    icon: "▶",
    chip: "SCRIPT",
  },
  {
    id: "seo",
    name: "SEO package",
    description: "Titles, description and hashtags",
    icon: "⌕",
    chip: "SEO",
  },
  {
    id: "thumbnail",
    name: "Thumbnail concepts",
    description: "Visual directions that stand out",
    icon: "▧",
    chip: "DESIGN",
  },
  {
    id: "scenes",
    name: "Scene prompts",
    description: "Shot-by-shot production prompts",
    icon: "▤",
    chip: "PROMPTS",
  },
  {
    id: "full",
    name: "Complete creator pack",
    description: "All your content assets in one go",
    icon: "✧",
    chip: "ALL-IN-ONE",
  },
];

const STARTER_TOPICS = [
  {
    title: "Space mysteries",
    category: "EDUCATION",
    prompt: "Why does the Moon change shape?",
  },
  {
    title: "Everyday science",
    category: "SCIENCE",
    prompt: "How do rainbows form?",
  },
  {
    title: "Learning made easy",
    category: "LEARNING",
    prompt: "5 ways to remember new words",
  },
];

const INITIAL_FORM = {
  topic: "Why does the Moon change shape?",
  audience: "Curious viewers aged 8–14",
  tone: "Friendly, clear and exciting",
  duration: "45 seconds",
  language: "English",
};

function Icon({ name, size = 18 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  const paths = {
    spark: (
      <>
        <path d="m12 3 1.6 6.4L20 11l-6.4 1.6L12 19l-1.6-6.4L4 11l6.4-1.6L12 3Z" />
        <path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-4-4 4 4 4-4" />
        <path d="M5 17v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path
          d="m19.4 15 .1.1 1.1.9-1.1 1.9-1.3-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.4h-2.2l-.2-1.4a7.8 7.8 0 0 1-1.5-.9l-1.3.5-1.1-1.9 1.1-.9a7.7 7.7 0 0 1 0-1.8l-1.1-.9 1.1-1.9 1.3.5a7.8 7.8 0 0 1 1.5-.9l.2-1.4h2.2l.2 1.4a7.8 7.8 0 0 1 1.5.9l1.3-.5 1.1 1.9-1.1.9a7.7 7.7 0 0 1-.1 1.7Z"
          transform="translate(-1 -1)"
        />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: (
      <>
        <path d="m6 6 12 12M18 6 6 18" />
      </>
    ),
    file: (
      <>
        <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z" />
        <path d="M13 3v7h7M8 14h8M8 17h6" />
      </>
    ),
    bulb: (
      <>
        <path d="M9 18h6m-5 3h4m-2-18a7 7 0 0 0-4 12.7c.6.4 1 1.1 1 1.8h6c0-.7.4-1.4 1-1.8A7 7 0 0 0 12 3Z" />
      </>
    ),
  };
  return <svg {...common}>{paths[name] || paths.spark}</svg>;
}

function safeDate(value) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "";
  }
}

function App() {
  const [selectedTool, setSelectedTool] = useState("full");
  const [form, setForm] = useState(INITIAL_FORM);
  const [result, setResult] = useState("");
  const [resultMeta, setResultMeta] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("creatormind-history") || "[]",
      );
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [status, setStatus] = useState({ mode: "checking", model: null });
  const [showSettings, setShowSettings] = useState(false);
  const [activeNav, setActiveNav] = useState("studio");

  const activeTool = useMemo(
    () => TOOLS.find((tool) => tool.id === selectedTool) || TOOLS[5],
    [selectedTool],
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Server unavailable")),
      )
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setStatus({ mode: "offline", model: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "creatormind-history",
        JSON.stringify(history.slice(0, 20)),
      );
    } catch {
      /* Continue using the current session if browser storage is unavailable. */
    }
  }, [history]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const updateForm = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  async function handleGenerate(event) {
    event?.preventDefault();
    if (form.topic.trim().length < 2) {
      setError("Add a topic with at least 2 characters to get started.");
      return;
    }
    setError("");
    setNotice("");
    setIsGenerating(true);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: selectedTool, ...form }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data.error || "Could not generate content. Please try again.",
        );
      setResult(data.content || "No content was returned. Please try again.");
      setResultMeta({
        mode: data.mode,
        label: data.label,
        model: data.model,
        createdAt: new Date().toISOString(),
      });
      setHistory((current) =>
        [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: form.topic.trim(),
            tool: selectedTool,
            label: data.label || activeTool.name,
            content: data.content || "",
            mode: data.mode,
            createdAt: new Date().toISOString(),
          },
          ...current,
        ].slice(0, 20),
      );
    } catch (generationError) {
      setError(generationError.message || "Something went wrong.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function copyText(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copied to clipboard");
    } catch {
      setNotice("Clipboard access was blocked by your browser");
    }
  }

  function downloadText() {
    if (!result) return;
    const blob = new Blob([result], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `creatormind-${selectedTool}-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice("Your text file is ready");
  }

  function loadHistory(item) {
    setSelectedTool(item.tool);
    setForm((current) => ({ ...current, topic: item.title }));
    setResult(item.content);
    setResultMeta({
      mode: item.mode,
      label: item.label,
      createdAt: item.createdAt,
    });
    setActiveNav("studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function useStarter(prompt) {
    setForm((current) => ({ ...current, topic: prompt }));
    setActiveNav("studio");
    document.getElementById("topic-input")?.focus();
  }

  const outputLines = result ? result.split("\n") : [];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Icon name="spark" size={22} />
          </div>
          <div>
            <div className="brand-name">
              CreatorMind<span>AI</span>
            </div>
            <div className="brand-caption">YOUTUBE ASSISTANT</div>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button
            className={`nav-item ${activeNav === "studio" ? "active" : ""}`}
            onClick={() => setActiveNav("studio")}
          >
            <span className="nav-icon">✳</span> Content studio{" "}
            <span className="nav-arrow">›</span>
          </button>
          <button
            className={`nav-item ${activeNav === "video" ? "active" : ""}`}
            onClick={() => setActiveNav("video")}
          >
            <span className="nav-icon">▶</span> Create AI video
            <span className="nav-arrow">›</span>
          </button>
          <button
            className={`nav-item ${activeNav === "visual" ? "active" : ""}`}
            onClick={() => setActiveNav("visual")}
          >
            <span className="nav-icon">▧</span> AI Visual Studio
            <span className="nav-arrow">›</span>
          </button>
          <button
            className={`nav-item ${activeNav === "history" ? "active" : ""}`}
            onClick={() => {
              setActiveNav("history");
              document
                .getElementById("history-section")
                ?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <Icon name="clock" size={17} /> Recent projects
          </button>
        </nav>

        <div className="sidebar-divider" />
        <div className="sidebar-label">YOUR CREATOR TOOLS</div>
        <div className="tool-nav">
          {TOOLS.map((tool) => (
            <button
              key={tool.id}
              className={`tool-nav-item ${selectedTool === tool.id ? "selected" : ""}`}
              onClick={() => {
                setSelectedTool(tool.id);
                setActiveNav("studio");
              }}
            >
              <span className="tool-nav-icon">{tool.icon}</span>
              <span>{tool.name}</span>
            </button>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-help-card">
            <div className="help-spark">
              <Icon name="bulb" size={17} />
            </div>
            <strong>Make every idea count.</strong>
            <p>Plan with purpose. Create with clarity.</p>
          </div>
          <button
            className="nav-item settings-link"
            onClick={() => setShowSettings(true)}
          >
            <Icon name="settings" size={17} /> Settings & API
          </button>
          <div className="sidebar-footer">
            <span className="footer-dot" /> Your creative workspace{" "}
            <span>v1.0</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <b>/</b>
            <strong>{activeNav === "video" ? "Create AI video" : activeNav === "visual" ? "AI Visual Studio" : activeNav === "history" ? "Recent projects" : "Content studio"}</strong>
          </div>
          <div className="topbar-right">
            <div
              className={`mode-pill ${status.mode === "ai" ? "mode-ai" : ""}`}
            >
              <span className="mode-dot" />
              {status.mode === "ai"
                ? `${status.provider || "AI"} connected`
                : status.mode === "offline"
                  ? "Server offline"
                  : status.mode === "checking"
                    ? "Checking…"
                    : "Demo mode"}
            </div>
            <button
              className="top-icon-button"
              aria-label="Open settings"
              onClick={() => setShowSettings(true)}
            >
              <Icon name="settings" size={18} />
            </button>
            <div className="avatar">CM</div>
          </div>
        </header>

        <div className="page-content">
          {activeNav === "video" ? (
            <VideoMaker />
          ) : activeNav === "visual" ? (
            <VisualStudio />
          ) : (
            <>
          <section className="hero-section">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-line" /> YOUR CREATIVE WORKSPACE
              </div>
              <h1>
                Turn your next idea into
                <br />
                <span>your next great video.</span>
              </h1>
              <p>
                Plan smarter, write faster, and build content your audience will
                love.
              </p>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="orb orb-one" />
              <div className="orb orb-two" />
              <div className="art-card art-card-back">
                <span className="art-card-dot" />
                <span className="art-lines">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <div className="art-play">
                <div className="play-triangle" />
              </div>
              <div className="art-sparkle sparkle-a">✦</div>
              <div className="art-sparkle sparkle-b">✧</div>
              <div className="art-card art-card-front">
                <span className="mini-wave">〰</span>
                <span className="mini-caption">IDEA → VIDEO</span>
              </div>
            </div>
          </section>

          <section className="workspace-grid">
            <div className="panel generator-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">LET'S CREATE</div>
                  <h2>What are we making today?</h2>
                </div>
                <div className="step-count">
                  <span>01</span> / 02
                </div>
              </div>
              <form onSubmit={handleGenerate}>
                <label className="field-label" htmlFor="tool-select">
                  Choose your tool
                </label>
                <div
                  className="tool-picker"
                  role="group"
                  aria-label="Choose content tool"
                >
                  {TOOLS.map((tool) => (
                    <button
                      type="button"
                      key={tool.id}
                      className={`tool-option ${selectedTool === tool.id ? "chosen" : ""}`}
                      onClick={() => setSelectedTool(tool.id)}
                    >
                      <span className="tool-option-icon">{tool.icon}</span>
                      <span className="tool-option-name">{tool.name}</span>
                    </button>
                  ))}
                </div>

                <div className="field-block topic-field">
                  <div className="field-title-row">
                    <label className="field-label" htmlFor="topic-input">
                      What's your video about?{" "}
                      <span className="required-star">*</span>
                    </label>
                    <span className="field-hint">Be clear and specific</span>
                  </div>
                  <textarea
                    id="topic-input"
                    rows="2"
                    maxLength="180"
                    value={form.topic}
                    onChange={(event) =>
                      updateForm("topic", event.target.value)
                    }
                    placeholder="e.g. 5 fascinating facts about the ocean"
                  />
                  <div className="character-count">{form.topic.length}/180</div>
                </div>

                <div className="form-two-col">
                  <div className="field-block">
                    <label className="field-label" htmlFor="audience-input">
                      Target audience
                    </label>
                    <input
                      id="audience-input"
                      value={form.audience}
                      maxLength="120"
                      onChange={(event) =>
                        updateForm("audience", event.target.value)
                      }
                      placeholder="e.g. beginners, students, parents"
                    />
                  </div>
                  <div className="field-block">
                    <label className="field-label" htmlFor="tone-select">
                      Content tone
                    </label>
                    <select
                      id="tone-select"
                      value={form.tone}
                      onChange={(event) =>
                        updateForm("tone", event.target.value)
                      }
                    >
                      <option>Friendly, clear and exciting</option>
                      <option>Educational and informative</option>
                      <option>Fun and playful</option>
                      <option>Professional and confident</option>
                      <option>Storytelling and emotional</option>
                      <option>Calm and thoughtful</option>
                    </select>
                  </div>
                  <div className="field-block">
                    <label className="field-label" htmlFor="duration-select">
                      Video length
                    </label>
                    <select
                      id="duration-select"
                      value={form.duration}
                      onChange={(event) =>
                        updateForm("duration", event.target.value)
                      }
                    >
                      <option>30 seconds</option>
                      <option>45 seconds</option>
                      <option>60 seconds</option>
                      <option>90 seconds</option>
                    </select>
                  </div>
                  <div className="field-block">
                    <label className="field-label" htmlFor="language-select">
                      Output language
                    </label>
                    <select
                      id="language-select"
                      value={form.language}
                      onChange={(event) =>
                        updateForm("language", event.target.value)
                      }
                    >
                      <option>English</option>
                      <option>Urdu</option>
                      <option>Roman Urdu</option>
                      <option>Arabic</option>
                      <option>Turkish</option>
                      <option>English + Urdu</option>
                      <option>English + Arabic</option>
                    </select>
                  </div>
                </div>

                {error && (
                  <div className="error-message" role="alert">
                    {error}
                  </div>
                )}
                <div className="generate-row">
                  <div className="generate-note">
                    <span className="tiny-spark">✦</span> Built around your
                    topic and audience
                  </div>
                  <button
                    className="generate-button"
                    type="submit"
                    disabled={isGenerating || status.mode === "offline"}
                  >
                    {isGenerating ? (
                      <>
                        <span className="spinner" /> Creating…
                      </>
                    ) : (
                      <>
                        <Icon name="spark" size={17} /> Generate content{" "}
                        <Icon name="arrow" size={16} />
                      </>
                    )}
                  </button>
                </div>
                {status.mode === "offline" && (
                  <div className="offline-note">
                    Start the app server to enable generation. See the README
                    for setup steps.
                  </div>
                )}
              </form>
            </div>

            <div className="panel output-panel">
              <div className="output-topline">
                <div>
                  <div className="section-kicker">YOUR RESULTS</div>
                  <h2>Creative output</h2>
                </div>
                <span className="result-spark">✧</span>
              </div>
              {!result ? (
                <div className="empty-output">
                  <div className="empty-illustration">
                    <div className="empty-paper">
                      <span />
                      <span />
                      <span />
                      <b>✦</b>
                    </div>
                    <div className="empty-pencil">✎</div>
                  </div>
                  <h3>Your next big idea starts here.</h3>
                  <p>
                    Choose a tool, add your topic, and hit generate. Your
                    content will appear here, ready to refine.
                  </p>
                  <div className="empty-tip">
                    <Icon name="bulb" size={16} />
                    <span>
                      <strong>Creator tip</strong> — A specific topic usually
                      creates a more useful result.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="result-view">
                  <div className="result-meta-row">
                    <span className="result-type">
                      {resultMeta?.label || activeTool.name}
                    </span>
                    <span className="result-time">
                      {resultMeta?.createdAt
                        ? safeDate(resultMeta.createdAt)
                        : "Just now"}
                    </span>
                  </div>
                  <div className="result-content" aria-live="polite">
                    {outputLines.map((line, index) => {
                      const heading =
                        line &&
                        line === line.toUpperCase() &&
                        /[A-Z]/.test(line) &&
                        line.length < 76;
                      return heading ? (
                        <h4 key={index}>{line}</h4>
                      ) : line ? (
                        <p key={index}>{line}</p>
                      ) : (
                        <div key={index} className="result-spacer" />
                      );
                    })}
                  </div>
                  <div className="result-actions">
                    <button
                      className="secondary-action"
                      onClick={() => copyText(result)}
                    >
                      <Icon name="copy" size={15} /> Copy all
                    </button>
                    <button className="secondary-action" onClick={downloadText}>
                      <Icon name="download" size={15} /> Download .txt
                    </button>
                  </div>
                  <div className="result-mode">
                    <span
                      className={`status-dot ${resultMeta?.mode === "ai" ? "ai-dot" : ""}`}
                    />{" "}
                    Generated with{" "}
                    {resultMeta?.mode === "ai"
                      ? `AI${resultMeta?.model ? ` · ${resultMeta.model}` : ""}`
                      : "local demo templates"}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="starter-section">
            <div className="starter-heading">
              <div>
                <div className="section-kicker">NEED A SPARK?</div>
                <h2>Start with a topic</h2>
              </div>
              <span className="starter-subtitle">
                A few ideas to get you moving
              </span>
            </div>
            <div className="starter-grid">
              {STARTER_TOPICS.map((item, index) => (
                <button
                  className="starter-card"
                  key={item.title}
                  onClick={() => useStarter(item.prompt)}
                >
                  <span className={`starter-icon starter-icon-${index + 1}`}>
                    {["☾", "✳", "Aa"][index]}
                  </span>
                  <span className="starter-card-copy">
                    <span className="starter-category">{item.category}</span>
                    <strong>{item.title}</strong>
                    <small>{item.prompt}</small>
                  </span>
                  <span className="starter-arrow">
                    <Icon name="arrow" size={16} />
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="history-section" id="history-section">
            <div className="starter-heading">
              <div>
                <div className="section-kicker">PICK UP WHERE YOU LEFT OFF</div>
                <h2>Recent projects</h2>
              </div>
              <span className="history-count">
                {history.length} {history.length === 1 ? "project" : "projects"}
              </span>
            </div>
            {history.length ? (
              <div className="history-list">
                {history.slice(0, 5).map((item) => (
                  <button
                    className="history-item"
                    key={item.id}
                    onClick={() => loadHistory(item)}
                  >
                    <span className="history-icon">
                      <Icon name="file" size={17} />
                    </span>
                    <span className="history-copy">
                      <strong>{item.title}</strong>
                      <small>
                        {item.label} · {safeDate(item.createdAt)}
                      </small>
                    </span>
                    <span className="history-open">
                      Open <Icon name="arrow" size={14} />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="history-empty">
                <Icon name="clock" size={17} /> Your generated projects will
                appear here.
              </div>
            )}
          </section>

          <footer className="page-footer">
            <span>
              CreatorMind AI <b>·</b> Create with intention.
            </span>
            <span>Made for ideas worth sharing.</span>
          </footer>
            </>
          )}
        </div>
      </main>

      {notice && (
        <div className="toast" role="status">
          <Icon name="check" size={16} />
          {notice}
        </div>
      )}

      {showSettings && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowSettings(false);
          }}
        >
          <section
            className="settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            <div className="modal-heading">
              <div>
                <div className="section-kicker">PREFERENCES</div>
                <h2 id="settings-title">Settings & API</h2>
              </div>
              <button
                className="modal-close"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
              >
                <Icon name="close" size={19} />
              </button>
            </div>
            <div className="settings-status">
              <span
                className={`status-dot ${status.mode === "ai" ? "ai-dot" : ""}`}
              />
              <div>
                <strong>
                  {status.mode === "ai"
                    ? `${status.provider || "AI"} API connected`
                    : status.mode === "offline"
                      ? "Server not connected"
                      : "Local demo mode"}
                </strong>
                <p>
                  {status.mode === "ai"
                    ? `Using ${status.model || "your configured model"}`
                    : "Add your Groq API key in .env for AI-written scripts and visual prompts."}
                </p>
              </div>
            </div>
            <div className="settings-instructions">
              <h3>Connect Groq and ComfyUI</h3>
              <ol>
                <li>Keep your existing private <code>.env</code> file, or create one from <code>.env.example</code>.</li>
                <li>Ensure your private <code>GROQ_API_KEY</code> value is present. CreatorMind automatically prioritizes Groq when this key exists.</li>
                <li>Start ComfyUI at <code>http://127.0.0.1:8188</code> and install a compatible checkpoint model for image generation.</li>
                <li>For video, upload a tested ComfyUI API workflow in AI Visual Studio.</li>
                <li>Restart CreatorMind AI after changing environment settings.</li>
              </ol>
              <p className="secure-note">
                Your API key is read by the server only. Do not paste it into
                the browser or commit your <code>.env</code> file.
              </p>
            </div>
            <div className="modal-footer">
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noreferrer"
              >
                Open Groq API keys ↗
              </a>
              <button
                className="generate-button small-generate"
                onClick={() => setShowSettings(false)}
              >
                Done
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
