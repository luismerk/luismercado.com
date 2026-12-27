import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {expect,test} from "vitest";
import PlayerEvidencePanel from "../../app/javascript/apa/PlayerEvidencePanel.tsx";
import type { ScoreObservation, RosterPlayer } from "../../app/javascript/types/apa.ts";
const row={external_id:"a-1",alias_external_id:"101",player_name:"Alice",match_external_id:"a",match_position:1,skill_level:3,opponent_skill_level:4,starts_at:"2026-01-01"};
const player={alias_external_id:"101",name:"Alice",skill_level:3};
const rows=(n: number)=>Array.from({length:n},(_,i)=>({...row,match_external_id:String(i)}));
const roster=(players: RosterPlayer[])=>[{name:"Own",players}];
function setup(scores: ScoreObservation[]=[],players: RosterPlayer[]=[player],stored: RosterPlayer[]=[]){
 render(<PlayerEvidencePanel history={{a:{scores}}} roster={roster(players)} storedPlayers={stored}/>);
 return userEvent.setup();
}
const playerRow=(name: string)=>within(screen.getByRole("button",{name}).closest("tr")!);
const bucket=(label: string)=>within(screen.getAllByRole("table")[0]).getByText(label,{exact:true,selector:"tbody td:first-child"}).closest("tr")!.lastElementChild;
test.each([[0,"0"],[1,"1–4"],[4,"1–4"],[5,"5–9"],[9,"5–9"],[10,"10+"]])("evidence count %s belongs to bucket %s",(n,label)=>{
 setup(rows(Number(n)));
 expect(bucket(label)).toHaveTextContent("1");
 for(const other of ["0","1–4","5–9","10+"].filter(x=>x!==label)) expect(bucket(other)).toHaveTextContent("0");
});
test.each([4,5])("low-evidence threshold distinguishes %s current-skill matches",n=>{
 setup(rows(n));
 expect(screen.getByText(/Roster players with fewer than five results/)).toHaveTextContent("known current skill: "+(n<5?1:0)+".");
});
test.each([1,8,3.5,"3"])("invalid current skill %s is not counted as low evidence",skill_level=>{
 setup([row],[{...player,skill_level: skill_level as number}]);
 expect(playerRow("Alice").getByText("Own: "+skill_level+" / —")).toBeVisible();
 expect(screen.getByText(/Roster players with fewer than five results/)).toHaveTextContent("known current skill: 0.");
});
test("first and latest dates use chronological bounds regardless of import order",()=>{
 setup([{...row,starts_at:"2026-03-01"},{...row,match_external_id:"b",starts_at:"2025-12-01"},{...row,match_external_id:"c",starts_at:"invalid"}]);
 expect(playerRow("Alice").getAllByRole("cell").slice(-2).map(c=>c.textContent)).toEqual(["2025-12-01","2026-03-01"].map(d=>new Date(d).toLocaleDateString()));
});
test("distinct positions in same match are counted separately",()=>{
 setup([row,{...row,match_position:2}]);
 expect(playerRow("Alice").getAllByRole("cell")[1]).toHaveTextContent("2");
});
test("same name with distinct verified aliases remains separate",()=>{
 setup([row,{...row,alias_external_id:"102"}],[player,{...player,alias_external_id:"102"}]);
 expect(screen.getAllByRole("button",{name:"Alice",exact:true})).toHaveLength(2);
 expect(screen.getByText(/2 identified players · 2 with results · 2 match appearances/)).toBeVisible();
});
test("unnamed identified player falls back to alias",()=>{
 setup([],[{alias_external_id:"101",name:"",skill_level:3}]);
 expect(screen.getByRole("button",{name:"101"})).toBeVisible();
});
const many=Array.from({length:26},(_,i)=>({alias_external_id:String(i+1),name:"Player "+String(i+1).padStart(2,"0"),skill_level:3}));
test("pagination advances and returns without losing roster rows",async()=>{
 const user=setup([],many);
 expect(screen.getByText(/26 players · Page 1 of 2/)).toBeVisible();
 expect(screen.queryByRole("button",{name:"Player 26"})).not.toBeInTheDocument();
 await user.click(screen.getByRole("button",{name:"Next"}));
 expect(screen.getByRole("button",{name:"Player 26"})).toBeVisible();
 expect(screen.getByRole("button",{name:"Next"})).toBeDisabled();
 await user.click(screen.getByRole("button",{name:"Previous"}));
 expect(screen.getByRole("button",{name:"Player 01"})).toBeVisible();
});
test("search resets pagination to first page",async()=>{
 const user=setup([],many);
 await user.click(screen.getByRole("button",{name:"Next"}));
 await user.type(screen.getByLabelText("Search players"),"Player 01");
 expect(screen.getByText(/1 players · Page 1 of 1/)).toBeVisible();
 expect(screen.getByRole("button",{name:"Player 01"})).toBeVisible();
});
test("scope change resets pagination",async()=>{
 const user=setup([],many,[{alias_external_id:"99",name:"Former"}]);
 await user.click(screen.getByRole("button",{name:"Next"}));
 await user.selectOptions(screen.getByLabelText("Scope"),"all");
 expect(screen.getByText(/27 players · Page 1 of 2/)).toBeVisible();
 expect(screen.getByRole("button",{name:"Former"})).toBeVisible();
});
test("evidence matrix switches to selected player's distinct counts",async()=>{
 const user=setup([row,{...row,alias_external_id:"102",player_name:"Bob",skill_level:5,opponent_skill_level:6}],[player,{alias_external_id:"102",name:"Bob",skill_level:5}]);
 await user.click(screen.getByRole("button",{name:"Alice"}));
 expect(screen.getByRole("heading",{name:"Alice — skill-level evidence"})).toBeVisible();
 await user.click(screen.getByRole("button",{name:"Bob"}));
 expect(screen.getByRole("heading",{name:"Bob — skill-level evidence"})).toBeVisible();
 const matrix=screen.getAllByRole("table").at(-1)!;
 expect(within(within(matrix).getAllByRole("row")[4]).getAllByRole("cell").map(c=>c.textContent)).toEqual(["0","0","0","0","1","0","1"]);
});
