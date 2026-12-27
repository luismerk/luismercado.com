import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import StatsScreen from "../../app/javascript/apa/StatsScreen.tsx";

const players=[{name:"Alice",alias_external_id:"101",skill_level:3,matches_played:4,matches_won:3},{name:"Bob",alias_external_id:"102",skill_level:5,matches_played:6,matches_won:2},{name:"Unknown",skill_level:null,matches_played:1,matches_won:2},{name:"Zero",skill_level:2,matches_played:0,matches_won:0}];
const own={external_id:"12",name:"Own"},rival={external_id:"13",name:"Rival"};
const match=(id: string,home: typeof own,away: typeof own,h: number,a: number)=>({external_id:id,home,away,status:"COMPLETED",scored:true,scores:{home:h,away:a},starts_at:"2026-01-0"+id});
const matches=[match("1",own,rival,9,6),match("2",rival,own,10,5),match("3",own,rival,7,7)];
const row={external_id:"a",team_external_id:"12",alias_external_id:"101",match_external_id:"1",match_position:1,skill_level:3,won:true,points:3};
const team={...own,in_latest_sync:true,last_seen_at:"2026-01-01",players,schedule:{matches},player_statistics:{synced_at:"2026-01-01",players}};
async function setup(changes={},evidence=[row]){
 vi.stubGlobal("fetch",vi.fn(async url=>({ok:true,json:async()=>url==="/api/league-snapshot"?{teams:[{...team,...changes}],history_evidence:{a:{scores:evidence}}}:{teams:[]}})));
 render(<MemoryRouter><StatsScreen email="test@example.test"/></MemoryRouter>);
 await screen.findByRole("heading",{name:"Session performance"});
 return userEvent.setup();
}
afterEach(()=>{localStorage.clear();sessionStorage.clear();});
const metric=(label: string)=>screen.getByText(label,{exact:true}).parentElement!.querySelector("strong");
const cells=(element: HTMLElement)=>within(element.closest("tr")!).getAllByRole("cell").map(c=>c.textContent);
async function official(user: ReturnType<typeof userEvent.setup>){
 await user.click(screen.getByText("Official APA roster statistics"));
 return within(screen.getByText("Official APA roster statistics").closest("details")!);
}
test.each([["Points scored","21"],["Points conceded","23"],["Average points","7.0"],["Win rate","33.3%"]])("session metric %s reflects confirmed results",async(label,value)=>{
 await setup();
 const panel=screen.getByRole("heading",{name:"Session performance"}).parentElement!;
 expect(within(panel).getAllByText(label,{exact:true})[0].parentElement!.querySelector("strong")).toHaveTextContent(value);
});
test("home venue record includes tie",async()=>{
 await setup();
 expect(cells(screen.getByRole("rowheader",{name:"Home"}))).toEqual(["2","1–0–1","8.0"]);
});
test("away venue points are correctly oriented",async()=>{
 await setup();
 expect(cells(screen.getByRole("rowheader",{name:"Away"}))).toEqual(["1","0–1–0","5.0"]);
});
test("unconfirmed match does not contribute to session points",async()=>{
 await setup({schedule:{matches:[...matches,{...matches[0],external_id:"4",scored:false}]}});
 expect(metric("Points scored")).toHaveTextContent("21");
});
test("no confirmed matches yields unknown session points",async()=>{
 await setup({schedule:{matches:[]}});
 expect(metric("Points scored")).toHaveTextContent("—");
 expect(screen.getByText("No confirmed scores available.")).toBeVisible();
});
test("individual contribution ignores duplicated external result",async()=>{
 await setup({},[row,row]);
 const link=screen.getByRole("link",{name:"Alice"});
 expect(cells(link)).toEqual(["1","1","3","3.00"]);
});
test("individual contribution excludes other team evidence",async()=>{
 await setup({},[{...row,team_external_id:"other"}]);
 expect(cells(screen.getByRole("link",{name:"Alice"}))).toEqual(["—","—","—","—"]);
});
test("skill breakdown uses historical rather than current skill",async()=>{
 await setup({},[{...row,skill_level:2}]);
 expect(cells(screen.getByRole("rowheader",{name:"2"}))).toEqual(["1","100.0%","3.00"]);
});
test("invalid historical skill omitted from breakdown",async()=>{
 await setup({},[{...row,skill_level:8}]);
 expect(screen.getByText("No imported individual results available.")).toBeVisible();
});
test("official statistics warn when roster sync is newer",async()=>{
 const user=await setup({last_seen_at:"2026-02-01"});
 const panel=await official(user);
 expect(panel.getByText("Statistics may not reflect recent roster changes.")).toBeVisible();
});
test("official statistics absent falls back to roster",async()=>{
 const user=await setup({player_statistics:null});
 const panel=await official(user);
 expect(panel.getByText("Match statistics are not available yet.")).toBeVisible();
 expect(panel.getByRole("rowheader",{name:"Alice"})).toBeVisible();
});
test("invalid official counts remain unknown",async()=>{
 const panel=await official(await setup());
 expect(cells(panel.getByRole("rowheader",{name:"Unknown"}))).toEqual(["—","—","—","—","—"]);
});
test("zero official appearances preserve counts but not win percentage",async()=>{
 const panel=await official(await setup());
 expect(cells(panel.getByRole("rowheader",{name:"Zero"}))).toEqual(["2","0","0","0","—"]);
});
test("official aggregate excludes invalid counts",async()=>{
 const panel=await official(await setup());
 expect(panel.getByText("Player matches",{exact:true}).parentElement!.querySelector("strong")).toHaveTextContent("10");
 expect(panel.getByText("Player wins",{exact:true}).parentElement!.querySelector("strong")).toHaveTextContent("5");
 expect(panel.getByText(/3 of 4 players have known match counts/)).toBeVisible();
});
test.each([["skill_level","Bob"],["lost","Bob"],["winRate","Alice"]])("official sorting by %s ranks known players first",async(field,name)=>{
 const user=await setup(),panel=await official(user);
 await user.selectOptions(panel.getByLabelText("Sort players"),field);
 expect(panel.getAllByRole("rowheader")[0]).toHaveTextContent(name);
 expect(panel.getAllByRole("rowheader").map(row=>row.textContent)).toEqual(field==="winRate"?["Alice","Bob","Unknown","Zero"]:["Bob","Alice","Zero","Unknown"]);
});
