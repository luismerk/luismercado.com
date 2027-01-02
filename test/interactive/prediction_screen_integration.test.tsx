import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import PredictionAnalyticsScreen from "../../app/javascript/apa/PredictionAnalyticsScreen.tsx";
const row={alias_external_id:"101",player_name:"Alice",match_external_id:"a",match_position:1,skill_level:3,opponent_skill_level:4,starts_at:"2025-01-01"};
const snapshot={coverage:{stored:10,eligible:8,excluded:2},focused_coverage:{stored:4,eligible:3,excluded:1},history_evidence:{a:{scores:[row]}},focused_history_evidence:{},roster:[{name:"Own",players:[{alias_external_id:"101",name:"Alice",skill_level:3}]}],stored_players:[]};
const response=(body: unknown,ok=true,status=200)=>({ok,status,json:async()=>body});
function setup(data: unknown=snapshot,fetcher?: unknown){
 vi.stubGlobal("fetch",fetcher||vi.fn(async()=>response(data)));
 const view=render(<MemoryRouter><PredictionAnalyticsScreen/></MemoryRouter>);
 return {...view,user:userEvent.setup()};
}
afterEach(()=>localStorage.clear());
const dataset=()=>screen.getByLabelText("Model evaluation dataset");
const validation=()=>within(screen.getByRole("heading",{name:"Historical prediction validation"}).closest("section")!);
test("prediction request uses same-origin credentials and bypasses cache",async()=>{
 const fetcher=vi.fn(async()=>response(snapshot));
 setup(snapshot,fetcher);
 await screen.findByLabelText("Model evaluation dataset");
 expect(fetcher).toHaveBeenCalledWith("/api/prediction-dataset",expect.objectContaining({credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}}));
});
test("pending prediction request displays loading without evaluation controls",()=>{
 setup(snapshot,vi.fn(()=>new Promise(()=>{})));
 expect(screen.getByText("Loading historical evidence…")).toBeVisible();
 expect(screen.queryByRole("button",{name:"Run historical backtest"})).not.toBeInTheDocument();
});
test("prediction request aborts on unmount",()=>{
 const fetcher=vi.fn<(url: string, options: RequestInit)=>Promise<unknown>>(()=>new Promise(()=>{}));
 const view=setup(snapshot,fetcher);
 const signal=fetcher.mock.calls[0]![1].signal!;
 view.unmount();
 expect(signal.aborted).toBe(true);
});
test("expired prediction session has explicit sign-in guidance",async()=>{
 setup(snapshot,vi.fn(async()=>response({},false,401)));
 expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired. Sign in again.");
 expect(screen.queryByText("Loading historical evidence…")).not.toBeInTheDocument();
});
test("prediction server error preserves supplied message",async()=>{
 setup(snapshot,vi.fn(async()=>response({error:"Import unavailable"},false,503)));
 expect(await screen.findByRole("alert")).toHaveTextContent("Import unavailable");
});
test("prediction server error without message uses fallback",async()=>{
 setup(snapshot,vi.fn(async()=>response({},false,500)));
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load historical evidence.");
});
test("prediction network failure is visible",async()=>{
 setup(snapshot,vi.fn(async()=>{throw new Error("Offline");}));
 expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
});
test("prediction JSON failure is visible",async()=>{
 setup(snapshot,vi.fn(async()=>({ok:true,status:200,json:async()=>{throw new Error("Invalid response");}})));
 expect(await screen.findByRole("alert")).toHaveTextContent("Invalid response");
});
test("lineup planner return link remains available during errors",async()=>{
 setup(snapshot,vi.fn(async()=>response({},false,500)));
 await screen.findByRole("alert");
 expect(screen.getByRole("link",{name:"Back to lineup planner"})).toHaveAttribute("href","/lineups");
});
test("broad dataset is selected by default",async()=>{
 setup();
 expect(await screen.findByLabelText("Model evaluation dataset")).toHaveValue("broad");
 expect(validation().getByText("Normalized database matches: 10 · Eligible: 8 · Excluded: 2")).toBeVisible();
});
test("broad dataset switches displayed coverage",async()=>{
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 await user.selectOptions(dataset(),"broad");
 expect(validation().getByText("Normalized database matches: 10 · Eligible: 8 · Excluded: 2")).toBeVisible();
});
test("switching back restores focused coverage",async()=>{
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"broad");
 await user.selectOptions(dataset(),"focused");
 expect(validation().getByText("Normalized database matches: 4 · Eligible: 3 · Excluded: 1")).toBeVisible();
});
test("dataset switch clears previous backtest state",async()=>{
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 await user.click(validation().getByRole("button",{name:"Run historical backtest"}));
 expect(validation().getByText("Not enough dated historical evidence.")).toBeVisible();
 await user.selectOptions(dataset(),"broad");
 expect(validation().queryByText("Not enough dated historical evidence.")).not.toBeInTheDocument();
});
test("dataset switching does not refetch snapshot",async()=>{
 const fetcher=vi.fn(async()=>response(snapshot));
 const {user}=setup(snapshot,fetcher);
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 await user.selectOptions(dataset(),"broad");
 await user.selectOptions(dataset(),"focused");
 expect(fetcher).toHaveBeenCalledTimes(1);
});
test("missing focused coverage does not fabricate database counts",async()=>{
 const {user}=setup({...snapshot,focused_coverage:null});
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 expect(validation().queryByText(/Normalized database matches:/)).not.toBeInTheDocument();
});
test("player evidence uses broad history even when focused evaluation is selected",async()=>{
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 await user.click(screen.getByText("Player evidence coverage",{selector:"summary"}));
 expect(screen.getByText("1 identified players · 1 with results · 1 match appearances")).toBeVisible();
});
test("player evidence stays unchanged after dataset switch",async()=>{
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 await user.click(screen.getByText("Player evidence coverage",{selector:"summary"}));
 await user.selectOptions(dataset(),"broad");
 expect(screen.getByText("1 identified players · 1 with results · 1 match appearances")).toBeVisible();
});
test("focused frozen candidate is restored independently of broad dataset",async()=>{
 localStorage.setItem("apa-prediction-frozen-candidate-v1-focused",JSON.stringify({cutoff:0,model:{priorWeight:4,halfLifeDays:90,skillDistanceDecay:null,opponentWeight:1}}));
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 expect(validation().getByRole("button",{name:"Evaluate new matches"})).toBeVisible();
 await user.selectOptions(dataset(),"broad");
 expect(validation().getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
});
test("broad frozen candidate is restored only after switching dataset",async()=>{
 localStorage.setItem("apa-prediction-frozen-candidate-v1",JSON.stringify({cutoff:0,model:{priorWeight:8,halfLifeDays:365,skillDistanceDecay:null,opponentWeight:1}}));
 const {user}=setup();
 await screen.findByLabelText("Model evaluation dataset");
 await user.selectOptions(dataset(),"focused");
 expect(validation().getByRole("button",{name:"Freeze optimized candidate"})).toBeDisabled();
 await user.selectOptions(dataset(),"broad");
 expect(validation().getByRole("button",{name:"Evaluate new matches"})).toBeVisible();
});
test("missing focused evidence disables matched dataset comparison",async()=>{
 const {user}=setup({...snapshot,focused_history_evidence:null});
 await screen.findByLabelText("Model evaluation dataset");
 const summary=screen.getByText("Dataset comparison",{selector:"summary"});
 await user.click(summary);
 const buttons=within(summary.closest("details")!).getAllByRole("button");
 expect(buttons[0]).toBeDisabled();
});
