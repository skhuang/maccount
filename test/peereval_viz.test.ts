import { describe, it, expect } from "vitest";
import { peerEvalAdminPage } from "../src/html";
import { GRADES, type GroupAgg } from "../src/peereval";
import type { PeerEvalConfig } from "../src/db/peereval";

// Pure render tests for the instructor visualization (no DB): score ranking,
// per-group distribution bar, participation summary.

function agg(group_id: string, count: number, average: number, shrunk: number, dist: Partial<Record<string, number>>): GroupAgg {
  const distribution = Object.fromEntries(GRADES.map((g) => [g, dist[g] ?? 0]));
  return { group_id, count, average, shrunk, distribution };
}

const cfg: PeerEvalConfig = { course_id: "sw", open_at: null, due_at: null, min_votes: 10, ref_url: null };
const groups = [
  { group_id: "Group1", title: "Alpha" },
  { group_id: "Group2", title: "Beta" },
  { group_id: "Group3", title: "Gamma" },
];

function render(aggs: GroupAgg[], participation = { enrolled: 106, voted: 40, complete: 12, totalVotes: 300 }) {
  return peerEvalAdminPage({
    lang: "zh", courseId: "sw", aggs, groups, config: cfg,
    incompleteCount: participation.enrolled - participation.complete, participation,
  });
}

describe("peer-eval instructor visualization", () => {
  const aggs = [
    agg("Group1", 1, 70, 72, { C: 1 }),
    agg("Group2", 2, 100, 95, { "A+": 2 }),
    agg("Group3", 1, 85, 85, { "B+": 1 }),
  ];

  it("ranks groups high→low by shrunk score (viz sits above the table)", () => {
    const html = render(aggs);
    // first occurrence of each id is in the ranked viz (rendered before the table)
    expect(html.indexOf("Group2")).toBeLessThan(html.indexOf("Group3"));
    expect(html.indexOf("Group3")).toBeLessThan(html.indexOf("Group1"));
  });

  it("scales the score bar across the 70–100 grade range", () => {
    const html = render(aggs);
    // (95-70)/(100-70)*100 = 83.3
    expect(html).toContain("width:83.3%");
    expect(html).toContain("70–100");
  });

  it("renders a per-group distribution bar with grade colors", () => {
    const html = render(aggs);
    // Group2: 2×A+ -> one full-width A+ segment
    expect(html).toContain("width:100%;background:#15803d");
  });

  it("shows participation counts and completion percent", () => {
    const html = render(aggs);
    expect(html).toContain("參與度");
    expect(html).toContain(">106<"); // enrolled
    expect(html).toContain(">40<");  // participated
    expect(html).toContain(">12<");  // completed
    expect(html).toContain(">300<"); // total votes
    expect(html).toContain("完成率 11%"); // round(12/106*100)
  });

  it("escapes group titles in the ranked viz", () => {
    const html = render([agg("Group2", 1, 100, 100, { "A+": 1 })], { enrolled: 1, voted: 1, complete: 1, totalVotes: 1 });
    const evil = [{ group_id: "Group2", title: "<img src=x onerror=1>" }];
    const bad = peerEvalAdminPage({ lang: "zh", courseId: "sw", aggs: [agg("Group2", 1, 100, 100, { "A+": 1 })], groups: evil, config: cfg, incompleteCount: 0, participation: { enrolled: 1, voted: 1, complete: 1, totalVotes: 1 } });
    expect(bad).not.toContain("<img src=x");
    expect(bad).toContain("&lt;img");
    expect(html).toContain("Group2");
  });

  it("renders with zero data (no votes) without throwing", () => {
    const empty = groups.map((g) => agg(g.group_id, 0, 0, 0, {}));
    const html = render(empty, { enrolled: 106, voted: 0, complete: 0, totalVotes: 0 });
    expect(html).toContain("參與度");
    expect(html).toContain("完成率 0%");
  });
});
