import {render,screen,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {expect,test} from "vitest";
import HistoryTemporalPanel from "../../app/javascript/apa/HistoryTemporalPanel.tsx";
const row={id:"20",home:"Alpha",away:"Beta",session:"Fall",session_id:"12",positions:3,failure:"Unavailable",starts_at:null,imported_at:null};
const data={counts:{},repeated_match_ids:[[row]],identical_score_groups:[[row]],future_scored:[row],future_session_scored:[],imported_before_start:[],failed_matches:[row]};
test("duplicate candidates can be expanded without implying confirmed duplicates",async()=>{
 const user=userEvent.setup();render(<HistoryTemporalPanel data={data}/>);
 await user.click(screen.getByText("Repeated official match IDs (1)"));
 const details=screen.getByText("Repeated official match IDs (1)").closest("details");
 expect(details).toHaveAttribute("open");
 expect(within(details!).getByRole("heading",{name:"Candidate group 1"})).toBeVisible();
 expect(screen.getByText(/These are candidates, not confirmed duplicates/)).toBeVisible();
});
test("failure details show unknown dates and recorded failure",async()=>{
 const user=userEvent.setup();render(<HistoryTemporalPanel data={data}/>);
 await user.click(screen.getByText("Import failure details (1)"));
 const details=screen.getByText("Import failure details (1)").closest("details");
 expect(details).toHaveAttribute("open");
 expect(within(details!).getByRole("cell",{name:"Unavailable"})).toBeVisible();
 expect(within(details!).getByRole("cell",{name:"Unknown"})).toBeVisible();
});
test("missing diagnostic data renders nothing",()=>{const {container}=render(<HistoryTemporalPanel/>);expect(container).toBeEmptyDOMElement();});
