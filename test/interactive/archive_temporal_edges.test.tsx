import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {expect,test,vi} from "vitest";
import TeamHistoryScreen from "../../app/javascript/apa/TeamHistoryScreen.tsx";
import HistoryTemporalPanel from "../../app/javascript/apa/HistoryTemporalPanel.tsx";

const session={id:1,season:"winter",year:2025,session_points:0,matches_played:0,matches_won:0,matches_lost:0,matches_tied:0,win_rate:0,division_rank:1};
const team={id:1,name:"Legacy team",sessions:[session]};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
async function archive(teams: unknown[]=[team],error: object | null=null){
 vi.stubGlobal("fetch",vi.fn(async url=>url==="/api/team-history"?response(error||{teams},!error):response({teams:[]})));
 render(<MemoryRouter><TeamHistoryScreen/></MemoryRouter>);
 const user=userEvent.setup();
 await user.click(screen.getByText("Archived manual session summaries"));
 return user;
}
test("empty legacy archive is distinct from imported history",async()=>{
 await archive([]);
 expect(await screen.findByText("No team history available yet.")).toBeVisible();
 expect(screen.getByRole("heading",{name:"Completed session history"})).toBeVisible();
});
test("legacy team without sessions has explicit empty state",async()=>{
 await archive([{...team,sessions:[]}]);
 expect(await screen.findByText("No team session results recorded yet.")).toBeVisible();
});
test("legacy request reports server error",async()=>{
 await archive([],{error:"Archive unavailable"});
 expect(await screen.findByRole("alert")).toHaveTextContent("Archive unavailable");
});
test("legacy request uses fallback error when server omits message",async()=>{
 await archive([],{});
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load team history.");
});
test("zero legacy results are preserved rather than shown as unknown",async()=>{
 await archive();
 const row=within((await screen.findByRole("rowheader",{name:"Winter 2025"})).closest("tr")!);
 expect(row.getAllByRole("cell").map(c=>c.textContent)).toEqual(["0","0","0","0","0","0%","1"]);
});
test("unknown legacy results show em dashes",async()=>{
 await archive([{...team,sessions:[{id:1,season:"fall",year:2025}]}]);
 const row=within((await screen.findByRole("rowheader",{name:"Fall 2025"})).closest("tr")!);
 expect(row.getAllByRole("cell").map(c=>c.textContent)).toEqual(Array(7).fill("—"));
});
test.each([[1,"true"],[2,"false"]])("legacy rank %s has correct first-place marker",async(rank,first)=>{
 await archive([{...team,sessions:[{...session,division_rank:rank}]}]);
 const row=within((await screen.findByRole("rowheader",{name:"Winter 2025"})).closest("tr")!);
 expect(row.getAllByRole("cell").at(-1)!.querySelector("span")).toHaveAttribute("data-first",first);
});
test.each([[-5,"0%"],[120,"100%"]])("legacy win rate %s clamps visual bar",(async(rate,width)=>{
 await archive([{...team,sessions:[{...session,win_rate:rate}]}]);
 const row=(await screen.findByRole("rowheader",{name:"Winter 2025"})).closest("tr")!;
 expect(row.querySelector(".apa-stat-track span")).toHaveStyle({width});
}));
test("archive filter updates team and session counts independently",async()=>{
 const user=await archive([team,{id:2,name:"Second",sessions:[session,{...session,id:2,season:"fall"}]}]);
 await user.selectOptions(await screen.findByLabelText("Show team"),"2");
 expect(screen.getByText("1 teams · 2 sessions")).toBeVisible();
 expect(screen.queryByRole("heading",{name:"Legacy team"})).not.toBeInTheDocument();
});
test("legacy archive links to team statistics",async()=>{
 await archive();
 expect(screen.getByRole("link",{name:"View team statistics"})).toHaveAttribute("href","/stats");
});
const empty=()=>({counts:{},repeated_match_ids:[],identical_score_groups:[],future_scored:[],future_session_scored:[],imported_before_start:[],failed_matches:[]});
const record={id:"99",home:"Own",away:"Rival",session:"Winter",session_id:"12",positions:3,starts_at:null,imported_at:null,failure:null};
test("temporal panel hides absent audit",()=>{
 render(<HistoryTemporalPanel data={undefined}/>);
 expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
test.each([["future_scored","Future-dated matches with results"],["future_session_scored","Future-year sessions with results"],["imported_before_start","Results imported before scheduled start"]])("temporal audit exposes %s records",async(key,label)=>{
 const user=userEvent.setup();
 render(<HistoryTemporalPanel data={{...empty(),[key]:[record]}}/>);
 await user.click(screen.getByText(label+" (1)"));
 expect(screen.getByText("Own vs Rival (99)")).toBeVisible();
 expect(screen.getByText("Winter (12)")).toBeVisible();
});
test("temporal audit distinguishes missing scheduled and imported dates",async()=>{
 const user=userEvent.setup();
 render(<HistoryTemporalPanel data={{...empty(),failed_matches:[record]}}/>);
 await user.click(screen.getByText("Import failure details (1)"));
 const row=within(screen.getByText("Own vs Rival (99)").closest("tr")!);
 expect(row.getAllByRole("cell").map(c=>c.textContent)).toEqual(["Own vs Rival (99)","Winter (12)","Unknown","—","3","—"]);
});
test("temporal audit renders known dates and failure reason",async()=>{
 const user=userEvent.setup(),date="2026-01-01T12:00:00Z";
 render(<HistoryTemporalPanel data={{...empty(),failed_matches:[{...record,starts_at:date,imported_at:date,failure:"timeout"}]}}/>);
 await user.click(screen.getByText("Import failure details (1)"));
 expect(screen.getAllByText(new Date(date).toLocaleString())).toHaveLength(2);
 expect(screen.getByText("timeout")).toBeVisible();
});
test("audit count can exceed displayed sample length",()=>{
 render(<HistoryTemporalPanel data={{...empty(),counts:{failed_matches:100},failed_matches:[record]}}/>);
 expect(screen.getByText("Import failure details (100)")).toBeVisible();
});
test("identical score candidates remain separated into groups",async()=>{
 const user=userEvent.setup();
 render(<HistoryTemporalPanel data={{...empty(),identical_score_groups:[[record],[{...record,id:"100"}]]}}/>);
 await user.click(screen.getByText("Identical individual score groups (2)"));
 expect(screen.getByRole("heading",{name:"Candidate group 1"})).toBeVisible();
 expect(screen.getByRole("heading",{name:"Candidate group 2"})).toBeVisible();
 expect(screen.getByText("Own vs Rival (100)")).toBeVisible();
});
