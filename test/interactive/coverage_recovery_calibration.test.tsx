import {render,screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {expect,test,vi} from "vitest";
import DataCoverage from "../../app/javascript/apa/DataCoverage.tsx";
import CalibrationChart from "../../app/javascript/apa/CalibrationChart.tsx";

const partial={id:"p",home:"Own",away:"Rival",session:"Winter",imported_positions:3,starts_at:null,attempted_at:null,failure:"missing_positions"};
const unresolved={id:"u",home:"Own",away:"Other",session:"Winter",starts_at:null,failure:null,attempted_at:"2026-01-01"};
const data={bye_matches:0,imported_matches:4,eligible_matches:8,missing_schedules:[{id:"t",name:"Old team",session:"Fall"}],partial_matches:1,partial_details:[partial],pending_matches:1,unresolved_matches:[unresolved],sessions:[]};
const coverage={ready:1,total:2,missing:[]};
function setup(overrides={},props={}){
 const callbacks={onTeams:vi.fn(),onHistory:vi.fn(),onRetry:vi.fn(),onMatch:vi.fn(),onPartial:vi.fn()};
 render(<MemoryRouter><DataCoverage snapshot={{teams:[],data_coverage:data,sync_available:true,...overrides}} coverage={coverage} syncing={false} {...callbacks} {...props}/></MemoryRouter>);
 return {user:userEvent.setup(),...callbacks};
}
async function open(user: ReturnType<typeof userEvent.setup>,name: string){await user.click(screen.getByText(name,{exact:true}));}
test("absent coverage data hides panel",()=>{
 setup({data_coverage:null});
 expect(screen.queryByRole("heading",{name:"Data coverage"})).not.toBeInTheDocument();
});
test("missing bye count defaults to zero",()=>{
 setup();
 expect(screen.getByText("Scheduled byes").parentElement!.querySelector("strong")).toHaveTextContent("0");
});
test("missing team schedule identifies team and session",async()=>{
 const {user}=setup();
 await open(user,"Missing team schedules (1)");
 expect(screen.getByText("Old team · Fall")).toBeVisible();
});
test("partial import shows position count and readable failure",async()=>{
 const {user}=setup();
 await open(user,"Partial score imports (1)");
 expect(screen.getByText("3/5")).toBeVisible();
 expect(screen.getByText("missing positions")).toBeVisible();
});
test("partial import recovery passes exact selected match",async()=>{
 const {user,onMatch}=setup();
 await open(user,"Partial score imports (1)");
 await user.click(screen.getByRole("button",{name:"Recover missing positions"}));
 expect(onMatch).toHaveBeenCalledExactlyOnceWith(partial);
});
test("recover all partial imports invokes dedicated action",async()=>{
 const {user,onPartial}=setup();
 await open(user,"Partial score imports (1)");
 await user.click(screen.getByRole("button",{name:"Recover all partial imports"}));
 expect(onPartial).toHaveBeenCalledTimes(1);
});
test("zero partial imports disables bulk recovery",async()=>{
 const {user}=setup({data_coverage:{...data,partial_matches:0,partial_details:[]}});
 await open(user,"Partial score imports (0)");
 expect(screen.getByRole("button",{name:"Recover all partial imports"})).toBeDisabled();
});
test("unresolved match with prior attempt shows retry status",async()=>{
 const {user}=setup();
 await open(user,"Unresolved matches (1)");
 expect(screen.getByText("Awaiting finalized scores / retry")).toBeVisible();
 expect(screen.getByText("Unknown")).toBeVisible();
});
test("unresolved match retry passes exact selected record",async()=>{
 const {user,onMatch}=setup();
 await open(user,"Unresolved matches (1)");
 await user.click(screen.getByRole("button",{name:"Retry match"}));
 expect(onMatch).toHaveBeenCalledExactlyOnceWith(unresolved);
});
test("unattempted unresolved match has explicit status",async()=>{
 const {user}=setup({data_coverage:{...data,unresolved_matches:[{...unresolved,attempted_at:null}]}});
 await open(user,"Unresolved matches (1)");
 expect(screen.getByText("Not attempted")).toBeVisible();
});
test("active synchronization disables all recovery actions",async()=>{
 const {user}=setup({}, {syncing:true});
 await open(user,"Partial score imports (1)");
 await open(user,"Unresolved matches (1)");
 for(const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
});
test("read-only partial and unresolved tables omit action columns",async()=>{
 const {user}=setup({sync_available:false});
 await open(user,"Partial score imports (1)");
 await open(user,"Unresolved matches (1)");
 expect(screen.queryByRole("columnheader",{name:"Action"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
test("missing opponent roster names are deduplicated",()=>{
 setup({}, {coverage:{ready:0,total:2,missing:[{name:"Rival"},{name:"Rival"}]}});
 expect(screen.getByText("Rival",{exact:true})).toBeVisible();
});
test("archived roster players excluded from current coverage",()=>{
 setup({teams:[{in_latest_sync:false,players:[{name:"Archived",alias_external_id:"1"}]}]});
 expect(screen.getByText("Roster players with history").parentElement!.querySelector("strong")).toHaveTextContent("0/0");
});
const bin={lower:0,upper:0.1,count:4,predicted:0.05,observed:0};
const metrics={count:0,losses:[],brier:null,logLoss:null,scoreLogLoss:null,pointsMAE:null,exactScoreAccuracy:null};
const model=(name: string,validation=[bin],test=validation)=>({model:{name},validation:{...metrics,calibration:validation},test:{...metrics,calibration:test}});
test("empty model list suppresses calibration chart",()=>{
 render(<CalibrationChart models={[]}/>);
 expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
test("first model selected when current model absent",()=>{
 render(<CalibrationChart models={[model("candidate"),model("other")]}/>);
 expect(screen.getByLabelText("Model")).toHaveValue("candidate");
});
test("validation and test charts use separate calibration bins",()=>{
 render(<CalibrationChart models={[model("current",[bin],[{...bin,predicted:1,observed:1}])]}/>);
 expect(screen.getByRole("img",{name:/validation observed/}).querySelector("circle")).toHaveAttribute("cy","230");
 expect(screen.getByRole("img",{name:/test observed/}).querySelector("circle")).toHaveAttribute("cy","30");
});
test("large sample marker radius is capped",()=>{
 render(<CalibrationChart models={[model("current",[{...bin,count:10000}])]}/>);
 expect(screen.getByRole("img",{name:/validation observed/}).querySelector("circle")).toHaveAttribute("r","12");
});
test("model change updates both charts",async()=>{
 const user=userEvent.setup();
 render(<CalibrationChart models={[model("current"),model("candidate",[{...bin,predicted:0.5,observed:0.5}]) ]}/>);
 await user.selectOptions(screen.getByLabelText("Model"),"candidate");
 for(const chart of screen.getAllByRole("img")) expect(chart.querySelector("circle")).toHaveAttribute("cx","195");
});
test("calibration chart exposes exact bin sample count and percentages",()=>{
 render(<CalibrationChart models={[model("current")]}/>);
 expect(screen.getByRole("img",{name:/validation observed/}).querySelector("circle title")).toHaveTextContent("4 matches: predicted 5.0%, observed 0.0%");
});
