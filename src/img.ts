// Pictures come in smaller sizes for slow and metered connections: the server makes WebP copies at a few widths.
export const sized=<T extends string|null|undefined>(url:T,w:number):T=>(url&&url.startsWith('/api/library/')?url+(url.includes('?')?'&':'?')+'w='+w:url) as T;
export const srcSet=(url:string)=>url.startsWith('/api/library/')?[480,800,1280,1600].map(w=>sized(url,w)+' '+w+'w').join(', '):undefined;
// A reader figure is sized by its own shape (.r2-fig img in styles.css): once the picture loads, CSS gets its width/height ratio as --ar.
// The ratio is the only reliable measure: srcset widths overstate small originals, so the reported natural size varies by screen.
export const fitFigure=(e:{currentTarget:HTMLImageElement})=>{const im=e.currentTarget;if(im.naturalWidth&&im.naturalHeight)im.style.setProperty('--ar',String(im.naturalWidth/im.naturalHeight));};
