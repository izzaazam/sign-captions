(() => {
  const byId = id => document.getElementById(id);
  const setStatus = (id, message) => { const el=byId(id); if(el) el.textContent=message; };
  let recognition=null, listening=false, voicesPromise=null;
  const speech=window.speechSynthesis;

  function getVoices(){
    if(!speech)return Promise.resolve([]);
    const now=speech.getVoices();if(now.length)return Promise.resolve(now);
    if(!voicesPromise)voicesPromise=new Promise(resolve=>{
      let settled=false;const finish=()=>{if(settled)return;settled=true;speech.removeEventListener?.('voiceschanged',finish);resolve(speech.getVoices())};
      speech.addEventListener?.('voiceschanged',finish);setTimeout(finish,1500);
    });
    return voicesPromise;
  }
  async function speak(text,lang,statusId='ttsStatus'){
    const value=String(text||'').trim();if(!value){setStatus(statusId,'Enter a message before selecting Speak.');return}
    if(!speech||!window.SpeechSynthesisUtterance){setStatus(statusId,'Text-to-speech is not supported in this browser. The written message is still available.');return}
    await getVoices();const voices=speech.getVoices();const prefix=String(lang).toLowerCase().startsWith('ur')?'ur':'en';
    const options=voices.filter(v=>v.lang?.toLowerCase().startsWith(prefix));
    if(prefix==='ur'&&!options.length){setStatus(statusId,'No Urdu speech voice is available in this browser. The written Urdu message remains available.');return}
    speech.cancel();const utterance=new SpeechSynthesisUtterance(value);utterance.lang=lang;if(options.length)utterance.voice=options[0];
    utterance.onstart=()=>setStatus(statusId,`Speaking with ${utterance.voice?.name||'browser voice'}.`);
    utterance.onend=()=>setStatus(statusId,'Speech finished.');
    utterance.onerror=e=>setStatus(statusId,`Speech could not be played (${e.error||'browser error'}). Try another voice or browser.`);
    try{speech.speak(utterance)}catch(e){setStatus(statusId,`Speech could not start: ${e.message||'browser error'}`)}
  }
  function setListening(active){listening=active;const start=byId('listenBtn'),stop=byId('stopListenBtn');if(start){start.disabled=active||!recognition;start.textContent=active?'Listening…':'Start listening'}if(stop)stop.disabled=!active}
  function initRecognition(){
    const Constructor=window.SpeechRecognition||window.webkitSpeechRecognition;const start=byId('listenBtn');
    if(!Constructor){if(start){start.disabled=true;start.title='Speech recognition is not supported in this browser.'}setStatus('sttStatus','Speech recognition is not supported in this browser. You can type the message instead.');return}
    try{recognition=new Constructor();recognition.continuous=true;recognition.interimResults=true;
      recognition.onresult=e=>{const input=byId('speechResult');if(input){let text='';for(let i=0;i<e.results.length;i++)text+=e.results[i][0].transcript;input.value=text}};
      recognition.onerror=e=>{const messages={'not-allowed':'Microphone permission was denied. Allow microphone access in browser settings and retry.','service-not-allowed':'The browser speech service is blocked. Allow microphone/speech service access or type instead.','audio-capture':'No working microphone was found. Connect or enable one and retry.','network':'Speech recognition service network error. Check connectivity or type instead.','no-speech':'No speech detected. Check the microphone and try again.'};setStatus('sttStatus',messages[e.error]||`Speech recognition error (${e.error||'unknown'}). You can type instead.`);if(e.error!=='no-speech')setListening(false)};
      recognition.onend=()=>{const wasListening=listening;setListening(false);if(wasListening)setStatus('sttStatus','Listening ended. Start again or type your message.')};
      if(start)start.onclick=()=>{if(listening)return;recognition.lang=byId('sttLang')?.value||'en-US';setStatus('sttStatus','Listening… browser speech recognition may use the browser provider. This app does not save audio.');try{recognition.start();setListening(true)}catch(e){setListening(false);setStatus('sttStatus',`Could not start speech recognition: ${e.message||'check microphone permission and browser support'}`)}};
      byId('stopListenBtn')?.addEventListener('click',()=>{if(listening)recognition.stop();setListening(false);setStatus('sttStatus','Listening stopped.')});setListening(false);
    }catch(e){if(start)start.disabled=true;setStatus('sttStatus',`Speech recognition could not initialize: ${e.message||'browser error'}. Type instead.`)}
  }
  function init(){
    const speakButton=byId('speakBtn');if(speakButton)speakButton.onclick=()=>speak(byId('messageText')?.value,byId('ttsLang')?.value||'en-US');
    byId('pauseSpeech')?.addEventListener('click',()=>speech?.pause());byId('resumeSpeech')?.addEventListener('click',()=>speech?.resume());
    byId('stopSpeech')?.addEventListener('click',()=>{speech?.cancel();setStatus('ttsStatus','Speech stopped.')});
    byId('clearText')?.addEventListener('click',()=>{if(byId('messageText'))byId('messageText').value='';setStatus('ttsStatus','Message cleared.')});
    document.addEventListener('click',e=>{const button=e.target.closest('#quickCards button');if(!button)return;const card=button.closest('.quick-card');if(!card)return;const text=card.querySelector('p:not(.urdu)')?.textContent||card.querySelector('p')?.textContent;const ur=/اردو|Urdu/i.test(button.textContent);speak(text,ur?'ur-PK':'en-US')});
    initRecognition();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
