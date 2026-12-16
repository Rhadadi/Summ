import{useEffect,useRef,useState}from'react';
import{addRooznameh,available,enFonts,faFonts,loadAllFonts,type Reading}from'./reading';
import{tr}from'./i18n';

function RooznamehFile({lang,label,onReady}:{lang:string;label:string;onReady:()=>void}){
 const L=(text:string)=>tr(lang,text);
 const picker=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function choose(file:File){
  setBusy(true);setError(false);
  try{await addRooznameh(file);onReady();}
  catch{setError(true);}
  finally{setBusy(false);}
 }
 return <div className="look-local-font">
  <input type="file" hidden ref={picker} accept=".ttf,font/ttf" onChange={e=>{
   const file=e.target.files?.[0];e.target.value='';if(file)void choose(file);
  }}/>
  <button type="button" disabled={busy} onClick={()=>picker.current?.click()}>
   <bdi dir="ltr">{label}</bdi><strong>{L('Choose TTF file')}</strong>
  </button>
  <div><span>{L('Saved only in this browser')}</span>
   <a href="https://fontfarsi.com/a-rooznameh" target="_blank" rel="noopener noreferrer">{L('Get the font')} ↗</a>
  </div>
  {error&&<small role="alert">{L('Could not save the font. Choose the A.Rooznameh.ttf file and allow site storage.')}</small>}
 </div>;
}

// Persian and English reading fonts, each shown in its own face. Used in the reader's look panel and in Settings.
export default function FontChooser({lang,reading,onChange}:{lang:string;reading:Reading;onChange:(patch:Partial<Reading>)=>void}){
 const L=(text:string)=>tr(lang,text);
 useEffect(loadAllFonts,[]);
 const[here,setHere]=useState<Record<string,boolean>>({});
 useEffect(()=>{let live=true;for(const f of faFonts)if(f.optional)void available(f).then(ok=>{if(live)setHere(h=>({...h,[f.id]:ok}));});return()=>{live=false;};},[]);
 return <>
  <label>{L('Persian font')}</label>
  <div className="look-fonts">{faFonts.map(f=>{const missing=!!f.optional&&here[f.id]===false;
   if(f.id==='rooznameh'&&missing)return <RooznamehFile key={f.id} lang={lang} label={f.label} onReady={()=>{
    setHere(h=>({...h,[f.id]:true}));onChange({fa:f.id});
   }}/>;
   const checkingFile=f.id==='rooznameh'&&here[f.id]===undefined;
   const disabled=(missing||checkingFile)&&reading.fa!==f.id;
   return <button key={f.id} type="button" aria-pressed={reading.fa===f.id} className={reading.fa===f.id?'on':''} disabled={disabled} onClick={()=>onChange({fa:f.id})} style={{fontFamily:f.family+',"Vazirmatn Variable"'}}><span dir="rtl">زندگی پیش از مرگ</span><small>{f.label}{missing&&<em className="font-missing">{L('Not installed on this device')}</em>}</small></button>;})}</div>
  <label>{L('English font')}</label>
  <div className="look-fonts en">{enFonts.map(f=><button key={f.id} type="button" aria-pressed={reading.en===f.id} className={reading.en===f.id?'on':''} onClick={()=>onChange({en:f.id})} style={{fontFamily:f.family}}><span>The examined life</span><small>{f.label}</small></button>)}</div>
 </>;
}
