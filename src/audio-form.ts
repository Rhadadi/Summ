// The logic behind the Audio panel, kept free of React so it can be tested: what a run covers, what it sends, what it costs.
import type{Fix,GoogleVoice,NarrationItem,NarrationStatus,PubDoc,VoiceSettings}from'./types';
import{plainInline}from'./inline.ts';
// What the Audio panel needs from the app: whether an ElevenLabs key is saved, the default voice, and how to open Account or update it.
export interface AudioEnv{hasKey:boolean;hasGoogleKey:boolean;defaultVoice:string;onAccount:()=>void;onVoice:(a:import('./types').Account)=>void}
export type Engine='offline'|'elevenlabs'|'google_batch';
export type Scope='all'|'changed'|'pick';
// ElevenLabs' recommended delivery for narration: a steady voice, no added style, speaker boost on, normal speed (mirrors server/audio.py).
export const RECOMMENDED={speed:1,stability:.55,similarity:.8,style:0,speakerBoost:true};
// Offline speed is offered between 0.8 and 1.3; ElevenLabs reads between 0.7 and 1.2.
export const OFFLINE_SPEED=[.8,1.3] as const,ELEVEN_SPEED=[.7,1.2] as const;
export const CONFIRM_ABOVE=10000;
export const USD_PER_1000=0.10;
export interface Form{engine:Engine;scope:Scope;picked:string[];offlineSpeed:number;voice:string;model:string;googleModel:string;googleVoice:string;googleStyle:string;eleven:typeof RECOMMENDED}
export const startForm=():Form=>({engine:'offline',scope:'all',picked:[],offlineSpeed:1,voice:'',model:'',googleModel:'gemini-3.8-flash-tts',googleVoice:'Charon',googleStyle:DEFAULT_STYLE,eleven:{...RECOMMENDED}});
const round=(n:number)=>Math.round(n*100)/100;
// Items whose audio is missing or was made from earlier text. Only meaningful once some audio exists.
export const changedKeys=(items:NarrationItem[],hasAudio:boolean)=>hasAudio?items.filter(i=>i.stale||!i.narrated).map(i=>i.key):[];
// undefined means the whole book (the server then replaces everything).
export function chosenKeys(f:Pick<Form,'scope'|'picked'>,items:NarrationItem[],hasAudio:boolean):string[]|undefined{
 if(f.scope==='changed')return changedKeys(items,hasAudio);
 if(f.scope==='pick')return items.filter(i=>f.picked.includes(i.key)).map(i=>i.key);
 return undefined;
}
export const charsOf=(items:NarrationItem[],keys:string[]|undefined)=>items.filter(i=>!keys||keys.includes(i.key)).reduce((n,i)=>n+i.chars,0);
// What the server is sent. Offline takes a speed only; ElevenLabs takes everything, with the voice and model only when chosen.
export function settingsOf(f:Form):VoiceSettings{
 if(f.engine==='offline')return{speed:round(f.offlineSpeed)};
 if(f.engine==='google_batch')return{model:f.googleModel,voice:f.googleVoice,delivery:f.googleStyle};
 const e=f.eleven;return{...(f.voice?{voice:f.voice}:{}),...(f.model?{model:f.model}:{}),speed:round(e.speed),stability:round(e.stability),similarity:round(e.similarity),style:round(e.style),speakerBoost:e.speakerBoost};
}
// The form that made the existing audio, so Regenerate starts from the same choices.
export function formFrom(status:NarrationStatus|null,hasKey:boolean):Form{
 const f=startForm(),s=status?.settings||{};
 if(status?.engine==='elevenlabs'&&hasKey){
  f.engine='elevenlabs';f.voice=s.voice||'';f.model=s.model||'';
  f.eleven={speed:s.speed??1,stability:s.stability??RECOMMENDED.stability,similarity:s.similarity??RECOMMENDED.similarity,style:s.style??RECOMMENDED.style,speakerBoost:s.speakerBoost??RECOMMENDED.speakerBoost};
 }else if(status?.engine==='google_batch'){
  f.engine='google_batch';f.googleModel=s.model||f.googleModel;f.googleVoice=s.voice||f.googleVoice;f.googleStyle=s.delivery??DEFAULT_STYLE;
 }else if(status?.engine==='offline'&&s.speed)f.offlineSpeed=s.speed;
 return f;
}
export const needsConfirm=(engine:Engine,chars:number)=>engine==='google_batch'||engine==='elevenlabs'&&chars>CONFIRM_ABOVE;
export const costUsd=(chars:number)=>Math.round(chars/1000*USD_PER_1000*100)/100;
// ---- Google Gemini TTS
// Google's 30 voices, each with the one-word style Google gives it (ai.google.dev/gemini-api/docs/speech-generation), in Google's order.
// The server accepts the same names (server/google_batch.py).
export const GOOGLE_VOICES:readonly(readonly[string,string])[]=[['Zephyr','Bright'],['Puck','Upbeat'],['Charon','Informative'],['Kore','Firm'],['Fenrir','Excitable'],['Leda','Youthful'],['Orus','Firm'],['Aoede','Breezy'],['Callirrhoe','Easy-going'],['Autonoe','Bright'],['Enceladus','Breathy'],['Iapetus','Clear'],['Umbriel','Easy-going'],['Algieba','Smooth'],['Despina','Smooth'],['Erinome','Clear'],['Algenib','Gravelly'],['Rasalgethi','Informative'],['Laomedeia','Upbeat'],['Achernar','Soft'],['Alnilam','Firm'],['Schedar','Even'],['Gacrux','Mature'],['Pulcherrima','Forward'],['Achird','Friendly'],['Zubenelgenubi','Casual'],['Vindemiatrix','Gentle'],['Sadachbia','Lively'],['Sadaltager','Knowledgeable'],['Sulafat','Warm']];
// The styles in Persian. A table of their own, so a style word never borrows the translation of a button with the same English name.
export const GOOGLE_STYLE_FA:Record<string,string>={Bright:'روشن',Upbeat:'شاد',Informative:'آگاهی‌بخش',Firm:'محکم',Excitable:'پرشور',Youthful:'جوان',Breezy:'سبک‌بال','Easy-going':'آسوده',Breathy:'نفس‌دار',Clear:'شفاف',Smooth:'نرم',Gravelly:'خش‌دار',Soft:'ملایم',Even:'یکدست',Mature:'پخته',Forward:'رک',Friendly:'دوستانه',Casual:'خودمانی',Gentle:'لطیف',Lively:'سرزنده',Knowledgeable:'دانا',Warm:'گرم'};
export const GOOGLE_MODELS=[{id:'gemini-3.8-flash-tts',name:'Gemini 3.8 Flash TTS'},{id:'gemini-3.8-flash-lite-tts',name:'Gemini 3.8 Flash-Lite TTS'}] as const;
// Google's standard prices in US$ per million tokens, text in and audio out (ai.google.dev/gemini-api/docs/pricing, checked 2026-11-30).
// They double on 1 January 2027. Audio is 25 tokens a second. Text is about 3 characters a token (Persian, measured on a real batch).
// The Batch API is billed at half the standard price.
export const GOOGLE_PRICES:Record<string,{text:number;audio:number}>={'gemini-3.8-flash-tts':{text:.5,audio:9},'gemini-3.8-flash-lite-tts':{text:.5,audio:6}};
export const GOOGLE_PRICES_DOUBLE=Date.UTC(2027,0,1),AUDIO_TOKENS_PER_SECOND=25,CHARS_PER_TEXT_TOKEN=3;
// What Google will likely bill, in US$: almost all of it is the audio, so the estimate is as good as the length of audio.
export function googleCostUsd(model:string,chars:number,seconds:number,{batch=true,now=Date.now()}:{batch?:boolean;now?:number}={}):number{
 const p=GOOGLE_PRICES[model]||GOOGLE_PRICES['gemini-3.8-flash-tts'],k=(now>=GOOGLE_PRICES_DOUBLE?2:1)*(batch?.5:1);
 return k*(chars/CHARS_PER_TEXT_TOKEN*p.text+seconds*AUDIO_TOKENS_PER_SECOND*p.audio)/1e6;
}
// How a Google voice reads (speech_metadata.style). Google advises describing tone and pace in plain words, and leaving accent to the
// choice of voice; it does not change how a word is pronounced. The first is the default, the same text as DEFAULT_STYLE in
// server/google_batch.py; an empty style leaves the delivery to the voice.
export const GOOGLE_STYLES=[
 {id:'calm',label:'Calm and clear',text:'Calm and clear, at a steady pace, like an audiobook narrator.'},
 {id:'warm',label:'Warm storytelling',text:'Warm and engaging, like a storyteller.'},
 {id:'slow',label:'Slow and clear',text:'Speaking slowly and clearly.'},
 {id:'brisk',label:'Brisk',text:'Speaking at a brisk, lively pace.'},
 {id:'none',label:'Leave it to the voice',text:''},
] as const;
export const DEFAULT_STYLE:string=GOOGLE_STYLES[0].text;
export const styleChoice=(text:string):string=>GOOGLE_STYLES.find(s=>s.text===text.trim())?.id??'custom';
// Google's library voices in words: gender, pitch, and the city in Google's description («… from Isfahan. Speaks Persian.»).
const CITY_FA:Record<string,string>={Isfahan:'اصفهان',Mashhad:'مشهد',Tehran:'تهران',Shiraz:'شیراز',Tabriz:'تبریز',Kabul:'کابل',Herat:'هرات'};
export function voiceTraits(v:GoogleVoice,lang:string):string{
 const fa=lang==='fa',city=/\bfrom ([A-Z][a-z]+)/.exec(v.description)?.[1]||'';
 const gender=fa?({female:'زن',male:'مرد'} as Record<string,string>)[v.gender]||'':v.gender;
 const pitch=!v.pitch?'':fa?({low:'صدای بم',medium:'صدای میانه',high:'صدای زیر'} as Record<string,string>)[v.pitch]||'':v.pitch+' pitch';
 return [gender,pitch,fa?CITY_FA[city]||city:city].filter(Boolean).join(' · ');
}
// ---- Pronunciation fixes
// What is saved and sent with samples: trimmed, complete rows that change something (the server does the same).
export const fixesToSave=(rows:Fix[]):Fix[]=>rows.map(r=>({word:r.word.trim(),say:r.say.trim()})).filter(r=>r.word&&r.say&&r.word!==r.say);
// The marks that tell a voice how to read a Persian word: the three short vowels, doubling, no vowel, and the zero-width joiner.
export const VOWEL_MARKS:readonly(readonly[string,string])[]=[['\u064E','fatha'],['\u0650','kasra'],['\u064F','damma'],['\u0651','shadda'],['\u0652','sukun'],['\u200C','zero-width joiner']];
// The first sentence of this version that has the word, to hear a fix where it occurs: the overview, then the chapters in reading
// order. A very long sentence is cut to about max characters around the word.
export function sentenceWith(doc:PubDoc,language:string,type:string,word:string,max=300):string{
 const v=doc.versions.find(x=>x.language===language&&x.type===type)||doc.versions.find(x=>x.language===language),w=word.trim();
 if(!v||!w)return'';
 const paras=[...(v.overview?.paragraphs||[]),...doc.chapters.flatMap(c=>v.chapters[c.id]?.paragraphs||[])].filter(p=>!p.image&&!p.table);
 for(const p of paras)for(const raw of plainInline(p.text).match(/[^.!?؟]+[.!?؟]*/g)||[]){
  const t=raw.replace(/\s+/g,' ').trim(),at=t.indexOf(w);
  if(at<0)continue;
  if(t.length<=max)return t;
  const from=Math.max(0,Math.min(at-Math.floor(max/2),t.length-max));return t.slice(from,from+max).trim();
 }
 return'';
}
// A voice sample reads this many characters of the book (about 20 seconds of Persian).
export const GOOGLE_SAMPLE_CHARS=220;
// Seconds of audio for this many characters, as the server's estimate counts them (SPEECH_RATE in server/library.py).
export const speechSeconds=(chars:number,language:string)=>chars/(language==='fa'?10.8:14);
// Seconds of audio a run makes. The server counts natural voices; the offline Persian voice reads faster (14.6 characters a second
// against 10.8, measured on this library's audio), and a chosen speed shortens or lengthens the audio. Google has no speed setting.
export function runSeconds(seconds:number,f:Pick<Form,'engine'|'offlineSpeed'|'eleven'>,language:string):number{
 if(f.engine==='offline')return seconds*(language==='fa'?10.8/14.6:1)/(f.offlineSpeed||1);
 if(f.engine==='elevenlabs')return seconds/(f.eleven.speed||1);
 return seconds;
}
// A partial update with a different engine or voice leaves chapters in two voices.
export function mixesVoices(partial:boolean,status:NarrationStatus|null,engine:Engine,voice:string,defaultVoice:string){
 if(!partial||!status||!status.tracks.length)return false;
 if(status.engine==='mixed')return true;
 if(status.engine&&status.engine!==engine)return true;
 if(engine==='google_batch')return false;
 return engine==='elevenlabs'&&(status.settings?.voice||defaultVoice)!==(voice||defaultVoice);
}
// The sample read aloud by Preview: the start of the first chosen item, about 250 characters, cut at a sentence or word end.
export function sampleText(doc:PubDoc,language:string,type:string,keys:string[]|undefined,max=250):string{
 const v=doc.versions.find(x=>x.language===language&&x.type===type)||doc.versions.find(x=>x.language===language);if(!v)return'';
 const order=[...(v.overview?['overview']:[]),...doc.chapters.filter(c=>v.chapters[c.id]).map(c=>c.id)];
 const key=order.find(k=>!keys||keys.includes(k))||order[0];if(!key)return'';
 const paras=key==='overview'?v.overview?.paragraphs||[]:v.chapters[key]?.paragraphs||[];
 const text=paras.filter(p=>!p.image&&!p.table).map(p=>plainInline(p.text)).join(' ').replace(/\s+/g,' ').trim();
 if(text.length<=max)return text;
 const cut=text.slice(0,max),end=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('؟ '),cut.lastIndexOf('! '),cut.lastIndexOf('? '));
 return end>max*.5?cut.slice(0,end+1):cut.slice(0,Math.max(cut.lastIndexOf(' '),1));
}
export const minutes=(seconds:number)=>Math.max(1,Math.round(seconds/60));
// The label of the main button.
export function actionLabel(hasAudio:boolean,scope:Scope,count:number):{text:string;n:number}{
 if(!hasAudio)return{text:'Make audio',n:0};
 if(scope==='all')return{text:'Replace audio',n:0};
 return{text:count===1?'Update 1 chapter':'Update {n} chapters',n:count};
}
// Where a running job is. A Google batch is sent to Google in a few seconds ('sending'), then waits there for up to 24 hours
// ('sent': Google has the request and the server collects the audio itself, so the page may be closed), then is saved ('saving').
// Other engines make the audio on the server part by part ('making').
export type RunPhase='making'|'sending'|'sent'|'saving';
export function runPhase(s:Pick<NarrationStatus,'status'|'runEngine'|'engine'|'batchState'|'done'>|null):RunPhase|null{
 if(!s||s.status!=='running')return null;
 if((s.runEngine||s.engine)!=='google_batch')return'making';
 if(s.done>0)return'saving';
 return s.batchState==='submitted'?'sent':'sending';
}
// How often the page asks: the server checks a waiting batch every 30 s, so the page needs no more; anything else every 3 s.
export const pollMs=(phase:RunPhase|null)=>phase==='sent'?30000:3000;
// Stale chapter keys to titles for the notice after a save ('overview' is the overview).
export function staleTitles(doc:PubDoc,language:string,keys:string[],overview:string):string[]{
 return keys.map(k=>k==='overview'?overview:(doc.chapters.find(c=>c.id===k)?.title[language]||Object.values(doc.chapters.find(c=>c.id===k)?.title||{})[0]||k));
}
