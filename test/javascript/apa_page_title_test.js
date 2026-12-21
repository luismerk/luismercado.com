import assert from "node:assert/strict";
import test from "node:test";
import { apaPageTitle } from "../../app/javascript/apa/pageTitle.js";

test("APA routes use their own page title and the common suffix", () => {
  const routes = [
    ["/", "Captain's Room"],
    ["/team", "Teams"],
    ["/matches", "Matches"],
    ["/lineups", "Lineup Planner"],
    ["/stats", "Team Statistics"],
    ["/history", "Team History"],
    ["/practice", "Practice Tracker"],
    ["/admin/practice-invitations", "Invite Practice Players"],
    ["/login", "Sign In"],
    ["/activate", "Activate Your Account"]
  ];
  for (const [path, title] of routes) {
    assert.equal(apaPageTitle(path), title + " | APA Captain");
  }
});

test("trailing slashes, case variants and unknown routes have appropriate titles", () => {
  assert.equal(apaPageTitle("/Practice/"), "Practice Tracker | APA Captain");
  assert.equal(apaPageTitle("/team/"), "Teams | APA Captain");
  assert.equal(apaPageTitle("/not-a-route"), "Page Not Found | APA Captain");
  assert.equal(apaPageTitle("/practice/unknown"), "Page Not Found | APA Captain");
});
