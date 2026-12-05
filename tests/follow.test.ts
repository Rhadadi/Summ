import test from 'node:test';
import assert from 'node:assert/strict';
import{chapterParts,chapterProgress,itemAt,placeOf,shownChapter,shownFromText}from'../src/follow.ts';

const tracks=[
 {chapterId:null,text:'',seconds:60},
 {chapterId:'c1',text:'',seconds:300},{chapterId:'c1',text:'',seconds:100},
 {chapterId:'c2',text:'',seconds:200},
];

test('the parts of the playing chapter are found around it',()=>{
 assert.deepEqual(chapterParts(tracks,2),{first:1,last:2});
 assert.deepEqual(chapterParts(tracks,0),{first:0,last:0});
});

test('progress runs through the chapter by the seconds of its parts',()=>{
 assert.equal(chapterProgress(tracks,1,150,300),150/400);
 assert.equal(chapterProgress(tracks,2,50,100),350/400);
 assert.equal(chapterProgress(tracks,3,0,0),0);
 // Without seconds the parts weigh by their text.
 const drafts=[{chapterId:'a',text:'x'.repeat(300)},{chapterId:'a',text:'x'.repeat(100)}];
 assert.equal(chapterProgress(drafts,1,0,10),.75);
});

test('the paragraph being read follows the characters, title first when it is spoken',()=>{
 const s=shownChapter('Title',[{text:'a'.repeat(98)},{text:'**b** '+'b'.repeat(92)},{text:''}]);
 assert.equal(s.paragraphs.length,2);
 assert.equal(s.paragraphs[1].text,'b '+'b'.repeat(92));
 assert.equal(itemAt(s,0),-1);
 assert.equal(itemAt(s,.2),0);
 assert.equal(itemAt(s,.9),1);
 assert.equal(itemAt(s,1),1);
 const overview=shownChapter('Overview',[{text:'a'.repeat(50)},{text:'b'.repeat(50)}],false);
 assert.equal(itemAt(overview,0),0);
 assert.equal(itemAt(overview,.6),1);
});

test('a paragraph tapped in the text is found in the right part and second',()=>{
 const s=shownChapter('T',[{text:'a'.repeat(197)},{text:'b'.repeat(197)}]);
 const shares=[3,199,199],total=401;
 const p=placeOf(tracks,1,s,1)!;
 const want=(shares[0]+shares[1])/total*400;
 assert.equal(p.index,1);
 assert.ok(Math.abs(p.seconds-want)<1e-9);
 assert.deepEqual(placeOf(tracks,1,s,-1),{index:1,seconds:0});
 assert.equal(placeOf([{chapterId:'a',text:'x'}],0,s,0),null);
 // A place in the second part.
 const late=placeOf(tracks,1,shownChapter('T',[{text:'a'.repeat(10)},{text:'b'.repeat(1000)}]),1)!;
 assert.equal(late.index,1);
 const tail=placeOf([{chapterId:'a',text:'',seconds:10},{chapterId:'a',text:'',seconds:10}],0,shownChapter('T',[{text:'a'.repeat(1000)},{text:'b'.repeat(1000)}]),1)!;
 assert.equal(tail.index,1);
});

test('an editor narration shows its own text, without repeating the title',()=>{
 const t=[{chapterId:'a',text:'Chapter one.\n\nFirst.\n\nSecond.'},{chapterId:'a',text:'Third.'}];
 assert.deepEqual(shownFromText(t,1,'Chapter one'),{title:'Chapter one',titleSpoken:true,paragraphs:[{text:'First.'},{text:'Second.'},{text:'Third.'}]});
});
