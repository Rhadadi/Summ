// How firm the shade under a slide's text has to be: the least veil that gives the text a readable contrast over the picture
// behind it. Pure, so node tests can import it; MuseumHero feeds it the pixels of a small copy of the picture.
// The veil is blended the way browsers draw a semi-transparent colour over a picture: per sRGB channel, c·(1−a) + veil·a.
export type RGB=readonly [number,number,number];
export const DARK_VEIL:RGB=[18,13,7],LIGHT_VEIL:RGB=[255,250,240];
// The dimmest light text on a slide (the author line, #f0dfc0) and the dark ink used on bright pictures (#21190f).
export const LIGHT_TEXT:RGB=[240,223,192],DARK_TEXT:RGB=[33,25,15];
const lin=(c:number)=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;};
export const luminance=(c:RGB)=>.2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2]);
export const contrast=(a:number,b:number)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
const blend=(px:RGB,veil:RGB,a:number):RGB=>[px[0]*(1-a)+veil[0]*a,px[1]*(1-a)+veil[1]*a,px[2]*(1-a)+veil[2]*a];

// The least veil (0 to 1) over one pixel that gives text of this colour the contrast ratio.
export function veilFor(px:RGB,veil:RGB,text:RGB,ratio=4.5):number{
 const t=luminance(text),ok=(a:number)=>contrast(luminance(blend(px,veil,a)),t)>=ratio;
 if(ok(0))return 0;
 if(!ok(1))return 1;
 let lo=0,hi=1;
 for(let i=0;i<14;i++){const mid=(lo+hi)/2;if(ok(mid))hi=mid;else lo=mid;}
 return hi;
}

export interface ShadeOptions{ratio?:number;share?:number;min?:number;max?:number}
// The veil for a whole area, from its pixels (RGBA, as a canvas gives them): enough for `share` of them to reach the ratio
// (the text's own shadow covers the brightest specks), never lighter than `min`, so slides keep one mood, nor darker than
// `max`, so the painting still shows. Rounded to hundredths, so equal pictures give equal styles.
export function shadeFor(rgba:ArrayLike<number>,veil:RGB,text:RGB,{ratio=4.5,share=.9,min=.55,max=.88}:ShadeOptions={}):number{
 const need:number[]=[];
 for(let i=0;i+2<rgba.length;i+=4)need.push(veilFor([rgba[i],rgba[i+1],rgba[i+2]],veil,text,ratio));
 if(!need.length)return min;
 need.sort((a,b)=>a-b);
 const q=need[Math.min(need.length-1,Math.floor(need.length*share))];
 return Math.round(Math.min(max,Math.max(min,q))*100)/100;
}

// How much of the slide's width, from the text's side, the text can take on a wide screen: the page centres a 1320px column
// with 64px padding and text up to 640px wide; the shade (styles.css, --reach) stays full up to 760px into the column.
export const textReach=(width:number)=>Math.min(1,(Math.max(0,(width-1320)/2)+760)/Math.max(1,width));
