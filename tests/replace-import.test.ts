import assert from'node:assert/strict';
import test from'node:test';
import type{PubDoc}from'../src/types.ts';
import{applyReplacement,defaultPlan,parseSummaries,publishProblems,rebuildRemoves}from'../src/replace-import.ts';

const doc=():PubDoc=>({title:{fa:'کتاب آزمایشی',en:'A Test Book'},author:'A',originalLanguage:'en',
 chapters:[{id:'c1',title:{fa:'فصل نخست',en:'First chapter'},group:'main'},{id:'c2',title:{fa:'فصل دوم',en:'Second chapter'},group:'main'}],
 versions:[{language:'fa',type:'detailed',label:'Detailed',overview:{paragraphs:[{text:'نمای کلی قدیمی'}],takeaways:[{text:'نکتهٔ قدیمی'}]},
  chapters:{c1:{paragraphs:[{text:'خلاصهٔ قدیمی فصل یک'}],review:[{text:'نقد قدیمی'}]},c2:{paragraphs:[{text:'خلاصهٔ قدیمی فصل دو'}]}}}]});
const md='=== INKLING: type=detailed; language=fa ===\n\n# کتاب آزمایشی\n\n## نمای کلی\n\nنمای کلی تازه دربارهٔ کتاب.\n\n## فصل ۱: نخست\n\nعنوان اصلی: First chapter\n\nخلاصهٔ تازهٔ فصل یک که متن بلندتری دارد.\n\n## فصل ۲: دوم\n\nعنوان اصلی: Second chapter\n\nخلاصهٔ تازهٔ فصل دو.\n\nبند دوم از فصل دو.';
const summary=()=>parseSummaries([{name:'summary.md',markdown:md}])[0];

test('a ZIP summary is matched to the published chapters and the same version',()=>{
 const s=summary(),plan=defaultPlan(doc(),s);
 assert.equal(plan.target,0);
 assert.deepEqual(plan.chapters,['c1','c2']);
 assert.ok(plan.overview);
});
test('only what is ticked is replaced; the rest of the book stays as it was',()=>{
 const s=summary(),plan={...defaultPlan(doc(),s),chapters:['','c2'],takeaways:false};
 const r=applyReplacement(doc(),s,[],'summary.md',plan);
 const v=r.doc.versions[0];
 assert.equal(v.chapters.c1.paragraphs[0].text,'خلاصهٔ قدیمی فصل یک'); // not ticked: unchanged
 assert.equal(v.chapters.c1.review?.[0].text,'نقد قدیمی');
 assert.equal(v.chapters.c2.paragraphs.length,2);                       // ticked: replaced
 assert.match(v.chapters.c2.paragraphs[0].text,/تازهٔ فصل دو/);
 assert.match(v.overview!.paragraphs[0].text,/نمای کلی تازه/);          // the overview was ticked
 assert.equal(v.overview!.takeaways![0].text,'نکتهٔ قدیمی');            // the key ideas were not
});
test('the summary can be added as another version instead of replacing one',()=>{
 const s=summary(),r=applyReplacement(doc(),s,[],'summary.md',{...defaultPlan(doc(),s),target:'new'});
 assert.equal(r.doc.versions.length,2);assert.equal(r.versionIndex,1);
 assert.notEqual(r.doc.versions[1].type,r.doc.versions[0].type);       // two versions never share a language and style
 assert.match(r.doc.versions[0].chapters.c1.paragraphs[0].text,/قدیمی/);
});
test('a refusal-to-be is described before publishing, in plain words',()=>{
 const d=doc();d.versions[0].chapters.c2.paragraphs=Array.from({length:2001},(_,i)=>({text:'بند '+i}));
 const problems=publishProblems(d);
 assert.equal(problems.length,1);assert.match(problems[0],/chapter 2\. فصل دوم has 2001 paragraphs; at most 2000/);
 // A guide's appendix of 226 exercises was once refused at 200; it passes now.
 d.versions[0].chapters.c2.paragraphs.length=237;d.versions[0].guide={type_label:'Guide',sections:[{kind:'appendix',title:'پیوست‌ها و تمرین‌های کاربردی',items:Array.from({length:226},(_,i)=>({text:'تمرین '+i}))}]};
 assert.deepEqual(publishProblems(d),[]);
 d.versions[0].chapters.c2.paragraphs.length=237;assert.deepEqual(publishProblems(d),[]);
});

const third='\n\n## فصل ۳: سوم\n\nعنوان اصلی: Third chapter\n\nخلاصهٔ فصل سه.';
test('a ZIP with more chapters than the book rebuilds the chapter list, titles and all',()=>{
 const s=parseSummaries([{name:'summary.md',markdown:md+third}])[0],plan=defaultPlan(doc(),s);
 assert.equal(plan.rebuild,true);assert.equal(plan.titles,true);assert.deepEqual(plan.chapters,['c1','c2','']);
 assert.deepEqual(rebuildRemoves(doc(),s,plan),[]);
 const r=applyReplacement(doc(),s,[],'summary.md',plan,'t');
 assert.deepEqual(r.doc.chapters.map(c=>c.id),['c1','c2','nt-3']);
 assert.equal(r.doc.chapters[2].title.en,'Third chapter');assert.equal(r.doc.chapters[2].group,'main');
 assert.match(r.doc.versions[0].chapters['nt-3'].paragraphs[0].text,/فصل سه/);
 assert.equal(r.doc.versions[0].chapters.c1.review,undefined); // the old review belonged to the old text
 assert.ok(r.lines.includes('Chapters: 3, 1 new'));
});
test('a rebuild removes the chapters the ZIP does not have, from every version',()=>{
 const s=parseSummaries([{name:'summary.md',markdown:md+third}])[0],d=doc();
 d.versions.push({language:'en',type:'detailed',label:'Detailed',chapters:{c1:{paragraphs:[{text:'one'}]},c2:{paragraphs:[{text:'two'}]}}} as PubDoc['versions'][number]);
 const plan={...defaultPlan(d,s),chapters:['c1','','']};
 assert.deepEqual(rebuildRemoves(d,s,plan).map(c=>c.id),['c2']);
 const r=applyReplacement(d,s,[],'summary.md',plan,'t');
 assert.deepEqual(r.doc.chapters.map(c=>c.id),['c1','nt-2','nt-3']);
 assert.equal(r.doc.versions[1].chapters.c2,undefined);assert.equal(r.doc.versions[1].chapters.c1.paragraphs[0].text,'one');
 assert.ok(r.lines.includes('Chapters: 3, 2 new, 1 removed'));
});
test('a ZIP that fits the book only replaces text; the chapter list stays',()=>{
 const plan=defaultPlan(doc(),summary());assert.equal(plan.rebuild,false);
 const r=applyReplacement(doc(),summary(),[],'summary.md',plan);
 assert.deepEqual(r.doc.chapters,doc().chapters);
});
