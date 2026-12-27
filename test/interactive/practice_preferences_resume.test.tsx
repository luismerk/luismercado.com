import {render,screen,within,waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {expect,test,vi} from "vitest";
import PracticeScreen,{GameBallIcon} from "../../app/javascript/apa/PracticeScreen.tsx";
const base={id:1,revision:1,player_name:"Me",opponent_name:"Alex",played_on:"2026-12-20",game_type:"eight_ball",race_unit:"racks",player_race_to:null,opponent_race_to:null,games:[],scores:{player:0,opponent:0},points:{player:0,opponent:0},track_scratches:true,innings:0,player_defensive_shots:0,opponent_defensive_shots:0,player_scratches:0,opponent_scratches:0,point_order:"",can_choose_breaker:true,game_started:false};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
const data=(matches: object[]=[],name="Merk")=>({matches,practice_display_name:name});
function setup(section: React.ComponentProps<typeof PracticeScreen>["section"]="settings",matches: object[]=[],props={},fetcher: ReturnType<typeof vi.fn>=vi.fn(async()=>response(data(matches)))){
 vi.stubGlobal("fetch",fetcher);
 const view=render(<PracticeScreen section={section} {...props}/>);
 return {...view,user:userEvent.setup(),fetcher};
}
const button=(name: string)=>screen.getByRole("button",{name});
test.each(["settings","play"] as const)("missing display name defaults to Me in %s",async section=>{
 setup(section,[],{},vi.fn(async()=>response({matches:[]})));
 expect(await screen.findByLabelText("My default player name")).toHaveValue("Me");
});
test.each(["settings","play"] as const)("blank preference cannot be saved in %s",async section=>{
 const {user,fetcher}=setup(section);
 const input=await screen.findByLabelText("My default player name");
 await user.clear(input);
 await user.type(input,"   ");
 expect(button("Save default name")).toBeDisabled();
 expect(fetcher).toHaveBeenCalledTimes(1);
});
test.each(["settings","play"] as const)("whitespace around unchanged preference cannot be saved in %s",async section=>{
 const {user}=setup(section);
 const input=await screen.findByLabelText("My default player name");
 await user.type(input," ");
 expect(button("Save default name")).toBeDisabled();
});
test("pending preference save disables duplicate submission",async()=>{
 let resolve!: (value: unknown)=>void;
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 const {user}=setup("settings",[],{},fetcher);
 const input=await screen.findByLabelText("My default player name");
 await user.clear(input);
 await user.type(input,"New");
 await user.click(button("Save default name"));
 expect(button("Save default name")).toBeDisabled();
 expect(screen.getByRole("status")).toHaveTextContent("Saving");
 await user.click(button("Save default name"));
 expect(fetcher).toHaveBeenCalledTimes(2);
 resolve(response({practice_display_name:"New"}));
 await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent(/^$/));
});
test("server canonical preference replaces submitted spelling",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockResolvedValueOnce(response({practice_display_name:"New"}));
 const {user}=setup("settings",[],{},fetcher);
 const input=await screen.findByLabelText("My default player name");
 await user.clear(input);
 await user.type(input," New ");
 await user.click(button("Save default name"));
 await waitFor(()=>expect(input).toHaveValue("New"));
 expect(button("Save default name")).toBeDisabled();
});
test("settings do not display scoring or history filters",async()=>{
 setup("settings");
 await screen.findByLabelText("My default player name");
 expect(screen.queryByRole("heading",{name:"New practice match"})).not.toBeInTheDocument();
 expect(screen.queryByRole("heading",{name:"Filter history and statistics"})).not.toBeInTheDocument();
});
test("play only offers unfinished matches for resumption",async()=>{
 setup("play",[base,{...base,id:2,finished:true,opponent_name:"Sam"}]);
 await screen.findByRole("heading",{name:"Resume match"});
 expect(screen.getAllByRole("button",{name:"Resume"})).toHaveLength(1);
 const resumeRow=button("Resume").closest(".apa-practice-history");
 expect(resumeRow).toHaveTextContent("Merk · Alex");
 expect(resumeRow).not.toHaveTextContent("Sam");
});
test("finished match cannot be resumed from play link",async()=>{
 setup("play",[{...base,finished:true}],{resumeMatchId:"1"});
 expect(await screen.findByRole("alert")).toHaveTextContent("This unfinished match is no longer available.");
 expect(screen.getByRole("heading",{name:"New practice match"})).toBeVisible();
});
test("finished match can be opened from history link",async()=>{
 setup("history",[{...base,finished:true}],{resumeMatchId:"1"});
 expect(await screen.findByRole("heading",{name:"Merk vs Alex"})).toBeVisible();
});
test("resume button opens saved unfinished match",async()=>{
 const {user}=setup("play",[base]);
 await screen.findByRole("heading",{name:"Resume match"});
 await user.click(button("Resume"));
 expect(screen.getByRole("heading",{name:"Merk vs Alex"})).toBeVisible();
});
test("pending initial load hides preference form",()=>{
 setup("settings",[],{},vi.fn(()=>new Promise(()=>{})));
 expect(screen.getByText("Loading practice matches…")).toBeVisible();
 expect(screen.queryByLabelText("My default player name")).not.toBeInTheDocument();
});
test("unmount aborts pending practice request",()=>{
 const fetcher=vi.fn<(url: string, options: RequestInit)=>Promise<unknown>>(()=>new Promise(()=>{}));
 const view=setup("settings",[],{},fetcher);
 const signal=fetcher.mock.calls[0]![1].signal!;
 view.unmount();
 expect(signal.aborted).toBe(true);
});
test("reload replaces stale preference with saved server value",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockResolvedValueOnce(response({error:"Conflict"},false)).mockResolvedValueOnce(response(data([],"Updated")));
 const {user}=setup("settings",[],{},fetcher);
 const input=await screen.findByLabelText("My default player name");
 await user.clear(input);
 await user.type(input,"New");
 await user.click(button("Save default name"));
 await screen.findByRole("alert");
 await user.click(button("Reload saved data"));
 await waitFor(()=>expect(input).toHaveValue("Updated"));
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test.each([["eight_ball","8-ball"],["nine_ball","9-ball"]])("game icon exposes accessible %s discipline", (gameType,label)=>{
 render(<GameBallIcon gameType={gameType}/>);
 expect(screen.getByRole("img",{name:label})).toBeInTheDocument();
});
test("unknown discipline does not display misleading ball icon",()=>{
 render(<GameBallIcon gameType="unknown"/>);
 expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
test("history shows distinct accessible icons for both disciplines",async()=>{
 setup("history",[base,{...base,id:2,game_type:"nine_ball",opponent_name:"Sam"}]);
 const heading=await screen.findByRole("heading",{name:"Match history"});
 const history=within(heading.closest("section")!);
 expect(history.getByRole("img",{name:"8-ball"})).toBeInTheDocument();
 expect(history.getByRole("img",{name:"9-ball"})).toBeInTheDocument();
});
