const TOOL_LABELS = {
  ideas: 'Video Ideas',
  shorts: 'Shorts Script',
  seo: 'SEO Package',
  thumbnail: 'Thumbnail Concepts',
  scenes: 'Scene-by-Scene Prompts',
  full: 'Complete Creator Pack',
};

function clean(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || fallback;
}

function titleCase(value) {
  return value.replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1));
}

function parseDurationSeconds(value) {
  const match = String(value || '').match(/(\d+)\s*(seconds?|secs?|minutes?|mins?)/i);
  if (!match) return 45;
  const amount = Number(match[1]);
  return /min/i.test(match[2]) ? amount * 60 : amount;
}

function makeIdeas(topic, audience, tone) {
  const ideas = [
    [`The ${topic} Mistake Almost Everyone Makes`, 'Open with a familiar mistake, explain why it happens, then give a simple correction.', 'A clear problem-and-solution promise makes the value immediately understandable.'],
    [`${topic}: 5 Things Beginners Should Know`, 'Build the video around five short, practical lessons with a quick recap.', 'A numbered structure is easy to follow and gives viewers a reason to stay.'],
    [`I Tried a Different Way to Understand ${topic}`, 'Use a small experiment, demonstration or step-by-step example to make the topic tangible.', 'A curiosity-led approach can turn an abstract topic into a story.'],
    [`The Truth About ${topic}`, 'Address three common assumptions and separate what is useful from what is misleading.', 'A myth-check format creates a natural question that the video can answer.'],
    [`${topic} Explained in Simple Words`, 'Explain the core idea with one everyday analogy, one example and a concise summary.', 'A simple explanation gives new viewers an approachable starting point.'],
    [`Can You Solve This ${topic} Challenge?`, 'Present a safe, age-appropriate question or puzzle, pause for the viewer, then reveal the reasoning.', 'A participation moment encourages viewers to think along with the video.'],
    [`A Beginner-Friendly ${topic} Checklist`, 'Walk through a short checklist and explain how each step helps.', 'A practical checklist gives viewers a useful takeaway they can remember.'],
    [`3 Surprising Details About ${topic}`, 'Share three lesser-known but verifiable details, explaining the context behind each one.', 'Specific details create curiosity without relying on exaggerated claims.'],
  ];

  return `VIDEO IDEAS FOR: ${topic}\nTarget audience: ${audience}\nTone: ${tone}\n\n${ideas.map((idea, index) => `${index + 1}. ${idea[0]}\n   Hook / angle: ${idea[1]}\n   Why it may work: ${idea[2]}`).join('\n\n')}\n\nCREATOR TIP\nChoose the idea that solves one clear viewer problem. Before recording, verify factual claims and make the first 5 seconds show the exact value promised by the title.`;
}

function makeShorts(topic, audience, tone, duration, language) {
  const seconds = parseDurationSeconds(duration);
  const hookEnd = Math.max(3, Math.round(seconds * 0.08));
  const explainEnd = Math.max(hookEnd + 5, Math.round(seconds * 0.65));
  const payoffEnd = Math.max(explainEnd + 3, Math.round(seconds * 0.87));
  const opening = `0–${hookEnd} sec`;
  const explain = `${hookEnd}–${explainEnd} sec`;
  const payoff = `${explainEnd}–${payoffEnd} sec`;
  const close = `${payoffEnd}–${seconds} sec`;
  return `YOUTUBE SHORTS SCRIPT\nTopic: ${topic}\nAudience: ${audience}\nTone: ${tone}\nLanguage: ${language}\nTarget length: about ${seconds} seconds\n\n[${opening} — HOOK]\nVOICEOVER: “Have you ever wondered about ${topic.toLowerCase()}? Here is one simple thing to understand first.”\nVISUAL: Start with a close-up or a clear visual question on screen. Show the topic immediately; avoid a long intro.\nON-SCREEN TEXT: “${titleCase(topic)} — explained simply”\n\n[${explain} — MAIN EXPLANATION]\nVOICEOVER: “Let’s break it down. First, introduce the main idea in one short sentence. Next, explain it with a familiar example that ${audience.toLowerCase()} can understand. Keep each sentence focused on one point.”\nVISUAL: Use two or three clean shots, labels or simple animated examples. Change the visual when the explanation moves to a new point.\nON-SCREEN TEXT: Show only the key words; keep captions large and readable.\n\n[${payoff} — PAYOFF]\nVOICEOVER: “So the key takeaway is this: ${topic} becomes easier to understand when you remember the main idea and the example.”\nVISUAL: Show the example one more time, then reveal a concise takeaway card.\nON-SCREEN TEXT: “Remember the main idea”\n\n[${close} — CLOSE / CTA]\nVOICEOVER: “What part would you like explained next? Share your question in the comments.”\nVISUAL: Friendly closing shot with a simple end card.\nON-SCREEN TEXT: “What should we explain next?”\n\nPRODUCTION NOTES\n• Keep narration clear and energetic without rushing.\n• Use accurate captions and check every name, number and factual claim.\n• Use licensed or original visuals and music only.\n• Keep important text away from the bottom and right-side Shorts interface areas.`;
}

function makeSEO(topic, audience, language) {
  const cleanTopic = titleCase(topic);
  return `YOUTUBE SEO PACKAGE\nTopic: ${topic}\nAudience: ${audience}\nLanguage: ${language}\n\nTITLE OPTIONS\n1. ${cleanTopic} Explained Simply | A Beginner-Friendly Guide\n2. What You Should Know About ${cleanTopic}\n3. ${cleanTopic}: 5 Key Things to Understand\n4. A Simple Guide to ${cleanTopic}\n5. The Basics of ${cleanTopic} in One Video\n\nRECOMMENDED TITLE\n${cleanTopic} Explained Simply | A Beginner-Friendly Guide\n\nDESCRIPTION\nIn this video, we explore ${topic} in a clear, approachable way. Whether you are just getting started or looking for a quick refresher, this guide walks through the key idea with simple explanations and examples.\n\nIn this video:\n• The basic idea behind ${topic}\n• A simple example to make it easier to understand\n• The main takeaway to remember\n\nSubscribe for more helpful videos, and leave a comment with the next topic you would like to see.\n\nHASHTAGS\n#${topic.replace(/[^\p{L}\p{N}]/gu, '')} #YouTube${language.toLowerCase().includes('english') ? '' : ' #Learn'} #Education #Explained #BeginnerGuide #Shorts\n\nKEYWORD IDEAS\n${topic}, ${topic} explained, ${topic} for beginners, learn ${topic}, simple ${topic} guide, ${topic} facts\n\nSEO NOTE\nUse only keywords that accurately describe the finished video. Do not add unrelated trending tags or promise information the video does not contain.`;
}

function makeThumbnails(topic, audience, tone) {
  return `THUMBNAIL CONCEPTS\nTopic: ${topic}\nAudience: ${audience}\nTone: ${tone}\n\nCONCEPT 1 — THE BIG QUESTION\nVisual: One clear focal subject on one side, with a simple question mark or relevant object on the other.\nText: “WHAT IS ${titleCase(topic).toUpperCase()}?”\nLayout: Large subject, 3–5 words maximum, strong foreground/background separation.\nEmotion: Curious and inviting.\n\nCONCEPT 2 — SIMPLE EXPLANATION\nVisual: A clean before-and-after or two-part comparison that accurately reflects the video's explanation.\nText: “${titleCase(topic).toUpperCase()} MADE SIMPLE”\nLayout: One focal image plus a short label; leave comfortable empty space around the text.\nEmotion: Clear and reassuring.\n\nCONCEPT 3 — THE KEY TAKEAWAY\nVisual: One memorable object or symbolic illustration related to ${topic}, with a small highlight around the main detail.\nText: “REMEMBER THIS!”\nLayout: Keep the subject large and the background uncluttered.\nEmotion: Helpful surprise.\n\nIMAGE GENERATION PROMPT\nCreate a polished, high-contrast YouTube thumbnail about “${topic}”. Use one dominant subject, a clean uncluttered background, balanced composition, readable empty space for a short title, crisp lighting and a friendly ${tone.toLowerCase()} mood. Make the visual understandable at small mobile size. Do not include logos, watermarks, misleading imagery or tiny unreadable text.\n\nDESIGN CHECK\nUse one focal point, strong contrast, and very few words. Make sure the thumbnail accurately represents the video.`;
}

function makeScenes(topic, audience, tone, duration) {
  const seconds = parseDurationSeconds(duration);
  const count = seconds <= 30 ? 4 : 5;
  const slot = Math.max(4, Math.floor(seconds / count));
  const scenes = [
    ['Opening hook', 'Begin with a striking but accurate visual question related to the topic. Bring the subject into frame immediately.', 'A short hook line that clearly states the question or promise.'],
    ['Introduce the idea', `Show a clean visual representing ${topic}. Establish the basic context using simple labels or a familiar example.`, 'Introduce the topic in one direct sentence.'],
    ['Explain the key point', 'Use a simple step-by-step visual, diagram or demonstration. Keep the frame uncluttered and emphasize one idea at a time.', 'Explain the central point with plain language.'],
    ['Show an example', 'Present a specific, relevant example that helps the audience connect the idea to everyday life.', 'Walk through the example and explain what it demonstrates.'],
    ['Recap and close', 'Return to the main subject, display one concise takeaway and finish on a friendly end frame.', 'Summarize the main takeaway and invite viewers to suggest a related topic.'],
  ].slice(0, count);

  return `SCENE-BY-SCENE VIDEO PROMPTS\nTopic: ${topic}\nAudience: ${audience}\nTone: ${tone}\nTarget duration: about ${seconds} seconds\n\n${scenes.map((scene, index) => {
    const start = index * slot;
    const end = index === count - 1 ? seconds : Math.min(seconds, (index + 1) * slot);
    return `SCENE ${index + 1} — ${scene[0].toUpperCase()} (${start}s–${end}s)\nVISUAL PROMPT: ${scene[1]} Create a polished, cohesive video shot with consistent visual style, clear subject focus, smooth natural movement and a composition suitable for ${audience.toLowerCase()}.\nVOICEOVER: ${scene[2]}\nON-SCREEN TEXT: Use one short caption that reinforces the spoken point.\nCAMERA / EDIT: Use a steady shot or gentle purposeful movement. Cut cleanly to the next scene; avoid distracting transitions.`;
  }).join('\n\n')}\n\nGLOBAL CONTINUITY RULES\n• Keep characters, clothing, props, colour palette and visual style consistent across scenes.\n• Use readable captions and leave safe margins for platform interface elements.\n• Do not invent facts, statistics, quotations or source references.\n• Use original or properly licensed assets.`;
}

function makeFullPack(topic, audience, tone, duration, language) {
  return [
    'CREATORMIND AI — COMPLETE CREATOR PACK',
    `Topic: ${topic}`,
    `Audience: ${audience}`,
    `Tone: ${tone}`,
    `Language: ${language}`,
    '',
    '==============================',
    '1. VIDEO IDEAS',
    '==============================',
    makeIdeas(topic, audience, tone),
    '',
    '==============================',
    '2. SHORTS SCRIPT',
    '==============================',
    makeShorts(topic, audience, tone, duration, language),
    '',
    '==============================',
    '3. SEO PACKAGE',
    '==============================',
    makeSEO(topic, audience, language),
    '',
    '==============================',
    '4. THUMBNAIL CONCEPTS',
    '==============================',
    makeThumbnails(topic, audience, tone),
    '',
    '==============================',
    '5. SCENE-BY-SCENE PROMPTS',
    '==============================',
    makeScenes(topic, audience, tone, duration),
  ].join('\n');
}

export function generateLocal({ tool, topic, audience, tone, duration, language }) {
  const subject = clean(topic, 'creative learning');
  const viewers = clean(audience, 'general viewers');
  const style = clean(tone, 'friendly and engaging');
  const length = clean(duration, '45 seconds');
  const lang = clean(language, 'English');

  switch (tool) {
    case 'ideas': return makeIdeas(subject, viewers, style);
    case 'shorts': return makeShorts(subject, viewers, style, length, lang);
    case 'seo': return makeSEO(subject, viewers, lang);
    case 'thumbnail': return makeThumbnails(subject, viewers, style);
    case 'scenes': return makeScenes(subject, viewers, style, length);
    case 'full': return makeFullPack(subject, viewers, style, length, lang);
    default: throw new Error(`Unsupported tool. Choose one of: ${Object.keys(TOOL_LABELS).join(', ')}.`);
  }
}

export const toolLabels = TOOL_LABELS;
