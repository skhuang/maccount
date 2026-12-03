import { describe, test, assert } from "vitest";
import { gradeToPoints, aggregatePeerEval, windowState } from "../src/peereval";

describe("peereval pure module", () => {
  test("gradeToPoints maps the scale and rejects junk", () => {
    assert.equal(gradeToPoints("A+"), 100); assert.equal(gradeToPoints("C"), 70); assert.equal(gradeToPoints("Z"), null);
  });
  test("aggregate: average, distribution, zero-vote group = globalMean", () => {
    const votes = [{ group_id: "G1", grade: "A+" }, { group_id: "G1", grade: "A" }, { group_id: "G2", grade: "C" }];
    const aggs = aggregatePeerEval(votes, [{ group_id: "G1" }, { group_id: "G2" }, { group_id: "G3" }], 5);
    const g1 = aggs.find(a => a.group_id === "G1")!; const g3 = aggs.find(a => a.group_id === "G3")!;
    assert.equal(g1.count, 2); assert.equal(g1.average, 96.5); assert.equal(g1.distribution["A+"], 1);
    const globalMean = (100 + 93 + 70) / 3;
    assert.equal(g3.count, 0); assert.equal(g3.shrunk, Math.round(globalMean * 10) / 10);
  });
  test("shrunk pulls a low-count group toward the global mean", () => {
    const votes = [{ group_id: "G1", grade: "A+" }, { group_id: "G2", grade: "C" }, { group_id: "G2", grade: "C" }, { group_id: "G2", grade: "C" }, { group_id: "G2", grade: "C" }, { group_id: "G2", grade: "C" }];
    const [g1] = aggregatePeerEval(votes, [{ group_id: "G1" }], 5).filter(a => a.group_id === "G1");
    assert.equal(g1.average, 100);
    assert.ok(g1.shrunk < g1.average && g1.shrunk > 75);
    assert.equal(g1.shrunk, 79.2);
  });
  test("shrunk uses unrounded intermediates (rounding only at the end)", () => {
    // globalMean=(100+93+70+84)/4=86.75; shrunk=(2*96.5+5*86.75)/7=89.5357 -> 89.5
    // (a rounded globalMean of 86.8 would give 89.6)
    const votes = [{ group_id: "G1", grade: "A+" }, { group_id: "G1", grade: "A" }, { group_id: "G2", grade: "C" }, { group_id: "G2", grade: "B+" }];
    const [g1] = aggregatePeerEval(votes, [{ group_id: "G1" }], 5);
    assert.equal(g1.average, 96.5);
    assert.equal(g1.shrunk, 89.5);
  });
  test("windowState honors +08:00 due and null bounds", () => {
    const due = "2026-12-05T17:00:00+08:00";
    assert.equal(windowState({ open_at: null, due_at: due }, new Date("2026-12-05T08:00:00Z")), "open");
    assert.equal(windowState({ open_at: null, due_at: due }, new Date("2026-12-05T10:00:00Z")), "closed");
    assert.equal(windowState({ open_at: null, due_at: null }, new Date()), "open");
  });
  test("windowState boundaries: open_at inclusive, due_at exclusive", () => {
    const cfg = { open_at: "2026-12-05T09:00:00+08:00", due_at: "2026-12-05T17:00:00+08:00" };
    assert.equal(windowState(cfg, new Date(Date.parse(cfg.open_at) - 1)), "before");
    assert.equal(windowState(cfg, new Date(Date.parse(cfg.open_at))), "open");
    assert.equal(windowState(cfg, new Date(Date.parse(cfg.due_at) - 1)), "open");
    assert.equal(windowState(cfg, new Date(Date.parse(cfg.due_at))), "closed");
  });
  test("windowState fails safe on malformed times", () => {
    assert.equal(windowState({ open_at: null, due_at: "not-a-date" }, new Date("2026-12-05T08:00:00Z")), "closed");
    assert.equal(windowState({ open_at: "2026-12-01T00:00:00Z", due_at: "not-a-date" }, new Date("2030-01-01T00:00:00Z")), "closed");
    assert.equal(windowState({ open_at: "garbage", due_at: null }, new Date("2026-12-05T08:00:00Z")), "before");
  });
});
