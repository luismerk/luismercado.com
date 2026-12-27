import test from "node:test";
import assert from "node:assert/strict";
import { optimizeModels } from "../../app/javascript/apa/modelOptimization.ts";
test("optimizer selects by validation despite opposing test ranking",()=>{
 const result=optimizeModels(configs=>({models:configs.map(model=>({model,validation:{scoreLogLoss:model.name==="current"?2:1+Math.abs((model.priorWeight??0)-4)/100+Math.abs((model.halfLifeDays??0)-180)/10000+Math.abs((model.skillDistanceDecay??0)-.5)+Math.abs((model.opponentWeight??0)-.5)},test:{scoreLogLoss:model.priorWeight===32?0:10}}))}));
 assert.ok(result);
 assert.equal(result.ranked[0].model.priorWeight,4);
 assert.equal(result.ranked[0].model.halfLifeDays,180);
 assert.equal(result.ranked[0].model.skillDistanceDecay,.5);
 assert.equal(result.ranked[0].model.opponentWeight,.5);
 assert.ok(result.evaluated<=16);
 assert.equal(result.ranked.length,10);
 assert.ok(result.current);
 assert.equal(result.current.validation.scoreLogLoss,2);
});
test("no validation evidence yields no recommendation",()=>assert.equal(optimizeModels(()=>({models:[]})),null));
