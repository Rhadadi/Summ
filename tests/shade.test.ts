import test from 'node:test';
import assert from 'node:assert/strict';
import{DARK_TEXT,DARK_VEIL,LIGHT_TEXT,LIGHT_VEIL,contrast,luminance,shadeFor,textReach,veilFor}from'../src/shade.ts';

const area=(...px:[number,number,number][])=>px.flatMap(p=>[...p,255]);
const after=(px:[number,number,number],a:number)=>luminance([px[0]*(1-a)+DARK_VEIL[0]*a,px[1]*(1-a)+DARK_VEIL[1]*a,px[2]*(1-a)+DARK_VEIL[2]*a]);

test('a dark pixel needs no veil, a white one a firm veil that just reaches 4.5:1',()=>{
 assert.equal(veilFor([20,20,20],DARK_VEIL,LIGHT_TEXT),0);
 const a=veilFor([255,255,255],DARK_VEIL,LIGHT_TEXT);
 assert.ok(a>.5&&a<.75,String(a));
 assert.ok(contrast(after([255,255,255],a),luminance(LIGHT_TEXT))>=4.5);
 assert.ok(contrast(after([255,255,255],a-.02),luminance(LIGHT_TEXT))<4.5);
});

test('dark ink on a light veil works the other way round',()=>{
 assert.equal(veilFor([250,248,240],LIGHT_VEIL,DARK_TEXT),0);
 assert.ok(veilFor([40,40,40],LIGHT_VEIL,DARK_TEXT)>.3);
});

test('a dark painting keeps the lightest shade, a bright busy one gets a firmer one, never past the cap',()=>{
 const dark=area(...Array(50).fill([30,25,20]) as [number,number,number][]);
 assert.equal(shadeFor(dark,DARK_VEIL,LIGHT_TEXT),.55);
 const busy=area(...Array(30).fill([40,30,20]) as [number,number,number][],...Array(70).fill([250,240,225]) as [number,number,number][]);
 const s=shadeFor(busy,DARK_VEIL,LIGHT_TEXT);
 assert.ok(s>.6&&s<=.88,String(s));
 assert.ok(shadeFor(busy,DARK_VEIL,LIGHT_TEXT,{ratio:7})>s);
 assert.equal(shadeFor(busy,DARK_VEIL,LIGHT_TEXT,{max:.6}),.6);
 // A few bright specks do not darken the whole slide: the 90% that matter are dark.
 const specks=area(...Array(95).fill([30,25,20]) as [number,number,number][],...Array(5).fill([255,255,255]) as [number,number,number][]);
 assert.equal(shadeFor(specks,DARK_VEIL,LIGHT_TEXT),.55);
});

test('the text takes most of a narrow window and about half of a wide one',()=>{
 assert.equal(textReach(700),1);
 assert.ok(Math.abs(textReach(950)-.8)<.01);
 assert.ok(Math.abs(textReach(1440)-(60+760)/1440)<1e-9);
 assert.ok(textReach(1920)<.6);
});
