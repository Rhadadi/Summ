import test from'node:test';
import assert from'node:assert/strict';
import{fitFigure}from'../src/img.ts';

const picture=(naturalWidth:number,naturalHeight:number)=>{
 const set=new Map<string,string>();
 return{set,im:{naturalWidth,naturalHeight,style:{setProperty:(k:string,v:string)=>{set.set(k,v);}}} as unknown as HTMLImageElement};
};

test('a loaded figure hands its width/height ratio to CSS, so its shape sets its size',()=>{
 const tall=picture(741,1020);fitFigure({currentTarget:tall.im});
 assert.equal(Number(tall.set.get('--ar')).toFixed(3),'0.726');
 const wide=picture(661,385);fitFigure({currentTarget:wide.im});
 assert.equal(Number(wide.set.get('--ar')).toFixed(3),'1.717');
});

test('a picture that failed to load leaves the ratio unset, so CSS falls back to a square',()=>{
 const broken=picture(0,0);fitFigure({currentTarget:broken.im});
 assert.equal(broken.set.has('--ar'),false);
});
