import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {expect,test,vi} from "vitest";
import HistoryTeamDirectory from "../../app/javascript/apa/HistoryTeamDirectory.tsx";
const base={external_id:"1",name:"Alpha",session_external_id:"10",session_name:"Winter",session_year:2025,session_completed:true,in_my_divisions:true,schedule_imported:true};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
function setup(teams: unknown[]=[base],fetcher?: ReturnType<typeof vi.fn>){
 vi.stubGlobal("fetch",fetcher||vi.fn(async()=>response({teams})));
 render(<MemoryRouter><HistoryTeamDirectory/></MemoryRouter>);
 return userEvent.setup();
}
const names=()=>screen.getAllByRole("rowheader").map(x=>x.textContent);
const sort=(label: string)=>screen.getByRole("button",{name:new RegExp("^"+label+" ")});
test("directory exposes loading until fetch resolves",async()=>{
 let resolve!: (value: unknown) => void;
 setup([],vi.fn(()=>new Promise(r=>{resolve=r;})));
 expect(screen.getByRole("status")).toHaveTextContent("Loading imported teams");
 resolve(response({teams:[base]}));
 expect(await screen.findByRole("link",{name:"Alpha"})).toBeVisible();
});
test("directory uses fallback for error without message",async()=>{
 setup([],vi.fn(async()=>response({},false)));
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load teams.");
});
test("directory exposes network rejection",async()=>{
 setup([],vi.fn(async()=>{throw new Error("Network unavailable");}));
 expect(await screen.findByRole("alert")).toHaveTextContent("Network unavailable");
});
test("unmount aborts pending directory request",()=>{
 const fetcher=vi.fn<(...args: [string, RequestInit]) => Promise<unknown>>(()=>new Promise(()=>{}));
 vi.stubGlobal("fetch",fetcher);
 const view=render(<MemoryRouter><HistoryTeamDirectory/></MemoryRouter>);
 const signal=fetcher.mock.calls[0]![1].signal!;
 expect(signal.aborted).toBe(false);
 view.unmount();
 expect(signal.aborted).toBe(true);
});
test.each([false,null,undefined,"true"])("unverified completion %s is excluded even in all scope",async(session_completed)=>{
 const user=setup([base,{...base,external_id:"2",name:"Other",session_completed}]);
 await screen.findByRole("link",{name:"Alpha"});
 await user.selectOptions(screen.getByLabelText("Team scope"),"all");
 expect(names()).toEqual(["Alpha"]);
});
test("unverified division membership is excluded by default",async()=>{
 setup([base,{...base,external_id:"2",name:"Other",in_my_divisions:1}]);
 await screen.findByRole("link",{name:"Alpha"});
 expect(names()).toEqual(["Alpha"]);
});
test("session name containing year does not repeat year",async()=>{
 setup([{...base,session_name:"Winter 2025"}]);
 await screen.findByRole("link",{name:"Alpha"});
 expect(screen.getByRole("option",{name:"Winter 2025"})).toBeVisible();
 expect(screen.getByRole("cell",{name:"Winter 2025"})).toBeVisible();
});
test("missing session year is not rendered as zero",async()=>{
 setup([{...base,session_year:null}]);
 await screen.findByRole("link",{name:"Alpha"});
 expect(screen.getByRole("option",{name:"Winter"})).toBeVisible();
 expect(screen.getByRole("cell",{name:"Winter"})).toBeVisible();
});
test("duplicate session identifiers yield one filter option",async()=>{
 setup([base,{...base,external_id:"2",name:"Beta"}]);
 await screen.findByRole("link",{name:"Alpha"});
 expect(within(screen.getByLabelText("Session")).getAllByRole("option")).toHaveLength(2);
});
test("session options order by year then numeric identifier",async()=>{
 setup([base,{...base,external_id:"2",session_external_id:"20",session_name:"Fall"},{...base,external_id:"3",session_external_id:"2",session_year:2026,session_name:"Spring"}]);
 await screen.findByRole("heading",{name:"Completed session history"});
 expect(within(screen.getByLabelText("Session")).getAllByRole("option").map(o=>(o as HTMLOptionElement).value)).toEqual(["","2","20","10"]);
});
test("team query trims whitespace and ignores case",async()=>{
 const user=setup([base,{...base,external_id:"2",name:"Beta"}]);
 await screen.findByRole("link",{name:"Alpha"});
 await user.type(screen.getByLabelText("Team name")," ALPHA ");
 expect(names()).toEqual(["Alpha"]);
});
test("team identifiers are encoded in both detail links",async()=>{
 setup([{...base,external_id:"a/b ?"}]);
 expect(await screen.findByRole("link",{name:"Alpha"})).toHaveAttribute("href","/history/teams/a%2Fb%20%3F");
 expect(screen.getByRole("link",{name:"View matches"})).toHaveAttribute("href","/history/teams/a%2Fb%20%3F");
});
test("missing schedule offers available history instead of matches",async()=>{
 setup([{...base,schedule_imported:false}]);
 expect(await screen.findByRole("link",{name:"View available history"})).toHaveAttribute("href","/history/teams/1");
});
test("team sort toggles ascending and descending",async()=>{
 const user=setup([base,{...base,external_id:"2",name:"Beta"}]);
 await screen.findByRole("link",{name:"Alpha"});
 await user.click(sort("Team"));
 expect(names()).toEqual(["Alpha","Beta"]);
 await user.click(sort("Team"));
 expect(names()).toEqual(["Beta","Alpha"]);
 expect(sort("Team").closest("th")).toHaveAttribute("aria-sort","descending");
});
test("session sort toggles oldest first",async()=>{
 const user=setup([base,{...base,external_id:"2",name:"Beta",session_year:2026}]);
 await screen.findByRole("link",{name:"Alpha"});
 expect(names()).toEqual(["Beta","Alpha"]);
 await user.click(sort("Session"));
 expect(names()).toEqual(["Alpha","Beta"]);
});
test("scope change clears session filter",async()=>{
 const user=setup([base,{...base,external_id:"2",name:"Beta",session_external_id:"20",in_my_divisions:false}]);
 await screen.findByRole("link",{name:"Alpha"});
 await user.selectOptions(screen.getByLabelText("Session"),"10");
 await user.selectOptions(screen.getByLabelText("Team scope"),"all");
 expect(screen.getByLabelText("Session")).toHaveValue("");
 expect(names()).toEqual(["Beta","Alpha"]);
});
test("sorting resets pagination to first page",async()=>{
 const user=setup(Array.from({length:26},(_,i)=>({...base,external_id:String(i),name:"Team "+String(i).padStart(2,"0")})));
 await screen.findByRole("heading",{name:"Completed session history"});
 await user.click(screen.getByRole("button",{name:"Next"}));
 expect(screen.getByText("26–26 of 26")).toBeVisible();
 await user.click(sort("Team"));
 expect(screen.getByText("1–25 of 26")).toBeVisible();
});
