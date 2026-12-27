import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {expect,test} from "vitest";
import PlayerEvidencePanel from "../../app/javascript/apa/PlayerEvidencePanel.tsx";
import DatasetCoveragePanel from "../../app/javascript/apa/DatasetCoveragePanel.tsx";

const row={external_id:"a-1",alias_external_id:"101",player_name:"Alice",match_external_id:"a",match_position:1,skill_level:3,opponent_skill_level:4,starts_at:"2026-01-01"};
const roster=[{name:"Own",players:[{alias_external_id:"101",name:"Alice",skill_level:3},{alias_external_id:"102",name:"Bob",skill_level:null},{name:"Unlinked",skill_level:3}]}];
const storedPlayers=[{alias_external_id:"103",name:"Former"}];
function setup(rows: NonNullable<NonNullable<React.ComponentProps<typeof PlayerEvidencePanel>["history"]>[string]["scores"]>=[row],teams=roster,stored=storedPlayers){
 render(<PlayerEvidencePanel history={{a:{scores:rows}}} roster={teams} storedPlayers={stored}/>);
 return userEvent.setup();
}
const playerRow=(name: string)=>within(screen.getByRole("button",{name}).closest("tr")!);
test("unknown roster skill is not treated as zero relevant matches",()=>{
 setup();
 expect(playerRow("Bob").getByText("Own: Unknown / —")).toBeVisible();
});
test("unlinked roster identity is reported without name matching",()=>{
 setup();
 expect(screen.getByText(/Unlinked roster entries: 1/)).toBeVisible();
 expect(screen.queryByRole("button",{name:"Unlinked"})).not.toBeInTheDocument();
});
test("zero evidence roster player is named explicitly",()=>{
 setup();
 expect(screen.getByText(/Roster players with no eligible results: Bob\./)).toBeVisible();
});
test("same alias across two teams retains both current skill contexts",()=>{
 setup([row],[...roster,{name:"Second",players:[{alias_external_id:"101",name:"Alice",skill_level:4}]}]);
 expect(playerRow("Alice").getByText("Own: 3 / 1")).toBeVisible();
 expect(playerRow("Alice").getByText("Second: 4 / 0")).toBeVisible();
});
test("duplicate historical positions do not inflate evidence counts",()=>{
 setup([row,{...row,external_id:"duplicate"}]);
 expect(screen.getByText(/3 identified players · 1 with results · 1 match appearances/)).toBeVisible();
});
test.each([["alias",{alias_external_id:null}],["match",{match_external_id:null}],["position",{match_position:null}]])("missing %s excludes unverified observation",(_label,changes)=>{
 setup([{...row,...changes}]);
 expect(screen.getByText(/3 identified players · 0 with results · 0 match appearances/)).toBeVisible();
});
test("undated observation shows unknown first and latest dates",()=>{
 setup([{...row,starts_at:null}]);
 expect(playerRow("Alice").getAllByRole("cell").slice(-2).map(c=>c.textContent)).toEqual(["—","—"]);
});
test("skill matrix separates historical own and opposing skill",async()=>{
 const user=setup([row,{...row,match_external_id:"b",skill_level:4,opponent_skill_level:3}]);
 await user.click(screen.getByRole("button",{name:"Alice"}));
 const table=screen.getAllByRole("table").at(-1)!;
 const rows=within(table).getAllByRole("row");
 expect(within(rows[2]).getAllByRole("cell").map(c=>c.textContent)).toEqual(["0","0","1","0","0","0","1"]);
 expect(within(rows[3]).getAllByRole("cell").map(c=>c.textContent)).toEqual(["0","1","0","0","0","0","1"]);
});
test("stored players without roster membership appear in all scope",async()=>{
 const user=setup();
 await user.selectOptions(screen.getByLabelText("Scope"),"all");
 expect(playerRow("Former").getAllByRole("cell")[1]).toHaveTextContent("0");
});
test("search is case insensitive",async()=>{
 const user=setup();
 await user.type(screen.getByLabelText("Search players"),"ALICE");
 expect(screen.getByRole("button",{name:"Alice"})).toBeVisible();
 expect(screen.queryByRole("button",{name:"Bob"})).not.toBeInTheDocument();
});
test("empty search result disables pagination",async()=>{
 const user=setup();
 await user.type(screen.getByLabelText("Search players"),"missing");
 expect(screen.getByText(/0 players · Page 1 of 1/)).toBeVisible();
 expect(screen.getByRole("button",{name:"Next"})).toBeDisabled();
 expect(screen.getByRole("button",{name:"Previous"})).toBeDisabled();
});
test("empty evidence dataset renders zero totals",()=>{
 setup([],[],[]);
 expect(screen.getByText(/0 identified players · 0 with results · 0 match appearances/)).toBeVisible();
});
const broad={stored:100,eligible:80,excluded:20},focused={stored:50,eligible:40,excluded:10};
const coverageRow=(label: string)=>within(screen.getByText(label,{exact:true}).closest("tr")!);
test("dataset coverage reports retained percentages for each category",()=>{
 render(<DatasetCoveragePanel broad={broad} focused={focused}/>);
 for(const label of ["Stored matches","Valid dated matches","Quality exclusions"]) expect(coverageRow(label).getByText("50.0%")).toBeVisible();
});
test("dataset scope difference is based on eligible matches",()=>{
 render(<DatasetCoveragePanel broad={broad} focused={focused}/>);
 expect(screen.getByText(/valid individual matches outside the focused scope/)).toHaveTextContent("40 valid individual matches outside the focused scope.");
});
test("zero broad counts do not produce invalid percentages",()=>{
 render(<DatasetCoveragePanel broad={{stored:0,eligible:0,excluded:0}} focused={{stored:0,eligible:0,excluded:0}}/>);
 expect(screen.getAllByText("—")).toHaveLength(3);
});
test("missing coverage counts default to zero",()=>{
 render(<DatasetCoveragePanel broad={{}} focused={{}}/>);
 expect(coverageRow("Stored matches").getAllByRole("cell").map(c=>c.textContent)).toEqual(["Stored matches","0","0","—"]);
});
test.each([["broad",undefined,focused],["focused",broad,undefined]])("missing %s dataset shows refresh guidance",(_label,a,b)=>{
 render(<DatasetCoveragePanel broad={a} focused={b}/>);
 expect(screen.getByText(/Focused coverage is not available yet/)).toBeVisible();
 expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
