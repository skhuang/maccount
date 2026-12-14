import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { env, applyD1Migrations } from "cloudflare:test";
import worker from "../src/index";
import { upsertCourse } from "../src/db/courses";
import { enroll } from "../src/db/enrollments";
import { replaceGroups, replaceVotesByRater, getConfig } from "../src/db/peereval";
import { loggedInCookie } from "./helpers_app_sso";
import type { Env } from "../src/env";

const E = { ...env, SESSION_SECRET: "test-secret", ADMIN_IDS: "owner" } as unknown as Env;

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

async function req(sub: string, who: string, method = "GET", body?: Record<string, string>) {
  return worker.fetch(new Request(`https://x/c/sw/admin${sub}`, {
    method,
    headers: {
      Cookie: await loggedInCookie(E, who),
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: body ? new URLSearchParams(body).toString() : undefined,
    redirect: "manual",
  }), E);
}

describe("peer-eval instructor admin", () => {
  it("page is staff-gated", async () => {
    expect((await req("/peereval", "student")).status).toBe(403);
  });
  it("page renders for owner with group rows", async () => {
    await replaceVotesByRater(env.DB, "sw", "s1", [{ group_id: "Group2", grade: "A" }], "t");
    const r = await req("/peereval", "owner");
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("Group2");
    expect(html).toContain("/c/sw/admin/peereval.csv");
  });
  it("CSV has header and per-group rows", async () => {
    await replaceVotesByRater(env.DB, "sw", "s1", [{ group_id: "Group2", grade: "A" }], "t");
    const r = await req("/peereval.csv", "owner");
    expect(r.status).toBe(200);
    const body = await r.text();
    expect(body).toMatch(/^group_id,title,count,average,shrunk,A\+,A,A-,B\+,B,B-,C/);
    expect(body).toContain("Group2,T2,1,");
  });
  it("config POST persists the window verbatim", async () => {
    const r = await req("/peereval/config", "owner", "POST", { due_at: "2026-12-05T17:00:00+08:00", min_votes: "10" });
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toBe("/c/sw/admin/peereval?saved=1");
    const c = await getConfig(env.DB, "sw");
    expect(c.due_at).toBe("2026-12-05T17:00:00+08:00");
    expect(c.open_at).toBeNull();
  });
  it("config POST normalizes bare datetime-local to +08:00", async () => {
    await req("/peereval/config", "owner", "POST", { open_at: "2026-12-01T09:00", due_at: "", min_votes: "" });
    const c = await getConfig(env.DB, "sw");
    expect(c.open_at).toBe("2026-12-01T09:00:00+08:00");
    expect(c.due_at).toBeNull();
    expect(c.min_votes).toBe(10);
  });
  it("config POST clamps negative min_votes to 0", async () => {
    await req("/peereval/config", "owner", "POST", { due_at: "", min_votes: "-5" });
    const c = await getConfig(env.DB, "sw");
    expect(c.min_votes).toBe(0);
  });
  it("config POST stores an http(s) ref_url", async () => {
    await req("/peereval/config", "owner", "POST", { due_at: "", min_votes: "10", ref_url: "https://drive.google.com/drive/folders/abc" });
    expect((await getConfig(env.DB, "sw")).ref_url).toBe("https://drive.google.com/drive/folders/abc");
  });
  it("config POST rejects a non-http ref_url (stored as null)", async () => {
    await req("/peereval/config", "owner", "POST", { due_at: "", min_votes: "10", ref_url: "javascript:alert(1)" });
    expect((await getConfig(env.DB, "sw")).ref_url).toBeNull();
  });
  it("config POST with empty ref_url clears a previously stored link", async () => {
    await req("/peereval/config", "owner", "POST", { due_at: "", min_votes: "10", ref_url: "https://example.com/x" });
    expect((await getConfig(env.DB, "sw")).ref_url).toBe("https://example.com/x");
    await req("/peereval/config", "owner", "POST", { due_at: "", min_votes: "10", ref_url: "" });
    expect((await getConfig(env.DB, "sw")).ref_url).toBeNull();
  });
  it("visualization shows participation and counts a partial (below-minimum) vote", async () => {
    await enroll(env.DB, "sw", "s2", "student", "t");
    await enroll(env.DB, "sw", "s3", "student", "t");
    // s1 rates only Group2 — 1 of 10, a partial/draft ballot
    await replaceVotesByRater(env.DB, "sw", "s1", [{ group_id: "Group2", grade: "A" }], "t");
    const html = await (await req("/peereval", "owner")).text();
    expect(html).toContain("參與度");
    expect(html).toContain("<b>3</b><span>選課人數</span>");          // enrolled
    expect(html).toContain("<b>1</b><span>已參與（≥1）</span>");      // voted
    expect(html).toContain("<b>0</b><span>已評滿（≥10）</span>");     // none complete
    expect(html).toContain("<b>1</b><span>總票數</span>");            // total votes
    // the partial vote is counted in the aggregate (Group2: avg 93 over 1 vote)
    expect(html).toContain("93（1）");
  });
});
