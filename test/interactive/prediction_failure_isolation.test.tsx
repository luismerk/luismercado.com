import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import BacktestPanel from "../../app/javascript/apa/BacktestPanel.tsx";
import DatasetBacktestPanel from "../../app/javascript/apa/DatasetBacktestPanel.tsx";
import FreshHoldout from "../../app/javascript/apa/FreshHoldout.tsx";
const history=Object.fromEntries(Array.from({length:10},(_,i)=>{
 const id=String(i+1),won=i%2===0;
 return [id,{status:"complete",scores:[{external_id:"history:"+id,match_external_id:id,match_position:1,player_external_id:"11",alias_external_id:"101",opponent_alias_external_id:"202",skill_level:3,opponent_skill_level:4,starts_at:"2025-01-"+id.padStart(2,"0"),won,points:won?2:1,opponent_points:won?1:2}]}];
}));
const candidate={model:{priorWeight:8,halfLifeDays:null,skillDistanceDecay:null,opponentWeight:1}};
const key="apa-prediction-frozen-candidate-v1";
const frozen={cutoff:Date.parse("2025-01-05"),model:{...candidate.model,name:"frozen candidate",twoSided:true}};
afterEach(()=>localStorage.clear());
async function backtest(normalizedHistory: unknown,props={}){
 render(<BacktestPanel teams={[]} normalizedHistory={normalizedHistory as React.ComponentProps<typeof BacktestPanel>["normalizedHistory"]} {...props}/>);
 const user=userEvent.setup();
 await user.click(screen.getByRole("button",{name:"Run historical backtest"}));
 return user;
}
test.each([{},{"1":history["1"]}])("insufficient distinct dates prevents historical validation %j",async(data)=>{
 await backtest(data);
 expect(screen.getByText("Not enough dated historical evidence.")).toBeVisible();
 expect(screen.queryByRole("heading",{name:/Held-out test/})).not.toBeInTheDocument();
});
test("backtest reports malformed evidence instead of crashing",async()=>{
 await backtest({bad:{scores:[null]}});
 expect(screen.getByRole("alert")).toBeVisible();
});
test("optimization reports malformed evidence",async()=>{
 render(<BacktestPanel teams={[]} normalizedHistory={{bad:{scores:[null]}} as unknown as React.ComponentProps<typeof BacktestPanel>["normalizedHistory"]}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Optimize model"}));
 expect(screen.getByRole("alert")).toBeVisible();
 expect(screen.getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
});
test("optimization without enough dates cannot freeze candidate",async()=>{
 render(<BacktestPanel teams={[]} normalizedHistory={{}}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Optimize model"}));
 expect(screen.getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
});
test("coverage metadata is optional for backtest",async()=>{
 await backtest(history);
 expect(screen.queryByText(/Normalized database matches:/)).not.toBeInTheDocument();
 expect(screen.getByRole("heading",{name:"Validation · 8 matches"})).toBeVisible();
});
test("missing coverage counts default to zero",()=>{
 render(<BacktestPanel teams={[]} normalizedHistory={history} coverage={{}}/>);
 expect(screen.getByText("Normalized database matches: 0 · Eligible: 0 · Excluded: 0")).toBeVisible();
});
test("future observations are not included in chronological evaluation",async()=>{
 await backtest({...history,future:{scores:[{...history["1"].scores[0],external_id:"future",match_external_id:"future",starts_at:"2099-01-01"}]}});
 expect(screen.getByRole("heading",{name:"Validation · 8 matches"})).toBeVisible();
 expect(screen.getByRole("heading",{name:"Held-out test · 2 matches"})).toBeVisible();
});
test("comparison requires broad evidence as well as focused",()=>{
 render(<DatasetBacktestPanel focused={history}/>);
 expect(screen.getByRole("button",{name:"Compare datasets"})).toBeDisabled();
});
test("comparison reports insufficient focused dates",async()=>{
 render(<DatasetBacktestPanel broad={history} focused={{}}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.getByRole("alert")).toHaveTextContent("Not enough focused historical dates.");
});
test("comparison reports insufficient broad dates",async()=>{
 render(<DatasetBacktestPanel broad={{}} focused={history}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.getByRole("alert")).toHaveTextContent("Evaluation cohorts do not match.");
});
test("successful comparison clears previous error",async()=>{
 const user=userEvent.setup();
 const view=render(<DatasetBacktestPanel broad={{}} focused={history}/>);
 await user.click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.getByRole("alert")).toBeVisible();
 view.rerender(<DatasetBacktestPanel broad={history} focused={history}/>);
 await user.click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
 expect(screen.getByRole("heading",{name:"Validation · 8 shared matches"})).toBeVisible();
});
test("failed comparison clears stale results",async()=>{
 const user=userEvent.setup();
 const view=render(<DatasetBacktestPanel broad={history} focused={history}/>);
 await user.click(screen.getByRole("button",{name:"Compare datasets"}));
 view.rerender(<DatasetBacktestPanel broad={{}} focused={history}/>);
 await user.click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.getByRole("alert")).toBeVisible();
 expect(screen.queryByRole("heading",{name:"Validation · 8 shared matches"})).not.toBeInTheDocument();
});
test("focused candidate uses independent browser storage",async()=>{
 localStorage.setItem(key,JSON.stringify(frozen));
 render(<FreshHoldout dataset="focused" candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={history}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Freeze optimized candidate"}));
 expect(JSON.parse(localStorage.getItem(key)!)).toEqual(frozen);
 expect(JSON.parse(localStorage.getItem(key+"-focused")!).model).toMatchObject(candidate.model);
});
test("broad evaluation does not reuse focused candidate",()=>{
 localStorage.setItem(key+"-focused",JSON.stringify(frozen));
 render(<FreshHoldout candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={history}/>);
 expect(screen.getByRole("button",{name:"Freeze optimized candidate"})).toBeEnabled();
});
test("stored candidate displays unlimited half-life and flat distance",()=>{
 localStorage.setItem(key,JSON.stringify(frozen));
 render(<FreshHoldout teams={[]} normalizedHistory={history}/>);
 expect(screen.getByText(/Half-life Unlimited · Distance Flat/)).toBeVisible();
});
test("missing candidate cannot be frozen",()=>{
 render(<FreshHoldout teams={[]} normalizedHistory={history}/>);
 expect(screen.getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
});
test("prospective evaluation reports malformed input",async()=>{
 localStorage.setItem(key,JSON.stringify(frozen));
 render(<FreshHoldout teams={[]} normalizedHistory={{bad:{scores:[null]}} as unknown as React.ComponentProps<typeof FreshHoldout>["normalizedHistory"]}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Evaluate new matches"}));
 expect(screen.getByRole("alert")).toBeVisible();
});
test("prospective evaluation with insufficient dates does not fabricate results",async()=>{
 localStorage.setItem(key,JSON.stringify(frozen));
 render(<FreshHoldout teams={[]} normalizedHistory={{}}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Evaluate new matches"}));
 expect(screen.queryByText(/prospective individual matches/)).not.toBeInTheDocument();
});
test("prospective evaluation with multiple independent matches reports paired interval",async()=>{
 localStorage.setItem(key,JSON.stringify(frozen));
 render(<FreshHoldout teams={[]} normalizedHistory={history}/>);
 await userEvent.setup().click(screen.getByRole("button",{name:"Evaluate new matches"}));
 expect(screen.getByText("5 prospective individual matches.")).toBeVisible();
 expect(screen.getByText(/Paired improvement: .*95% interval: .*5 team matches/)).toBeVisible();
});
