import { predictMatchup } from "./matchupPrediction.js";
import { predictTwoSided } from "./twoSidedPrediction.js";

const legal = row => Number.isInteger(row.points) && Number.isInteger(row.opponent_points) &&
  [[3,0],[2,0],[2,1],[1,2],[0,2],[0,3]].some(([a,b])=>a===row.points&&b===row.opponent_points) &&
  row.won === (row.points>row.opponent_points);
const skill = n => Number.isInteger(n)&&n>=2&&n<=7;
const key = row => row.match_external_id && row.match_position!=null
  ? JSON.stringify([row.match_external_id,row.match_position]) : row.external_id;
function metrics() { return {losses:[],count:0,brier:0,logLoss:0,scoreLogLoss:0,pointsMAE:0,exactScoreAccuracy:0,bins:Array.from({length:10},()=>({count:0,predicted:0,observed:0}))}; }
function record(m,d,row) {
  const p=d.winProbability,y=Number(row.won);
  const actual=d.outcomes.find(o=>o.points===row.points&&o.opponentPoints===row.opponent_points);
  const max=Math.max(...d.outcomes.map(o=>o.probability));
  const modes=d.outcomes.filter(o=>Math.abs(o.probability-max)<1e-12);
  m.count++;m.brier+=(p-y)**2;m.logLoss-=Math.log(Math.max(1e-15,y?p:1-p));
  const loss=-Math.log(Math.max(1e-15,actual.probability));
  m.scoreLogLoss+=loss;m.losses.push({id:key(row),cluster:row.match_external_id,loss});
  m.pointsMAE+=(Math.abs(d.expectedPoints-row.points)+Math.abs(d.expectedOpponentPoints-row.opponent_points))/2;
  m.exactScoreAccuracy+=modes.includes(actual)?1/modes.length:0;
  const bin=m.bins[Math.min(9,Math.floor(p*10))];bin.count++;bin.predicted+=p;bin.observed+=y;
}
function finish(m) {
  const {count,bins,losses,...sums}=m;
  return {count,losses,...Object.fromEntries(Object.entries(sums).map(([k,v])=>[k,count?v/count:null])),
    calibration:bins.map((b,i)=>({lower:i/10,upper:(i+1)/10,count:b.count,predicted:b.count?b.predicted/b.count:null,observed:b.count?b.observed/b.count:null}))};
}
// Input: verified player-perspective histories, grouped by stable player identity.
// Evaluate one perspective per official match position across all groups.
export function backtestMatchups(histories,{splitAt,evaluationIds,configurations=[{name:"current",halfLifeDays:365},{name:"no decay",halfLifeDays:null},{name:"90 days",halfLifeDays:90},{name:"180 days",halfLifeDays:180},{name:"730 days",halfLifeDays:730},{name:"two-sided",halfLifeDays:365,twoSided:true}, ...[2,4,16,32].flatMap(priorWeight=>[{name:`prior ${priorWeight}`,halfLifeDays:365,priorWeight},{name:`two-sided prior ${priorWeight}`,halfLifeDays:365,priorWeight,twoSided:true}]), ...[0.25,0.5,0.75].flatMap(skillDistanceDecay=>[{name:`distance ${skillDistanceDecay}`,halfLifeDays:365,skillDistanceDecay},{name:`two-sided distance ${skillDistanceDecay}`,halfLifeDays:365,skillDistanceDecay,twoSided:true}]), ...[0,0.25,0.5,2].map(opponentWeight=>({name:`opponent weight ${opponentWeight}`,halfLifeDays:365,twoSided:true,opponentWeight}))]}={}) {
  if(!Number.isFinite(splitAt)) throw new Error("A chronological validation/test cutoff is required.");
  if(configurations.some(c=>c.halfLifeDays!==null&&(!Number.isFinite(c.halfLifeDays)||c.halfLifeDays<=0))) throw new Error("Invalid half-life.");
  if(configurations.some(c=>c.priorWeight!==undefined&&(!Number.isFinite(c.priorWeight)||c.priorWeight<=0))) throw new Error("Invalid prior weight.");
  if(configurations.some(c=>c.skillDistanceDecay!=null&&(!Number.isFinite(c.skillDistanceDecay)||c.skillDistanceDecay<=0||c.skillDistanceDecay>1))) throw new Error("Invalid skill distance decay.");
  if(configurations.some(c=>c.opponentWeight!=null&&(!Number.isFinite(c.opponentWeight)||c.opponentWeight<0))) throw new Error("Invalid opponent weight.");
  const models=[{name:"neutral",baseline:true},...configurations];
  const results=models.map(model=>({model,validation:metrics(),test:metrics()}));
  const byAlias=new Map();
  for(const {rows} of histories) for(const row of rows) if(row.alias_external_id) {
    if(!byAlias.has(row.alias_external_id)) byAlias.set(row.alias_external_id,new Map());
    byAlias.get(row.alias_external_id).set(key(row),row);
  }
  const seen=new Set();
  const exclusions={missingPosition:0,invalidDate:0,invalidScore:0,invalidSkill:0,duplicate:0};
  for(const {rows} of histories) {
    for(const row of rows) {
      const time=Date.parse(row.starts_at),id=key(row);
      const reason=!row.match_external_id||row.match_position==null?"missingPosition":!Number.isFinite(time)?"invalidDate":!legal(row)?"invalidScore":!skill(row.skill_level)||!skill(row.opponent_skill_level)?"invalidSkill":seen.has(id)?"duplicate":null;
      if(reason){exclusions[reason]++;continue;}
      seen.add(id);
      if(evaluationIds && !evaluationIds.has(id)) continue;
      const player={skill_level:row.skill_level,alias_external_id:row.alias_external_id},opponent={skill_level:row.opponent_skill_level,alias_external_id:row.opponent_alias_external_id};
      for(const result of results) {
        const options={asOf:time,halfLifeDays:result.model.baseline?null:result.model.halfLifeDays,priorWeight:result.model.priorWeight,skillDistanceDecay:result.model.skillDistanceDecay,opponentWeight:result.model.opponentWeight};
        const d=(result.model.twoSided?predictTwoSided(player,opponent,rows,[...(byAlias.get(opponent.alias_external_id)?.values() || [])],options):predictMatchup(player,opponent,result.model.baseline?[]:rows,options)).scoreDistribution;
        record(time<splitAt?result.validation:result.test,d,row);
      }
    }
  }
  return {splitAt,skipped:Object.values(exclusions).reduce((a,b)=>a+b,0),exclusions,models:results.map(({model,validation,test})=>({model,validation:finish(validation),test:finish(test)}))};
}
