import {render,screen,within,fireEvent} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,beforeEach,expect,test,vi} from "vitest";
import DataManagementScreen from "../../app/javascript/apa/DataManagementScreen.tsx";
// jsdom lacks the native modal methods; mirror the existing dialog test setup.
const dialogPrototype=HTMLDialogElement.prototype;
const originalMethods=Object.fromEntries(["showModal","close"].map(name=>[name,Object.getOwnPropertyDescriptor(dialogPrototype,name)]));
beforeEach(()=>{
 if(!dialogPrototype.showModal) Object.defineProperty(dialogPrototype,"showModal",{configurable:true,value(){this.setAttribute("open","");}});
 if(!dialogPrototype.close) Object.defineProperty(dialogPrototype,"close",{configurable:true,value(){this.removeAttribute("open");}});
});
afterEach(()=>{
 for(const [name,descriptor] of Object.entries(originalMethods)){
  if(descriptor) Object.defineProperty(dialogPrototype,name,descriptor);
  else Reflect.deleteProperty(dialogPrototype, name);
 }
});
const base={teams:[],sync_available:true,history_progress:{}};
const response=(body: unknown, ok=true,status=200)=>({ok,status,json:async()=>body});
function setup(snapshot: unknown=base,diagnostics=false,fetcher?: ReturnType<typeof vi.fn>){
 vi.stubGlobal("fetch",fetcher||vi.fn(async (url: string)=>response(url==="/api/league-snapshot"?snapshot:{})));
 const view=render(<MemoryRouter><DataManagementScreen diagnostics={diagnostics}/></MemoryRouter>);
 return {...view,user:userEvent.setup()};
}
const button=(name: string)=>screen.getByRole("button",{name});
test("initial synchronization request bypasses cache",async()=>{
 const fetcher=vi.fn(async()=>response(base));
 setup(base,false,fetcher);
 await screen.findByRole("button",{name:"Sync APA data"});
 expect(fetcher).toHaveBeenCalledWith("/api/league-snapshot",expect.objectContaining({credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}}));
});
test("initial synchronization request is aborted on unmount",()=>{
 const fetcher=vi.fn<(...args: [string, RequestInit]) => Promise<unknown>>(()=>new Promise(()=>{}));
 const view=setup(base,false,fetcher);
 const signal=fetcher.mock.calls[0]![1].signal!;
 view.unmount();
 expect(signal.aborted).toBe(true);
});
test("pending snapshot exposes loading status",()=>{
 setup(base,false,vi.fn<(...args: [string, RequestInit]) => Promise<unknown>>(()=>new Promise(()=>{})));
 expect(screen.getByRole("status")).toHaveTextContent("Loading APA data");
});
test.each([[401,"Your dashboard session expired. Sign in again."],[500,"Unable to load APA data. Try again."]])("snapshot failure %s has actionable fallback",async(status,message)=>{
 setup(base,false,vi.fn(async()=>response({},false,status)));
 expect(await screen.findByRole("alert")).toHaveTextContent(message);
 expect(screen.queryByRole("button",{name:"Sync APA data"})).not.toBeInTheDocument();
});
test("invalid error JSON uses fallback message",async()=>{
 setup(base,false,vi.fn(async()=>({ok:false,status:502,json:async()=>{throw Error("Invalid JSON");}})));
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load APA data. Try again.");
});
test("read-only snapshot hides synchronization controls",async()=>{
 setup({...base,sync_available:false,synced_at:"2025-01-01"});
 await screen.findByText(/Last successful sync:/);
 expect(screen.queryByRole("button",{name:"Sync APA data"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Sync history"})).not.toBeInTheDocument();
});
test("successful sync timestamp uses saved date",async()=>{
 const synced_at="2025-01-01T12:00:00Z";
 setup({...base,synced_at});
 expect(await screen.findByText("Last successful sync: "+new Date(synced_at).toLocaleString())).toBeVisible();
});
test("historical progress preserves reported counts and defaults missing counts",async()=>{
 setup({...base,history_progress:{players:12,scored_matches:7}});
 const heading=await screen.findByRole("heading",{name:"Historical import"});
 const section=within(heading.closest("section")!);
 for(const [label,count] of [["Players","12"],["Scored matches","7"],["Failed matches","0"]]) expect(section.getByText(label,{exact:true}).parentElement!.querySelector("strong")!.textContent).toBe(count);
});
test("historical import links to diagnostics",async()=>{
 setup();
 expect(await screen.findByRole("link",{name:"View data coverage and troubleshoot imports"})).toHaveAttribute("href","/diagnostics");
});
async function details(progress: object){
 const {user}=setup({...base,history_progress:progress},true);
 const summary=await screen.findByText("Latest import details",{selector:"summary"});
 await user.click(summary);
 return within(summary.closest("details")!);
}
test("failure reason keys are rendered as readable labels",async()=>{
 const panel=await details({failure_reasons:{authorization_expired:2,invalid_score:3}});
 expect(panel.getByText("Import failures: authorization expired: 2 · invalid score: 3")).toBeVisible();
});
test("empty failure reasons do not invent failures",async()=>{
 const panel=await details({failure_reasons:{}});
 expect(panel.queryByText(/Import failures:/)).not.toBeInTheDocument();
});
test.each([true,false])("discovery interruption displays retry guidance for retryable=%s",async retryable=>{
 const panel=await details({batch:{discovery:{status:"interrupted",requests:2,interruption:{reason:"time_budget",stage:"player_history",operation:"Fetch",player_name:"Alice",alias_external_id:"101",session_name:"Winter",team_id:"12",retryable}}}});
 expect(panel.getByText("Discovery interruption: time budget")).toBeVisible();
 expect(panel.getByText(/player history · Fetch · Alice · Alias 101 · Winter · Team 12/)).toHaveTextContent(retryable?"May be retried later.":"Requires investigation or fresh authorization before retrying.");
});
test("discovery interruption omits absent optional metadata",async()=>{
 const panel=await details({batch:{discovery:{status:"interrupted",requests:0,interruption:{reason:"timeout",retryable:true}}}});
 expect(panel.getByText(/May be retried later/)).not.toHaveTextContent("undefined");
});
test("latest batch displays zero failures and eligible counts",async()=>{
 const panel=await details({batch:{matches:{status:"complete_batch",requests:4,failures:0,eligible_matches:0}}});
 expect(panel.getByText("Latest batch: matches: complete batch (4 requests, 0 failed, 0 eligible)")).toBeVisible();
});
test("latest batch omits unavailable counts",async()=>{
 const panel=await details({batch:{matches:{status:"complete_batch",requests:4}}});
 expect(panel.getByText("Latest batch: matches: complete batch (4 requests)")).toBeVisible();
});
test("multiple batch stages remain distinguishable",async()=>{
 const panel=await details({batch:{discovery:{status:"complete_batch",requests:2},matches:{status:"complete_batch",requests:3,failures:1}}});
 expect(panel.getByText("Latest batch: discovery: complete batch (2 requests) · matches: complete batch (3 requests, 1 failed)")).toBeVisible();
});
test("experimental statistics explanation follows checkbox",async()=>{
 const {user}=setup();
 await user.click(await screen.findByRole("button",{name:"Sync APA data"}));
 const dialog=within(screen.getByRole("dialog"));
 const checkbox=dialog.getByRole("checkbox",{name:/Include player match statistics/});
 await user.click(checkbox);
 expect(dialog.getByText(/If APA rejects the expanded query/)).toBeVisible();
 await user.click(checkbox);
 expect(dialog.queryByText(/If APA rejects the expanded query/)).not.toBeInTheDocument();
});
test("native cancel clears authorization field before reopening",async()=>{
 const {user}=setup();
 await user.click(await screen.findByRole("button",{name:"Sync APA data"}));
 const dialog=screen.getByRole("dialog");
 await user.type(within(dialog).getByLabelText("APA authorization token"),"synthetic-token");
 fireEvent(dialog,new Event("cancel",{cancelable:true}));
 await user.click(button("Sync APA data"));
 expect(within(screen.getByRole("dialog")).getByLabelText("APA authorization token")).toHaveValue("");
});
