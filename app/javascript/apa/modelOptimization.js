// Coordinate search: one pass over four parameter axes, then rank evaluated candidates.
// The evaluation callback may compute test metrics, but selection never reads them.
export function optimizeModels(evaluate) {
  const defaults={priorWeight:8,halfLifeDays:365,skillDistanceDecay:null,opponentWeight:1};
  const axes={priorWeight:[2,4,8,16,32],halfLifeDays:[90,180,365,730,null],skillDistanceDecay:[null,.25,.5,.75],opponentWeight:[0,.25,.5,1,2]};
  const cache=new Map();
  const key=c=>JSON.stringify(Object.keys(defaults).map(k=>c[k]));
  function run(configs){
    const unique=[...new Map(configs.map(c=>[key(c),c])).values()].filter(c=>!cache.has(key(c)));
    if(!unique.length)return;
    const result=evaluate(unique.map(c=>({...c,twoSided:true,name:key(c)})));
    if(!result)return;
    for(const entry of result.models)if(entry.model.twoSided&&Number.isFinite(entry.validation.scoreLogLoss))cache.set(entry.model.name,entry);
  }
  const rank=()=>[...cache.values()].sort((a,b)=>a.validation.scoreLogLoss-b.validation.scoreLogLoss||a.model.name.localeCompare(b.model.name));
  let current=defaults;
  for(const [axis,values] of Object.entries(axes)){
    run(values.map(value=>({...current,[axis]:value})));
    const best=rank()[0];
    if(!best)return null;
    current=Object.fromEntries(Object.keys(defaults).map(k=>[k,best.model[k]]));
  }
  const baseline=evaluate([{name:"current",halfLifeDays:365}]);
  const ranked=rank();
  return {evaluated:ranked.length,ranked:ranked.slice(0,10),current:baseline?.models.find(m=>m.model.name==="current"),splitAt:baseline?.splitAt};
}
