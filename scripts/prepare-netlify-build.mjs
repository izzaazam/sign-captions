import { readFile, writeFile } from 'node:fs/promises';

const path = 'index.html';
let html = await readFile(path, 'utf8');

const staticImport = /import\s*\{\s*FilesetResolver\s*,\s*HandLandmarker\s*,\s*DrawingUtils\s*\}\s*from\s*["']https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@0\.10\.14\/\+esm["'];?/;
if (staticImport.test(html)) {
  html = html.replace(staticImport, `
  // Optional camera dependency: navigation and other tools must not wait for this CDN.
  let FilesetResolver, HandLandmarker, DrawingUtils;
  let mediaPipeModulePromise;
  async function loadMediaPipe() {
    if (!mediaPipeModulePromise) {
      mediaPipeModulePromise = import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm')
        .then(module => { ({ FilesetResolver, HandLandmarker, DrawingUtils } = module); return module; })
        .catch(error => { mediaPipeModulePromise = null; throw new Error('MediaPipe library failed to load from jsDelivr. Check your connection/CDN access and retry. ' + (error?.message || '')); });
    }
    return mediaPipeModulePromise;
  }
  async function withTimeout(promise, label, timeout = 30000) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' timed out. Check network access and retry.')), timeout); })]);
    } finally { clearTimeout(timer); }
  }
  async function createHandLandmarker(vision) {
    const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    const options = delegate => ({ baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numHands: 1 });
    try { return await withTimeout(HandLandmarker.createFromOptions(vision, options('GPU')), 'GPU hand-landmark model loading'); }
    catch (gpuError) {
      console.warn('GPU model initialization failed; retrying with CPU.', gpuError);
      try { return await withTimeout(HandLandmarker.createFromOptions(vision, options('CPU')), 'CPU hand-landmark model loading'); }
      catch (cpuError) { throw new Error('Hand landmark model failed on GPU and CPU. Check model/WASM CDN access and retry. ' + (cpuError?.message || '')); }
    }
  }
`);
} else if (!html.includes('async function loadMediaPipe()')) {
  throw new Error('Expected MediaPipe import was not found. Refusing to publish an unverified camera build.');
}

const startPattern = /async function startCamera\(\)\s*\{[\s\S]*?\}\s*function cameraError/;
const startCamera = `async function startCamera(){
    const button=$('cameraBtn'), stage=$('stageMessage');
    const status=message=>{if(stage){stage.textContent=message;stage.classList.remove('hidden')}if($('status'))$('status').textContent=message};
    button.disabled=true;button.textContent='Loading library…';status('Loading library…');
    try {
      if(!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this browser or page. Use a current browser over HTTPS.');
      await withTimeout(loadMediaPipe(), 'MediaPipe library loading');
      const vision=await withTimeout(FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'), 'MediaPipe WASM loading');
      if(!landmarker){button.textContent='Loading model…';status('Loading model…');landmarker=await createHandLandmarker(vision);}
      button.textContent='Requesting camera…';status('Requesting camera permission…');
      stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
      const video=$('cam'); video.srcObject=stream; video.muted=true; video.playsInline=true;
      await withTimeout(new Promise((resolve,reject)=>{if(video.readyState>=2){resolve();return}const timer=setTimeout(()=>reject(new Error('Camera video did not become ready. Check that the camera is not in use by another application.')),12000);video.onloadedmetadata=()=>{clearTimeout(timer);resolve()};video.onerror=()=>{clearTimeout(timer);reject(new Error('The camera stream could not be displayed.'))}}), 'Camera video startup', 13000);
      await video.play();
      const canvas=$('overlay');canvas.width=video.videoWidth||640;canvas.height=video.videoHeight||480;drawer=new DrawingUtils(canvas.getContext('2d'));
      video.classList.remove('hidden');canvas.classList.remove('hidden');stage.classList.add('hidden');paused=false;
      $('pauseBtn').disabled=false;$('pauseBtn').textContent='Pause translation';button.disabled=false;button.textContent='Stop camera';
      $('liveBadge').textContent='Camera active · local processing';loop();
    } catch(error) {
      if(stream){stream.getTracks().forEach(track=>track.stop());stream=null}
      const name=error?.name||'';let message=error?.message||'Camera setup failed. Please try again.';
      if(name==='NotAllowedError'||name==='PermissionDeniedError')message='Camera permission was denied. Allow camera access in your browser settings, then select Start Camera again.';
      else if(name==='NotFoundError'||name==='DevicesNotFoundError')message='No camera was found. Connect or enable a camera, then try again.';
      else if(name==='NotReadableError'||name==='TrackStartError')message='The camera is unavailable or already in use by another app. Close other camera apps and retry.';
      else if(name==='OverconstrainedError')message='This camera cannot provide the requested video settings. Try another camera.';
      cameraError(message);
    }
  }
  function cameraError`;
if (startPattern.test(html)) html = html.replace(startPattern, startCamera);
else if (!html.includes("status('Loading library…')")) throw new Error('Could not replace the existing Start Camera handler safely.');

const errorPattern = /function cameraError\(msg\)\s*\{[\s\S]*?\}\s*function loop/;
const cameraErrorAndLoop = `function cameraError(msg){
    const button=$('cameraBtn');button.disabled=false;button.textContent='Start camera';
    $('stageMessage').classList.remove('hidden');$('stageMessage').textContent=msg;
    $('liveBadge').textContent='Camera unavailable';$('pauseBtn').disabled=true;
    if($('status'))$('status').textContent=msg;
  }
  function loop`;
if (errorPattern.test(html)) html = html.replace(errorPattern, cameraErrorAndLoop);
else if (!html.includes("$('liveBadge').textContent='Camera unavailable'")) throw new Error('Could not replace cameraError() safely.');

const stopPattern = /function stopCamera\(\)\s*\{[\s\S]*?\}\s*\$\('cameraBtn'\)/;
const stopCamera = `function stopCamera(){
    cancelAnimationFrame(raf);raf=0;
    if(stream){for(const track of stream.getTracks())track.stop();stream=null}
    const video=$('cam');video.pause();video.srcObject=null;video.onloadedmetadata=null;
    video.classList.add('hidden');$('overlay').classList.add('hidden');
    $('stageMessage').classList.remove('hidden');$('stageMessage').textContent='Camera is off. Start it when you are ready.';
    $('liveBadge').textContent='Camera off';$('cameraBtn').disabled=false;$('cameraBtn').textContent='Start camera';
    $('pauseBtn').disabled=true;$('pauseBtn').textContent='Pause translation';latestVec=null;paused=false;
  }
  $('cameraBtn')`;
if (stopPattern.test(html)) html = html.replace(stopPattern, stopCamera);
else if (!html.includes('for(const track of stream.getTracks())')) throw new Error('Could not replace stopCamera() safely.');

// Four tabs are wired by a classic script, independent of the app module and CDNs.
if (!html.includes('SIGN_TO_ACTION_NAV_V3')) {
  const nav = `<!-- SIGN_TO_ACTION_NAV_V3 --><script>
  (()=>{
    const ids={livePage:'tab-live',learnPage:'tab-learn',textPage:'tab-text',missionPage:'tab-mission'};
    const pages=Object.keys(ids).map(id=>document.getElementById(id));
    const tabs=Object.values(ids).map(id=>document.getElementById(id));
    function select(tab,focus=false){const pageId=tab.getAttribute('aria-controls');tabs.forEach(t=>{const on=t===tab;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1});pages.forEach(page=>{const on=page.id===pageId;page.hidden=!on;page.classList.toggle('active',on)});if(focus)tab.focus()}
    tabs.forEach((tab,i)=>{if(!tab)throw Error('Missing navigation button: '+Object.values(ids)[i]);tab.addEventListener('click',()=>select(tab));tab.addEventListener('keydown',e=>{let n=i;if(e.key==='ArrowRight'||e.key==='ArrowDown')n=(i+1)%tabs.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')n=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=tabs.length-1;else return;e.preventDefault();select(tabs[n],true)})});
    const initial=tabs.find(t=>t.getAttribute('aria-selected')==='true')||tabs[0];if(initial)select(initial);
  })();
  </script>`;
  if (!html.includes('id="tab-mission"')) throw new Error('Expected tab-mission button is missing.');
  html=html.replace('</nav>', `</nav>\n${nav}`);
}

// media-features.js provides speech controls without coupling them to the camera module.
if (!html.includes('src="./media-features.js"')) html=html.replace('</body>', '<script src="./media-features.js" defer></script>\n</body>');

for (const id of ['livePage','learnPage','textPage','missionPage']) if (!html.includes(`id="${id}"`)) throw new Error(`Missing expected tab page ${id}.`);
if (/^\s*import\s*\{\s*FilesetResolver/m.test(html)) throw new Error('Static MediaPipe import remains in published HTML.');
await writeFile(path,html);
console.log('Verified build output: independent four-tab navigation, lazy MediaPipe, retryable camera lifecycle, and speech helper loaded.');
