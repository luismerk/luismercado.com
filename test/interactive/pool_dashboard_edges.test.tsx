import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import PoolApp from "../../app/javascript/pool/PoolApp.tsx";
const game={id:1,game_number:1,player_name:"Me",opponent_name:"Alex",winner:"player",breaker:"player",innings:2,player_defensive_shots:2,opponent_defensive_shots:0,player_scratches:1,opponent_scratches:0,point_order:"",finish_reason:"eight_made"};
const base={id:1,revision:1,player_name:"Me",opponent_name:"Alex",played_on:"2025-12-20",game_type:"eight_ball",race_unit:"racks",player_race_to:1,opponent_race_to:1,games:[game],scores:{player:1,opponent:0},points:{player:0,opponent:0},track_scratches:true,innings:0,player_defensive_shots:0,opponent_defensive_shots:0,player_scratches:0,opponent_scratches:0,point_order:"",can_choose_breaker:true,game_started:false,finished:true,winner:"player"};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
function setup(path="/",matches: object[]=[base],name: string|null="Merk",fetcher?: unknown){
 localStorage.setItem("pool-color-theme","light");
 vi.stubGlobal("fetch",fetcher||vi.fn(async url=>response(url==="/api/official-comparison"?{teams:[]}:{matches,practice_display_name:name})));
 render(<MemoryRouter initialEntries={[path]}><PoolApp/></MemoryRouter>);
 return userEvent.setup();
}
afterEach(()=>localStorage.clear());
const section=(name: string)=>within(screen.getByRole("heading",{name}).closest("section")!);
const metric=(scope: ReturnType<typeof within>,label: string)=>scope.getByText(label,{exact:true,selector:".apa-practice-metrics span"}).parentElement!.querySelector("strong");
test("players request failure is visible",async()=>{
 setup("/players",[],"Merk",vi.fn(async()=>response({},false)));
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load players.");
});
test("players loading state persists until response arrives",async()=>{
 let resolve!: (value: unknown)=>void;
 setup("/players",[],"Merk",vi.fn(()=>new Promise(r=>{resolve=r;})));
 expect(screen.getByRole("status")).toHaveTextContent("Loading players…");
 resolve(response({matches:[],practice_display_name:"Merk"}));
 expect(await screen.findByRole("heading",{name:"Merk"})).toBeVisible();
});
test("overview loading state is explicit",async()=>{
 let resolve!: (value: unknown)=>void;
 setup("/",[],"Merk",vi.fn(()=>new Promise(r=>{resolve=r;})));
 expect(screen.getByRole("status")).toHaveTextContent("Loading matches…");
 resolve(response({matches:[]}));
 expect(await screen.findByText("No completed sessions yet.")).toBeVisible();
});
test("overview tolerates absent matches array",async()=>{
 setup("/",[],"Merk",vi.fn(async()=>response({})));
 expect(await screen.findByText("0 unfinished matches")).toBeVisible();
});
test("overview falls back to canonical self name",async()=>{
 setup("/",[base],null);
 expect(await screen.findByText("All-time results for Me.")).toBeVisible();
});
test("active match displays self on opponent side",async()=>{
 setup("/",[{...base,player_name:"Alex",opponent_name:"Me",finished:false,games:[]}]);
 expect(await screen.findByText(/Alex vs Merk · 2025-12-20/)).toBeVisible();
});
test("overview caps resume links at five while preserving count",async()=>{
 setup("/",Array.from({length:7},(_,i)=>({...base,id:i+1,finished:false,games:[]})));
 expect(await screen.findByText("7 unfinished matches")).toBeVisible();
 expect(screen.getAllByRole("link",{name:"Resume"})).toHaveLength(5);
});
test("overview caps completed session links at five",async()=>{
 setup("/",Array.from({length:7},(_,i)=>({...base,id:i+1})));
 await screen.findByText("0 unfinished matches");
 expect(section("Recent completed sessions").getAllByRole("link",{name:"View match"})).toHaveLength(5);
});
test("overview loss streak uses loss marker",async()=>{
 setup("/",[{...base,winner:"opponent",games:[{...game,winner:"opponent"}],scores:{player:0,opponent:1}}]);
 await screen.findByText("0 unfinished matches");
 expect(metric(section("Performance overview"),"Current rack streak")).toHaveTextContent("1 L");
});
test("overview win streak uses win marker",async()=>{
 setup();
 await screen.findByText("0 unfinished matches");
 expect(metric(section("Performance overview"),"Current rack streak")).toHaveTextContent("1 W");
});
test("players classification excludes practice opponents",async()=>{
 const user=setup("/players",[base,{...base,id:2,classification:"competitive",opponent_name:"Sam",games:[{...game,opponent_name:"Sam"}]}]);
 await screen.findByRole("heading",{name:"Merk"});
 await user.selectOptions(screen.getByLabelText("Classification"),"competitive");
 expect(section("Head-to-head").getByText("Sam",{exact:true})).toBeVisible();
 expect(section("Head-to-head").queryByText("Alex",{exact:true})).not.toBeInTheDocument();
});
test("player name fallback uses canonical self",async()=>{
 setup("/players",[base],null);
 expect(await screen.findByRole("heading",{name:"Me"})).toBeVisible();
});
test("player history caps recent sessions at ten",async()=>{
 setup("/players",Array.from({length:12},(_,i)=>({...base,id:i+1})));
 await screen.findByRole("heading",{name:"Merk"});
 expect(section("Recent sessions").getAllByRole("link",{name:"View match"})).toHaveLength(10);
});
test("player history link preserves classification",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.selectOptions(screen.getByLabelText("Classification"),"practice");
 expect(screen.getByRole("link",{name:"View player history"})).toHaveAttribute("href","/history?player=Me&classification=practice");
});
test("head-to-head perspective reports opponent loss",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.selectOptions(screen.getByLabelText("Player"),"Alex");
 await user.click(screen.getByRole("button",{name:"Details"}));
 expect(metric(section("Head-to-head"),"Match W–L–T")).toHaveTextContent("0–1–0");
});
test("head-to-head detail reports recorded defenses",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.click(screen.getByRole("button",{name:"Details"}));
 expect(metric(section("Head-to-head"),"Defenses per rack")).toHaveTextContent("2.0");
});
test("head-to-head detail reports recorded scratches",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.click(screen.getByRole("button",{name:"Details"}));
 expect(metric(section("Head-to-head"),"Scratches per tracked rack")).toHaveTextContent("1.0");
});
test("head-to-head detail shows unknown receiving win rate",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.click(screen.getByRole("button",{name:"Details"}));
 expect(metric(section("Head-to-head"),"Receiving win rate")).toHaveTextContent("—");
});
test("head-to-head detail shows recent win from selected perspective",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.click(screen.getByRole("button",{name:"Details"}));
 expect(within(screen.getByLabelText("Recent rack results, oldest to newest")).getByLabelText("Win")).toBeVisible();
});
test("discipline change closes previously selected matchup",async()=>{
 const user=setup("/players");
 await screen.findByRole("heading",{name:"Merk"});
 await user.click(screen.getByRole("button",{name:"Details"}));
 await user.selectOptions(screen.getByLabelText("Game type"),"eight_ball");
 expect(screen.queryByRole("heading",{name:"Merk vs Alex"})).not.toBeInTheDocument();
});
