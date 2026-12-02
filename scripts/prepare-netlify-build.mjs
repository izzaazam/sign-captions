import { readFile, writeFile } from 'node:fs/promises';

const path = 'index.html';
let html = await readFile(path, 'utf8');

const oldImport = /import\s*\{\s*FilesetResolver\s*,\s*HandLandmarker\s*,\s*DrawingUtils\s*\}\s*from\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@0\.10\.14\/\+esm["'];?/;
if (!oldImport.test(html)) {
  if (html.includes('async function loadMediaPipe()')) {
    console.log('MediaPipe resilience patch is already present.');
    process.exit(0);
  }
  throw new Error('Expected MediaPipe import was not found; refusing to publish an unpatched app.');
}

html = html.replace(oldImport, `
  // Loaded only after Start Camera. A CDN failure must not block app navigation.
  let FilesetResolver, HandLandmarker, DrawingUtils;
  let mediaPipeModulePromise;
  async function loadMediaPipe() {
    if (!mediaPipeModulePromise) {
      mediaPipeModulePromise = import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm')
        .then(module => {
          ({ FilesetResolver, HandLandmarker, DrawingUtils } = module);
          return module;
        })
        .catch(error => {
          mediaPipeModulePromise = null;
          throw new Error('Could not load the hand-tracking library. Check your internet connection or CDN access, then try again. ' + (error?.message || ''));
        });
    }
    return mediaPipeModulePromise;
  }
  async function createHandLandmarker(vision) {
    const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    const options = delegate => ({ baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numHands: 1 });
    try {
      return await HandLandmarker.createFromOptions(vision, options('GPU'));
    } catch (gpuError) {
      console.warn('MediaPipe GPU initialization failed; retrying with CPU.', gpuError);
      try {
        return await HandLandmarker.createFromOptions(vision, options('CPU'));
      } catch (cpuError) {
        throw new Error('Hand tracking could not initialize with GPU or CPU. Reload the page and check that the model and MediaPipe WASM assets are reachable. ' + (cpuError?.message || ''));
      }
    }
  }
`);

const resolverCall = 'const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm")';
if (!html.includes(resolverCall)) throw new Error('Expected MediaPipe WASM initialization was not found.');
html = html.replace(resolverCall, `await loadMediaPipe();const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm")`);

const modelCall = /HandLandmarker\.createFromOptions\(vision,\{baseOptions:\{modelAssetPath:"https:\/\/storage\.googleapis\.com\/mediapipe-models\/hand_landmarker\/hand_landmarker\/float16\/1\/hand_landmarker\.task",delegate:"GPU"\},runningMode:"VIDEO",numHands:1\}\)/;
if (!modelCall.test(html)) throw new Error('Expected hand landmark model setup was not found.');
html = html.replace(modelCall, 'createHandLandmarker(vision)');

const navScript = `<script>
  // Navigation is intentionally a classic, dependency-free script. It remains usable
  // even when the optional MediaPipe module or any other module import is unavailable.
  (() => {
    const tabs = Array.from(document.querySelectorAll('.tab[role="tab"]'));
    const pages = Array.from(document.querySelectorAll('main .page'));
    function activate(tab, moveFocus = false) {
      const pageId = tab.getAttribute('aria-controls') || tab.dataset.page;
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      pages.forEach(page => {
        const selected = page.id === pageId;
        page.classList.toggle('active', selected);
        page.hidden = !selected;
      });
      if (moveFocus) tab.focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', event => {
        let next = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(tabs[next], true);
      });
    });
    const initial = tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0];
    if (initial) activate(initial);
  })();
</script>
`;
if (!html.includes('id="tab-live"') || !html.includes('id="missionPage"')) {
  throw new Error('Expected four-tab navigation markup was not found.');
}
html = html.replace('<script type="module">', `${navScript}<script type="module">`);

// Keep the app's original camera and recognition implementation. Only make errors
// visible when the module setup fails unexpectedly.
html = html.replace('</body>', `<script>
  window.addEventListener('unhandledrejection', event => {
    const message = event.reason?.message || 'An unexpected application error occurred.';
    const status = document.getElementById('status');
    if (status) status.textContent = message;
    const stage = document.getElementById('stageMessage');
    if (stage && !document.getElementById('cam')?.srcObject) {
      stage.textContent = message;
      stage.classList.remove('hidden');
    }
    const button = document.getElementById('cameraBtn');
    if (button) { button.disabled = false; button.textContent = 'Start camera'; }
    console.error('Sign to Action application error:', event.reason);
  });
</script></body>`);

await writeFile(path, html);
console.log('Prepared root index.html with dependency-independent tabs and lazy, resilient MediaPipe initialization.');
