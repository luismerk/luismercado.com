import {render,screen,within,waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import LineupsScreen,{TeamLineups} from "../../app/javascript/apa/LineupsScreen.tsx";
const players=Array.from({length:6},(_,i)=>({name:"Player "+(i+1),skill_level:3,external_id:String(i+1)}));
const team={external_id:"12",name:"Own",in_latest_sync:true,last_seen_at:"2025-01-01",players};
const match={external_id:"99",week:2,starts_at:"2099-01-01",home:{external_id:"12",name:"Own"},away:{external_id:"13",name:"Rival"}};
const empty={availability:{},required_player_ids:[],lineup_player_ids:[]};
const response=(body: unknown,ok=true,status=200)=>({ok,status,json:async()=>body});
afterEach(()=>sessionStorage.clear());
function direct(fetcher: ReturnType<typeof vi.fn> = vi.fn(async()=>response(empty)),props={}){
 vi.stubGlobal("fetch",fetcher);
 const view=render(<MemoryRouter><TeamLineups team={team} match={match} {...props}/></MemoryRouter>);
 return {...view,user:userEvent.setup(),fetcher};
}
function page(matches: object[],query="",fetcher=vi.fn(async url=>response(url==="/api/league-snapshot"?{teams:[{...team,schedule:{matches}}]}:empty))){
 vi.stubGlobal("fetch",fetcher);
 const view=render(<MemoryRouter initialEntries={["/lineups"+query]}><LineupsScreen/></MemoryRouter>);
 return {...view,fetcher};
}
const button=(name: string)=>screen.getByRole("button",{name});
const check=(player: number,name: string)=>within(screen.getByRole("group",{name:"Player "+player})).getByRole("checkbox",{name});
const ready=()=>screen.findByRole("heading",{name:"Match workflow"});
test("plan request encodes both identifiers",async()=>{
 const fetcher=vi.fn(async()=>response(empty));
 direct(fetcher,{team:{...team,external_id:"a/b"},match:{...match,external_id:"x y"}});
 await ready();
 expect(fetcher).toHaveBeenCalledWith("/api/teams/a%2Fb/matches/x%20y/plan",expect.objectContaining({cache:"no-store",credentials:"same-origin"}));
});
test("pending plan hides editable controls",()=>{
 direct(vi.fn<(url: string, options: RequestInit)=>Promise<unknown>>(()=>new Promise(()=>{})));
 expect(screen.getByRole("status")).toHaveTextContent("Loading match plan");
 expect(screen.queryByRole("button",{name:"Save current plan"})).not.toBeInTheDocument();
});
test("unmount aborts pending plan request",()=>{
 const fetcher=vi.fn(()=>new Promise(()=>{}));
 const view=direct(fetcher);
 const signal=view.fetcher.mock.calls[0]![1].signal;
 view.unmount();
 expect(signal.aborted).toBe(true);
});
test.each([[401,"Your session expired. Sign in again."],[500,"Unable to load lineups."]])("plan load failure %s prevents editing",async(status,message)=>{
 direct(vi.fn(async()=>response({},false,status)));
 await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent(message));
 expect(screen.queryByRole("button",{name:"Save current plan"})).not.toBeInTheDocument();
});
test("saved availability and required flags restore independently",async()=>{
 direct(vi.fn(async()=>response({...empty,availability:{"1":"unavailable"},required_player_ids:["2"]})));
 await ready();
 expect(check(1,"Available")).not.toBeChecked();
 expect(check(1,"Must play")).toBeDisabled();
 expect(check(2,"Must play")).toBeChecked();
});
test("making required player unavailable clears requirement",async()=>{
 const {user}=direct();
 await ready();
 await user.click(check(1,"Must play"));
 await user.click(check(1,"Available"));
 expect(check(1,"Must play")).not.toBeChecked();
 expect(check(1,"Must play")).toBeDisabled();
});
test("restoring availability does not restore removed requirement",async()=>{
 const {user}=direct();
 await ready();
 await user.click(check(1,"Must play"));
 await user.click(check(1,"Available"));
 await user.click(check(1,"Available"));
 expect(check(1,"Must play")).toBeEnabled();
 expect(check(1,"Must play")).not.toBeChecked();
});
test("reset availability clears saved restrictions and selection",async()=>{
 const {user}=direct(vi.fn(async()=>response({...empty,availability:{"6":"unavailable"},required_player_ids:["1"],lineup_player_ids:["1","2","3","4","5"]})));
 await ready();
 await user.click(button("Reset availability"));
 expect(check(6,"Available")).toBeChecked();
 expect(check(1,"Must play")).not.toBeChecked();
 expect(screen.getByText(/6 eligible · 6 legal lineups · No lineup selected/)).toBeVisible();
});
test("changing availability clears selected lineup",async()=>{
 const {user}=direct(vi.fn(async()=>response({...empty,lineup_player_ids:["1","2","3","4","5"]})));
 await ready();
 await user.click(check(6,"Available"));
 expect(screen.getByText(/5 eligible · 1 legal lineups · No lineup selected/)).toBeVisible();
});
test("changing must-play clears selected lineup",async()=>{
 const {user}=direct(vi.fn(async()=>response({...empty,lineup_player_ids:["1","2","3","4","5"]})));
 await ready();
 await user.click(check(1,"Must play"));
 expect(screen.getByText(/No lineup selected/)).toBeVisible();
});
test("save sends complete availability and required identifiers",async()=>{
 const {user,fetcher}=direct();
 await ready();
 await user.click(check(6,"Available"));
 await user.click(check(1,"Must play"));
 await user.click(button("Save current plan"));
 expect(await screen.findByRole("status")).toHaveTextContent("Match plan saved.");
 const payload=JSON.parse(fetcher.mock.calls[1][1].body);
 expect(payload).toEqual({availability:{"1":"available","2":"available","3":"available","4":"available","5":"available","6":"unavailable"},required_player_ids:["1"],lineup_player_ids:[]});
});
test("pending save disables save control",async()=>{
 let resolve!: (value: unknown)=>void;
 const fetcher=vi.fn().mockResolvedValueOnce(response(empty)).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 const {user}=direct(fetcher);
 await ready();
 await user.click(button("Save current plan"));
 expect(button("Save current plan")).toBeDisabled();
 resolve(response({}));
 await waitFor(()=>expect(button("Save current plan")).toBeEnabled());
});
test.each([[{error:"Conflict"},"Conflict"],[{},"Unable to save plan."]])("save failure preserves availability %j",async(body,message)=>{
 const fetcher=vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response(body,false,500));
 const {user}=direct(fetcher);
 await ready();
 await user.click(check(6,"Available"));
 await user.click(button("Save current plan"));
 expect(await screen.findByRole("status")).toHaveTextContent(message);
 expect(check(6,"Available")).not.toBeChecked();
 expect(button("Save current plan")).toBeEnabled();
});
test("planner chooses earliest eligible future match",async()=>{
 page([{...match,external_id:"100",week:3,starts_at:"2099-02-01"},match]);
 expect(await screen.findByText(/Planning week 2/)).toBeVisible();
});
test("planner excludes scored and completed future matches",async()=>{
 page([{...match,external_id:"97",week:1,starts_at:"2098-01-01",scored:true},{...match,external_id:"98",week:1,starts_at:"2098-02-01",status:"COMPLETED"},match]);
 expect(await screen.findByText(/Planning week 2/)).toBeVisible();
});
test("explicit match overrides automatic earliest selection",async()=>{
 page([match,{...match,external_id:"100",week:3,starts_at:"2099-02-01"}],"?team=12&match=100");
 expect(await screen.findByText(/Planning week 3/)).toBeVisible();
});
test("explicit match with missing week and date uses honest placeholders",async()=>{
 page([{...match,week:null,starts_at:null}],"?team=12&match=99");
 expect(await screen.findByText(/Planning week unknown · Date unavailable/)).toBeVisible();
});
test("explicit scored match cannot be planned even with another upcoming match",async()=>{
 page([{...match,scored:true},{...match,external_id:"100"}],"?team=12&match=99");
 expect(await screen.findByText(/Lineup planning is unavailable/)).toBeVisible();
});
