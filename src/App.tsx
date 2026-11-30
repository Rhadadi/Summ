import{lazy,Suspense,useEffect,useMemo,useRef,useState}from'react';
import{Alert,Button,ButtonBase,CircularProgress,CssBaseline,Dialog,DialogActions,DialogContent,DialogTitle,Divider,Drawer,IconButton,LinearProgress,MenuItem,Snackbar,Tab,Tabs,TextField,ThemeProvider,ToggleButton,ToggleButtonGroup,createTheme,useMediaQuery}from'@mui/material';
import{FolderZipOutlined,ArrowForwardRounded,AutoAwesomeRounded,BookmarkBorderRounded,BookmarkRounded,CloseRounded,ContentCopyRounded,DeleteOutlineRounded,EditOutlined,FileUploadOutlined,LinkRounded,LockOutlined}from'@mui/icons-material';
import type{HomeConfig,LocalReview,PubBook,Account,AppConfig,Block,Book,Chapter,ImportedVersion,SavedPassage,Settings,Summary}from'./types';
import{depthLabels,languages,markdownExport,selectedPassages}from'./core';
import{loadSettings,saveSettings,store}from'./storage';
import{demoBook}from'./demo';import{extractCover,importFile,textBook}from'./importers';
import AiKeyForm from'./AiKeyForm';
import{VoiceKeyField}from'./VoiceNote';
import{accountChanged}from'./account-keys';
import{useSaved}from'./offline';
import{ApiError,verifyEmail,homeConfig,libraryList,libraryMine,bookInfo,composeSummary,config,coverImage,importUrl,me,summarize,summaryKey}from'./api';
import{deleteWizardDraft,listWizardDrafts,type WizardDraftMeta}from'./wizard-drafts';
import{summarizeChapter}from'./book-summary';
import{effectivePrice,estimateChapter,money,usageCost}from'./cost';
import MailPage from'./MailPage';import MailingAdmin from'./MailingAdmin';import BookSummaryDialog from'./BookSummaryDialog';import AccountDialog from'./AccountDialog';import CostDialog from'./CostDialog';import PeoplePanel from'./PeoplePanel';import Community from'./Community';
import FontChooser from'./FontChooser';
import{useReading}from'./reading';import PublishedBook from'./PublishedBook';import PublicLibrary from'./PublicLibrary';import PublishDialog from'./PublishDialog';import Shell from'./Shell';import HomePage from'./HomePage';import BookDetail from'./BookDetail';import ReaderPage from'./ReaderPage';import LibraryPage from'./LibraryPage';import Cover from'./Cover';import{PlayerBar,usePlayer}from'./Player';import{loadBookData,narrationItems,useBookData}from'./bookData';import type{CostRequest}from'./CostDialog';
import PublishedEditor from'./PublishedEditor';
import{loadDraft}from'./inline-draft.ts';
import{editorTarget,leaveVisitor,visitorRoute}from'./view-switch.ts';
import{tr}from'./i18n';
const HomeEditor=lazy(()=>import('./HomeEditor'));
const NotebookPage=lazy(()=>import('./NotebookPage'));
const AboutPage=lazy(()=>import('./AboutPage'));
const SummaryZipTab=lazy(()=>import('./SummaryZipTab'));
const ImportWizard=lazy(()=>import('./ImportWizard'));
const ReviewDialog=lazy(()=>import('./ReviewDialog'));
const NewBookWizard=lazy(()=>import('./NewBookWizard'));
import type{Source}from'./new-book';
const info_year=(_:Book)=>'';
// Routes are real paths (/library, /b/<slug>/read/c:<chapter> …), so a shared link shows its own preview. Links from
// before, with the route after a # (#/b/<slug>), still open: the address is rewritten to the path once.
function routeValue(){try{
 if(location.hash.startsWith('#/'))history.replaceState(history.state,'',location.hash.slice(1));
 return decodeURIComponent(location.pathname).replace(/\/index\.html$/,'/')||'/';}catch{return'/';}}
/** A click on a link inside the app opens its page without reloading. */
function internalPath(e:MouseEvent):string|null{
 if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return null;
 const a=(e.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null;
 if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return null;
 const href=a.getAttribute('href')||'';if(!href.startsWith('/')||href.startsWith('//'))return null;
 const u=new URL(a.href);if(u.origin!==location.origin||u.pathname.startsWith('/api/')||/\.[a-z0-9]{2,5}$/i.test(u.pathname))return null;
 return decodeURIComponent(u.pathname)+u.search;
}
export default function App(){
 const[books,setBooks]=useState<Book[]>([]),[saved,setSaved]=useState<SavedPassage[]>([]),[settings,setSettings]=useState<Settings>(loadSettings),[draft,setDraft]=useState<Settings>(settings);
 const uiLang=settings.uiLanguage||'fa',L=(text:string)=>tr(uiLang,text);
 useEffect(()=>{document.documentElement.lang=uiLang;},[uiLang]);
 const[route,setRoute]=useState(routeValue),[loading,setLoading]=useState(true),[toast,setToast]=useState(''),[error,setError]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
 const[reading,setReading]=useReading();
 const[settingsOpen,setSettingsOpen]=useState(false),[importOpen,setImportOpen]=useState(false),[importTab,setImportTab]=useState(0);
 const[bookSummaryOpen,setBookSummaryOpen]=useState(false),[reportVersion,setReportVersion]=useState(0),[covers,setCovers]=useState<Record<string,string>>({});
 const[title,setTitle]=useState(''),[text,setText]=useState(''),[url,setUrl]=useState(''),[importMessage,setImportMessage]=useState(''),[importError,setImportError]=useState('');
 const[evidence,setEvidence]=useState<{block:Block;text:string;chapter:Chapter}|null>(null),[sourceUrl,setSourceUrl]=useState('');
 const[editing,setEditing]=useState<Book|null>(null),[splits,setSplits]=useState<Record<string,string>>({}),[deleting,setDeleting]=useState<Book|null>(null);
 const[account,setAccount]=useState<Account|null>(null),[appConfig,setAppConfig]=useState<AppConfig|null>(),[accountOpen,setAccountOpen]=useState(false),[costRequest,setCostRequest]=useState<CostRequest|null>(null);
 const role=account?.role||'reader',isEditor=role==='owner'||role==='editor';
 // Editors can look at the site as a visitor would without signing out.
 // The switch remembers where it came from (session only), so "Back to editing" returns to the same book and chapter.
 const visitMark=useRef<{from:string;to:string}|null>((()=>{try{const v=JSON.parse(sessionStorage.getItem('inkling-as-visitor')||'null');return v&&typeof v.from==='string'&&typeof v.to==='string'?v:null;}catch{return null;}})());
 const[asVisitor,setAsVisitor]=useState(!!visitMark.current),canEdit=isEditor&&!asVisitor;
 const previousRoute=useRef('/'),currentRoute=useRef(routeValue());
 const savedOffline=useSaved();
 const[published,setPublished]=useState<PubBook[]|null>(null),[editableBooks,setEditableBooks]=useState<PubBook[]>([]),[publishOpen,setPublishOpen]=useState(false);
 const[wizardDrafts,setWizardDrafts]=useState<WizardDraftMeta[]>([]);
 const refreshWizardDrafts=()=>listWizardDrafts().then(r=>setWizardDrafts(r.drafts)).catch(()=>setWizardDrafts([]));
 const[home,setHome]=useState<HomeConfig|null>(null),[homeOpen,setHomeOpen]=useState(false);
 useEffect(()=>{homeConfig().then(setHome).catch(()=>{});},[]);
 const refreshPublished=()=>libraryList().then(setPublished).catch(()=>setPublished(old=>old??[]));
 useEffect(()=>{refreshPublished();},[]);
 useEffect(()=>{if(canEdit)libraryMine().then(setEditableBooks).catch(()=>setEditableBooks([]));},[canEdit]);
 useEffect(()=>{if(canEdit)void refreshWizardDrafts();else setWizardDrafts([]);},[canEdit]);
 const[summary,setSummary]=useState<Summary|null>(null),[generating,setGenerating]=useState(false),[generationError,setGenerationError]=useState('');
 const fileInput=useRef<HTMLInputElement>(null),searchInput=useRef<HTMLInputElement>(null),abort=useRef<AbortController|null>(null);
 const mobile=useMediaQuery('(max-width:899px)');
 // /  home · /library · /saved · /book/:id detail · /read/:id[/section] reader
 // The link in the confirmation email opens /verify/<email>/<code>: confirm, sign in and go home.
 useEffect(()=>{const m=route.match(/^\/verify\/([^/]+)\/(\d{4,12})$/);if(!m)return;verifyEmail(decodeURIComponent(m[1]),m[2]).then(a=>{setAccount(a);setToast('Email confirmed. Welcome to Osareh.');navigate('/');}).catch(e=>{setToast(e instanceof Error?e.message:'That link did not work.');setAccountOpen(true);navigate('/');});},[route]);
 const parts=route.split('/'),isDetail=parts[1]==='book',isRead=parts[1]==='read',isReader=isDetail||isRead,isSaved=route==='/saved',isWorkspace=route==='/workspace',isPublishedEditor=parts[1]==='edit',isLibrary=parts[1]==='library',isPub=parts[1]==='b',pubSlug=parts[2]||'',pubRead=parts[3]==='read',pubSection=pubRead?decodeURIComponent(parts[4]||''):'';
 const readSection=isRead?decodeURIComponent(parts[3]||''):'';
 const active=isReader?books.find(b=>b.id===parts[2]):undefined;
 const chapter=active?.chapters[Math.min(active.chapterIndex,active.chapters.length-1)];
 const model=account?.key?.model||'',price=effectivePrice(account?.key);
 const key=active&&chapter?summaryKey(active.id,active.hash,chapter,settings,model):'';
 const passages=chapter?selectedPassages(chapter,settings.depth):[];
 const[pick,setPick]=useState('');
 const data=useBookData(active,settings,model,reportVersion,pick||undefined);
 const player=usePlayer(()=>setAccountOpen(true));
 // The new-book wizard; a whole book goes through the prompt wizard first and comes back to it with its summaries.
 const[newBook,setNewBook]=useState<{initial:Source|null;cover:Blob|null;resumeDraftId?:string|null}|null>(null),fromWizard=useRef(false);
 const[wizard,setWizard]=useState<number|null>(null),[reviewOpen,setReviewOpen]=useState(false),[review,setReview]=useState<LocalReview|null>(null);
 useEffect(()=>{setReview(null);if(!active)return;let live=true;store.review(active.id).then(r=>{if(live)setReview(r||null);}).catch(()=>{});return()=>{live=false;};},[active?.id]);
 // Quiet, near-monochrome themes: ink-colored buttons, one warm accent for links and selection.
 const theme=useMemo(()=>{const night=settings.theme==='night',ink=night?'#e6ecee':'#1c2528',sepia=settings.theme==='sepia',paper=night?'#121617':settings.theme==='white'?'#ffffff':sepia?'#f4ead6':'#f6f6f4';return createTheme({palette:{mode:night?'dark':'light',primary:{main:night?'#6cc3d1':'#256673',contrastText:night?'#0b1d21':'#fff'},secondary:{main:night?'#6cc3d1':'#256673'},error:{main:night?'#ff8a80':'#b3261e'},background:{default:paper,paper:night?'#1b2124':sepia?'#fbf4e6':'#ffffff'},text:{primary:ink,secondary:night?'#9aa8ac':'#5d686c'},divider:night?'#2c3438':'#dfe5e6'},typography:{fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI','Vazirmatn Variable',sans-serif",button:{textTransform:'none',fontWeight:500,letterSpacing:0}},shape:{borderRadius:12},components:{
  MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{borderRadius:980,minHeight:40,paddingInline:18},sizeSmall:{minHeight:34}}},
  MuiIconButton:{styleOverrides:{root:{width:44,height:44},sizeSmall:{width:32,height:32}}},MuiChip:{styleOverrides:{root:{borderRadius:8}}},
  MuiDialog:{styleOverrides:{paper:{borderRadius:22,backgroundImage:'none'}}},MuiDrawer:{styleOverrides:{paper:{backgroundImage:'none'}}},MuiPopover:{styleOverrides:{paper:{backgroundImage:'none'}}},MuiMenu:{styleOverrides:{paper:{backgroundImage:'none',borderRadius:14}}},
  MuiOutlinedInput:{styleOverrides:{root:{borderRadius:10}}},MuiTab:{styleOverrides:{root:{textTransform:'none',minHeight:48,fontWeight:500}}},
  MuiToggleButtonGroup:{styleOverrides:{root:{background:night?'#263034':'rgba(28,37,40,.07)',borderRadius:10,padding:2,gap:2}}},
  MuiToggleButton:{styleOverrides:{root:{border:0,borderRadius:'8px !important',textTransform:'none',fontWeight:500,color:ink,paddingBlock:5,paddingInline:12,'&.Mui-selected,&.Mui-selected:hover':{background:night?'#3a474c':'#ffffff',color:ink,boxShadow:'0 1px 2px rgba(0,0,0,.12)'}}}}
 }});},[settings.theme]);
 useEffect(()=>{
  let live=true;Promise.all([store.books(),store.passages()]).then(async([list,quotes])=>{if(!list.length&&!localStorage.getItem('summ-seeded')){await store.saveBook(demoBook);list=[demoBook];localStorage.setItem('summ-seeded','true');}if(live){setBooks(list);setSaved(quotes);setLoading(false);for(const b of list)store.cover(b.id).then(c=>{if(c&&live)setCovers(old=>({...old,[b.id]:URL.createObjectURL(c.blob)}));}).catch(()=>{});}}).catch(()=>{if(live){setError('Please allow browser site storage to save your library.');setLoading(false);}});
  const change=()=>{const next=routeValue();if(next===currentRoute.current)return;previousRoute.current=currentRoute.current;currentRoute.current=next;setRoute(next);setEvidence(null);window.scrollTo(0,0);};const shortcut=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();searchInput.current?.focus();}};
  window.addEventListener('hashchange',change);window.addEventListener('popstate',change);window.addEventListener('keydown',shortcut);
  return()=>{live=false;window.removeEventListener('hashchange',change);window.removeEventListener('popstate',change);window.removeEventListener('keydown',shortcut);};
 },[]);
 useEffect(()=>{const root=document.documentElement;root.dataset.mode=settings.theme==='night'?'dark':'light';root.dataset.theme=settings.theme;},[settings.theme]);
 useEffect(()=>{let live=true;config().then(c=>{if(live)setAppConfig(c);}).catch(()=>{if(live)setAppConfig(null);});me().then(a=>{if(live)setAccount(a);}).catch(()=>{});return()=>{live=false;};},[]);
 useEffect(()=>{let live=true;setSummary(null);setGenerationError('');abort.current?.abort();setGenerating(false);if(key)store.summary(key).then(s=>{if(live)setSummary(s||null);}).catch(()=>{});return()=>{live=false;abort.current?.abort();};},[key]);
 useEffect(()=>{let live=true;let objectUrl='';setSourceUrl('');if(active)store.file(active.id).then(b=>{if(b&&live){objectUrl=URL.createObjectURL(b);setSourceUrl(objectUrl);}}).catch(()=>{});return()=>{live=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[active?.id]);
 const navigate=(path:string)=>{let to=path.startsWith('/')?path:'/'+path;try{to=decodeURI(to);}catch{/* keep as is */}if(to!==decodeURIComponent(location.pathname))history.pushState(null,'',encodeURI(to));window.dispatchEvent(new PopStateEvent('popstate'));};
 useEffect(()=>{const click=(e:MouseEvent)=>{const to=internalPath(e);if(to===null)return;e.preventDefault();navigate(to);};document.addEventListener('click',click);return()=>document.removeEventListener('click',click);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 useEffect(()=>{accountChanged();},[account]);
 const audioEnv={hasKey:!!account?.voice,hasGoogleKey:!!account?.key,defaultVoice:account?.voice?.option||'',onAccount:()=>setAccountOpen(true),onVoice:setAccount};
 const afterSave=()=>{refreshPublished();libraryMine().then(setEditableBooks).catch(()=>{});};
 // Switching views keeps the book (and chapter) in view. It only navigates when the page itself does not exist for the other view.
 function toggleVisitor(){
  const save=(v:typeof visitMark.current)=>{visitMark.current=v;try{if(v)sessionStorage.setItem('inkling-as-visitor',JSON.stringify(v));else sessionStorage.removeItem('inkling-as-visitor');}catch{/* private mode */}};
  if(!asVisitor){
   const to=visitorRoute(route,{published:[...editableBooks,...(published||[])],local:books});
   save({from:route,to});setAsVisitor(true);
   // Drafts are kept on this device; visitors only ever see what was saved.
   const here=parts[1]==='edit'?parts[2]:[...editableBooks,...(published||[])].find(b=>parts[1]==='b'&&b.slug===parts[2])?.id;
   if(here&&loadDraft(here))setToast(L('Your edits stay on this device; visitors see the saved text'));
   if(to!==route)navigate(to);
  }else{
   const back=leaveVisitor(route,visitMark.current);
   save(null);setAsVisitor(false);
   if(back)navigate(back);
  }
 }
 // A reload in visitor view on an editor-only page lands on its visitor page, not on a silent home page.
 useEffect(()=>{if(asVisitor&&isEditor&&parts[1]==='edit')navigate(visitorRoute(route,{published:[...editableBooks,...(published||[])],local:books}));},[asVisitor,isEditor,route,editableBooks,published]);
 function preferences(patch:Partial<Settings>){const next={...settings,...patch};setSettings(next);try{saveSettings(next);}catch{setToast('Could not save preferences on this device.');}}
 function openSettings(){setDraft(settings);setSettingsOpen(true);}
 // A 401 means the session ended; 412 means no key yet. Both are fixed in the account sheet.
 function needsAccount(e:unknown){if(e instanceof ApiError&&(e.status===401||e.status===412)){if(e.status===401)setAccount(null);setAccountOpen(true);return true;}return false;}
 async function setCover(id:string,blob:Blob,source:'file'|'online',url?:string){if(await store.saveCover(id,blob,source,url))setCovers(old=>{if(old[id])URL.revokeObjectURL(old[id]);return{...old,[id]:URL.createObjectURL(blob)};});}
 // After import: take the cover from the file when it has one, otherwise from public book records.
 async function enrich(b:Book,file?:File){
  try{
   const own=file?await extractCover(file,file.name):undefined;if(own)await setCover(b.id,own,'file');
   if(b.demo)return;const info=await store.saveInfo(b.id,await bookInfo(b.title,b.author==='Author not supplied'?'':b.author));
   const url=info.covers[0];if(!own&&url)await setCover(b.id,await coverImage(url),'online',url);
  }catch{}
 }
 // Re-reads the stored original with the current importer, keeping the book's identity and reading position.
 async function rebuild(b:Book){
  const file=await store.file(b.id);if(!file)throw Error('The original file is not on this device. Remove the book and add it again.');
  const fresh=await importFile(new File([file],'source.'+(b.format==='EPUB'?'epub':'pdf')),()=>{});
  await updateBook({...fresh,id:b.id,title:b.title,author:b.author==='Author not supplied'?fresh.author:b.author,addedAt:b.addedAt,lastRead:b.lastRead,color:b.color,chapterIndex:0,completed:[]});
  setToast('Re-read the book with cleaner text extraction.');
 }
 async function updateBook(b:Book){await store.saveBook(b);setBooks(items=>items.map(x=>x.id===b.id?b:x));}
 async function openBook(b:Book){try{await updateBook({...b,lastRead:Date.now()});navigate('/book/'+b.id);}catch{setToast('Could not save reading progress.');}}
 async function chooseChapter(index:number){if(!active)return;try{await updateBook({...active,chapterIndex:index,lastRead:Date.now()});setEvidence(null);}catch{setToast('Could not save chapter position.');}}
 // Opens the reader at a chapter (or a study-guide section) from the book page or home.
 async function readBook(b:Book,index?:number,section?:string){
  try{await updateBook({...b,chapterIndex:index??b.chapterIndex,lastRead:Date.now()});}catch{setToast('Could not save reading progress.');}
  navigate('/read/'+b.id+(section?'/'+encodeURIComponent(section):''));
 }
 // Narration plays the overview, then each summarized chapter, from wherever you start.
 async function listen(b:Book,chapterId?:string){
  if(!account){setAccountOpen(true);return;}
  const d=b.id===active?.id?data:await loadBookData(b,settings,model);
  const items=narrationItems(b,d);
  if(!items.length){setToast('Summarize a chapter first, then you can listen to it.');return;}
  const language=d.report?.language||Object.values(d.summaries)[0]?.language||settings.language;
  const engine=settings.engine==='elevenlabs'&&account.voice?'elevenlabs':'offline';
  player.load(b,items,language,engine,chapterId);
 }
 // Imported summaries join the normal chapter list: the book switches to their language and opens on its chapters.
 async function saveVersions(versions:ImportedVersion[],chapters?:Chapter[]){
  if(!active||!versions.length)return;
  if(chapters)await updateBook({...active,chapters,chapterIndex:0,completed:[],importVersion:Math.max(active.importVersion||1,2)});
  await store.saveImports(active.id,versions,!!chapters);
  const next={...settings,language:versions[0].language};setSettings(next);saveSettings(next);setDraft(next);setPick(versions[0].type);setReportVersion(v=>v+1);setWizard(null);
  if(fromWizard.current){
   fromWizard.current=false;const fresh=chapters?{...active,chapters,chapterIndex:0,completed:[]}:active;
   const d=await loadBookData(fresh,next,model);const cover=(await store.cover(active.id).catch(()=>undefined))?.blob||null;
   setNewBook({initial:{book:fresh,versions,data:d,images:versions.flatMap(v=>v.images||[]),cover:null},cover});return;
  }
  navigate('/book/'+active.id);setToast(versions.length===1?'Summary added: '+versions[0].label+'.':versions.length+' summaries added.');
 }
 function beginImport(){setImportError('');if(canEdit)setNewBook({initial:null,cover:null});else setImportOpen(true);}
 // A finished summary becomes a book of its own, and the Publish dialog opens as soon as its data is ready.
 const[pendingPublish,setPendingPublish]=useState('');
 useEffect(()=>{if(pendingPublish&&active?.id===pendingPublish&&data.loaded&&data.versions.length){setPendingPublish('');setPublishOpen(true);}},[pendingPublish,active?.id,data.loaded,data.versions.length]);
 async function createFromSummary(b:Book,versions:ImportedVersion[],cover?:Blob){
  await store.saveBook(b);await store.saveImports(b.id,versions,true);
  const next={...settings,language:versions[0].language};setSettings(next);saveSettings(next);setDraft(next);
  setBooks(items=>[b,...items]);setReportVersion(v=>v+1);if(cover)await setCover(b.id,cover,'file');else enrich(b);setImportOpen(false);navigate('/book/'+b.id);setPendingPublish(b.id);
 }
 async function addBook(b:Book,file?:File){
  const old=books.find(x=>x.hash===b.hash);if(old){setImportOpen(false);await openBook(old);setToast('This source is already in your library.');return;}
  await store.saveBook(b);if(file)try{await store.saveFile(b.id,file);}catch(e){await store.deleteBook(b.id);throw e;}
  setBooks(items=>[b,...items]);enrich(b,file);setImportOpen(false);setTitle('');setText('');setUrl('');navigate('/book/'+b.id);if(canEdit)setWizard(0);else setToast('Source added.');
 }
 async function handleFile(file:File){setImportError('');setImportMessage('Opening your file…');let stage='Opening file';try{const book=await importFile(file,message=>{stage=message;setImportMessage(message);});stage='Saving source';await addBook(book,file);}catch(e){console.error('Summ file import failed during '+stage,e);setImportError(e instanceof Error&&e.message?e.message:'Could not import this file. Check browser site storage permissions and available space, then try again.');}finally{setImportMessage('');if(fileInput.current)fileInput.current.value='';}}
 async function importOther(){setImportError('');setImportMessage('Reading your source…');try{if(importTab===2)await addBook(await textBook(text,title));else{if(!account){setImportError('Sign in to import links.');setAccountOpen(true);return;}const r=await importUrl(url);const b=await textBook(r.text,title||r.title,'','WEB');b.url=r.url;b.category='article';b.warnings=r.warnings;await addBook(b);}}catch(e){if(!needsAccount(e))setImportError((e as Error).message);}finally{setImportMessage('');}}
 async function bookmark(block:Block,wording:string,c:Chapter){
  if(!active)return;const id=active.id+':'+block.id+':'+wording;const old=saved.find(p=>p.id===id);
  try{if(old){await store.deletePassage(id);setSaved(items=>items.filter(p=>p.id!==id));setToast('Passage removed from saved.');}
  else{const p:SavedPassage={id,bookId:active.id,chapterId:c.id,blockId:block.id,title:active.title,chapterTitle:c.title,text:wording,location:block.location,savedAt:Date.now()};await store.savePassage(p);setSaved(items=>[p,...items]);setToast('Passage saved with its source.');}}catch{setToast('Could not save this passage. Check available device storage.');}
 }
 function generate(){
  if(!active||!chapter||generating)return;if(!account?.key){setAccountOpen(true);return;}
  setCostRequest({title:'Summarize this chapter',estimate:estimateChapter(chapter,settings),note:'Saved on this device, so reopening it later is free.',run:()=>runGenerate(chapter,key)});
 }
 async function runGenerate(target:Chapter,cacheKey:string){
  const controller=new AbortController();abort.current=controller;setGenerating(true);setGenerationError('');
  try{const result=await summarizeChapter(target,settings.depth,part=>summarize(settings,part,controller.signal),(title,sections)=>composeSummary(settings,title,sections,'chapter',controller.signal));if(!controller.signal.aborted){await store.saveSummary(cacheKey,result);setSummary(result);setReportVersion(v=>v+1);const spent=usageCost(result.usage,price);setToast('Summary ready'+(spent!=null?' · cost '+money(spent):'')+'. Open a reference to check the source.');}}
  catch(e){if(!controller.signal.aborted&&!needsAccount(e))setGenerationError((e as Error).message);}finally{if(!controller.signal.aborted)setGenerating(false);}
 }
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setToast('Copied to clipboard.');}catch{setToast('Clipboard unavailable. Select the passage to copy it.');}}
 function exportNotes(){
  if(!active||!chapter)return;let value=markdownExport(active,chapter,passages);
  if(summary)value='# '+active.title+'\n\n## '+chapter.title+'\n\n'+summary.paragraphs.map(p=>p.text+'\n\n'+p.evidence_ids.map(id=>{const b=chapter.blocks.find(b=>b.id===id);return b?'['+b.location+'] '+b.text:'';}).join('\n\n')).join('\n\n')+'\n\nSource version: '+active.hash;
  const link=URL.createObjectURL(new Blob([value],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=link;a.download=active.title.replace(/[^\p{L}\p{N}\s-]/gu,'').slice(0,100)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(link),1000);
 }
  const view=loading?<div className="center-state"><CircularProgress/><p>Opening your library…</p></div>
  :isReader&&!active?<div className="empty-state"><h2>This book is not on this device.</h2><Button onClick={()=>navigate('/')}>Return to library</Button></div>
  :isDetail&&active&&chapter?<BookDetail key={active.id} book={active} cover={covers[active.id]||''} data={data} saved={saved} onCover={(blob,source,url)=>setCover(active.id,blob,source,url)} onCreate={()=>setBookSummaryOpen(true)} onRead={(i,section)=>readBook(active,i,section)} onListen={id=>listen(active,id)} onExport={exportNotes} onEditContents={()=>{setEditing(structuredClone(active));setSplits({});}} onRebuild={()=>rebuild(active)} onAccount={()=>setAccountOpen(true)} onBack={()=>navigate('/workspace')} onPublish={canEdit?()=>setPublishOpen(true):undefined} review={review?.review||null} reviewApproved={!!review?.approved} onReview={canEdit?()=>setReviewOpen(true):undefined} onImport={canEdit?()=>setWizard(0):undefined} onVersion={id=>{const v=data.versions.find(x=>x.id===id);if(!v)return;setPick(v.type);if(v.language!==settings.language)preferences({language:v.language});}}/>
  :isSaved?<div className="saved-page"><div className="page-heading"><div className="eyebrow">WORTH KEEPING</div><h1>Ideas to come back to.</h1><p>Your saved passages, with their sources close by.</p></div><div className="saved-grid">{saved.filter(p=>(p.text+' '+p.title).toLowerCase().includes(query.toLowerCase())).map(p=><article className="saved-card" key={p.id}><BookmarkRounded/><blockquote dir="auto">{p.text}</blockquote><div className="saved-source"><strong>{p.title}</strong><span>{p.chapterTitle} · {p.location}</span></div><div className="saved-actions"><Button onClick={async()=>{const b=books.find(b=>b.id===p.bookId);if(b){const index=b.chapters.findIndex(c=>c.id===p.chapterId);await openBook({...b,chapterIndex:Math.max(0,index)});}}}>Open source <ArrowForwardRounded fontSize="small"/></Button><IconButton aria-label="Copy saved passage" onClick={()=>copy(p.text+'\n\n'+p.title+' — '+p.location)}><ContentCopyRounded fontSize="small"/></IconButton><IconButton aria-label="Remove saved passage" onClick={()=>store.deletePassage(p.id).then(()=>setSaved(items=>items.filter(x=>x.id!==p.id))).catch(()=>setToast('Could not remove passage.'))}><DeleteOutlineRounded fontSize="small"/></IconButton></div></article>)}</div>{!saved.length&&<div className="empty-state"><BookmarkBorderRounded/><h2>Keep the words that stay with you.</h2><p>Save a passage while reading. Its original wording and location will be waiting here.</p><Button onClick={()=>navigate('/')}>Explore your library</Button></div>}</div>
  :isPub&&!pubRead?<PublishedBook owner={isEditor?{asVisitor,onToggle:toggleVisitor,editable:editableBooks.map(b=>b.id),audio:audioEnv}:undefined} onSaved={afterSave} listenOnOpen={parts[3]==='listen'} slug={pubSlug} mode="detail" section="" settings={settings} player={player} navigate={navigate} toast={setToast} onPreferences={preferences} published={published} home={home}/>
  :parts[1]==='mail'&&(parts[2]==='confirm'||parts[2]==='unsubscribe')&&parts[3]?<MailPage kind={parts[2]} token={parts[3]} lang={uiLang} navigate={navigate}/>
  :route==='/notebook'?<Suspense fallback={null}><NotebookPage lang={uiLang} navigate={navigate}/></Suspense>
  :route==='/about'?<Suspense fallback={null}><AboutPage lang={uiLang} navigate={navigate}/></Suspense>
  :route==='/mailing'&&role==='owner'?<MailingAdmin books={editableBooks} onBack={()=>navigate('/')} toast={setToast}/>
  :isLibrary?<PublicLibrary lang={uiLang} query={query} onClear={()=>setQuery('')} listening={parts[2]==='listen'} category={parts[2]==='c'?decodeURIComponent(parts[3]||''):undefined} only={parts[2]==='saved'?savedOffline.map(b=>b.id):undefined} onCategory={id=>navigate(id?'/library/c/'+id:'/library')} books={published} loading={false} canEdit={canEdit} onOpen={b=>navigate('/b/'+b.slug+(parts[2]==='listen'?'/listen':''))} onWorkspace={()=>navigate('/workspace')}/>
  :isPublishedEditor&&canEdit?<PublishedEditor key={parts[2]||''} bookId={parts[2]||''} language={uiLang} initialTab={editorTarget(parts).tab} focusChapter={editorTarget(parts).chapter} backToBook={previousRoute.current.startsWith('/b/')} onBack={()=>navigate(previousRoute.current.startsWith('/b/')?previousRoute.current:'/workspace')} onViewPage={chapterId=>{const to=visitorRoute('/edit/'+parts[2]+(chapterId?'/chapters/'+chapterId:''),{published:[...editableBooks,...(published||[])],local:books});if(to==='/library'){setToast(L('This book is not public, so it has no page to view.'));return;}navigate(to);}} onSaved={()=>{refreshPublished();libraryMine().then(setEditableBooks).catch(()=>{});}} audioEnv={audioEnv} onAccount={()=>setAccountOpen(true)}/>
  :isWorkspace&&canEdit?<LibraryPage books={books} published={editableBooks} drafts={wizardDrafts} language={uiLang} covers={covers} filter={filter} query={query} onFilter={setFilter} onOpen={openBook} onOpenPublished={b=>navigate('/b/'+b.slug)} onEditPublished={b=>navigate('/edit/'+b.id)} onAdd={beginImport} onResumeDraft={id=>setNewBook({initial:null,cover:null,resumeDraftId:id})} onDeleteDraft={async id=>{if(!confirm(uiLang==='fa'?'این پیش‌نویس ناتمام حذف شود؟':'Delete this unfinished draft?'))return;try{await deleteWizardDraft(id);await refreshWizardDrafts();}catch(e){setToast(e instanceof Error?e.message:'Could not delete draft.');}}} canSearchBooks={!!appConfig} onRemove={setDeleting} onClear={()=>{setQuery('');setFilter('all');}}/>
  :<HomePage account={account} mailEnabled={!!appConfig?.email} isOwner={role==='owner'} config={home} onEditHome={()=>setHomeOpen(true)} lang={uiLang} published={published} canEdit={canEdit} onOpenPublished={b=>navigate('/b/'+b.slug)} books={books} covers={covers} saved={saved} onRead={b=>readBook(b)} onOpen={openBook} onListen={b=>listen(b)} onAdd={beginImport} navigate={navigate}/>;
 return <ThemeProvider theme={theme}><CssBaseline/><a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content')?.focus();}}>{L('Skip to content')}</a>
 <div className={player.state?'has-player':''}>
 {error&&<Alert severity="error">{error}</Alert>}
 {isRead&&active&&chapter&&!loading?<ReaderPage key={active.id} book={active} chapter={chapter} section={readSection} settings={settings} account={account} price={price} saved={saved} data={data} summary={summary} generating={generating} generationError={generationError} onPreferences={preferences} onGenerate={generate} onCancel={()=>{abort.current?.abort();setGenerating(false);}} onBookmark={bookmark} onEvidence={(block,text,c)=>setEvidence({block,text,chapter:c})} onChoose={async i=>{await chooseChapter(i);navigate('/read/'+active.id);}} onSection={section=>navigate('/read/'+active.id+'/'+encodeURIComponent(section))} onBack={()=>navigate('/book/'+active.id)} onHome={()=>navigate('/')} cover={covers[active.id]} onListen={id=>listen(active,id)} onCreate={()=>setBookSummaryOpen(true)}/>
 :isPub&&pubRead&&!loading?<PublishedBook owner={isEditor?{asVisitor,onToggle:toggleVisitor,editable:editableBooks.map(b=>b.id),audio:audioEnv}:undefined} onSaved={afterSave} key={pubSlug} slug={pubSlug} mode="read" section={pubSection} settings={settings} player={player} navigate={navigate} toast={setToast} onPreferences={preferences} published={published} home={home}/>
 :<Shell books={published} lang={uiLang} onLanguage={lang=>preferences({uiLanguage:lang})} ref={searchInput} route={route} isEditor={isEditor} asVisitor={asVisitor&&isEditor} onToggleVisitor={toggleVisitor} account={account} query={query} onQuery={value=>{setQuery(value);if(!isLibrary&&route!=='/workspace')navigate(canEdit?'/workspace':'/library');}} canEdit={canEdit} navigate={navigate} onAdd={beginImport} onSettings={openSettings} onAccount={()=>setAccountOpen(true)}>{view}</Shell>}
 </div>
 <PlayerBar player={player} cover={player.state?(player.state.book.id.startsWith('pub:')?'/api/library/'+player.state.book.id.slice(4)+'/cover':covers[player.state.book.id]):undefined} onOpen={chapterId=>{
  const src=player.state?.book;if(!src)return;
  if(src.id.startsWith('pub:')){navigate('/b/'+src.id.slice(4)+'/read');return;}
  const b=books.find(x=>x.id===src.id);if(b)readBook(b,chapterId?b.chapters.findIndex(c=>c.id===chapterId):undefined);}}/>
 {homeOpen&&<Suspense fallback={null}><HomeEditor config={home} books={published||[]} lang={uiLang} onClose={()=>setHomeOpen(false)} onSaved={c=>{setHome(c);setHomeOpen(false);setToast('Home page saved.');}}/></Suspense>}
 {publishOpen&&active&&<PublishDialog hasVoiceKey={!!account?.voice} hasGoogleKey={!!account?.key} onAccount={()=>setAccountOpen(true)} book={active} data={data} defaultLanguage={settings.language} defaultType={settings.depth} onClose={()=>setPublishOpen(false)} onPublished={p=>{updateBook({...active,published:p});refreshPublished();libraryMine().then(setEditableBooks).catch(()=>{});}} onUnpublished={()=>{updateBook({...active,published:undefined});refreshPublished();libraryMine().then(setEditableBooks).catch(()=>{});}}/>}
 {reviewOpen&&active&&<Suspense fallback={null}><ReviewDialog book={active} year={String(info_year(active))} initial={review} language={settings.language} onClose={()=>setReviewOpen(false)} onAccount={()=>setAccountOpen(true)} onSave={async v=>{await store.saveReview(active.id,v);setReview(v);setReviewOpen(false);setToast(v.approved?'Reception approved. It appears when you publish.':'Draft saved.');}}/></Suspense>}
 {newBook&&<Suspense fallback={null}><NewBookWizard hasKey={!!account?.key} hasVoiceKey={!!account?.voice} initial={newBook.initial} initialCover={newBook.cover} resumeDraftId={newBook.resumeDraftId} onAccount={()=>setAccountOpen(true)} onClose={()=>{setNewBook(null);void refreshWizardDrafts();}}
  onWholeBook={file=>{setNewBook(null);fromWizard.current=true;setImportOpen(true);setImportTab(0);void handleFile(file);}} onOtherSource={()=>{setNewBook(null);setImportTab(1);setImportOpen(true);}}
  onPublished={b=>{const local=newBook.initial?.book;if(local&&books.some(x=>x.id===local.id))void updateBook({...local,published:{id:b.id,slug:b.slug,visibility:b.visibility,at:Date.now()}});refreshPublished();libraryMine().then(setEditableBooks).catch(()=>{});void refreshWizardDrafts();}}
  onOpen={slug=>{setNewBook(null);navigate('/b/'+slug);}} onEdit={id=>{setNewBook(null);navigate('/edit/'+id);}}/></Suspense>}
 {wizard!==null&&active&&<Suspense fallback={null}><ImportWizard book={active} language={settings.language} existing={data.versions} canGenerate={!!account?.key} startAt={wizard} onClose={()=>{setWizard(null);fromWizard.current=false;}} onSave={saveVersions} onGenerate={()=>{setWizard(null);setBookSummaryOpen(true);}}/></Suspense>}
 <Dialog open={importOpen} onClose={()=>{if(!importMessage)setImportOpen(false);}} fullWidth maxWidth="sm" aria-labelledby="import-title"><DialogTitle id="import-title" className="dialog-heading"><span>Add something worth reading</span><IconButton aria-label="Close import" disabled={!!importMessage} onClick={()=>setImportOpen(false)}><CloseRounded/></IconButton></DialogTitle><DialogContent><p className="dialog-lead">A book, an article, a few pages of ideas. Start with the source.</p><Tabs value={importTab} onChange={(_,v)=>{setImportTab(v);setImportError('');}} aria-label="Source type"><Tab label="Upload file" icon={<FileUploadOutlined/>} iconPosition="start"/><Tab label="Link" icon={<LinkRounded/>} iconPosition="start"/><Tab label="Paste text" icon={<EditOutlined/>} iconPosition="start"/><Tab label="Summary ZIP" icon={<FolderZipOutlined/>} iconPosition="start"/></Tabs>
 {importTab===3?<Suspense fallback={<LinearProgress/>}><SummaryZipTab busy={false} onCreate={createFromSummary}/></Suspense>:importTab===0?<><input ref={fileInput} type="file" hidden accept=".pdf,.epub,.txt,.md,.html,.htm,.srt,.vtt" onChange={e=>{if(e.target.files?.[0])handleFile(e.target.files[0]);}}/><ButtonBase className="upload-zone" disabled={!!importMessage} onClick={()=>fileInput.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!importMessage&&e.dataTransfer.files[0])handleFile(e.dataTransfer.files[0]);}}><span className="upload-icon"><FileUploadOutlined/></span><strong>Choose a file or drop it here</strong><span>PDF, EPUB, TXT, Markdown, HTML, SRT or VTT</span><small>Up to 50 MB · Text-based PDFs · DRM-free EPUBs</small></ButtonBase><div className="small-note"><LockOutlined fontSize="small"/><span>Files are read in your browser and saved on this device. AI generation sends the selected chapter to your server.</span></div></>:<div className="import-form">{importTab===1?<><TextField fullWidth autoFocus label="Source URL" placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)}/><Alert severity="info">Links use your processing server. For YouTube, upload or paste a transcript. A book preview only supplies preview text.</Alert></>:null}<TextField fullWidth autoFocus={importTab===2} label={importTab===2?'Source title':'Title (optional)'} value={title} onChange={e=>setTitle(e.target.value)}/>{importTab===2&&<TextField fullWidth multiline minRows={8} maxRows={16} label="Source text" placeholder="Paste a chapter, article, or transcript. Use # headings to organize sections." value={text} onChange={e=>setText(e.target.value)} slotProps={{htmlInput:{maxLength:12*1024*1024}}}/>}<Button variant="contained" disabled={!!importMessage||!(importTab===2?text.trim():url.trim())} onClick={importOther}>{importTab===2?'Add to library':'Import link'}</Button></div>}
 {importMessage&&<div className="import-progress" role="status"><LinearProgress/><p>{importMessage}</p></div>}{importError&&<Alert severity="error" sx={{mt:2}}>{importError}{importTab===1&&!account&&<Button onClick={()=>setAccountOpen(true)}>Sign in</Button>}</Alert>}</DialogContent></Dialog>
 <Dialog open={settingsOpen} onClose={()=>setSettingsOpen(false)} fullWidth maxWidth="sm" aria-labelledby="settings-title"><DialogTitle id="settings-title" className="dialog-heading"><span>{L('Make this space yours')}</span><IconButton aria-label={L('Close settings')} onClick={()=>setSettingsOpen(false)}><CloseRounded/></IconButton></DialogTitle><DialogContent><p className="dialog-lead">{L('Your pace, your language, your way of reading.')}</p><div className="settings-grid"><TextField select label={L('Default depth')} value={draft.depth} onChange={e=>setDraft({...draft,depth:e.target.value as Settings['depth']})}>{Object.entries(depthLabels).map(([v,l])=><MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField><TextField select label={L('Output language')} value={draft.language} onChange={e=>setDraft({...draft,language:e.target.value})}>{languages.map(l=><MenuItem key={l.code} value={l.code}>{l.label}</MenuItem>)}</TextField></div><TextField fullWidth type="number" label={L('Reading text size (16–26 px)')} value={draft.fontSize} sx={{mt:3}} slotProps={{htmlInput:{min:16,max:26}}} onChange={e=>setDraft({...draft,fontSize:Math.max(16,Math.min(26,Number(e.target.value)||19))})}/><p className="font-preview" style={{fontSize:draft.fontSize}}>{uiLang==='fa'?'هر صفحه، فرصتی برای فهمیدن بیشتر است.':'Leave room for a little more understanding.'}</p><ToggleButtonGroup fullWidth exclusive value={draft.theme} onChange={(_,v)=>{if(v)setDraft({...draft,theme:v});}}><ToggleButton value="paper">{L('Paper')}</ToggleButton><ToggleButton value="white">{L('White')}</ToggleButton><ToggleButton value="sepia">{L('Sepia')}</ToggleButton><ToggleButton value="night">{L('Night')}</ToggleButton></ToggleButtonGroup><Divider sx={{my:3}}/><h3 className="settings-section-title">{L('Fonts')}</h3><div className="look settings-fonts" dir={uiLang==='fa'?'rtl':'ltr'}><FontChooser lang={uiLang} reading={reading} onChange={setReading}/></div><Divider sx={{my:3}}/><h3 className="settings-section-title"><AutoAwesomeRounded fontSize="small"/> {L('AI study companion')}</h3><p className="settings-help">{L('Ask follow-up questions about the chapter you are reading. Use your own Claude, ChatGPT or Gemini key.')}</p><AiKeyForm lang={uiLang} account={account?.key?{model:account.key.model,hint:account.key.hint}:null}/><VoiceKeyField lang={uiLang} account={!!account?.voice}/><Divider sx={{my:3}}/>{canEdit&&<><h3 className="settings-section-title">Narration voice</h3><ToggleButtonGroup fullWidth exclusive value={draft.engine||'offline'} onChange={(_,v)=>{if(v)setDraft({...draft,engine:v});}}><ToggleButton value="offline">Offline · free</ToggleButton><ToggleButton value="elevenlabs" disabled={!account?.voice}>ElevenLabs · your key</ToggleButton></ToggleButtonGroup><p className="settings-help">{account?.voice?'ElevenLabs is billed to your own plan, about $0.10 per 1,000 characters.':'Add an ElevenLabs key under Account to use it.'}</p><Divider sx={{my:3}}/><h3 className="settings-section-title"><AutoAwesomeRounded fontSize="small"/> AI summaries</h3><p className="settings-help">Summaries, translations, and internal analysis run on your own Gemini key, billed to you. Original-passage reading works without it.</p><Button variant="outlined" onClick={()=>{setSettingsOpen(false);setAccountOpen(true);}}>{account?account.key?'Account & Gemini key · …'+account.key.hint:'Add your Gemini key':'Sign in or create an account'}</Button></>}<Divider sx={{my:3}}/><Community lang={uiLang} account={account} mailEnabled={!!appConfig?.email} compact/>{role==='owner'&&<><Divider sx={{my:3}}/><PeoplePanel/></>}<div className="small-note"><LockOutlined fontSize="small"/><span>{L('Storage is local to this browser and site address. Export notes before clearing site data. Check AI output against its source.')}</span></div></DialogContent><DialogActions sx={{px:3,pb:3}}><Button onClick={()=>setSettingsOpen(false)}>{L('Cancel')}</Button><Button variant="contained" onClick={()=>{preferences(draft);setSettingsOpen(false);setToast('Reading preferences saved.');}}>{L('Save preferences')}</Button></DialogActions></Dialog>
 <Drawer open={!!evidence} anchor={mobile?'bottom':'right'} onClose={()=>setEvidence(null)} slotProps={{paper:{sx:{width:mobile?'100%':480,maxHeight:mobile?'88dvh':'100%',borderRadius:mobile?'28px 28px 0 0':0}}}}>{evidence&&active&&<div className="evidence-panel"><div className="evidence-heading"><div><span className="eyebrow">FOLLOW THE EVIDENCE</span><h2>In the source</h2></div><IconButton aria-label="Close source passage" onClick={()=>setEvidence(null)}><CloseRounded/></IconButton></div><div className="evidence-source"><Cover book={active} url={covers[active.id]} className="ev-cover"/><div><strong>{active.title}</strong><span>{evidence.chapter.title}</span><span>{evidence.block.location}</span></div></div><Divider/><h3>Original passage</h3><p className="evidence-text" dir="auto">{(()=>{const i=evidence.block.text.indexOf(evidence.text);return i>=0?<>{evidence.block.text.slice(0,i)}<mark>{evidence.text}</mark>{evidence.block.text.slice(i+evidence.text.length)}</>:evidence.block.text;})()}</p><div className="evidence-actions"><Button variant="contained" startIcon={<BookmarkBorderRounded/>} onClick={()=>bookmark(evidence.block,evidence.text,evidence.chapter)}>{saved.some(p=>p.bookId===active.id&&p.blockId===evidence.block.id&&p.text===evidence.text)?'Unsave passage':'Save passage'}</Button><IconButton aria-label="Copy original passage" onClick={()=>copy(evidence.text+'\n\n'+active.title+' — '+evidence.block.location)}><ContentCopyRounded/></IconButton></div>{(()=>{const i=evidence.chapter.blocks.findIndex(b=>b.id===evidence.block.id);return [i-1,i+1].map((j,n)=>{const b=evidence.chapter.blocks[j];return b?<details className="context-details" key={b.id}><summary>{n?'Next passage':'Previous passage'}</summary><p dir="auto">{b.text}</p></details>:null;});})()}{(sourceUrl||active.url)&&<Button component="a" target="_blank" rel="noopener noreferrer" href={sourceUrl?sourceUrl+(evidence.block.page?'#page='+evidence.block.page:''):active.url}>Open original source ↗</Button>}<p className="evidence-disclaimer">Original wording from this imported source version. Extraction and supplied transcripts can contain transcription errors.</p></div>}</Drawer>
 <Dialog open={!!editing} onClose={()=>setEditing(null)} fullWidth maxWidth="sm" aria-labelledby="toc-title"><DialogTitle id="toc-title">Review the contents</DialogTitle><DialogContent><p className="dialog-lead">Rename, merge, or split sections. Original text stays intact.</p>{editing?.chapters.map((c,i)=><div className="toc-edit-row" key={c.id}><TextField fullWidth label={'Section '+(i+1)} value={c.title} onChange={e=>setEditing({...editing,chapters:editing.chapters.map(x=>x.id===c.id?{...x,title:e.target.value}:x)})}/><div className="toc-edit-actions"><Button disabled={i===editing.chapters.length-1} onClick={()=>setEditing({...editing,chapters:editing.chapters.flatMap((x,j)=>j===i?[{...x,blocks:[...x.blocks,...editing.chapters[i+1].blocks]}]:j===i+1?[]:[x])})}>Merge with next</Button>{c.blocks.length>1&&<><TextField select size="small" label="Split after" value={splits[c.id]||''} onChange={e=>setSplits({...splits,[c.id]:e.target.value})} sx={{minWidth:130}}><MenuItem value="">Choose passage</MenuItem>{c.blocks.slice(0,-1).map((b,j)=><MenuItem key={b.id} value={b.id}>{'Passage '+(j+1)}</MenuItem>)}</TextField><Button disabled={!splits[c.id]} onClick={()=>{const j=c.blocks.findIndex(b=>b.id===splits[c.id]);if(j>=0){setEditing({...editing,chapters:editing.chapters.flatMap(x=>x.id===c.id?[{...x,blocks:x.blocks.slice(0,j+1)},{id:crypto.randomUUID(),title:x.title+' (continued)',blocks:x.blocks.slice(j+1)}]:[x])});setSplits({...splits,[c.id]:''});}}}>Split</Button></>}</div></div>)}</DialogContent><DialogActions sx={{px:3,pb:2}}><Button onClick={()=>setEditing(null)}>{L('Cancel')}</Button><Button variant="contained" onClick={async()=>{if(editing){if(editing.chapters.some(c=>!c.title.trim())){setToast('Each section needs a title.');return;}try{const ids=new Set(editing.chapters.map(c=>c.id));await updateBook({...editing,chapterIndex:Math.min(editing.chapterIndex,editing.chapters.length-1),completed:editing.completed.filter(id=>ids.has(id))});setEditing(null);setSummary(null);}catch{setToast('Could not save contents.');}}}}>Save contents</Button></DialogActions></Dialog>
 <Dialog open={!!deleting} onClose={()=>setDeleting(null)} aria-labelledby="delete-title"><DialogTitle id="delete-title">Remove this source?</DialogTitle><DialogContent><p>“{deleting?.title}”, its original file, saved passages, and cached summaries will be removed from this device.</p></DialogContent><DialogActions sx={{px:3,pb:2}}><Button onClick={()=>setDeleting(null)}>Keep source</Button><Button color="error" variant="contained" onClick={async()=>{if(!deleting)return;try{await store.deleteBook(deleting.id);setBooks(items=>items.filter(b=>b.id!==deleting.id));setSaved(items=>items.filter(p=>p.bookId!==deleting.id));if(active?.id===deleting.id)navigate('/');setDeleting(null);setToast('Source and its saved data removed.');}catch{setToast('Could not remove the source.');}}}>Remove</Button></DialogActions></Dialog>
 <Snackbar open={!!toast} autoHideDuration={4500} onClose={()=>setToast('')} message={toast} action={<IconButton aria-label="Dismiss notification" color="inherit" onClick={()=>setToast('')}><CloseRounded fontSize="small"/></IconButton>}/>
 {active&&<BookSummaryDialog key={active.id} open={bookSummaryOpen} book={active} settings={settings} account={account} price={price} onConfirm={setCostRequest} onClose={()=>setBookSummaryOpen(false)} onLanguage={language=>preferences({language})} onAccountError={needsAccount} onAccount={()=>setAccountOpen(true)} onReport={()=>setReportVersion(v=>v+1)} onGuide={()=>navigate('/read/'+active.id+'/overview')} onChapterReady={id=>{if(id===chapter?.id)store.summary(key).then(value=>setSummary(value||null)).catch(()=>{});}}/>}
 <AccountDialog open={accountOpen} account={account} config={appConfig} onClose={()=>setAccountOpen(false)} onAccount={setAccount} onSignedOut={()=>{setAccount(null);setAccountOpen(false);setToast('Signed out.');}}/>
 <CostDialog request={costRequest} model={model} price={price} onClose={()=>setCostRequest(null)} onAccount={()=>{setCostRequest(null);setAccountOpen(true);}}/>
 </ThemeProvider>;
}
