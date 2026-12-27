import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter,Routes,Route} from "react-router-dom";
import {expect,test,vi} from "vitest";
import PlayerProfileScreen from "../../app/javascript/apa/PlayerProfileScreen.tsx";
import PlayerPerformanceCharts from "../../app/javascript/apa/PlayerPerformanceCharts.tsx";
const row={external_id:"a",starts_at:"2026-02-01",session_name:"Winter",team_name:"Own",team_external_id:"12",match_external_id:"99",opponent_team_name:"Rival",opponent_name:"Bob",opponent_alias_external_id:"202",skill_level:3,opponent_skill_level:4,won:true,points:3,opponent_points:0};
const older={...row,external_id:"b",starts_at:"2026-01-01",session_name:"Fall",team_name:"Other",team_external_id:"13",match_external_id:"98",skill_level:2,won:false,points:1};
const section=(name: string)=>within(screen.getByRole("heading",{name,exact:true}).closest("section")!);
function charts(rows: React.ComponentProps<typeof PlayerPerformanceCharts>["rows"],callback: React.ComponentProps<typeof PlayerPerformanceCharts>["onDrill"] = ()=>{}){
 render(<PlayerPerformanceCharts rows={rows} allRows={rows} onDrill={callback}/>);
}
test("single dated result is centered in progression chart",()=>{
 charts([row]);
 expect(screen.getByRole("img").querySelector("circle")).toHaveAttribute("cx","330");
});
test("progression chart orders observations chronologically",()=>{
 charts([row,older]);
 const circles=screen.getByRole("img").querySelectorAll("circle");
 expect([...circles].map(c=>c.getAttribute("cx"))).toEqual(["44","614"]);
 expect([...circles].map(c=>c.getAttribute("cy"))).toEqual(["150","124"]);
});
test.each([{starts_at:null},{starts_at:"invalid"},{skill_level:8},{skill_level:2.5}])("progression excludes invalid observation %j",change=>{
 charts([{...row,...change}]);
 expect(screen.getByText("No dated skill-level results.")).toBeVisible();
});
test("same-day observations share centered x coordinate",()=>{
 charts([row,{...row,external_id:"b",skill_level:4}]);
 expect([...screen.getByRole("img").querySelectorAll("circle")].map(c=>c.getAttribute("cx"))).toEqual(["330","330"]);
});
test("session points average excludes unscored observations",()=>{
 charts([row,{...row,external_id:"b",points:null,won:false}]);
 const session=section("Session trends");
 expect(session.getByText("3.00")).toBeVisible();
 expect(session.getByText("50%")).toBeVisible();
});
test("session without points shows unknown average",()=>{
 charts([{...row,points:null}]);
 expect(section("Session trends").getByText("—")).toBeVisible();
});
test("session trends order oldest session first",()=>{
 charts([row,older]);
 expect([...screen.getByRole("heading",{name:"Session trends"}).closest("section")!.querySelectorAll(".apa-profile-session > strong")].map(e=>e.textContent)).toEqual(["Fall","Winter"]);
});
test.each([[true,"positive"],[false,"negative"]])("matchup tone reflects win=%s",(won,tone)=>{
 charts([{...row,won}]);
 expect(section("Matchup performance").getByText("SL 4").closest("div")).toHaveAttribute("data-tone",tone);
});
test("balanced matchup has neutral tone",()=>{
 charts([row,{...row,external_id:"b",won:false}]);
 expect(section("Matchup performance").getByText("SL 4").closest("div")).toHaveAttribute("data-tone","neutral");
});
test("matchup drill emits exact opponent skill",async()=>{
 const callback=vi.fn(),user=userEvent.setup();
 charts([row],callback);
 await user.click(section("Matchup performance").getByRole("button",{name:"View matches"}));
 expect(callback).toHaveBeenCalledWith("opponentSkill","vs SL 4",4);
});
async function profile(scores: import("../../app/javascript/types/apa.ts").ScoreObservation[]=[row,older],memberships: unknown[]=[]){
 vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>({name:"Alice",alias_external_id:"101",scores,memberships})})));
 render(<MemoryRouter initialEntries={["/players/101"]}><Routes><Route path="/players/:aliasId" element={<PlayerProfileScreen/>}/></Routes></MemoryRouter>);
 await screen.findByRole("heading",{name:"Alice"});
 return userEvent.setup();
}
test("missing memberships do not imply missing scores",async()=>{
 await profile();
 expect(screen.getByText("No imported memberships")).toBeVisible();
 expect(screen.getByRole("button",{name:"View matches contributing to Played"})).toHaveTextContent("2");
});
test("team filter distinguishes historical team identifiers",async()=>{
 const user=await profile();
 await user.selectOptions(screen.getByLabelText("Team"),"13");
 expect(screen.getByRole("button",{name:"View matches contributing to Played"})).toHaveTextContent("1");
 expect(screen.getByRole("button",{name:"View matches contributing to Losses"})).toHaveTextContent("1");
});
test("combined filters with no matching history show explicit empty state",async()=>{
 const user=await profile();
 await user.selectOptions(screen.getByLabelText("Session"),"Winter");
 await user.selectOptions(screen.getByLabelText("Own skill level"),"2");
 expect(screen.getByText("No imported results for this selection.")).toBeVisible();
});
test("unverified opponent does not appear in head-to-head records",async()=>{
 await profile([{...row,opponent_alias_external_id:null}]);
 expect(section("Head-to-head records").getByText("No imported opponents.")).toBeVisible();
 expect(section("Individual match history").getByText("Bob")).toBeVisible();
});
test("same-name opponents remain separate by verified alias",async()=>{
 await profile([row,{...older,opponent_alias_external_id:"303"}]);
 expect(section("Head-to-head records").getAllByRole("link",{name:"Bob"}).map(l=>l.getAttribute("href"))).toEqual(["/players/202","/players/303"]);
});
test("history links to exact historical match and omits incomplete links",async()=>{
 await profile([row,{...older,match_external_id:null}]);
 const history=section("Individual match history");
 expect(history.getByRole("link",{name:"Match details"})).toHaveAttribute("href","/matches/12/99");
 expect(history.getByText("—",{selector:"td"})).toBeVisible();
});

test("same-named sessions in different years remain distinct in filters and trends",async()=>{
 const user=await profile([{...row,session_name:"Fall",session_external_id:"101",session_year:2026},{...older,session_name:"Fall",session_external_id:"102",session_year:2025}]);
 expect(section("Session trends").getByText("Fall 2026")).toBeVisible();
 expect(section("Session trends").getByText("Fall 2025")).toBeVisible();
 await user.selectOptions(screen.getByLabelText("Session"),"102");
 expect(screen.getByRole("button",{name:"View matches contributing to Played"})).toHaveTextContent("1");
 expect(section("Individual match history").getByRole("link",{name:"Match details"})).toHaveAttribute("href","/matches/13/98");
 expect(section("Session trends").queryByText("Fall 2026")).not.toBeInTheDocument();
});
