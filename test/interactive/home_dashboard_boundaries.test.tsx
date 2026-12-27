import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import HomeDashboard from "../../app/javascript/apa/HomeDashboard.tsx";
const own={external_id:"12",name:"Own"},rival={external_id:"13",name:"Rival"};
const fixture={external_id:"20",home:own,away:rival,starts_at:"2099-01-01",status:"SCHEDULED",week:2,venue:"Club"};
const final={...fixture,starts_at:"2025-01-01",status:"COMPLETED",scored:true,scores:{home:9,away:6}};
const alice={external_id:"1",alias_external_id:"101",name:"Alice",skill_level:3};
const row={external_id:"a",team_external_id:"12",alias_external_id:"101",won:true,points:3,starts_at:"2025-01-01"};
function setup({matches=[fixture],players=[alice],scores=[],teams,synced_at,captainTools=true,fetcher}: {matches?: object[]; players?: object[]; scores?: object[]; teams?: object[]; synced_at?: string; captainTools?: boolean; fetcher?: ReturnType<typeof vi.fn>}={}){
 vi.stubGlobal("fetch",fetcher||vi.fn(async()=>({ok:true,json:async()=>({teams:teams??[{...own,players,schedule:{matches}}],history_evidence:{a:{scores}},synced_at})})));
 render(<MemoryRouter><HomeDashboard captainTools={captainTools}/></MemoryRouter>);
 return userEvent.setup();
}
afterEach(()=>sessionStorage.clear());
const section=(name: string)=>within(screen.getByRole("heading",{name}).closest("section")!);
const metric=(label: string)=>section("Session overview").getByText(label,{exact:true}).parentElement!.querySelector("strong")!;
const player=(name: string)=>within(screen.getByRole("rowheader",{name}).closest("tr")!);
test("dashboard loading state is visible before snapshot",()=>{
 setup({fetcher:vi.fn(()=>new Promise(()=>{}))});
 expect(screen.getByRole("status")).toHaveTextContent("Loading dashboard");
});
test("missing teams property is treated as empty snapshot",async()=>{
 setup({fetcher:vi.fn(async()=>({ok:true,json:async()=>({})}))});
 expect(await screen.findByText("No current teams available.")).toBeVisible();
});
test("archived-only snapshot has no current dashboard",async()=>{
 setup({teams:[{...own,in_latest_sync:false}]});
 expect(await screen.findByText("No current teams available.")).toBeVisible();
});
test("earliest upcoming fixture is chosen independently of API order",async()=>{
 setup({matches:[{...fixture,external_id:"21",starts_at:"2099-02-01",away:{...rival,name:"Later"}},fixture]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").getByRole("heading",{name:"Rival"})).toBeVisible();
});
test("future scored and completed fixtures cannot be next match",async()=>{
 setup({matches:[{...fixture,scored:true},{...fixture,status:"COMPLETED"}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").getByText("No upcoming matches.")).toBeVisible();
});
test("away fixture displays home opponent",async()=>{
 setup({matches:[{...fixture,home:rival,away:own}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").getByRole("heading",{name:"Rival"})).toBeVisible();
});
test("missing opponent name is explicitly unavailable",async()=>{
 setup({matches:[{...fixture,away:null}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").getByRole("heading",{name:"Opponent unavailable"})).toBeVisible();
});
test("missing week and venue do not fabricate metadata",async()=>{
 setup({matches:[{...fixture,week:null,venue:null}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").queryByText(/^Week /)).not.toBeInTheDocument();
 expect(section("Next match").queryByText(/Club/)).not.toBeInTheDocument();
});
test("bye detection ignores case and surrounding whitespace",async()=>{
 setup({matches:[{...fixture,away:{...rival,name:" BYE "}}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Next match").getByRole("heading",{name:"Bye week"})).toBeVisible();
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("no confirmed results leave all four metrics unknown",async()=>{
 setup();
 await screen.findByRole("heading",{name:"Own"});
 for(const label of ["Team points","W–L–T","Points / match","Matches played"]) expect(metric(label)).toHaveTextContent("—");
});
test("confirmed zero points remain numeric rather than unknown",async()=>{
 setup({matches:[{...final,scores:{home:0,away:9}}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(metric("Team points").textContent).toBe("0");
 expect(metric("Points / match").textContent).toBe("0.0");
});
test("confirmed tie contributes to team record",async()=>{
 setup({matches:[{...final,scores:{home:7,away:7}}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(metric("W–L–T").textContent).toBe("0–0–1");
});
test("recent form is limited to five latest confirmed fixtures",async()=>{
 setup({matches:Array.from({length:6},(_,i)=>({...final,external_id:String(i),starts_at:"2025-01-0"+(i+1),away:{...rival,name:"Rival "+i}}))});
 await screen.findByRole("heading",{name:"Own"});
 const recent=section("Recent team form");
 expect(recent.getAllByRole("listitem")).toHaveLength(5);
 expect(recent.getAllByRole("listitem")[0]).toHaveTextContent("Rival 5");
 expect(recent.queryByRole("link",{name:"Rival 0"})).not.toBeInTheDocument();
});
test("missing confirmed opponent name retains match link",async()=>{
 setup({matches:[{...final,away:{external_id:"13"}}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(section("Recent team form").getByRole("link",{name:"Opponent unavailable"})).toHaveAttribute("href","/matches/12/20");
});
test("unlinked roster player remains plain text with unknown statistics",async()=>{
 setup({players:[{name:"Unknown",skill_level:null}],scores:[row]});
 await screen.findByRole("heading",{name:"Own"});
 expect(player("Unknown").queryByRole("link")).not.toBeInTheDocument();
 expect(player("Unknown").getAllByRole("cell").map(c=>c.textContent)).toEqual(["—","—","—","—"]);
});
test("player zero points are shown as recorded zero",async()=>{
 setup({scores:[{...row,won:false,points:0}]});
 await screen.findByRole("heading",{name:"Own"});
 expect(player("Alice").getAllByRole("cell").map(c=>c.textContent)).toEqual(["3","0–1","0.0","L"]);
});
test("player form is limited to five latest results",async()=>{
 setup({scores:Array.from({length:6},(_,i)=>({...row,external_id:String(i),starts_at:"2025-01-0"+(i+1),won:i%2===0}))});
 await screen.findByRole("heading",{name:"Own"});
 expect(player("Alice").getAllByRole("cell").at(-1)!.textContent).toBe("LWLWL");
});
test("saved sync timestamp is rendered when supplied",async()=>{
 const synced_at="2025-01-01T12:00:00Z";
 setup({synced_at});
 await screen.findByRole("heading",{name:"Own"});
 expect(screen.getByText("Saved APA data · Updated "+new Date(synced_at).toLocaleString())).toBeVisible();
});
test("missing sync timestamp does not imply freshness",async()=>{
 setup();
 await screen.findByRole("heading",{name:"Own"});
 expect(screen.queryByText(/Saved APA data · Updated/)).not.toBeInTheDocument();
});
test("team selection still works when session storage write fails",async()=>{
 const user=setup({teams:[{...own},{...rival}]});
 await screen.findByRole("heading",{name:"Own"});
 vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw new Error("Unavailable");});
 await user.selectOptions(screen.getByRole("combobox"),"13");
 expect(screen.getByRole("heading",{name:"Rival"})).toBeVisible();
});
