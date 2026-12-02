// Netlify build check. The site is static and index.html is published exactly as committed;
// this script only verifies the source so a broken camera/speech wiring is never deployed.
import { readFile } from 'node:fs/promises';

const html = await readFile('index.html', 'utf8');
const speech = await readFile('media-features.js', 'utf8');
const fail = msg => { console.error(`Build check failed: ${msg}`); process.exit(1); };

if (/^\s*import\s*\{[^}]*\}\s*from\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe/m.test(html))
  fail('MediaPipe must be loaded with a dynamic import when the camera starts, not a static import.');
if (!html.includes('function loadMediaPipe()')) fail('loadMediaPipe() lazy loader is missing.');
if (!html.includes('src="./media-features.js"')) fail('media-features.js is not included.');
for (const id of ['tab-live', 'tab-learn', 'tab-text', 'tab-mission', 'livePage', 'learnPage', 'textPage', 'missionPage', 'cameraBtn', 'speakBtn', 'listenBtn', 'stopListenBtn'])
  if (!html.includes(`id="${id}"`)) fail(`element #${id} is missing.`);
if (!speech.includes('window.SignToActionSpeech')) fail('speech helper does not expose SignToActionSpeech.');
console.log('Build check passed: static site with lazy MediaPipe loading, independent tabs, and speech helper.');
