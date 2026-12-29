import {render,screen,within} from "@testing-library/react";
import {MemoryRouter,Routes,Route} from "react-router-dom";
import {expect,test,vi} from "vitest";
import MatchDetailScreen from "../../app/javascript/apa/MatchDetailScreen.tsx";
import ScheduleScreen,{NextMatch} from "../../app/javascript/apa/ScheduleScreen.tsx";
const own={external_id:"12",name:"Own"},rival={external_id:"13",name:"Rival"};
const fixture={external_id:"20",home:own,away:rival,starts_at:"2099-01-01",week:2,status:"SCHEDULED"};
const row={match_external_id:"20",team_external_id:"12",match_position:1,player_name:"Alice",alias_external_id:"101",skill_level:3,opponent_name:"Bob",opponent_alias_external_id:"102",opponent_skill_level:4,points:2,opponent_points:1,won:true};
const final={...fixture,status:"COMPLETED",scored:true,scores:{home:8,away:5}};
function setup({match=fixture,rows=[],archived=false,history,roster=[],historyOk=true}: {match?:object;rows?:unknown[];archived?:boolean;history?:unknown;roster?:unknown[];historyOk?:boolean}={}){
 const team={...own,in_latest_sync:!archived,schedule:{matches:history?[]:[match]},opponent_rosters:{"13":{players:roster}}};
 vi.stubGlobal("fetch",vi.fn(async (url: string)=>({ok:url==="/api/league-snapshot"||historyOk,json:async()=>url==="/api/league-snapshot"?{teams:[team],history_evidence:{a:{scores:rows}}}:history||{matches:[]}})));
 render(<MemoryRouter initialEntries={["/matches/12/20"]}><Routes><Route path="/matches/:teamId/:matchId" element={<MatchDetailScreen captainTools/>}/></Routes></MemoryRouter>);
}
test("archived upcoming fixture does not permit lineup planning",async()=>{
 setup({archived:true});
 await screen.findByRole("heading",{name:"Own vs Rival"});
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("past uncompleted fixture is not labeled upcoming",async()=>{
 setup({match:{...fixture,starts_at:"2020-01-01"}});
 expect(await screen.findByText("Week 2 · Match details")).toBeVisible();
 expect(screen.queryByRole("link",{name:"Plan lineup"})).not.toBeInTheDocument();
});
test("missing opponent name and date have explicit fallback",async()=>{
 setup({match:{...fixture,away:null,starts_at:null,week:null}});
 expect(await screen.findByRole("heading",{name:"Own vs Unknown opponent"})).toBeVisible();
 expect(screen.getByText("Date unavailable · Home")).toBeVisible();
});
test("away fixture displays venue and orientation",async()=>{
 setup({match:{...fixture,home:rival,away:own,venue:"Club"}});
 await screen.findByRole("heading",{name:"Own vs Rival"});
 expect(screen.getByText(/ · Away · Club$/)).toBeVisible();
});
test("completed away score is oriented to own team",async()=>{
 setup({match:{...final,home:rival,away:own}});
 expect(await screen.findByText("5 – 8")).toBeVisible();
 expect(screen.getByText("Loss",{exact:true})).toBeVisible();
});
test("confirmed tied score is labeled tie",async()=>{
 setup({match:{...final,scores:{home:7,away:7}}});
 expect(await screen.findByText("7 – 7")).toBeVisible();
 expect(screen.getByText("Tie",{exact:true})).toBeVisible();
});
test("invalid final score does not display team result",async()=>{
 setup({match:{...final,scores:{home:-1,away:5}}});
 await screen.findByRole("heading",{name:"Own vs Rival"});
 expect(document.querySelector(".apa-match-detail-score")).toBeNull();
});
test("individual rows can exist before final team score",async()=>{
 setup({rows:[row]});
 expect(await screen.findByRole("heading",{name:"Individual match results"})).toBeVisible();
 expect(screen.queryByRole("heading",{name:"Opponent roster"})).not.toBeInTheDocument();
});
test("duplicate positions use latest record and sort numerically",async()=>{
 setup({match:final,rows:[{...row,match_position:2,player_name:"Second",alias_external_id:"201"},row,{...row,player_name:"Corrected"}]});
 const cards=await screen.findAllByRole("article");
 expect(cards.map(card=>card.getAttribute("aria-label"))).toEqual(["Match 1","Match 2"]);
 expect(within(cards[0]).getByRole("link",{name:"Corrected"})).toBeVisible();
 expect(within(cards[1]).getByRole("link",{name:"Second"})).toBeVisible();
});
test("invalid positions and unrelated matches excluded",async()=>{
 setup({match:final,rows:[row,{...row,match_position:0},{...row,match_position:6},{...row,match_position:3,match_external_id:"other"}]});
 expect(await screen.findByText("1 of 5 individual positions available. Team totals may include bonus points.")).toBeVisible();
});
test("unknown individual player and scores have explicit placeholders",async()=>{
 setup({match:final,rows:[{...row,player_name:null,alias_external_id:null,skill_level:null,points:null,opponent_points:null,won:null}]});
 const card=await screen.findByRole("article",{name:"Match 1"});
 expect(card).toHaveTextContent("— Unknown player");
 expect(within(card).getByText("—–—")).toBeVisible();
 expect(within(card).getByText("Racks —–—")).toBeVisible();
 expect(card.querySelectorAll('[data-result=""]')).toHaveLength(2);
});
test("opponent alias links to verified profile",async()=>{
 setup({match:final,rows:[row]});
 expect(await screen.findByRole("link",{name:"Bob"})).toHaveAttribute("href","/players/102");
});
test("historical home tie displays archived result",async()=>{
 setup({history:{name:"Archive",matches:[{external_id:"20",home:true,opponent_name:"Rival",points:7,opponent_points:7}]}});
 expect(await screen.findByText("7 – 7")).toBeVisible();
 expect(screen.getByText("Tie",{exact:true})).toBeVisible();
});
test("historical fixture with incomplete score has no result",async()=>{
 setup({history:{name:"Archive",matches:[{external_id:"20",home:true,opponent_name:"Rival",points:7,opponent_points:null}]}});
 await screen.findByRole("heading",{name:"Archive vs Rival"});
 expect(document.querySelector(".apa-match-detail-score")).toBeNull();
});
test("failed historical lookup provides return link",async()=>{
 setup({history:{},historyOk:false});
 expect(await screen.findByRole("heading",{name:"Match unavailable"})).toBeVisible();
 expect(screen.getByRole("link",{name:"Back to matches"})).toHaveAttribute("href","/matches");
});
function schedule(teams: unknown[],Component: React.ComponentType=ScheduleScreen){
 vi.stubGlobal("fetch",vi.fn(async (url: string)=>({ok:true,json:async()=>({teams:url==="/api/league-snapshot"?teams:[]})})));
 render(<MemoryRouter><Component/></MemoryRouter>);
}
test("schedule without teams links to team page",async()=>{
 schedule([]);
 expect(await screen.findByRole("link",{name:"View teams"})).toHaveAttribute("href","/team");
});
test("team with missing schedule shows unavailable state",async()=>{
 schedule([{...own,in_latest_sync:true}]);
 expect(await screen.findByText("Schedule unavailable.")).toBeVisible();
});
test("empty schedule shows both empty match groups",async()=>{
 schedule([{...own,in_latest_sync:true,schedule:{matches:[]}}]);
 expect(await screen.findAllByText("No matches available.")).toHaveLength(2);
});
test("next match excludes scored future fixtures",async()=>{
 schedule([{...own,in_latest_sync:true,schedule:{matches:[{...fixture,scored:true}]}}],NextMatch);
 expect(await screen.findByText("No upcoming matches.")).toBeVisible();
});
test("next match shows unknown venue and status",async()=>{
 schedule([{...own,in_latest_sync:true,schedule:{matches:[{...fixture,status:null}]}}],NextMatch);
 expect(await screen.findByText("Venue unavailable · Status unavailable")).toBeVisible();
});

test("match bubbles identify winners and losers on either side",async()=>{
 setup({match:final,rows:[row,{...row,match_position:2,won:false}]});
 const cards=await screen.findAllByRole("article");
 expect(cards[0].querySelector(".apa-individual-player")).toHaveAttribute("data-result","W");
 expect(cards[1].querySelector(".apa-individual-player")).toHaveAttribute("data-result","L");
 expect(cards[0].querySelectorAll('[data-result="L"]')).toHaveLength(1);
 expect(cards[1].querySelectorAll('[data-result="W"]')).toHaveLength(1);
});
