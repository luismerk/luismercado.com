import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import PracticeScreen from "../../app/javascript/apa/PracticeScreen.tsx";
const base={id:1,revision:1,player_name:"Me",opponent_name:"Alex",played_on:"2026-12-20",game_type:"eight_ball",race_unit:"racks",player_race_to:null,opponent_race_to:null,games:[],scores:{player:0,opponent:0},points:{player:0,opponent:0},track_scratches:true,innings:0,player_defensive_shots:0,opponent_defensive_shots:0,player_scratches:0,opponent_scratches:0,point_order:"",can_choose_breaker:true,game_started:false};
const response=(body: unknown, ok=true)=>({ok,json:async()=>body});
const data=(matches: object[]=[],name="Merk")=>({matches,practice_display_name:name});
function setup(section: React.ComponentProps<typeof PracticeScreen>["section"]="settings",matches: object[]=[],props={},fetcher: ReturnType<typeof vi.fn>=vi.fn(async()=>response(data(matches)))){
 vi.stubGlobal("fetch",fetcher);
 const view=render(<PracticeScreen section={section} {...props}/>);
 return {...view,user:userEvent.setup(),fetcher};
}
const button=(name: string) => screen.getByRole("button",{name});
const start=async (user: ReturnType<typeof userEvent.setup>)=>{await user.click(await screen.findByRole("button",{name:"Start match"}));};
const back=async (user: ReturnType<typeof userEvent.setup>)=>{await user.click(button("← Practice overview"));};
const setupAll=(matches: object[]=[],props={},fetcher?: ReturnType<typeof vi.fn>)=>setup("all",matches,props,fetcher);
test("combined tracker initially collapses match setup",async()=>{
 setupAll();
 await screen.findByRole("button",{name:"Start match"});
 expect(screen.getByRole("heading",{name:"Practice Tracker"})).toBeVisible();
 expect(screen.queryByRole("heading",{name:"New practice match"})).not.toBeInTheDocument();
});
test("combined tracker exposes history and filters",async()=>{
 setupAll();
 expect(await screen.findByRole("heading",{name:"Match history"})).toBeVisible();
 expect(screen.getByRole("heading",{name:"Filter history and statistics"})).toBeVisible();
});
test("combined tracker opens match setup on demand",async()=>{
 const {user}=setupAll();
 await start(user);
 expect(screen.getByRole("heading",{name:"New practice match"})).toBeVisible();
 expect(button("Cancel")).toBeEnabled();
});
test("cancel collapses setup without sending a mutation",async()=>{
 const {user,fetcher}=setupAll();
 await start(user);
 await user.click(button("Cancel"));
 expect(screen.queryByRole("heading",{name:"New practice match"})).not.toBeInTheDocument();
 expect(fetcher).toHaveBeenCalledTimes(1);
});
test("cancel restores unsaved default name",async()=>{
 const {user}=setupAll();
 await start(user);
 const input=screen.getByLabelText("My default player name");
 await user.clear(input);
 await user.type(input,"Unsaved");
 await user.click(button("Cancel"));
 await start(user);
 expect(screen.getByLabelText("My default player name")).toHaveValue("Merk");
});
test("cancel discards unfinished opponent entry",async()=>{
 const {user}=setupAll();
 await start(user);
 await user.type(screen.getByLabelText("Player 2",{exact:true}),"Sam");
 await user.click(button("Cancel"));
 await start(user);
 expect(screen.getByLabelText("Player 2",{exact:true})).toHaveValue("");
});
test("play route does not offer setup cancellation",async()=>{
 setup("play");
 await screen.findByRole("heading",{name:"New practice match"});
 expect(screen.queryByRole("button",{name:"Cancel"})).not.toBeInTheDocument();
});
test("resume closes combined setup when returning from detail",async()=>{
 const {user}=setupAll([base]);
 await start(user);
 await user.click(button("Resume"));
 await back(user);
 expect(screen.queryByRole("heading",{name:"New practice match"})).not.toBeInTheDocument();
});
test("resume discards unsaved name edits",async()=>{
 const {user}=setupAll([base]);
 await start(user);
 await user.clear(screen.getByLabelText("My default player name"));
 await user.type(screen.getByLabelText("My default player name"),"Unsaved");
 await user.click(button("Resume"));
 await back(user);
 await start(user);
 expect(screen.getByLabelText("My default player name")).toHaveValue("Merk");
});
test("history detail invokes close callback",async()=>{
 const onCloseMatch=vi.fn();
 const {user}=setupAll([base],{onCloseMatch});
 await user.click(await screen.findByRole("button",{name:"View"}));
 await back(user);
 expect(onCloseMatch).toHaveBeenCalledTimes(1);
});
test("finished-only combined tracker has no resume section",async()=>{
 setupAll([{...base,finished:true}]);
 await screen.findByRole("heading",{name:"Match history"});
 expect(screen.queryByRole("heading",{name:"Resume match"})).not.toBeInTheDocument();
});
test("mixed-player resume shows game count instead of pair score",async()=>{
 setupAll([{...base,mixed_players:true}]);
 await screen.findByRole("heading",{name:"Resume match"});
 expect(button("Resume").closest(".apa-practice-history")).toHaveTextContent("0 games");
});
test("mixed-player history shows game count",async()=>{
 setupAll([{...base,mixed_players:true}]);
 await screen.findByRole("heading",{name:"Match history"});
 expect(button("View").closest(".apa-practice-history")).toHaveTextContent("0 games");
});
test("missing history deep link reports unavailable match",async()=>{
 setup("history",[],{resumeMatchId:"999"});
 expect(await screen.findByRole("alert")).toHaveTextContent("This match is no longer available.");
});
test("missing play deep link reports unavailable unfinished match",async()=>{
 setup("play",[],{resumeMatchId:"999"});
 expect(await screen.findByRole("alert")).toHaveTextContent("This unfinished match is no longer available.");
});
test("successful combined creation opens saved match and collapses setup on return",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockResolvedValueOnce(response({match:base}));
 const {user}=setupAll([],{},fetcher);
 await start(user);
 await user.type(screen.getByLabelText("Player 2",{exact:true}),"Alex");
 await user.click(button("Start match"));
 expect(await screen.findByRole("heading",{name:"Merk vs Alex"})).toBeVisible();
 expect(fetcher.mock.calls[1][1].method).toBe("POST");
 await back(user);
 expect(screen.queryByRole("heading",{name:"New practice match"})).not.toBeInTheDocument();
});
test("failed creation retains setup and opponent",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockResolvedValueOnce(response({error:"Conflict"},false));
 const {user}=setupAll([],{},fetcher);
 await start(user);
 await user.type(screen.getByLabelText("Player 2",{exact:true}),"Alex");
 await user.click(button("Start match"));
 expect(await screen.findByRole("alert")).toHaveTextContent("Conflict");
 expect(screen.getByLabelText("Player 2",{exact:true})).toHaveValue("Alex");
});
test("cancelling failed creation clears error",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(data())).mockResolvedValueOnce(response({error:"Conflict"},false));
 const {user}=setupAll([],{},fetcher);
 await start(user);
 await user.type(screen.getByLabelText("Player 2",{exact:true}),"Alex");
 await user.click(button("Start match"));
 await screen.findByRole("alert");
 await user.click(button("Cancel"));
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("combined clear filters restores self selection",async()=>{
 const {user}=setupAll([base]);
 const player=await screen.findByLabelText("Statistics for");
 await user.selectOptions(player,"Alex");
 await user.click(button("Clear filters"));
 expect(player).toHaveValue("Me");
});
test("combined player change clears opponent selection",async()=>{
 const {user}=setupAll([base,{...base,id:2,opponent_name:"Sam"}]);
 const player=await screen.findByLabelText("Statistics for");
 const against=screen.getByLabelText("Against",{exact:true});
 await user.selectOptions(against,"Alex");
 await user.selectOptions(player,"Sam");
 expect(against).toHaveValue("");
});
