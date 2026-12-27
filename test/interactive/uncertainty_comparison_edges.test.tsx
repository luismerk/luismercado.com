import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {expect,test,vi} from "vitest";
import UncertaintyPanel from "../../app/javascript/apa/UncertaintyPanel.tsx";
import OfficialComparison from "../../app/javascript/pool/OfficialComparison.tsx";

const losses=[{id:"1",cluster:"a",loss:2},{id:"2",cluster:"b",loss:2}];
const model=(validation=losses,test=validation)=>({validation:{losses:validation},test:{losses:test}}) as unknown as NonNullable<React.ComponentProps<typeof UncertaintyPanel>["reference"]>;
const period=(name: string)=>within(screen.getByText(name,{exact:true}).closest("tr")!);
test.each([[1,"1.0000"],[2,"0.0000"],[3,"-1.0000"]])("constant candidate loss %s gives exact paired interval",(loss,expected)=>{
 render(<UncertaintyPanel reference={model()} candidate={model(losses.map(r=>({...r,loss})))} />);
 expect(period("Validation").getAllByRole("cell").map(c=>c.textContent)).toEqual(["Validation",expected,expected+" to "+expected,"2"]);
});
test("validation and test periods use independent samples",()=>{
 render(<UncertaintyPanel reference={model()} candidate={model(losses.map(r=>({...r,loss:1})),losses.map(r=>({...r,loss:3})))} />);
 expect(period("Validation").getByText("1.0000",{exact:true})).toBeVisible();
 expect(period("Exploratory test").getByText("-1.0000",{exact:true})).toBeVisible();
});
test.each([
 ["different lengths",losses.slice(0,1)],
 ["different identity",losses.map(r=>({...r,id:"other"+r.id}))],
 ["different clusters",losses.map(r=>({...r,cluster:"other"+r.cluster}))],
 ["nonfinite loss",losses.map(r=>({...r,loss:NaN}))],
 ["empty sample",[]]
])("%s cannot produce a paired confidence interval",(_label,rows)=>{
 render(<UncertaintyPanel reference={model()} candidate={model(rows)}/>);
 expect(screen.getAllByText("Insufficient evidence")).toHaveLength(2);
});
test("one official team match is insufficient even with multiple player results",()=>{
 const rows=losses.map(r=>({...r,cluster:"a"}));
 render(<UncertaintyPanel reference={model(rows)} candidate={model(rows)}/>);
 expect(screen.getAllByText("Insufficient evidence")).toHaveLength(2);
});
test("multiple individual results count distinct team match clusters",()=>{
 const rows=[...losses,{id:"3",cluster:"a",loss:2}];
 render(<UncertaintyPanel reference={model(rows)} candidate={model(rows)}/>);
 expect(period("Validation").getAllByRole("cell").at(-1)).toHaveTextContent("2");
});
test("missing candidate suppresses uncertainty output",()=>{
 render(<UncertaintyPanel reference={model()} candidate={null as unknown as React.ComponentProps<typeof UncertaintyPanel>["candidate"]}/>);
 expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
test("custom uncertainty context is displayed",()=>{
 render(<UncertaintyPanel reference={model()} candidate={model()} title="Fresh evaluation" description="Frozen candidate."/>);
 expect(screen.getByRole("heading",{name:"Fresh evaluation"})).toBeVisible();
 expect(screen.getByText(/Frozen candidate\./)).toBeVisible();
});
const league={teams:[{team_name:"Own",synced_at:"2026-01-01T12:00:00Z",players:[{name:"Alice",matches_played:0,matches_won:0}]},{team_name:"Other",players:[{name:"Alice",matches_played:5,matches_won:4}]}]};
const practice={matches:[]};
const response=(body: unknown,ok=true)=>({ok,json:async()=>body});
function setup(fail=""){
 vi.stubGlobal("fetch",vi.fn(async url=>response(url==="/api/official-comparison"?league:practice,url!==fail)));
 render(<OfficialComparison/>);
 return userEvent.setup();
}
test.each(["/api/official-comparison","/api/practice-matches"])("comparison reports failure from %s",async url=>{
 setup(url);
 expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load comparison.");
});
test("comparison shows loading while requests are pending",()=>{
 vi.stubGlobal("fetch",vi.fn(()=>new Promise(()=>{})));
 render(<OfficialComparison/>);
 expect(screen.getByRole("status")).toHaveTextContent("Loading comparison");
});
test("same player name on different teams remains independently selectable",async()=>{
 const user=setup();
 const select=await screen.findByLabelText("Official team / player");
 await user.selectOptions(select,"0:0");
 expect(period("Matches played").getAllByRole("cell")[0]).toHaveTextContent("0");
 await user.selectOptions(select,"1:0");
 expect(period("Matches played").getAllByRole("cell")[0]).toHaveTextContent("5");
 expect(period("Match win rate").getAllByRole("cell")[0]).toHaveTextContent("80.0%");
});
test("zero appearances are not represented as zero percent wins",async()=>{
 const user=setup();
 await user.selectOptions(await screen.findByLabelText("Official team / player"),"0:0");
 expect(period("Match win rate").getAllByRole("cell").map(c=>c.textContent)).toEqual(["—","—"]);
});
test("known sync date is shown and unknown date is explicit on switching",async()=>{
 const user=setup();
 const select=await screen.findByLabelText("Official team / player");
 await user.selectOptions(select,"0:0");
 expect(screen.getByText(/Official statistics synced:/)).toHaveTextContent(new Date(league.teams[0].synced_at!).toLocaleString());
 await user.selectOptions(select,"1:0");
 expect(screen.getByText("Official statistics synced: Unknown")).toBeVisible();
});
test("clearing official selection hides comparison metrics",async()=>{
 const user=setup();
 const select=await screen.findByLabelText("Official team / player");
 await user.selectOptions(select,"0:0");
 expect(screen.getByRole("table")).toBeVisible();
 await user.selectOptions(select,"");
 expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
