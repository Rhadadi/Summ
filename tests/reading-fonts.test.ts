import assert from 'node:assert/strict';
import test from 'node:test';
import{available,faFonts,readingDefaults,readingStyle}from'../src/reading.ts';

test('A Rooznameh is offered as an optional Persian font, not the default',async()=>{
 const face=faFonts.find(f=>f.id==='rooznameh')!;
 assert.ok(face.optional);assert.equal(face.family,'"A Rooznameh Reading"');
 assert.equal(await available(face),false); // no browser here, so it cannot be seen to load
 assert.notEqual(readingDefaults.fa,face.id);
 assert.match(readingStyle({...readingDefaults,fa:'rooznameh'})['--read-text-font'],/"A Rooznameh Reading"/);
});
