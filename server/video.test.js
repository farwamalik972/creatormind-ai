import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCaptions, parseStoryboard, splitForSpeech, validateVideoInput } from './video.js';

test('splitForSpeech keeps every word and respects the limit', () => {
  const text = `${'Short sentence here. '.repeat(15)}${'word '.repeat(80)}`.trim();
  const parts = splitForSpeech(text, 200);
  assert.ok(parts.every((part) => part.length > 0 && part.length <= 200));
  assert.equal(parts.join(' '), text);
  assert.deepEqual(splitForSpeech('x'.repeat(450), 200).map((part) => part.length), [200, 200, 50]);
});

test('buildCaptions covers the whole narration without gaps', () => {
  const text = 'Oily skin needs water too. Skipping moisturiser makes it worse, not better!';
  const captions = buildCaptions(text, 6);
  assert.equal(captions.map((caption) => caption.text).join(' '), text);
  assert.equal(captions[0].start, 0);
  assert.ok(Math.abs(captions.at(-1).end - 6) < 1e-9);
  captions.slice(1).forEach((caption, i) => assert.equal(caption.start, captions[i].end));
});

test('parseStoryboard accepts fenced JSON and rejects unusable output', () => {
  const scenes = [1, 2, 3].map((n) => ({ narration: `Line ${n}`, visual: `Picture ${n}` }));
  const parsed = parseStoryboard(`\`\`\`json\n${JSON.stringify({ title: 'T', scenes })}\n\`\`\``, 2);
  assert.equal(parsed.scenes.length, 2);
  assert.throws(() => parseStoryboard('not json', 3), /unexpected format/);
  assert.throws(() => parseStoryboard('{"scenes":[{"narration":"only one"}]}', 3), /incomplete/);
});

test('validateVideoInput applies defaults and rejects bad values', () => {
  const input = validateVideoInput({ topic: ' Oily skin ', voice: 'nobody' });
  assert.deepEqual([input.topic, input.duration, input.aspectRatio, input.voice, input.visuals], ['Oily skin', 45, '9:16', 'hannah', 'images']);
  assert.throws(() => validateVideoInput({ topic: '' }), /topic/);
  assert.throws(() => validateVideoInput({ topic: 'ok', duration: 500 }), /length/);
});
