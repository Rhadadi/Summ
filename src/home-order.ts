import type{HomeConfig,PubBook}from'./types.ts';

// The owner's order; books the config does not mention follow, in the order given (newest first).
export function homeOrder(books:PubBook[],config:HomeConfig|null){
 const order=(id:string)=>{const i=config?.slides.findIndex(s=>s.id===id)??-1;return i<0?1e6:i;};
 return [...books].sort((a,b)=>order(a.id)-order(b.id));
}
// The slideshow: unticked books leave it. Its index also picks each book's automatic painting, so this must not change.
export function homeBooks(books:PubBook[],config:HomeConfig|null){
 return homeOrder(books,config).filter(b=>!config?.slides.find(s=>s.id===b.id)?.hidden);
}
// The list under the slideshow: every published book, in the owner's order. Unticking a slide must not hide a book here.
export const wallBooks=homeOrder;
/** The slideshow's books, each with its index in homeBooks (the index picks its automatic painting, so a book keeps its
 * painting wherever it shows). Books the owner has not placed yet come first, newest first, so a newly added book is seen
 * at once (they used to follow the owner's list and fall past the slideshow's end); then the owner's order. */
export function heroBooks(books:PubBook[],config:HomeConfig|null,limit=24):{book:PubBook;index:number}[]{
 const list=homeBooks(books,config).map((book,index)=>({book,index}));
 const placed=(id:string)=>!!config?.slides.some(s=>s.id===id);
 return[...list.filter(x=>!placed(x.book.id)),...list.filter(x=>placed(x.book.id))].slice(0,limit);
}
