import {render,screen,within} from "@testing-library/react";
import {MemoryRouter,Routes,Route} from "react-router-dom";
import {expect,test,vi} from "vitest";
import MatchDetailScreen from "../../app/javascript/apa/MatchDetailScreen.tsx";
const home={external_id:"12",name:"Own Team"},away={external_id:"13",name:"Rival"};
const fixture={external_id:"20",home,away,starts_at:"2099-01-01",week:2,status:"SCHEDULED"};
const row={match_external_id:"20",team_external_id:"12",match_position:1,player_name:"Alex",alias_external_id:"101",skill_level:3,opponent_name:"Blake",opponent_skill_level:4,points:3,opponent_points:0,won:true};
function setup({match=fixture,history=null,live=true,captain=true,ok=true,rows=[],roster=[]}: {match?: import("../../app/javascript/types/apa.ts").ScheduleMatch;history?:unknown;live?:boolean;captain?:boolean;ok?:boolean;rows?:unknown[];roster?:unknown[]}={}){
 const team={...home,in_latest_sync:true,schedule:{matches:[match]},opponent_rosters:{"13":{players:roster}}};
 vi.stubGlobal("fetch",vi.fn(async (path: string)=>({ok,json:async()=>path==="/api/league-snapshot"?{teams:live?[team]:[],history_evidence:{group:{scores:rows}}}:history||{matches:[]}})));
 render(<MemoryRouter initialEntries={["/matches/12/20"]}><Routes><Route path="/matches/:teamId/:matchId" element={<MatchDetailScreen captainTools={captain}/>}/></Routes></MemoryRouter>);
}
test("upcoming captain match exposes planning and verified opponent roster",async()=>{
 setup({roster:[{name:"Blake",alias_external_id:"102",skill_level:4}]});
 expect(await screen.findByRole("link",{name:"Plan lineup"})).toHaveAttribute("href","/lineups?team=12&match=20");
 expect(screen.getByRole("link",{name:"Blake"})).toHaveAttribute("href","/players/102");
});
test("member cannot plan lineup and missing roster is explicit",async()=>{
 setup({captain:false});expect(await screen.findByText("Opponent roster unavailable.")).toBeVisible();
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("bye omits roster and planning",async()=>{
 setup({match:{...fixture,away:{external_id:"",name:"Bye"}}});expect(await screen.findByText("Bye week — no opponent lineup.")).toBeVisible();
 expect(screen.queryByRole("heading",{name:"Opponent roster"})).not.toBeInTheDocument();
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("completed match displays only its own individual results",async()=>{
 setup({match:{...fixture,status:"COMPLETED",scored:true,scores:{home:8,away:5}},rows:[row,{...row,match_position:2,team_external_id:"99",player_name:"Unrelated"}]});
 expect(await screen.findByText("1 of 5 individual positions available. Team totals may include bonus points.")).toBeVisible();
 expect(screen.getByText("8 – 5")).toBeVisible();
 expect(screen.getByRole("link",{name:"Alex"})).toHaveAttribute("href","/players/101");
 expect(screen.queryByText("Unrelated")).not.toBeInTheDocument();
});
test("completed match without scoresheet does not invent individual results",async()=>{
 setup({match:{...fixture,status:"COMPLETED"}});expect(await screen.findByText("Individual scores are not available yet.")).toBeVisible();
});
test("historical away match uses archived score and individual evidence",async()=>{
 setup({live:false,history:{name:"Archived Team",matches:[{external_id:"20",opponent_name:"Rival",opponent_external_id:"13",home:false,points:4,opponent_points:9}],individual_results:{"20":[row]}}});
 expect(await screen.findByRole("heading",{name:"Archived Team vs Rival"})).toBeVisible();
 expect(screen.getByText("4 – 9")).toBeVisible();
 expect(within(screen.getByRole("article",{name:"Match 1"})).getByRole("link",{name:"Alex"})).toBeVisible();
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("missing match offers return to schedule",async()=>{
 setup({live:false});expect(await screen.findByRole("link",{name:"Back to matches"})).toHaveAttribute("href","/matches");
});
test("failed snapshot displays alert",async()=>{setup({ok:false});expect(await screen.findByRole("alert")).toBeVisible();});
