import test from'node:test';
import assert from'node:assert/strict';
import{actionLabel,changedKeys,chosenKeys,costUsd,formFrom,GOOGLE_STYLE_FA,GOOGLE_VOICES,googleCostUsd,mixesVoices,needsConfirm,pollMs,runPhase,runSeconds,sampleText,settingsOf,staleTitles,startForm}from'../src/audio-form.ts';
import type{NarrationItem,NarrationStatus,PubDoc}from'../src/types';

const items:NarrationItem[]=[{key:'overview',title:'Overview',chars:1000,narrated:true,stale:false},{key:'c1',title:'One',chars:2000,narrated:true,stale:true},{key:'c2',title:'Two',chars:3000,narrated:false,stale:false}];
const status=(over:Partial<NarrationStatus>={}):NarrationStatus=>({status:'ready',done:3,total:3,tracks:[{title:'x',chapterId:null,url:'u'}],...over});
test('changed means stale or never narrated, and only once audio exists',()=>{
 assert.deepEqual(changedKeys(items,true),['c1','c2']);
 assert.deepEqual(changedKeys(items,false),[]);
});
test('scope picks the keys; the whole book sends none so the server replaces everything',()=>{
 assert.equal(chosenKeys({scope:'all',picked:[]},items,true),undefined);
 assert.deepEqual(chosenKeys({scope:'changed',picked:[]},items,true),['c1','c2']);
 assert.deepEqual(chosenKeys({scope:'pick',picked:['c2','overview']},items,true),['overview','c2']);
});
test('settings: offline sends a speed only; ElevenLabs sends the voice and model only when chosen',()=>{
 const f=startForm();f.offlineSpeed=1.2;assert.deepEqual(settingsOf(f),{speed:1.2});
 f.engine='elevenlabs';assert.deepEqual(settingsOf(f),{speed:1,stability:.55,similarity:.8,style:0,speakerBoost:true});
 f.voice='abc123';f.model='eleven_v3';f.eleven.speed=1.1;assert.deepEqual(settingsOf(f),{voice:'abc123',model:'eleven_v3',speed:1.1,stability:.55,similarity:.8,style:0,speakerBoost:true});
});
test('Google Batch sends a supported model and voice and asks before billing',()=>{
 const f=startForm();f.engine='google_batch';f.googleModel='gemini-3.8-flash-lite-tts';f.googleVoice='Charon';
 assert.deepEqual(settingsOf(f),{model:'gemini-3.8-flash-lite-tts',voice:'Charon'});
 assert.equal(needsConfirm('google_batch',100),true);
 const again=formFrom(status({engine:'google_batch',settings:{model:'gemini-3.8-flash-tts',voice:'Orus'}}),false);
 assert.equal(again.engine,'google_batch');assert.equal(again.googleVoice,'Orus');
});
test('regenerate starts from the settings the audio was made with',()=>{
 const f=formFrom(status({engine:'elevenlabs',settings:{voice:'v1',speed:.9,stability:.3}}),true);
 assert.equal(f.engine,'elevenlabs');assert.equal(f.voice,'v1');assert.equal(f.eleven.speed,.9);assert.equal(f.eleven.similarity,.8);
 assert.equal(formFrom(status({engine:'elevenlabs'}),false).engine,'offline');   // without a key it falls back to offline
 assert.equal(formFrom(status({engine:'offline',settings:{speed:1.25}}),true).offlineSpeed,1.25);
});
test('over 10,000 characters on ElevenLabs asks first; offline never does',()=>{
 assert.equal(needsConfirm('elevenlabs',10001),true);assert.equal(needsConfirm('elevenlabs',10000),false);assert.equal(needsConfirm('offline',500000),false);
 assert.equal(costUsd(38400),3.84);
});
test('a partial update in another voice is flagged, a whole one is not',()=>{
 assert.equal(mixesVoices(true,status({engine:'offline'}),'elevenlabs','','d'),true);
 assert.equal(mixesVoices(true,status({engine:'elevenlabs',settings:{voice:'a'}}),'elevenlabs','b','d'),true);
 assert.equal(mixesVoices(true,status({engine:'elevenlabs',settings:{voice:'a'}}),'elevenlabs','a','d'),false);
 assert.equal(mixesVoices(true,status({engine:'elevenlabs'}),'elevenlabs','d','d'),false);  // the account default is the same voice
 assert.equal(mixesVoices(false,status({engine:'offline'}),'elevenlabs','','d'),false);
 assert.equal(mixesVoices(true,null,'elevenlabs','','d'),false);
});
test('button label',()=>{
 assert.equal(actionLabel(false,'all',0).text,'Make audio');assert.equal(actionLabel(true,'all',0).text,'Replace audio');
 assert.equal(actionLabel(true,'changed',2).text,'Update {n} chapters');assert.equal(actionLabel(true,'pick',1).text,'Update 1 chapter');
});
const doc:PubDoc={title:{en:'B'},author:'A',originalLanguage:'en',chapters:[{id:'c1',title:{en:'One',fa:'یک'},group:'main'}],versions:[{language:'en',type:'detailed',label:'D',model:'m',overview:{paragraphs:[{text:'Overview **bold** text.'}],takeaways:[]},chapters:{c1:{paragraphs:[{text:'First sentence is here. '+'word '.repeat(80)}]}}}]} as unknown as PubDoc;
test('the preview sample is plain text from the first chosen item, about 250 characters',()=>{
 assert.equal(sampleText(doc,'en','detailed',undefined),'Overview bold text.');
 const s=sampleText(doc,'en','detailed',['c1']);assert.ok(s.length<=250&&s.startsWith('First sentence is here.'),s);
 assert.ok(!s.endsWith(' '));assert.equal(sampleText(doc,'de','detailed',undefined),'');
});
test('stale titles for the notice',()=>{
 assert.deepEqual(staleTitles(doc,'fa',['overview','c1'],'مرور'),['مرور','یک']);
});

test('a Google batch is sending until Google accepts it, then sent (the page may close), then saving; other engines are making',()=>{
 const run=(over:Partial<NarrationStatus>)=>status({status:'running',done:0,total:12,tracks:[],...over});
 assert.equal(runPhase(run({runEngine:'google_batch',batchState:'uploading'})),'sending');
 assert.equal(runPhase(run({runEngine:'google_batch',batchState:'submitted'})),'sent');
 assert.equal(runPhase(run({runEngine:'google_batch',batchState:'submitted',done:3})),'saving');
 assert.equal(runPhase(run({runEngine:'offline'})),'making');
 assert.equal(runPhase(run({engine:'google_batch',batchState:'submitted'})),'sent');
 assert.equal(runPhase(status()),null);assert.equal(runPhase(null),null);
});
test('the page asks every 3 s, but only every 30 s while Google holds the batch',()=>{
 assert.equal(pollMs('sent'),30000);
 assert.equal(pollMs('sending'),3000);assert.equal(pollMs('making'),3000);assert.equal(pollMs('saving'),3000);assert.equal(pollMs(null),3000);
});
test('Google cost: audio at 25 tokens a second is nearly all of it; Batch is half price; prices double in 2027',()=>{
 const now=Date.UTC(2026,10,30),near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b);
 // Salt Fat Acid Heat in Persian: 78,770 characters became about 7,293 seconds of audio on Gemini 3.8 Flash TTS.
 const flash=googleCostUsd('gemini-3.8-flash-tts',78770,7293,{now});
 near(flash,.5*(78770/3*.5+7293*25*9)/1e6);assert.ok(flash>.82&&flash<.83);
 assert.ok(googleCostUsd('gemini-3.8-flash-lite-tts',78770,7293,{now})<flash*.7);
 near(googleCostUsd('gemini-3.8-flash-tts',78770,7293,{now,batch:false}),flash*2);
 near(googleCostUsd('gemini-3.8-flash-tts',78770,7293,{now:Date.UTC(2027,0,1)}),flash*2);
 near(googleCostUsd('unknown-model',78770,7293,{now}),flash);
});
test('all 30 Google voices are offered, each with a style, including the four first offered',()=>{
 assert.equal(GOOGLE_VOICES.length,30);assert.equal(new Set(GOOGLE_VOICES.map(v=>v[0])).size,30);
 assert.ok(GOOGLE_VOICES.every(v=>v[1].length>2&&GOOGLE_STYLE_FA[v[1]]),'every style has a Persian word');
 assert.ok(['Charon','Orus','Iapetus','Rasalgethi'].every(n=>GOOGLE_VOICES.some(v=>v[0]===n)));
});
test('minutes follow the engine: the offline Persian voice reads faster, and a chosen speed shortens the audio',()=>{
 const f=startForm();
 assert.equal(Math.round(runSeconds(1080,f,'fa')),799);
 f.offlineSpeed=1.2;assert.equal(Math.round(runSeconds(1080,f,'fa')),666);
 assert.equal(runSeconds(1080,{...f,offlineSpeed:1},'en'),1080);
 f.engine='elevenlabs';f.eleven.speed=1.2;assert.equal(runSeconds(1200,f,'fa'),1000);
 f.engine='google_batch';assert.equal(runSeconds(1200,f,'fa'),1200);
});
