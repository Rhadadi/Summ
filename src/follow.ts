// Following the narration in the text: which chapter is playing and which of its paragraphs the voice is reading.
// The audio has no word timings, so the place is estimated: a chapter's parts are weighed by their seconds (or, before
// those are known, by their text), and within the chapter the voice is taken to move through the characters at an even
// pace. Pure, so node tests can import it.
import{plainInline}from'./inline.ts';

// What a chapter shows while it plays. titleSpoken: the narration reads the title first (chapters do, the overview not),
// so the title takes its share of the time.
export interface Shown{title:string;titleSpoken:boolean;paragraphs:{heading?:string;text:string}[]}
interface Part{chapterId?:string|null;text:string;seconds?:number|null;shown?:Shown}

// The chapter's text as the server narrates it (server/library.py narration_items), for display: markers removed.
export function shownChapter(title:string,paragraphs:{heading?:string;text:string}[],titleSpoken=true):Shown{
 return{title,titleSpoken,paragraphs:paragraphs.filter(p=>p.text.trim()||p.heading).map(p=>({...(p.heading?{heading:p.heading}:{}),text:plainInline(p.text)}))};
}

// The run of consecutive parts that make one chapter, around the playing one.
export function chapterParts(tracks:Part[],index:number):{first:number;last:number}{
 const id=tracks[index]?.chapterId??null;let first=index,last=index;
 while(first>0&&(tracks[first-1].chapterId??null)===id)first--;
 while(last<tracks.length-1&&(tracks[last+1].chapterId??null)===id)last++;
 return{first,last};
}

const weights=(parts:Part[])=>parts.every(p=>p.seconds&&p.seconds>0)?parts.map(p=>p.seconds!):parts.every(p=>p.text.length)?parts.map(p=>p.text.length):parts.map(()=>1);

// How far (0 to 1) the voice is through the playing chapter: at and length are the playing part's own seconds.
export function chapterProgress(tracks:Part[],index:number,at:number,length:number):number{
 const{first,last}=chapterParts(tracks,index),w=weights(tracks.slice(first,last+1)),total=w.reduce((a,b)=>a+b,0);
 const before=w.slice(0,index-first).reduce((a,b)=>a+b,0),frac=length>0?Math.min(1,Math.max(0,at/length)):0;
 return total?Math.min(1,(before+frac*w[index-first])/total):0;
}

// The items a reader sees, title first, each with its share of the spoken characters.
function shares(s:Shown):number[]{
 const len=[s.titleSpoken?s.title.length+2:0,...s.paragraphs.map(p=>(p.heading?p.heading.length+2:0)+p.text.length+2)];
 const total=len.reduce((a,b)=>a+b,0)||1;return len.map(n=>n/total);
}
// Which item is being read: -1 for the title, else the paragraph's index.
export function itemAt(s:Shown,progress:number):number{
 const w=shares(s);let sum=0;
 for(let i=0;i<w.length;i++){sum+=w[i];if(progress<sum||i===w.length-1)return Math.max(i-1,w[0]?-1:0);}
 return s.paragraphs.length-1;
}
// Where to jump so the voice starts an item: the part to play and the second within it, or null when the parts'
// lengths are unknown (the place could not be found reliably).
export function placeOf(tracks:Part[],index:number,s:Shown,item:number):{index:number;seconds:number}|null{
 const{first,last}=chapterParts(tracks,index),parts=tracks.slice(first,last+1);
 if(!parts.every(p=>p.seconds&&p.seconds>0))return null;
 const w=shares(s);const target=w.slice(0,item+1).reduce((a,b)=>a+b,0);
 const secs=parts.map(p=>p.seconds!),total=secs.reduce((a,b)=>a+b,0);let t=target*total;
 for(let i=0;i<secs.length;i++){if(t<secs[i]||i===secs.length-1)return{index:first+i,seconds:Math.max(0,Math.min(t,secs[i]-.5))};t-=secs[i];}
 return null;
}
// Without a Shown (an editor's draft narration, text in the track itself): the chapter's paragraphs from the parts' text.
export function shownFromText(tracks:Part[],index:number,title:string):Shown{
 const{first,last}=chapterParts(tracks,index);
 const paras=tracks.slice(first,last+1).flatMap(t=>t.text.split('\n\n')).filter(x=>x.trim());
 const spoken=!!paras.length&&paras[0].replace(/\.$/,'')===title;
 return{title,titleSpoken:spoken,paragraphs:(spoken?paras.slice(1):paras).map(text=>({text}))};
}
