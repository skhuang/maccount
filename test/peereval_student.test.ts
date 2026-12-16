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
  it("shows the reference link above the form when ref_url is set", async () => {
    await setConfig(env.DB, "sw", { open_at: null, due_at: null, min_votes: 10, ref_url: "https://drive.google.com/drive/folders/abc" }, "t");
    const r = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).toContain('href="https://drive.google.com/drive/folders/abc"');
    expect(html).toContain('class="pe-ref"');
    // the reference element sits above the first grading row (reference first)
    expect(html.indexOf('class="pe-ref"')).toBeLessThan(html.indexOf('class="pe-row"'));
  });
  it("renders no reference link when ref_url is unset", async () => {
    const r = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    expect(await r.text()).not.toContain('class="pe-ref"');
  });
  it("never renders a non-http ref_url (defence-in-depth)", async () => {
    await setConfig(env.DB, "sw", { open_at: null, due_at: null, min_votes: 10, ref_url: "javascript:alert(1)" }, "t");
    const r = await worker.fetch(new Request("https://x/me/peereval/sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).not.toContain('class="pe-ref"');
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
    await setConfig(env.DB, "sw", { open_at: null, due_at: "2000-01-01T00:00:00+08:00", min_votes: 10, ref_url: null }, "t");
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
  it("shows the bilingual grading guidelines with the threshold as encouragement", async () => {
    await setConfig(env.DB, "sw", { open_at: null, due_at: null, min_votes: 8, ref_url: null }, "t");
    const zh = await (await worker.fetch(new Request("https://x/me/peereval/sw?lang=zh", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E)).text();
    expect(zh).toContain("評分說明與原則");
    expect(zh).toContain("等第對照（可參考）");
    expect(zh).toContain("向全班平均收縮"); // shrink note retained
    expect(zh).toContain("建議至少 8 組"); // threshold substituted, framed as encouragement
    const en = await (await worker.fetch(new Request("https://x/me/peereval/sw?lang=en", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E)).text();
    expect(en).toContain("How to evaluate");
    expect(en).toContain("ideally at least 8");
    expect(en).not.toContain("{n}"); // no unreplaced placeholder
  });
  it("surfaces a peer-eval entry on the course dashboard when groups exist", async () => {
    const r = await worker.fetch(new Request("https://x/me?course=sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).toContain('href="/me/peereval/sw"');
    expect(html).toContain("同儕互評");
    expect(html).toContain("開放中"); // no window configured -> open
  });
  it("hides the peer-eval entry for an enrolled course without groups", async () => {
    await upsertCourse(env.DB, { course_id: "sw2", name: "SW2" } as never, "t");
    await enroll(env.DB, "sw2", "s1", "student", "t");
    const r = await worker.fetch(new Request("https://x/me?course=sw2", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).not.toContain('href="/me/peereval/sw2"');
  });
  it("marks the peer-eval entry closed after due_at", async () => {
    await setConfig(env.DB, "sw", { open_at: null, due_at: "2000-01-01T00:00:00+08:00", min_votes: 10, ref_url: null }, "t");
    const r = await worker.fetch(new Request("https://x/me?course=sw", { headers: { Cookie: await loggedInCookie(E, "s1") } }), E);
    const html = await r.text();
    expect(html).toContain('href="/me/peereval/sw"');
    expect(html).toContain("已截止");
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
