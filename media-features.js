(() => {
  const byId = id => document.getElementById(id);
  const show = (id, message) => { const el = byId(id); if (el) el.textContent = message; };
  const speech = window.speechSynthesis;
  let voicesReady;
  let recognition = null;
  let listening = false;

  function loadVoices() {
    if (!speech) return Promise.resolve([]);
    let voices = speech.getVoices();
    if (voices.length) return Promise.resolve(voices);
    if (!voicesReady) {
      voicesReady = new Promise(resolve => {
        const done = () => { speech.removeEventListener?.('voiceschanged', done); resolve(speech.getVoices()); };
        speech.addEventListener?.('voiceschanged', done, { once: true });
        // Some browsers do not dispatch voiceschanged; avoid a permanently pending UI.
        setTimeout(() => resolve(speech.getVoices()), 1200);
      });
    }
    return voicesReady;
  }

  async function speak(text, lang, statusId = 'ttsStatus') {
    const value = String(text || '').trim();
    if (!value) { show(statusId, 'Enter a message before selecting Speak.'); return; }
    if (!speech || !window.SpeechSynthesisUtterance) { show(statusId, 'Text-to-speech is not supported by this browser. You can still read or show the written message.'); return; }
    const voices = await loadVoices();
    // Refresh: voices may have appeared since the initial page load.
    const refreshed = speech.getVoices();
    const available = refreshed.length ? refreshed : voices;
    const prefix = lang.toLowerCase().startsWith('ur') ? 'ur' : 'en';
    const matching = available.filter(voice => voice.lang?.toLowerCase().startsWith(prefix));
    if (prefix === 'ur' && !matching.length) {
      show(statusId, 'No Urdu speech voice is available in this browser. The written Urdu message remains available.');
      return;
    }
    speech.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = lang;
    if (matching.length) utterance.voice = matching[0];
    utterance.onstart = () => show(statusId, `Speaking with ${utterance.voice?.name || (prefix === 'ur' ? 'Urdu' : 'browser English')} voice.`);
    utterance.onend = () => show(statusId, 'Speech finished.');
    utterance.onerror = event => show(statusId, `Speech could not be played (${event.error || 'browser speech error'}). Try another available voice or browser.`);
    try { speech.speak(utterance); }
    catch (error) { show(statusId, `Speech could not start: ${error.message || 'browser error'}`); }
  }

  function bindSpeech() {
    const speakButton = byId('speakBtn');
    if (speakButton) speakButton.onclick = () => speak(byId('messageText')?.value, byId('ttsLang')?.value || 'en-US');
    byId('pauseSpeech')?.addEventListener('click', () => speech?.pause());
    byId('resumeSpeech')?.addEventListener('click', () => speech?.resume());
    byId('stopSpeech')?.addEventListener('click', () => { speech?.cancel(); show('ttsStatus', 'Speech stopped.'); });
    byId('clearText')?.addEventListener('click', () => { if (byId('messageText')) byId('messageText').value = ''; show('ttsStatus', 'Message cleared.'); });
    document.addEventListener('click', event => {
      const button = event.target.closest('#quickCards button');
      if (!button) return;
      const card = button.closest('.quick-card');
      if (!card) return;
      const text = card.querySelector('p:not(.urdu)')?.textContent || card.querySelector('p')?.textContent;
      const isUrdu = /اردو|Urdu/i.test(button.textContent);
      speak(text, isUrdu ? 'ur-PK' : 'en-US');
    });
  }

  function speechError(error) {
    switch (error) {
      case 'not-allowed': case 'service-not-allowed': return 'Microphone permission was denied or blocked. Allow microphone access in browser settings and try again.';
      case 'audio-capture': return 'No working microphone was found. Connect or enable a microphone, then retry.';
      case 'network': return 'The browser speech-recognition service reported a network error. No transcript was produced; check your connection or type instead.';
      case 'no-speech': return 'No speech was detected. Check the microphone and try again, or type the message.';
      case 'aborted': return 'Listening was stopped.';
      default: return `Speech recognition failed (${error || 'unknown error'}). You can type the message instead.`;
    }
  }

  function setListening(value) {
    listening = value;
    const start = byId('listenBtn'), stop = byId('stopListenBtn');
    if (start) { start.disabled = value || !recognition; start.textContent = value ? 'Listening…' : 'Start listening'; }
    if (stop) stop.disabled = !value;
  }

  function bindRecognition() {
    const Constructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const start = byId('listenBtn');
    if (!Constructor) {
      if (start) { start.disabled = true; start.title = 'Speech recognition is not supported in this browser.'; }
      show('sttStatus', 'Speech recognition is not supported by this browser. Type into the text box instead.');
      return;
    }
    try {
      recognition = new Constructor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = event => {
        const result = byId('speechResult');
        if (!result) return;
        let text = '';
        for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript;
        result.value = text;
      };
      recognition.onerror = event => { show('sttStatus', speechError(event.error)); if (event.error !== 'no-speech') setListening(false); };
      recognition.onend = () => { setListening(false); if (listening) show('sttStatus', 'Listening ended. Start again or type your message.'); };
      if (start) start.onclick = () => {
        if (listening) return;
        recognition.lang = byId('sttLang')?.value || 'en-US';
        show('sttStatus', 'Requesting microphone access. Browser speech recognition may use the browser provider; check its privacy settings. Audio is not saved by this app.');
        try { recognition.start(); setListening(true); }
        catch (error) { setListening(false); show('sttStatus', `Could not start listening: ${error.message || 'check microphone permission and browser support'}`); }
      };
      byId('stopListenBtn')?.addEventListener('click', () => { if (listening) recognition.stop(); setListening(false); show('sttStatus', 'Listening stopped.'); });
      setListening(false);
    } catch (error) {
      if (start) start.disabled = true;
      show('sttStatus', `Speech recognition could not be initialized: ${error.message || 'browser error'}. Type instead.`);
    }
  }

  function bindCameraFeedback() {
    const button = byId('cameraBtn');
    if (!button) return;
    button.addEventListener('click', () => {
      if (button.textContent.toLowerCase().includes('stop')) return;
      // Immediate visible feedback confirms the user's click before async module/model work.
      button.disabled = true;
      button.textContent = 'Loading camera…';
      const stage = byId('stageMessage');
      if (stage) { stage.classList.remove('hidden'); stage.textContent = 'Requesting camera and loading hand tracking. This can take a moment.'; }
      setTimeout(() => {
        if (button.textContent === 'Loading camera…') {
          button.disabled = false;
          button.textContent = 'Start camera';
          show('stageMessage', 'Camera setup did not finish. Check camera permission, MediaPipe CDN/model access, and browser console, then try again.');
          byId('stageMessage')?.classList.remove('hidden');
        }
      }, 45000);
    }, { capture: true });
  }

  function reportUnhandled(event) {
    const message = event.reason?.message || String(event.reason || 'Unexpected application error.');
    show('status', message);
    if (!byId('cam')?.srcObject) { show('stageMessage', message); byId('stageMessage')?.classList.remove('hidden'); }
    const button = byId('cameraBtn');
    if (button && button.textContent === 'Loading camera…') { button.disabled = false; button.textContent = 'Start camera'; }
    console.error('Sign to Action async operation failed:', event.reason);
  }

  document.addEventListener('DOMContentLoaded', () => { bindSpeech(); bindRecognition(); bindCameraFeedback(); });
  window.addEventListener('unhandledrejection', reportUnhandled);
  // Module scripts are deferred; DOMContentLoaded may already have fired.
  if (document.readyState !== 'loading') { bindSpeech(); bindRecognition(); bindCameraFeedback(); }
})();
