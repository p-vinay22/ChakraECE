import test from "node:test";
import assert from "node:assert/strict";
import {processPixels} from "./camera-fx.mjs";
const rgb=(...v)=>new Uint8ClampedArray(v);
function apply(mode,data,width=1,height=1,gain=3,prev){processPixels(data,width,height,mode,gain,prev);return Array.from(data);}
test("natural preserves input",()=>assert.deepEqual(apply("normal",rgb(10,20,30,255)),[10,20,30,255]));
test("night amplifies existing light, not black",()=>{assert.equal(apply("night",rgb(20,20,20,255))[1],60);assert.equal(apply("night",rgb(0,0,0,255))[1],0);});
test("thermal palette maps visible brightness",()=>{assert.deepEqual(apply("thermal",rgb(0,0,0,255)),[8,12,34,255]);assert.deepEqual(apply("thermal",rgb(255,255,255,255)),[255,253,224,255]);});
test("edges respects the row boundary",()=>assert.deepEqual(apply("edges",rgb(0,0,0,255,255,255,255,255),2),[255,255,255,255,0,0,0,255]));
test("motion compares two frames",()=>{const p=processPixels(rgb(10,10,10,255),1,1,"motion");assert.deepEqual(apply("motion",rgb(60,60,60,255),1,1,3,p),[255,185,59,255]);});
test("filter retains alpha",()=>assert.deepEqual(apply("negative",rgb(0,35,255,128)),[255,220,0,128]));
test("mono and contrast calculate correctly",()=>{assert.deepEqual(apply("mono",rgb(40,40,40,255)),[40,40,40,255]);assert.equal(apply("contrast",rgb(40,40,40,255))[0],0);});
