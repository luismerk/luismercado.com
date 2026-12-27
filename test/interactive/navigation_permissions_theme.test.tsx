import {render,screen,within,waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,test,vi} from "vitest";
import App from "../../app/javascript/apa/App.tsx";
import PoolApp from "../../app/javascript/pool/PoolApp.tsx";

const response=(body: unknown)=>({ok:true,json:async()=>body});
function apa(path="/practice",props: Partial<React.ComponentProps<typeof App>>={}){
 vi.stubGlobal("fetch",vi.fn(async()=>response({teams:[]})));
 render(<MemoryRouter initialEntries={[path]}><App email="test@example.test" {...props}/></MemoryRouter>);
 return userEvent.setup();
}
afterEach(()=>{document.querySelector('meta[name="csrf-token"]')?.remove();localStorage.clear();delete document.documentElement.dataset.apaTheme;});
test("ordinary member navigation omits practice and administrative tools",()=>{
 apa();
 const nav=within(screen.getByRole("navigation",{name:"Team navigation"}));
 expect(nav.getAllByRole("link").map(l=>l.textContent)).toEqual(["Home","Team","Players","Matches","Stats","History"]);
 expect(screen.queryByRole("link",{name:"Lineup Planner"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Administration"})).not.toBeInTheDocument();
});
test("captain can plan lineups without administration access",()=>{
 apa("/practice",{captainTools:true});
 expect(screen.getByRole("link",{name:"Lineup Planner"})).toHaveAttribute("href","/lineups");
 expect(screen.queryByRole("button",{name:"Administration"})).not.toBeInTheDocument();
});
test("admin receives lineup access without captain flag",()=>{
 apa("/practice",{admin:true});
 expect(screen.getByRole("link",{name:"Lineup Planner"})).toBeVisible();
 expect(screen.getByRole("button",{name:"Administration"})).toBeVisible();
});
test.each(["/lineups","/diagnostics","/data-management","/prediction-analytics"])("ordinary member cannot directly access %s",async path=>{
 apa(path);
 await waitFor(()=>expect(document.title).toBe("Captain's Room | APA Captain"));
 expect(screen.getByRole("link",{name:"Home"})).toHaveAttribute("aria-current","page");
});
test("captain without admin cannot directly access diagnostics",async()=>{
 apa("/diagnostics",{captainTools:true});
 await waitFor(()=>expect(document.title).toBe("Captain's Room | APA Captain"));
 expect(screen.getByRole("link",{name:"Home"})).toHaveAttribute("aria-current","page");
});
test("practice-only account has exactly one navigation destination",()=>{
 apa("/practice",{practiceOnly:true,admin:true,captainTools:true});
 const nav=within(screen.getByRole("navigation",{name:"Practice navigation"}));
 expect(nav.getAllByRole("link")).toHaveLength(1);
 expect(nav.getByRole("link",{name:"Practice"})).toHaveAttribute("aria-current","page");
 expect(screen.queryByRole("button",{name:"Administration"})).not.toBeInTheDocument();
});
test("practice migration links to separate pool application",()=>{
 apa();
 expect(screen.getByRole("link",{name:"Open Pool Tracker"})).toHaveAttribute("href","https://pool.luismercado.com/");
});
test("unknown APA route displays explicit not found state",()=>{
 apa("/unknown");
 expect(screen.getByRole("heading",{name:"Page not found"})).toBeVisible();
 expect(document.title).toBe("Page Not Found | APA Captain");
});
test("APA logout form includes CSRF and delete method",()=>{
 const meta=document.createElement("meta");meta.name="csrf-token";meta.content="synthetic";document.head.append(meta);
 apa();
 const button=screen.getByRole("button",{name:"Sign out"}),form=button.closest("form");
 expect(form).toHaveAttribute("action","/logout");
 expect(form).toHaveAttribute("method","post");
 expect(form!.querySelector('[name="_method"]')).toHaveValue("delete");
 expect(form!.querySelector('[name="authenticity_token"]')).toHaveValue("synthetic");
 expect(button).toHaveAttribute("title","Signed in as test@example.test");
});
test("APA logout without CSRF does not invent token",()=>{
 apa();
 expect(screen.getByRole("button",{name:"Sign out"}).closest("form")!.querySelector('[name="authenticity_token"]')).toHaveValue("");
});
function pool({saved,systemDark=false,admin=false}: {saved?:string;systemDark?:boolean;admin?:boolean}={}){
 if(saved!==undefined)localStorage.setItem("pool-color-theme",saved);
 vi.stubGlobal("matchMedia",vi.fn(()=>({matches:systemDark})));
 vi.stubGlobal("fetch",vi.fn(async()=>response({matches:[],practice_display_name:"Merk"})));
 render(<MemoryRouter initialEntries={["/settings"]}><PoolApp logoutPath="/custom-logout" logoutToken="synthetic" admin={admin}/></MemoryRouter>);
 return userEvent.setup();
}
test.each([[true,"dark","Switch to light mode"],[false,"light","Switch to dark mode"]])("pool uses system preference %s without saved theme",(systemDark,theme,label)=>{
 pool({systemDark});
 expect(screen.getByRole("button",{name:label})).toBeVisible();
 expect(document.documentElement.dataset.apaTheme).toBe(theme);
});
test("invalid stored pool theme falls back to system preference",()=>{
 pool({saved:"invalid",systemDark:true});
 expect(document.documentElement.dataset.apaTheme).toBe("dark");
 expect(localStorage.getItem("pool-color-theme")).toBe("dark");
});
test("explicit saved light theme overrides dark system preference",()=>{
 pool({saved:"light",systemDark:true});
 expect(document.documentElement.dataset.apaTheme).toBe("light");
});
test("pool theme still works when browser storage writes fail",async()=>{
 const user=pool({saved:"light"});
 vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("blocked");});
 await user.click(screen.getByRole("button",{name:"Switch to dark mode"}));
 expect(document.documentElement.dataset.apaTheme).toBe("dark");
 expect(screen.getByRole("button",{name:"Switch to light mode"})).toBeVisible();
});
test("pool logout uses host-specific action and token",()=>{
 pool({saved:"light"});
 const form=screen.getByRole("button",{name:"Sign out"}).closest("form");
 expect(form).toHaveAttribute("action","/custom-logout");
 expect(form!.querySelector('[name="authenticity_token"]')).toHaveValue("synthetic");
 expect(form!.querySelector('[name="_method"]')).toHaveValue("delete");
});
test("ordinary pool settings omit invitation management",async()=>{
 pool({saved:"light"});
 await screen.findByLabelText("My default player name");
 expect(screen.queryByRole("link",{name:"Manage practice invitations"})).not.toBeInTheDocument();
});
