import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {expect,test} from "vitest";
import OpponentComparison from "../../app/javascript/apa/OpponentComparison.tsx";
const player={external_id:"11",alias_external_id:"101",name:"Alice",skill_level:3};
const rival={external_id:"22",alias_external_id:"202",name:"Bob",skill_level:4};
const date="2026-01-01T12:00:00Z";
const team={external_id:"1",name:"Own",last_seen_at:date,players:[player],opponent_rosters:{"2":{name:"Rival",players:[rival]}}};
const match={external_id:"99",home:{external_id:"1",name:"Own"},away:{external_id:"2",name:"Rival"}};
const score={external_id:"history:a",match_external_id:"a",match_position:1,player_external_id:"11",alias_external_id:"101",skill_level:3,opponent_skill_level:4,won:true,points:3,opponent_points:0,starts_at:date,team_name:"Own",session_name:"Winter"};
function setup({own=team,fixture=match,history={},teams}: {own?: React.ComponentProps<typeof OpponentComparison>["team"]; fixture?: React.ComponentProps<typeof OpponentComparison>["match"]; history?: React.ComponentProps<typeof OpponentComparison>["normalizedHistory"]; teams?: React.ComponentProps<typeof OpponentComparison>["teams"]}={}){
 render(<MemoryRouter><OpponentComparison team={own} match={fixture} normalizedHistory={history} teams={teams}/></MemoryRouter>);
 return userEvent.setup();
}
const evidence=()=>screen.getByRole("heading",{name:"Historical matchup evidence"}).closest("section")!;
const alice=()=>within(evidence()).getByRole("link",{name:"Alice"}).closest("article")!;
const roster=()=>screen.getByRole("heading",{name:"Own"}).closest("div")!;
test("five eligible roster players expose legal skill total",()=>{
 setup({own:{...team,players:Array.from({length:5},(_,i)=>({...player,external_id:String(i),name:"Player "+i}))}});
 expect(within(roster()).getByText("5 players · 1 legal combinations · SL 15–15")).toBeVisible();
});
test("five high skill players cannot form legal lineup",()=>{
 setup({own:{...team,players:Array.from({length:5},(_,i)=>({...player,external_id:String(i),skill_level:6,name:"Player "+i}))}});
 expect(within(roster()).getByText("5 players · 0 legal combinations")).toBeVisible();
});
test("unidentified roster player remains visible but has no historical card",()=>{
 setup({own:{...team,players:[{name:"Unidentified",skill_level:null}]}});
 expect(within(roster()).getByText("Unidentified")).toBeVisible();
 expect(within(evidence()).queryByText("Unidentified")).not.toBeInTheDocument();
});
test("missing opponent side displays fallback",()=>{
 setup({fixture:{...match,away:null}});
 expect(screen.getByRole("heading",{name:"Opponent unavailable"})).toBeVisible();
});
test("opponent roster without saved name uses fixture name",()=>{
 setup({own:{...team,opponent_rosters:{"2":{players:[rival]}}}});
 expect(screen.getByRole("heading",{name:"Rival"})).toBeVisible();
});
test("away team identifies home opponent",()=>{
 setup({fixture:{...match,home:match.away,away:match.home}});
 expect(screen.getByRole("heading",{name:"Rival"})).toBeVisible();
});
test("empty rosters show explicit missing evidence",()=>{
 setup({own:{...team,players:[],opponent_rosters:{}}});
 expect(screen.getByText("No roster players available.")).toBeVisible();
});
test("no retrieval attempts has synchronization guidance",()=>{
 setup();
 expect(screen.getByText(/No finalized team match retrieval recorded yet/)).toBeVisible();
});
test.each([["token_expired","Token expired"],["legacy_history","Legacy history unavailable"],["unexpected","Unknown status"]])("failed history status %s is summarized", (status,label)=>{
 setup({history:{a:{status}}});
 expect(screen.getByText(label+": 1. Previously imported results are retained.")).toBeVisible();
});
test("import metrics count both sides as one matchup",()=>{
 setup({history:{a:{status:"complete",scores:[score,{...score,external_id:"history:b",player_external_id:"22",alias_external_id:"202",won:false}]}}});
 expect(screen.getByText("Loaded team matches").parentElement!.querySelector("strong")).toHaveTextContent("1");
 expect(screen.getByText("Loaded individual matchups").parentElement!.querySelector("strong")).toHaveTextContent("1");
 expect(screen.getByText("Failed attempts").parentElement!.querySelector("strong")).toHaveTextContent("0");
});
test.each([[true,true,"Enabled · Schedule available"],[false,false,"Disabled · Schedule unavailable"]])("sync diagnostics show enabled=%s available=%s",async(enabled,schedule_available,label)=>{
 const user=setup({own:{...team,match_history_diagnostics:{attempted_at:date,enabled,schedule_available,scored_matches:5,attempted_matches:2}}});
 await user.click(screen.getByText("Synchronization details"));
 expect(screen.getByText(new RegExp(label+" · 5 match candidates eligible · 2 attempted"))).toBeVisible();
});
test("opponent retrieval timestamp is displayed with status",()=>{
 setup({own:{...team,opponent_rosters:{"2":{players:[rival],sync_status:"rate_limited",attempted_at:date}}}});
 expect(screen.getByText("APA rate limited the opponent request. Last attempt: "+new Date(date).toLocaleString()+".")).toBeVisible();
});
test("observation timestamps distinguish own roster and opponent",()=>{
 setup({own:{...team,player_statistics:{synced_at:date,players:[]},opponent_rosters:{"2":{players:[rival],synced_at:date}}}});
 expect(screen.getByText(/Own roster observed/)).toHaveTextContent("Own statistics observed "+new Date(date).toLocaleString()+". Opponent observed "+new Date(date).toLocaleString()+".");
});
test("audit displays missing metadata without inventing names",async()=>{
 const user=setup({history:{a:{status:"complete",scores:[{...score,starts_at:null,session_name:null,team_name:null,opponent_name:null,opponent_external_id:"22",points:null,opponent_points:null}]}}});
 await user.click(within(alice()).getByRole("button",{name:"View 1 contributing matches"}));
 expect(screen.getByText("APA player 22")).toBeVisible();
 expect(screen.getByText(/Unknown date/)).toHaveTextContent("Unknown session");
 expect(screen.getByText(/Unknown team/)).toHaveTextContent("vs Unknown team");
 expect(screen.getAllByText("— / —")).toHaveLength(2);
});
test.each([["history:a","Historical import"],["original:a","Original sync"]])("audit identifies source %s",async(external_id,label)=>{
 const user=setup({history:{a:{status:"complete",scores:[{...score,external_id}]}}});
 await user.click(within(alice()).getByRole("button",{name:"View 1 contributing matches"}));
 expect(screen.getByText(new RegExp(label))).toBeVisible();
});
test("audit orders most recent evidence first",async()=>{
 const user=setup({history:{a:{status:"complete",scores:[score]},b:{status:"complete",scores:[{...score,external_id:"history:b",match_external_id:"b",starts_at:"2026-02-01"}]}}});
 await user.click(within(alice()).getByRole("button",{name:"View 2 contributing matches"}));
 const panel=screen.getByRole("heading",{name:"Alice · All contributing matches"}).closest("section")!;
 expect(within(panel).getAllByRole("link").map(l=>l.textContent)).toEqual(["APA #b","APA #a"]);
});
