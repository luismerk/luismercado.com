import {render,screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import PredictionAnalyticsScreen from "../../app/javascript/apa/PredictionAnalyticsScreen.tsx";
import PlayerEvidencePanel from "../../app/javascript/apa/PlayerEvidencePanel.tsx";
import FreshHoldout from "../../app/javascript/apa/FreshHoldout.tsx";
const broad={stored:20,eligible:16,excluded:4},focused={stored:10,eligible:8,excluded:2};
const snapshot={coverage:broad,focused_coverage:focused,history_evidence:{},focused_history_evidence:{},roster:[],stored_players:[]};
afterEach(()=>localStorage.clear());
function setup(body: unknown=snapshot,status=200){
 vi.stubGlobal("fetch",vi.fn(async()=>({ok:status===200,status,json:async()=>body})));
 render(<MemoryRouter><PredictionAnalyticsScreen/></MemoryRouter>);return userEvent.setup();
}
test("dataset selection updates backtest counts and resets prior run",async()=>{
 const user=setup();const select=await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(select,"focused");
 expect(screen.getByText("Normalized database matches: 10 · Eligible: 8 · Excluded: 2")).toBeVisible();
 await user.click(screen.getByRole("button",{name:"Run historical backtest"}));
 expect(screen.getByText("Not enough dated historical evidence.")).toBeVisible();
 await user.selectOptions(select,"broad");
 expect(screen.getByText("Normalized database matches: 20 · Eligible: 16 · Excluded: 4")).toBeVisible();
 expect(screen.queryByText("Not enough dated historical evidence.")).not.toBeInTheDocument();
});
test("matched dataset comparison reports insufficient evidence",async()=>{
 const user=setup();await screen.findByLabelText("Model evaluation dataset");
 await user.click(screen.getByText("Dataset comparison"));
 await user.click(screen.getByRole("button",{name:"Compare datasets"}));
 expect(screen.getByRole("alert")).toHaveTextContent("Not enough focused historical dates.");
});
test("missing coverage and expired session are explicit",async()=>{
 setup({...snapshot,focused_coverage:null});expect(await screen.findByText(/Focused coverage is not available yet/)).toBeVisible();
});
test("expired prediction session reports error",async()=>{
 setup({},401);expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired. Sign in again.");
});
test("prediction API error preserves server message",async()=>{
 setup({error:"Dataset unavailable"},500);expect(await screen.findByRole("alert")).toHaveTextContent("Dataset unavailable");
});
test("player evidence scope, search and drilldown",async()=>{
 const user=userEvent.setup();
 render(<PlayerEvidencePanel history={{}} roster={[{name:"Team",players:[{alias_external_id:"1",name:"Alex",skill_level:3}]}]} storedPlayers={[{alias_external_id:"2",name:"Blake"}]}/>);
 expect(screen.queryByRole("button",{name:"Blake"})).not.toBeInTheDocument();
 await user.selectOptions(screen.getByLabelText("Scope"),"all");
 await user.click(screen.getByRole("button",{name:"Blake"}));
 expect(screen.getByRole("heading",{name:"Blake — skill-level evidence"})).toBeVisible();
 await user.type(screen.getByLabelText("Search players"),"Alex");
 expect(screen.queryByRole("button",{name:"Blake"})).not.toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Alex"})).toBeVisible();
});
test("player evidence pagination and scope reset",async()=>{
 const user=userEvent.setup();
 render(<PlayerEvidencePanel history={{}} roster={[]} storedPlayers={Array.from({length:26},(_,i)=>({alias_external_id:String(i+1),name:"Player "+String(i+1).padStart(2,"0")}))}/>);
 await user.selectOptions(screen.getByLabelText("Scope"),"all");
 await user.click(screen.getByRole("button",{name:"Next"}));
 expect(screen.getByRole("button",{name:"Player 26"})).toBeVisible();
 await user.click(screen.getByRole("button",{name:"Previous"}));
 expect(screen.getByRole("button",{name:"Player 01"})).toBeVisible();
 await user.selectOptions(screen.getByLabelText("Scope"),"roster");
 expect(screen.getByText(/0 players · Page 1 of 1/)).toBeVisible();
});
test("freeze candidate persists only for selected dataset",async()=>{
 const user=userEvent.setup(),candidate={model:{priorWeight:8,halfLifeDays:365,skillDistanceDecay:null,opponentWeight:1}};
 const {unmount}=render(<FreshHoldout candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={{}} dataset="focused"/>);
 await user.click(screen.getByRole("button",{name:"Freeze optimized candidate"}));
 expect(JSON.parse(localStorage.getItem("apa-prediction-frozen-candidate-v1-focused")!).model.priorWeight).toBe(8);
 expect(localStorage.getItem("apa-prediction-frozen-candidate-v1")).toBeNull();
 unmount();render(<FreshHoldout teams={[]} normalizedHistory={{}} dataset="focused"/>);
 expect(screen.getByRole("button",{name:"Evaluate new matches"})).toBeVisible();
 await user.click(screen.getByRole("button",{name:"Evaluate new matches"}));
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("freezing is disabled without an optimized candidate",()=>{
 render(<FreshHoldout teams={[]} normalizedHistory={{}}/>);
 expect(screen.getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
});
