import { readFile, writeFile } from 'node:fs/promises';

const path = 'index.html';
let html = await readFile(path, 'utf8');

// Keep navigation usable even if an optional module or CDN cannot load.
const navScript = `<script>
(() => {
  const tabs = [...document.querySelectorAll('.tab[role="tab"]')];
  const pages = [...document.querySelectorAll('main .page')];
  function activate(tab, focus = false) {
    const pageId = tab.getAttribute('aria-controls') || tab.dataset.page;
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    pages.forEach(page => {
      const selected = page.id === pageId;
      page.hidden = !selected;
      page.classList.toggle('active', selected);
    });
    if (focus) tab.focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', event => {
      let target = index;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = tabs.length - 1;
      else return;
      event.preventDefault();
      activate(tabs[target], true);
    });
  });
  const initial = tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0];
  if (initial) activate(initial);
})();
</script>`;
if (!html.includes('id="tab-live"') || !html.includes('id="missionPage"')) {
  throw new Error('Expected four-tab navigation markup was not found.');
}
if (!html.includes('SIGN_TO_ACTION_NAV_V2')) {
  html = html.replace('<nav class="tabs"', `${navScript}\n<nav class="tabs"`);
  // Place the standalone navigation script before the navigation elements so it
  // runs after parsing without depending on the app's module evaluation.
  html = html.replace(`${navScript}\n<nav class="tabs"`, `<nav class="tabs"`);
  html = html.replace('</nav>', `</nav>\n<!-- SIGN_TO_ACTION_NAV_V2 -->\n${navScript}`);
}

// Defer MediaPipe until Start Camera. A failed import must not abort app setup.
const staticImport = /import\s*\{\s*FilesetResolver\s*,\s*HandLandmarker\s*,\s*DrawingUtils\s*\}\s*from\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@0\.10\.14\/\+esm["'];?/;
if (staticImport.test(html)) {
  html = html.replace(staticImport, `let FilesetResolver, HandLandmarker, DrawingUtils;
  let mediaPipeModulePromise;
  async function loadMediaPipe() {
    if (!mediaPipeModulePromise) {
      mediaPipeModulePromise = import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm')
        .then(module => { ({ FilesetResolver, HandLandmarker, DrawingUtils } = module); return module; })
        .catch(error => { mediaPipeModulePromise = null; throw new Error('Could not load MediaPipe from jsDelivr. Check network/CDN access and retry. ' + (error?.message || '')); });
    }
    return mediaPipeModulePromise;
  }
  async function createHandLandmarker(vision) {
    const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    const options = delegate => ({ baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numHands: 1 });
    try { return await HandLandmarker.createFromOptions(vision, options('GPU')); }
    catch (gpuError) {
      console.warn('MediaPipe GPU initialization failed; retrying with CPU.', gpuError);
      try { return await HandLandmarker.createFromOptions(vision, options('CPU')); }
      catch (cpuError) { throw new Error('MediaPipe model initialization failed on GPU and CPU. Check model/WASM network access and retry. ' + (cpuError?.message || '')); }
    }
  }`);
} else if (!html.includes('async function loadMediaPipe()')) {
  throw new Error('Expected MediaPipe import is missing; refusing to publish without validating the camera module.');
}

const visionCall = /const vision\s*=\s*await FilesetResolver\.forVisionTasks\(["']https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@0\.10\.14\/wasm["']\)/;
if (visionCall.test(html)) html = html.replace(visionCall, 'await loadMediaPipe(); const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm")');
else if (!html.includes('await loadMediaPipe()')) throw new Error('Could not locate MediaPipe initialization in startCamera().');

const modelCall = /HandLandmarker\.createFromOptions\(vision,\s*\{\s*baseOptions:\s*\{\s*modelAssetPath:\s*["']https:\/\/storage\.googleapis\.com\/mediapipe-models\/hand_landmarker\/hand_landmarker\/float16\/1\/hand_landmarker\.task["']\s*,\s*delegate:\s*["']GPU["']\s*\}\s*,\s*runningMode:\s*["']VIDEO["']\s*,\s*numHands:\s*1\s*\}\)/;
if (modelCall.test(html)) html = html.replace(modelCall, 'createHandLandmarker(vision)');
else if (!html.includes('createHandLandmarker(vision)')) throw new Error('Could not locate hand-landmarker model initialization.');

// The standalone module repairs browser speech controls and gives the camera button
// immediate feedback, even if the primary app module has an unrelated runtime error.
if (!html.includes('media-features.js')) html = html.replace('</body>', '<script type="module" src="./media-features.js"></script>\n</body>');

await writeFile(path, html);
console.log('Prepared root static site: independent tabs, lazy MediaPipe, and resilient media controls.');
