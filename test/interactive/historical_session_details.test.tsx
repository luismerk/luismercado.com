import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import HistoricalMatches from "../../app/javascript/apa/HistoricalMatches.tsx";

const teams = [{name:"Own",external_id:"12",session_name:"Winter",session_year:2026,session_external_id:"2"},{name:"Own",external_id:"11",session_name:"Fall",session_year:2025,session_external_id:"1"},{name:"Rival",external_id:"13",session_name:"Spring",session_year:2026,session_external_id:"3"}];
const matches = [
 {external_id:"1",week:1,starts_at:"2025-01-01",opponent_name:"Win team",points:9,opponent_points:6},
 {external_id:"2",week:2,starts_at:"2025-01-02",opponent_name:"Loss team",points:5,opponent_points:10},
 {external_id:"3",week:3,starts_at:"2025-01-03",opponent_name:"Tie team",points:7,opponent_points:7},
 {external_id:"4",week:4,starts_at:"2099-01-01",opponent_name:"Future team",points:null,opponent_points:null},
 {external_id:"5",week:null,starts_at:null,opponent_name:"Incomplete team",points:4,opponent_points:null}
];
const profile={session_name:"Winter",schedule_imported:true,matches,players:[{alias_external_id:"101",name:"Alice",played:2,wins:1,points:4},{alias_external_id:"102",name:"Bob",played:3,wins:2,points:7},{alias_external_id:"103",name:"New player",played:0,wins:0,points:0}]};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
function setup({analytics=false,data=profile,directory=teams,failDirectory=false,failProfile=false}: {analytics?:boolean;data?:unknown;directory?:unknown[];failDirectory?:boolean;failProfile?:boolean}={}){
 vi.stubGlobal("fetch",vi.fn(async (url: string)=>url==="/api/history-teams"?response({teams:directory},!failDirectory):response(data,!failProfile)));
 render(<MemoryRouter><HistoricalMatches analytics={analytics}/></MemoryRouter>);
 return userEvent.setup();
}
async function choose(options={}){
 const user=setup(options);
 await screen.findByRole("option",{name:"Own"});
 await user.selectOptions(screen.getByLabelText("Team"),"Own");
 await user.selectOptions(screen.getByLabelText("Session"),"12");
 return user;
}
const metric=(label: string)=>screen.getByText(label,{exact:true}).parentElement!;
test("team choices are unique and sorted",async()=>{
 setup();
 await screen.findByRole("option",{name:"Own"});
 expect(within(screen.getByLabelText("Team")).getAllByRole("option").map(o=>o.textContent)).toEqual(["Choose team","Own","Rival"]);
});
test("sessions sorted newest first for selected team",async()=>{
 const user=setup();
 await screen.findByRole("option",{name:"Own"});
 await user.selectOptions(screen.getByLabelText("Team"),"Own");
 expect(within(screen.getByLabelText("Session")).getAllByRole("option").map(o=>o.textContent)).toEqual(["Choose session","Winter · #12","Fall · #11"]);
});
test("switching team clears previous session and results",async()=>{
 const user=await choose();
 await screen.findByRole("link",{name:"Win team"});
 await user.selectOptions(screen.getByLabelText("Team"),"Rival");
 expect(screen.getByLabelText("Session")).toHaveValue("");
 expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
test("directory failure displayed",async()=>{
 setup({failDirectory:true});
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load sessions.");
});
test("profile failure displayed",async()=>{
 await choose({failProfile:true});
 expect(await screen.findByRole("alert")).toHaveTextContent("Historical team unavailable.");
});
test("empty directory offers no team choices",async()=>{
 setup({directory:[]});
 expect(within(screen.getByLabelText("Team")).getAllByRole("option")).toHaveLength(1);
});
test.each([["Points","21"],["W–L–T","1–1–1"],["Points / match","7.0"],["Scored matches","3"]])("historical summary %s excludes incomplete fixtures",async(label,value)=>{
 await choose();
 await screen.findByRole("link",{name:"Win team"});
 expect(metric(label).querySelector("strong")).toHaveTextContent(value);
});
test("scored filter includes win loss and tie only",async()=>{
 const user=await choose();
 await screen.findByRole("link",{name:"Win team"});
 await user.selectOptions(screen.getByLabelText("Matches"),"completed");
 expect(screen.getAllByRole("row")).toHaveLength(4);
 expect(screen.queryByRole("link",{name:"Incomplete team"})).not.toBeInTheDocument();
});
test("upcoming filter excludes undated incomplete fixtures",async()=>{
 const user=await choose();
 await screen.findByRole("link",{name:"Win team"});
 await user.selectOptions(screen.getByLabelText("Matches"),"upcoming");
 expect(screen.getAllByRole("row")).toHaveLength(2);
 expect(screen.getByRole("link",{name:"Future team"})).toBeVisible();
});
test("fixture link identifies selected historical team",async()=>{
 await choose();
 expect(await screen.findByRole("link",{name:"Win team"})).toHaveAttribute("href","/matches/12/1");
});
test("incomplete fixture uses unknown score week and date",async()=>{
 await choose();
 const link=await screen.findByRole("link",{name:"Incomplete team"});
 expect(within(link.closest("tr")!).getAllByRole("cell").map(c=>c.textContent)).toEqual(["—","—","—"]);
});
test("partial schedule identified explicitly",async()=>{
 await choose({data:{...profile,schedule_imported:false}});
 expect(await screen.findByText("Winter · Partial schedule")).toBeVisible();
});
test("empty results display unknown totals and no fixtures",async()=>{
 await choose({data:{...profile,matches:[]}});
 expect(await screen.findByText("No matching fixtures.")).toBeVisible();
 expect(metric("Points").querySelector("strong")).toHaveTextContent("—");
 expect(metric("Scored matches").querySelector("strong")).toHaveTextContent("0");
});
test("analytics hides fixture filter and sorts players by points",async()=>{
 await choose({analytics:true});
 await screen.findByRole("link",{name:"Bob"});
 expect(screen.queryByLabelText("Matches")).not.toBeInTheDocument();
 expect(screen.getAllByRole("rowheader").map(r=>r.textContent)).toEqual(["Bob","Alice","New player"]);
});
test("analytics displays calculated points per match",async()=>{
 await choose({analytics:true});
 const link=await screen.findByRole("link",{name:"Bob"});
 expect(within(link.closest("tr")!).getByRole("cell",{name:"2.33"})).toBeVisible();
});
test("analytics links to historical player identity",async()=>{
 await choose({analytics:true});
 expect(await screen.findByRole("link",{name:"Alice"})).toHaveAttribute("href","/players/101");
});
test("analytics distinguishes zero appearances from zero performance",async()=>{
 await choose({analytics:true});
 const link=await screen.findByRole("link",{name:"New player"});
 expect(within(link.closest("tr")!).getAllByRole("cell").map(c=>c.textContent)).toEqual(["0","—","—","—"]);
});
