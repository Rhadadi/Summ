import {store} from '../storage';

// No web distribution licence is bundled with A Rooznameh. Keep the reader's copy in this browser.
const key='reading-font:rooznameh';
// Match the size adjustment of the default Scheherazade face where supported.
const descriptors={display:'swap',sizeAdjust:'112%'} as const;
const face=(source:string|ArrayBuffer)=>new FontFace('A Rooznameh Reading',source,descriptors).load();

async function restore(){
 if(typeof FontFace==='undefined'||!document.fonts)return;
 try{
  document.fonts.add(await face('local("A Rooznameh"), local("ARooznameh")'));
  return;
 }catch{/* Some browsers hide installed fonts. A reader can choose their TTF instead. */}
 try{
  const file=await store.file(key);
  if(file)document.fonts.add(await face(await file.arrayBuffer()));
 }catch{/* Missing or inaccessible storage leaves the file chooser available. */}
}

let loading:Promise<void>|undefined;
export const loadRooznameh=()=>loading??=restore();

export async function useRooznamehFile(file:File){
 if(file.size>1024*1024)throw new Error('Invalid font');
 const data=await file.arrayBuffer();
 // This face's full and PostScript names occur in the TTF in ASCII or UTF-16BE.
 // Check the name too, so another valid font cannot accidentally replace it.
 if(!/A ?Rooznameh/i.test(new TextDecoder('latin1').decode(data).replace(/\0/g,'')))throw new Error('Wrong font');
 const font=await face(data);
 await store.saveFile(key,file);
 document.fonts.add(font);
}
