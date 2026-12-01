import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { env, applyD1Migrations } from "cloudflare:test";
import worker from "../src/index";
import { upsertCourse } from "../src/db/courses";
import { enroll } from "../src/db/enrollments";
import { replaceGroups, getVotesByRater, setConfig } from "../src/db/peereval";
import { loggedInCookie } from "./helpers_app_sso";
import type { Env } from "../src/env";

const E = { ...env, SESSION_SECRET: "test-secret" } as unknown as Env;

beforeAll(async () => { await applyD1Migrations(env.DB, env.TEST_MIGRATIONS); });
beforeEach(async () => {
  for (const t of ["courses", "enrollments", "bindings", "project_groups", "group_members", "peer_eval_votes", "peer_eval_config"])
    await env.DB.prepare(`DELETE FROM ${t}`).run();
  await upsertCourse(env.DB, { course_id: "sw", name: "SW" } as never, "t");
  await enroll(env.DB, "sw", "s1", "student", "t");
  await replaceGroups(env.DB, "sw", [
    { group_id: "Group1", title: "T1", members: ["s1"] },
    { group_id: "Group2", title: "T2", members: ["s2"] },
  ]);
});

async function submit(votes: unknown[]) {
  return worker.fetch(new Request("https://x/me/peereval/sw/submit", {
    method: "POST",
    headers: { Cookie: await loggedInCookie(E, "s1"), "Content-Type": "application/json" },
    body: JSON.stringify({ votes }),
  }), E);
}

describe("peer-eval student form", () => {
  it("GET requires login", async () => {
    const r = await worker.fetch(new Request("https://x/me/peereval/sw"), E);
    expect(r.status).toBe(302);
  });
  it("GET hides own group, shows others", async () => {
    const r = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("Group2");
    expect(html).not.toContain("Group1");
  });
  it("rejects a vote for own group", async () => {
    expect((await submit([{ group_id: "Group1", grade: "A" }])).status).toBe(400);
    expect((await getVotesByRater(env.DB, "sw", "s1")).length).toBe(0);
  });
  it("upserts valid votes, editable; invalid grade rejected", async () => {
    const r1 = await submit([{ group_id: "Group2", grade: "A" }]);
    expect(r1.status).toBe(302);
    expect(r1.headers.get("Location")).toBe("/me/peereval/sw?saved=1");
    await submit([{ group_id: "Group2", grade: "B+" }]);
    const v = await getVotesByRater(env.DB, "sw", "s1");
    expect(v.length).toBe(1);
    expect(v[0].grade).toBe("B+");
    expect((await submit([{ group_id: "Group2", grade: "Z" }])).status).toBe(400);
  });
  it("POST rejected after due_at", async () => {
    await setConfig(env.DB, "sw", { open_at: null, due_at: "2000-01-01T00:00:00+08:00", min_votes: 10 }, "t");
    expect((await submit([{ group_id: "Group2", grade: "A" }])).status).toBe(403);
  });
  it("empty submission clears all votes; partial resubmit drops the rest", async () => {
    await replaceGroups(env.DB, "sw", [
      { group_id: "Group1", title: "T1", members: ["s1"] },
      { group_id: "Group2", title: "T2", members: ["s2"] },
      { group_id: "Group3", title: "T3", members: ["s3"] },
    ]);
    await submit([{ group_id: "Group2", grade: "A" }]);
    expect((await getVotesByRater(env.DB, "sw", "s1")).length).toBe(1);
    expect((await submit([])).status).toBe(302);
    expect((await getVotesByRater(env.DB, "sw", "s1")).length).toBe(0);
    await submit([{ group_id: "Group2", grade: "A" }, { group_id: "Group3", grade: "B" }]);
    await submit([{ group_id: "Group3", grade: "C" }]);
    const v = await getVotesByRater(env.DB, "sw", "s1");
    expect(v.map((x) => [x.group_id, x.grade])).toEqual([["Group3", "C"]]);
  });
  it("invalid submission does not clear existing votes", async () => {
    await submit([{ group_id: "Group2", grade: "A" }]);
    expect((await submit([{ group_id: "Group2", grade: "Z" }])).status).toBe(400);
    expect((await getVotesByRater(env.DB, "sw", "s1")).length).toBe(1);
  });
  it("escapes group titles in the form", async () => {
    await replaceGroups(env.DB, "sw", [
      { group_id: "Group1", title: "T1", members: ["s1"] },
      { group_id: "Group2", title: "<script>alert(1)</script>\"><img>", members: ["s2"] },
    ]);
    const r = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;script&gt;");
  });
  it("non-enrolled student gets 403 on GET and POST", async () => {
    const c = await loggedInCookie(E, "stranger");
    const g = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: c } }), E);
    expect(g.status).toBe(403);
    const p = await worker.fetch(new Request("https://x/me/peereval/sw/submit", {
      method: "POST", headers: { Cookie: c, "Content-Type": "application/json" },
      body: JSON.stringify({ votes: [{ group_id: "Group2", grade: "A" }] }),
    }), E);
    expect(p.status).toBe(403);
  });
});
