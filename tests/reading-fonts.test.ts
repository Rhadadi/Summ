import assert from 'node:assert/strict';
import test from 'node:test';
import{available,changeReading,faFonts,readingDefaults,readingStyle}from'../src/reading.ts';

test('A Rooznameh is offered as an optional Persian font, not the default',async()=>{
 const face=faFonts.find(f=>f.id==='rooznameh')!;
 assert.ok(face.optional);assert.equal(face.family,'"A Rooznameh Reading"');
 assert.equal(await available(face),false); // no browser here, so it cannot be seen to load
 assert.notEqual(readingDefaults.fa,face.id);
 assert.match(readingStyle({...readingDefaults,fa:'rooznameh'})['--read-text-font'],/"A Rooznameh Reading"/);
});

test('switching to A Rooznameh brings its own look; other choices and later changes are the reader’s',()=>{
 const before={...readingDefaults,size:18,theme:'night' as const,justify:true,en:'garamond'};
 const after=changeReading(before,{fa:'rooznameh'});
 assert.deepEqual(after,{...before,fa:'rooznameh',size:22,theme:'sepia',leading:'tight',width:'medium'});
 // Changing the size later keeps the font and does not bring the look back.
 assert.deepEqual(changeReading(after,{size:24}),{...after,size:24});
 assert.deepEqual(changeReading({...after,theme:'white'},{fa:'rooznameh'}),{...after,theme:'white'});
 // Fonts without a look change only the font.
 assert.deepEqual(changeReading(after,{fa:'vazirmatn'}),{...after,fa:'vazirmatn'});
});
