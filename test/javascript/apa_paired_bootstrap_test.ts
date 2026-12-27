import test from "node:test";
import assert from "node:assert/strict";
import {pairedBootstrap} from "../../app/javascript/apa/pairedBootstrap.ts";
const a=[{id:"a",cluster:"1",loss:2},{id:"b",cluster:"1",loss:3},{id:"c",cluster:"2",loss:4}];
test("constant improvement gives exact interval",()=>{const b=a.map(r=>({...r,loss:r.loss-1}));const result=pairedBootstrap(a,b);assert.deepEqual(result,{difference:1,lower:1,upper:1,clusters:2,count:3});assert.deepEqual(pairedBootstrap(a,b),result);});
test("reject unaligned pairs and insufficient clusters",()=>{assert.equal(pairedBootstrap(a,[...a].reverse()),null);assert.equal(pairedBootstrap(a.slice(0,2),a.slice(0,2)),null);});
test("identical losses give zero interval",()=>{assert.equal(pairedBootstrap(a,a)!.upper,0);});
