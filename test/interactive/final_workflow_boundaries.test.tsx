import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, test, vi, afterEach } from "vitest";
import { MatchForm } from "../../app/javascript/apa/PracticeScreen.tsx";
import { TeamLineups } from "../../app/javascript/apa/LineupsScreen.tsx";
import PoolApp from "../../app/javascript/pool/PoolApp.tsx";
const button=(name: string)=>screen.getByRole("button",{name});
const select=(user: ReturnType<typeof userEvent.setup>,label: string,value: string)=>user.selectOptions(screen.getByLabelText(label,{exact:true}),value);
async function handicap(){
 const onSave=vi.fn(),user=userEvent.setup();
 render(<MatchForm names={["Me","Alex"]} selfName="Merk" busy={false} onSave={onSave}/>);
 await user.type(screen.getByLabelText("Player 2",{exact:true}),"Alex");
 await select(user,"Game","nine_ball");
 await select(user,"Match format","handicap");
 return {user,onSave};
}
test.each([["1","9",14,75],["3","5",25,38],["8","2",65,19]])("independent handicap presets SL%s and SL%s submit distinct targets",async(a,b,x,y)=>{
 const {user,onSave}=await handicap();
 await select(user,"Player 1 APA skill level preset",a);
 await select(user,"Player 2 APA skill level preset",b);
 expect(screen.getByLabelText("Player 1 points to win")).toHaveValue(x);
 expect(screen.getByLabelText("Player 2 points to win")).toHaveValue(y);
 await user.click(button("Start match"));
 expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({player_race_to:x,opponent_race_to:y,race_unit:"points"}));
});
test("custom preset selection does not erase manually entered handicap",async()=>{
 const {user,onSave}=await handicap();
 await select(user,"Player 2 APA skill level preset","9");
 await select(user,"Player 2 APA skill level preset","");
 expect(screen.getByLabelText("Player 2 points to win")).toHaveValue(75);
 await user.click(button("Start match"));
 expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({opponent_race_to:75}));
});
test("handicapped rack scoring resets both point targets",async()=>{
 const {user,onSave}=await handicap();
 await select(user,"Player 1 APA skill level preset","9");
 await select(user,"Player 2 APA skill level preset","1");
 await select(user,"Score by","racks");
 expect(screen.getByLabelText("Player 1 racks to win")).toHaveValue(5);
 expect(screen.getByLabelText("Player 2 racks to win")).toHaveValue(5);
 await user.click(button("Start match"));
 expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({race_unit:"racks",player_race_to:5,opponent_race_to:5}));
});
const players=Array.from({length:5},(_,i)=>({name:"Own "+i,external_id:String(i+1),skill_level:3}));
const opponents=Array.from({length:5},(_,i)=>({name:"Rival "+i,external_id:String(i+21),skill_level:3}));
const team={external_id:"12",name:"Own",players,opponent_rosters:{"13":{players:opponents}}};
const match={external_id:"99",starts_at:"2099-01-01",home:{external_id:"12",name:"Own"},away:{external_id:"13",name:"Rival"}};
const response=(body: unknown)=>({ok:true,status:200,json:async()=>body});
async function planner(roster: React.ComponentProps<typeof TeamLineups>["team"]=team){
 const fetcher=vi.fn(async()=>response({availability:{},required_player_ids:[],lineup_player_ids:[]}));
 vi.stubGlobal("fetch",fetcher);
 render(<MemoryRouter><TeamLineups team={roster} match={match}/></MemoryRouter>);
 await screen.findByRole("heading",{name:"Match workflow"});
 return {user:userEvent.setup(),fetcher};
}
test("strategy continue opens live panel and hides preparation",async()=>{
 const {user}=await planner();
 await user.click(button("Continue to matchup strategy"));
 await user.click(button("Continue to live match"));
 expect(screen.getByRole("heading",{name:"Live match-night strategy"})).toBeVisible();
 expect(button("3. Live match")).toHaveAttribute("aria-pressed","true");
 expect(screen.queryByRole("heading",{name:"1. Who is available?"})).not.toBeInTheDocument();
});
test("live stage is unavailable without synchronized opponents",async()=>{
 const {user}=await planner({...team,opponent_rosters:{}});
 await user.click(button("Continue to matchup strategy"));
 expect(screen.queryByRole("button",{name:"Continue to live match"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"3. Live match"})).not.toBeInTheDocument();
});
test("live results survive switching stages without persisting official scores",async()=>{
 const {user,fetcher}=await planner();
 await user.click(button("3. Live match"));
 await select(user,"Opponent put-up","0");
 await user.click(screen.getAllByRole("radio")[0]);
 await user.click(button("Record completed match"));
 await user.click(button("1. Preparation"));
 await user.click(button("3. Live match"));
 expect(screen.getByText("1/5",{exact:true})).toBeVisible();
 expect(fetcher).toHaveBeenCalledTimes(1);
 await user.click(button("Undo last result"));
 expect(screen.getByText("0/5",{exact:true})).toBeVisible();
});
const game={id:1,game_number:1,player_name:"Me",opponent_name:"Alex",winner:"player",breaker:"player",innings:2,player_defensive_shots:0,opponent_defensive_shots:0,player_scratches:0,opponent_scratches:0,point_order:"",finish_reason:"eight_made"};
const base={id:1,revision:1,player_name:"Me",opponent_name:"Alex",played_on:"2026-12-20",game_type:"eight_ball",race_unit:"racks",player_race_to:null,opponent_race_to:null,games:[game],scores:{player:1,opponent:0},points:{player:0,opponent:0},track_scratches:true,innings:0,player_defensive_shots:0,opponent_defensive_shots:0,player_scratches:0,opponent_scratches:0,point_order:"",can_choose_breaker:true,game_started:false};
afterEach(()=>localStorage.clear());
function Location(){const l=useLocation();return <div data-testid="location">{l.pathname+l.search}</div>;}
async function analytics(){
 localStorage.setItem("pool-color-theme","light");
 vi.stubGlobal("fetch",vi.fn(async url=>response(url==="/api/official-comparison"?{teams:[]}:{matches:[base],practice_display_name:"Merk"})));
 render(<MemoryRouter initialEntries={["/analytics"]}><PoolApp/><Location/></MemoryRouter>);
 await screen.findByRole("heading",{name:"Filter history and statistics"});
 const user=userEvent.setup();
 await user.click(button("Activity"));
 return user;
}
test("analytics history navigation preserves opponent and discipline filters",async()=>{
 const user=await analytics();
 await select(user,"Against","Alex");
 await select(user,"Game","eight_ball");
 await user.click(button("View matching history"));
 await screen.findByRole("heading",{name:"Match history"});
 const url=new URL(screen.getByTestId("location").textContent!,"https://example.test");
 expect(url.pathname).toBe("/history");
 expect(url.searchParams.get("opponent")).toBe("Alex");
 expect(url.searchParams.get("game")).toBe("eight_ball");
 expect(screen.getByLabelText("Against")).toHaveValue("Alex");
});
test("activity day navigation preserves exact date bounds",async()=>{
 const user=await analytics();
 await user.click(button("2026-12-20: 1 racks"));
 await user.click(button("Filter history to this day"));
 await user.click(button("View matching history"));
 await screen.findByRole("heading",{name:"Match history"});
 expect(screen.getByLabelText("From")).toHaveValue("2026-12-20");
 expect(screen.getByLabelText("Through")).toHaveValue("2026-12-20");
});
