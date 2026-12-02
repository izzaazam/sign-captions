// Sign to Action — speech features (text-to-speech and speech-to-text).
// Classic script, independent of the camera/MediaPipe module, so it keeps working
// even if the MediaPipe CDN is unreachable. Exposes window.SignToActionSpeech.speak
// for the quick cards and reply suggestions rendered by the main module.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const setStatus = (el, message) => {
    const node = typeof el === 'string' ? byId(el) : el;
    if (node) node.textContent = message;
  };
  const toast = message => {
    const t = byId('toast');
    if (!t) return;
    t.textContent = message;
    t.classList.remove('hidden');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.add('hidden'), 3200);
  };

  /* ---------------------------------------------------------------- TTS */
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const ttsSupported = !!(synth && window.SpeechSynthesisUtterance);
  let currentUtterance = null; // keep a reference: Chrome can garbage-collect it and drop onend
  let ttsStatusTarget = null;

  // Resolve the browser's voice list, waiting for `voiceschanged` when it is still empty
  // (Chrome loads voices asynchronously, so the first getVoices() call often returns []).
  function loadVoices(timeout = 2500) {
    if (!synth) return Promise.resolve([]);
    const now = synth.getVoices();
    if (now.length) return Promise.resolve(now);
    return new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        synth.removeEventListener('voiceschanged', finish);
        resolve(synth.getVoices());
      };
      const timer = setTimeout(finish, timeout);
      synth.addEventListener('voiceschanged', finish);
    });
  }
  if (synth) {
    loadVoices(); // warm the list early; it is refreshed again before each Speak
  }

  function pickVoice(voices, lang) {
    const want = String(lang || 'en-US').toLowerCase().replace('_', '-');
    const base = want.split('-')[0];
    const norm = v => String(v.lang || '').toLowerCase().replace('_', '-');
    const matches = voices.filter(v => norm(v) === base || norm(v).startsWith(base + '-'));
    if (!matches.length) return null;
    const score = v => {
      let s = 0;
      if (norm(v) === want) s += 4;
      if (base === 'en' && /^en-(us|gb)$/.test(norm(v))) s += 2;
      if (v.localService) s += 1;
      if (v.default) s += 1;
      return s;
    };
    return matches.slice().sort((a, b) => score(b) - score(a))[0];
  }

  function updateTtsButtons(state) {
    const pause = byId('pauseSpeech'), resume = byId('resumeSpeech'), stop = byId('stopSpeech');
    if (pause) pause.disabled = state !== 'speaking';
    if (resume) resume.disabled = state !== 'paused';
    if (stop) stop.disabled = state === 'idle';
  }

  async function speak(text, lang = 'en-US', statusEl = null) {
    const report = message => (statusEl ? setStatus(statusEl, message) : toast(message));
    ttsStatusTarget = statusEl;
    const value = String(text ?? '').trim();
    if (!value) { report('There is no text to speak. Type a message first.'); return false; }
    if (!ttsSupported) { report('Text-to-speech is not supported in this browser. The written message is still available.'); return false; }

    report('Checking available voices…');
    const voices = await loadVoices();
    const voice = pickVoice(voices, lang);
    const isUrdu = String(lang).toLowerCase().startsWith('ur');
    if (isUrdu && !voice) {
      report('Urdu speech is not available: this browser has no Urdu voice installed. Nothing was spoken — please show the written Urdu text instead.');
      updateTtsButtons('idle');
      return false;
    }
    if (!voices.length && !isUrdu) {
      // Some browsers report no voices but still speak with a default; try and report honestly.
      report('No voice list was reported by the browser; trying the default voice…');
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = voice?.lang || lang;
    if (voice) utterance.voice = voice;
    utterance.rate = 0.95;
    currentUtterance = utterance;
    const mine = () => currentUtterance === utterance;
    utterance.onstart = () => { if (mine()) { report(`Speaking with ${voice ? `${voice.name} (${voice.lang})` : 'the browser default voice'}.`); updateTtsButtons('speaking'); } };
    utterance.onpause = () => { if (mine()) { report('Speech paused.'); updateTtsButtons('paused'); } };
    utterance.onresume = () => { if (mine()) { report('Speech resumed.'); updateTtsButtons('speaking'); } };
    utterance.onend = () => { if (mine()) { currentUtterance = null; report('Speech finished.'); updateTtsButtons('idle'); } };
    utterance.onerror = e => {
      if (!mine()) return;
      currentUtterance = null;
      updateTtsButtons('idle');
      if (e.error === 'interrupted' || e.error === 'canceled') return; // caused by Stop or a new Speak
      const reasons = {
        'not-allowed': 'the browser blocked speech (interact with the page first, then try again)',
        'language-unavailable': 'the selected language is not available',
        'voice-unavailable': 'the selected voice is not available',
        'synthesis-unavailable': 'no speech engine is available',
        'synthesis-failed': 'the speech engine failed',
        'audio-busy': 'the audio device is busy',
        'audio-hardware': 'no audio output device was found',
        'network': 'a network voice could not be reached',
        'text-too-long': 'the message is too long'
      };
      report(`Speech could not be played: ${reasons[e.error] || e.error || 'unknown browser error'}.`);
    };
    // Chrome occasionally drops an utterance queued in the same tick as cancel().
    await new Promise(r => setTimeout(r, 60));
    if (!mine()) return false;
    try {
      synth.speak(utterance);
      updateTtsButtons('speaking');
      if (synth.paused) synth.resume(); // a previous pause would otherwise block the new utterance
    } catch (e) {
      currentUtterance = null;
      updateTtsButtons('idle');
      report(`Speech could not start: ${e.message || 'browser error'}.`);
      return false;
    }
    return true;
  }

  function initTts() {
    const status = byId('ttsStatus');
    const speakBtn = byId('speakBtn');
    if (!ttsSupported) {
      ['speakBtn', 'pauseSpeech', 'resumeSpeech', 'stopSpeech'].forEach(id => { const b = byId(id); if (b) b.disabled = true; });
      setStatus(status, 'Text-to-speech is not supported in this browser. You can still show the written message.');
    } else {
      updateTtsButtons('idle');
    }
    speakBtn?.addEventListener('click', () => speak(byId('messageText')?.value, byId('ttsLang')?.value || 'en-US', status));
    byId('pauseSpeech')?.addEventListener('click', () => {
      if (!synth?.speaking || synth.paused) return;
      synth.pause();
      setStatus(ttsStatusTarget || status, 'Speech paused.');
      updateTtsButtons('paused');
    });
    byId('resumeSpeech')?.addEventListener('click', () => {
      if (!synth?.paused) return;
      synth.resume();
      setStatus(ttsStatusTarget || status, 'Speech resumed.');
      updateTtsButtons('speaking');
    });
    byId('stopSpeech')?.addEventListener('click', () => {
      if (!synth) return;
      currentUtterance = null;
      synth.cancel();
      if (synth.paused) synth.resume();
      setStatus(ttsStatusTarget || status, 'Speech stopped.');
      updateTtsButtons('idle');
    });
    byId('clearText')?.addEventListener('click', () => {
      const t = byId('messageText');
      if (t) t.value = '';
      setStatus(status, 'Message cleared.');
    });
  }

  /* ---------------------------------------------------------------- STT */
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let recognition = null;
  let listening = false;
  let stopRequested = false;
  let lastError = '';
  let baseText = '';

  function setListening(active) {
    listening = active;
    const start = byId('listenBtn'), stop = byId('stopListenBtn');
    if (start) {
      start.disabled = active || !Recognition;
      start.textContent = active ? 'Listening…' : 'Start listening';
    }
    if (stop) stop.disabled = !active;
  }

  const sttErrors = {
    'not-allowed': 'Microphone permission was denied. Allow microphone access for this site in your browser settings, then select Start listening again.',
    'service-not-allowed': 'The browser’s speech-recognition service is not allowed or not available here. You can type your message instead.',
    'audio-capture': 'No microphone is available. Connect or enable a microphone (and check it is not used by another app), then try again.',
    'network': 'Speech recognition needs the browser’s online speech service and the network request failed. Check your connection, or type instead.',
    'no-speech': 'No speech was heard. Check the microphone and try again.',
    'aborted': 'Listening was interrupted.',
    'language-not-supported': 'The selected recognition language is not supported by this browser. Try English, or type instead.',
    'bad-grammar': 'The speech-recognition service reported an error. Try again or type instead.'
  };

  function createRecognition() {
    const r = new Recognition();
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => {
      setListening(true);
      setStatus('sttStatus', 'Listening… speak now. Select Stop listening when finished.');
    };
    r.onresult = e => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      const out = byId('speechResult');
      if (out) out.value = (baseText ? baseText + ' ' : '') + text.trim();
    };
    r.onerror = e => {
      lastError = e.error || 'unknown';
      if (lastError === 'aborted' && stopRequested) return;
      setStatus('sttStatus', sttErrors[lastError] || `Speech recognition service error (${lastError}). You can type your message instead.`);
    };
    r.onend = () => {
      const hadError = !!lastError;
      setListening(false);
      if (stopRequested) setStatus('sttStatus', 'Listening stopped. You can edit the text above.');
      else if (!hadError) setStatus('sttStatus', 'Listening ended. Select Start listening to continue, or type your message.');
      stopRequested = false;
    };
    return r;
  }

  function initStt() {
    const start = byId('listenBtn'), stop = byId('stopListenBtn');
    if (!Recognition) {
      if (start) { start.disabled = true; start.textContent = 'Speech input unavailable'; start.title = 'Speech recognition is not supported in this browser.'; }
      if (stop) stop.disabled = true;
      setStatus('sttStatus', 'Speech recognition is not supported in this browser (it is available in Chrome, Edge and Safari). Please type your message in the box instead.');
      return;
    }
    if (!window.isSecureContext) {
      if (start) start.disabled = true;
      setStatus('sttStatus', 'Speech recognition needs a secure (HTTPS) page. Please type your message instead.');
      return;
    }
    setStatus('sttStatus', 'Note: your browser’s speech service (for Chrome, Google’s servers) processes the audio while listening. This app does not record or save audio.');
    setListening(false);
    start?.addEventListener('click', () => {
      if (listening) return;
      try {
        if (!recognition) recognition = createRecognition();
        recognition.lang = byId('sttLang')?.value || 'en-US';
        lastError = '';
        stopRequested = false;
        baseText = (byId('speechResult')?.value || '').trim();
        start.disabled = true;
        setStatus('sttStatus', 'Starting microphone… allow microphone access if your browser asks.');
        recognition.start();
      } catch (e) {
        setListening(false);
        setStatus('sttStatus', `Could not start speech recognition: ${e.message || 'browser error'}. You can type instead.`);
      }
    });
    stop?.addEventListener('click', () => {
      if (!recognition) return;
      stopRequested = true;
      try { recognition.stop(); } catch { /* already stopped */ }
      setListening(false);
      setStatus('sttStatus', 'Listening stopped. You can edit the text above.');
    });
    window.addEventListener('pagehide', () => { if (listening) { stopRequested = true; recognition.abort(); } });
  }

  window.SignToActionSpeech = { speak, loadVoices, pickVoice, ttsSupported, recognitionSupported: !!Recognition };

  function init() { initTts(); initStt(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
