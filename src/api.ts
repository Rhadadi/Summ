import type{Frame}from'./frame.ts';import type{BookRequest,MailingOverview,RelatedBook,HomeConfig,Review,ArtResult,Account,AppConfig,BookInfo,NarrationStatus,People,PubBook,PubDoc,Chapter,GoogleBookEdition,Guide,Settings,Summary,Overview,SummarySection,VoiceSettings,NarrationEstimate,ElevenVoice,Fix,FixReport,GoogleVoice}from './types';
export class ApiError extends Error{constructor(message:string,readonly status:number){super(message);}}
// The reason the server gave: a sentence, or a list of schema problems turned into one. Never just the bare status code.
export const detailText=(detail:unknown,status:number)=>typeof detail==='string'?detail:Array.isArray(detail)&&detail.length?detail.slice(0,3).map((d:{loc?:unknown[];msg?:string})=>[...(d.loc||[]).filter(x=>x!=='body'),d.msg||'invalid'].join(' › ')).join('; '):'The server refused this ('+status+').';
// The session lives in an HttpOnly cookie, so requests stay same-origin; the header lets the server refuse cross-site writes.
async function call<T>(path:string,{method,body,signal}:{method?:string;body?:unknown;signal?:AbortSignal}={}):Promise<T>{
 const verb=method||(body===undefined?'GET':'POST');
 const r=await fetch('/api/'+path,{method:verb,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(verb!=='GET'?{'X-Summ-Request':'1'}:{})},body:body!==undefined?JSON.stringify(body):undefined,signal:signal||AbortSignal.timeout(verb==='GET'?45000:300000),credentials:'same-origin'});
 if(!r.headers.get('content-type')?.includes('application/json'))throw new ApiError([502,503,504].includes(r.status)?'The server was restarting or took too long to answer. Please try again in a minute.':'No Osareh server was found at this address. File imports and original-passage reading still work.',r.status);
 const data=await r.json();if(!r.ok)throw new ApiError(detailText(data.detail,r.status),r.status);return data as T;
}
export const config=()=>call<AppConfig>('config');
export const me=()=>call<Account>('me').catch(e=>{if(e instanceof ApiError&&e.status===401)return null;throw e;});
export const register=(username:string,password:string)=>call<Account>('auth/register',{body:{username,password}});
export const signup=(email:string,password:string)=>call<{pending:boolean;email:string}>('auth/signup',{body:{email,password}});
export const verifyEmail=(email:string,code:string)=>call<Account>('auth/verify',{body:{email,code}});
export const resendCode=(email:string)=>call<{pending:boolean}>('auth/resend',{body:{email}});
export const login=(username:string,password:string)=>call<Account>('auth/login',{body:{username,password}});
export const googleLogin=(credential:string)=>call<Account>('auth/google',{body:{credential}});
export const logout=()=>call<{ok:boolean}>('auth/logout',{body:{}});
export const deleteAccount=()=>call<{ok:boolean}>('me',{method:'DELETE'});
export const saveKey=(key:{api_key?:string;model:string;price_in:number|null;price_out:number|null})=>call<Account>('me/key',{method:'PUT',body:key});
export const removeKey=()=>call<Account>('me/key',{method:'DELETE'});
export const importUrl=(url:string)=>call<{text:string;title:string;url:string;warnings:string[]}>('import',{body:{url}});
export const summarize=(s:Settings,chapter:Chapter,signal?:AbortSignal)=>call<Summary>('summarize',{body:{chapter,depth:s.depth,purpose:s.purpose,language:s.language,review:s.review},signal});
export const composeSummary=(s:Settings,title:string,sections:SummarySection[],kind:'chapter'|'book',signal?:AbortSignal)=>call<Overview>('compose',{body:{title,sections,language:s.language,kind},signal});
export const guide=(s:Settings,title:string,author:string,sections:SummarySection[],signal?:AbortSignal)=>call<Guide>('guide',{body:{title,author,sections,language:s.language},signal});
export const bookInfo=(title:string,author:string,volumeId?:string)=>call<BookInfo>('book-info?'+new URLSearchParams({title,author,...(volumeId?{google_volume_id:volumeId}:{})}),{signal:AbortSignal.timeout(30000)});
export const searchGoogleBooks=(q:string,signal:AbortSignal)=>call<{items:GoogleBookEdition[]}>('books/search?'+new URLSearchParams({q}),{signal});
export const saveVoiceKey=(key:{api_key?:string;voice:string})=>call<Account>('me/voice-key',{method:'PUT',body:key});
export const removeVoiceKey=()=>call<Account>('me/voice-key',{method:'DELETE'});
// Binary endpoints return the bytes on success and JSON details on failure.
async function binary(path:string,init:RequestInit):Promise<Blob>{
 const r=await fetch('/api/'+path,{credentials:'same-origin',...init});
 if(r.ok)return r.blob();
 const data=r.headers.get('content-type')?.includes('application/json')?await r.json():{};throw new ApiError(detailText(data.detail,r.status),r.status);
}
const post=(body:unknown,signal?:AbortSignal):RequestInit=>({method:'POST',headers:{'Content-Type':'application/json','X-Summ-Request':'1'},body:JSON.stringify(body),signal:signal||AbortSignal.timeout(300000)});
export const coverImage=(src:string)=>binary('cover?'+new URLSearchParams({src}),{signal:AbortSignal.timeout(30000)});
export const pdfReport=(doc:unknown)=>binary('pdf',post(doc));
export const narrate=(text:string,language:string,engine:'offline'|'elevenlabs'|'google',signal?:AbortSignal,voice?:string,settings?:VoiceSettings,fixes?:Fix[])=>binary('audio',post({text,language,engine,...(voice?{voice}:{}),...(settings&&Object.keys(settings).length?{settings}:{}),...(fixes?.length?{fixes}:{})},signal));
export const googleVoices=(language:string)=>call<{voices:GoogleVoice[];error?:string}>('me/google-voices?language='+encodeURIComponent(language));
export const myVoices=()=>call<{voices:ElevenVoice[];hasKey:boolean;default?:string;error?:string}>('me/voices');
export const myVoiceModels=(language:string)=>call<{models:{id:string;name:string}[];default:string}>('me/voice-models?language='+encodeURIComponent(language));
// ---- editors and the public library
export const askEditor=(message:string)=>call<Account>('editor-request',{body:{message}});
export const people=()=>call<People>('people');
export const approvePerson=(id:string)=>call<People>('people/'+id+'/approve',{body:{}});
export const rejectPerson=(id:string)=>call<People>('people/'+id+'/reject',{body:{}});
export const revokePerson=(id:string)=>call<People>('people/'+id,{method:'DELETE'});
export const libraryList=()=>call<{books:PubBook[]}>('library').then(r=>r.books);
export const libraryMine=()=>call<{books:PubBook[]}>('library/mine').then(r=>r.books);
export const libraryBook=(key:string)=>call<PubBook&{doc:PubDoc}>('library/'+encodeURIComponent(key));
export const editorialAssist=(body:{action:'polish'|'overview'|'title'|'revise';source:string;language:string;instruction?:string})=>call<{text:string}>('editor/assist',{body});
export const identifyBook=(body:{title:string;text:string})=>call<{original_title:string;author:string;year:string;original_language:string}>('editor/identify',{body,signal:AbortSignal.timeout(120000)});
export const publishBook=(body:{id?:string;doc:PubDoc;visibility:'public'|'unlisted';base?:string})=>call<PubBook&{doc:PubDoc}>('library',{body});
export const unpublishBook=(id:string)=>call<{ok:boolean}>('library/'+id,{method:'DELETE'});
export const setVisibility=(id:string,visibility:'public'|'unlisted')=>call<PubBook&{doc:PubDoc}>('library/'+id+'/visibility',{method:'PUT',body:{visibility}});
export const uploadCover=(id:string,blob:Blob)=>binary('library/'+id+'/cover',{method:'PUT',headers:{'Content-Type':blob.type||'image/jpeg','X-Summ-Request':'1'},body:blob,signal:AbortSignal.timeout(60000)});
export const removeCover=(id:string)=>call<{ok:boolean}>('library/'+id+'/cover',{method:'DELETE'});
export const uploadBackground=(id:string,blob:Blob)=>binary('library/'+id+'/background',{method:'PUT',headers:{'Content-Type':blob.type||'image/jpeg','X-Summ-Request':'1'},body:blob,signal:AbortSignal.timeout(60000)});
export const startNarration=(id:string,language:string,type?:string,engine:'offline'|'elevenlabs'|'google_batch'='offline',chapters?:string[],settings?:VoiceSettings)=>call<NarrationStatus>('library/'+id+'/narration',{body:{language,type,engine,...(chapters?{chapters}:{}),...(settings&&Object.keys(settings).length?{settings}:{})}});
// detail=1 (editors) adds staleChapters and the settings the audio was made with.
export const narrationStatus=(id:string,language:string,detail=false)=>call<NarrationStatus>('library/'+id+'/narration/'+language+(detail?'?detail=1':''));
export const estimateNarration=(id:string,language:string,type?:string,chapters?:string[])=>call<NarrationEstimate>('library/'+id+'/narration/estimate',{body:{language,type,...(chapters?{chapters}:{})}});
export const pronunciation=(id:string,language:string)=>call<{entries:FixReport[]}>('library/'+id+'/pronunciation/'+language);
export const savePronunciation=(id:string,language:string,entries:Fix[])=>call<{entries:FixReport[]}>('library/'+id+'/pronunciation/'+language,{method:'PUT',body:{entries}});
export const cancelNarration=(id:string,language:string)=>call<NarrationStatus>('library/'+id+'/narration/'+language+'/cancel',{body:{}});
export const deleteNarration=(id:string,language:string)=>call<NarrationStatus>('library/'+id+'/narration/'+language,{method:'DELETE'});
export const summaryKey=(book:string,hash:string,c:Chapter,s:Settings,model='')=>[book,hash,c.id,c.title,c.blocks.map(b=>b.id).join(','),s.depth,s.purpose,s.language,s.review,model,'v2'].join(':');
export const artSearch=(q:string)=>call<{results:ArtResult[]}>('art/search?q='+encodeURIComponent(q)).then(r=>r.results);
export const setSlide=(id:string,mode:'none'|'cover'|'art'|'keep',file?:string,fit?:'fill'|'whole',caption?:{text:string;url:string})=>call<NonNullable<PubBook['slide']>>('library/'+id+'/slide',{method:'PUT',body:{mode,file,fit,...(caption?{caption:caption.text,caption_url:caption.url}:{})}});
export const setFrame=(id:string,wide:Frame|null,phone:Frame|null)=>call<NonNullable<PubBook['slide']>>('library/'+id+'/frame',{method:'PUT',body:{wide,phone}});
export const researchReview=(body:{title:string;author:string;year:string;language:string;isbn?:string})=>call<Review>('review/research',{body,signal:AbortSignal.timeout(400000)});
export const uploadFigure=(id:string,name:string,blob:Blob)=>binary('library/'+id+'/figure/'+name,{method:'PUT',headers:{'Content-Type':blob.type||'image/png','X-Summ-Request':'1'},body:blob,signal:AbortSignal.timeout(60000)});
export const artIdeas=(body:{title:string;author:string;about:string;themes:string[];language:string})=>call<{ideas:{artist:string;title:string;why:string;results:ArtResult[]}[];moods:string[]}>('art/ideas',{body,signal:AbortSignal.timeout(150000)});
export const libraryReception=(id:string,lang='en')=>call<{critics:NonNullable<Review['critics']>}>('library/'+id+'/reception?lang='+encodeURIComponent(lang),{signal:AbortSignal.timeout(60000)});
export const homeConfig=()=>call<HomeConfig>('home');
export const saveHomeConfig=(body:HomeConfig)=>call<HomeConfig>('home',{method:'PUT',body});
export const libraryRelated=(id:string,lang='en')=>call<{books:RelatedBook[]}>('library/'+id+'/related?lang='+encodeURIComponent(lang),{signal:AbortSignal.timeout(60000)}).then(r=>r.books);
// ---- book requests and the update mailing list
export const requestBook=(b:{title:string;author:string;note:string;email:string;lang:string;website:string})=>call<{ok:boolean}>('requests',{body:b});
export const subscribeMail=(email:string,lang:string,website='')=>call<{status:'active'|'pending'}>('mailing/subscribe',{body:{email,lang,website}});
export const mailStatus=()=>call<{status:'none'|'pending'|'active'|'unsubscribed'}>('mailing/me');
export const leaveMail=()=>call<{status:string}>('mailing/me',{method:'DELETE'});
export const confirmMail=(token:string)=>call<{email:string}>('mailing/confirm/'+encodeURIComponent(token),{body:{}});
export const unsubscribeMail=(token:string)=>call<{email:string}>('mailing/unsubscribe/'+encodeURIComponent(token),{body:{}});
export const mailingOverview=()=>call<MailingOverview>('mailing');
export const removeSubscriber=(email:string)=>call<{ok:boolean}>('mailing/people?email='+encodeURIComponent(email),{method:'DELETE'});
export const announceBook=(id:string,test:boolean)=>call<{sent:number;failed:number}>('mailing/announce/'+id,{body:{test}});
export const bookRequests=()=>call<{requests:BookRequest[]}>('requests').then(r=>r.requests);
export const setRequest=(id:number,status:string,bookId?:string)=>call<{ok:boolean;told:boolean}>('requests/'+id,{method:'PUT',body:{status,book_id:bookId||null}});
export const deleteRequest=(id:number)=>call<{ok:boolean}>('requests/'+id,{method:'DELETE'});
