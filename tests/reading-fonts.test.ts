import assert from 'node:assert/strict';
import test from 'node:test';
import {available,enFonts,faFonts,readingDefaults,readingStyle} from '../src/reading.ts';

test('A Rooznameh is optional and unavailable without a browser font set',async()=>{
 const face=faFonts.find(f=>f.id==='rooznameh');
 assert.ok(face?.optional);
 assert.equal(await available(face),false);
 assert.notEqual(readingDefaults.fa,face.id);
});

test('choosing Rooznameh preserves English text, Persian fallback and interface styles',()=>{
 const en=enFonts.find(f=>f.id==='garamond')!;
 const settings={...readingDefaults,en:en.id};
 const before=readingStyle(settings);
 const after=readingStyle({...settings,fa:'rooznameh'});
 assert.deepEqual(after,{...before,
  '--read-text-font':en.family+',"A Rooznameh Reading","Vazirmatn Variable",Georgia,serif'
 });
});
