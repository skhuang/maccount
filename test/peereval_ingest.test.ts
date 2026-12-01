import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { env, applyD1Migrations } from "cloudflare:test";
import worker from "../src/index";
import { groupForStudent, listGroups } from "../src/db/peereval";
import type { Env } from "../src/env";

beforeAll(async () => { await applyD1Migrations(env.DB, env.TEST_MIGRATIONS); });
beforeEach(async () => {
  for (const t of ["peer_group_members", "peer_groups"]) await env.DB.prepare(`DELETE FROM ${t}`).run().catch(() => {});
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return worker.fetch(
    new Request("https://x/api/groups/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { ...env, GRADES_INGEST_TOKEN: "ingest-secret" } as unknown as Env,
  );
}
const auth = () => ({ Authorization: "Bearer ingest-secret" });

describe("POST /api/groups/ingest", () => {
  it("stores groups+members, replace resyncs, trims ids", async () => {
    const r = await post({ course_id: " sw ", replace: true,
      groups: [{ group_id: " Group1 ", title: " T1 ", members: [" s1 ", "s2"] }] }, auth());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, groups: 1, members: 2 });
    expect(await groupForStudent(env.DB, "sw", "s1")).toBe("Group1");
    expect((await listGroups(env.DB, "sw"))[0].title).toBe("T1");
    // replace drops old groups
    await post({ course_id: "sw", replace: true, groups: [{ group_id: "G2", title: "T2", members: ["s3"] }] }, auth());
    expect(await groupForStudent(env.DB, "sw", "s1")).toBeNull();
    expect(await groupForStudent(env.DB, "sw", "s3")).toBe("G2");
  });
  it("without token is 401", async () => {
    expect((await post({ course_id: "sw", groups: [] })).status).toBe(401);
    expect((await post({ course_id: "sw", groups: [] }, { Authorization: "Bearer nope" })).status).toBe(401);
  });
  it("malformed body is 400", async () => {
    expect((await post({ course_id: "sw", groups: "x" }, auth())).status).toBe(400);
    expect((await post({ groups: [] }, auth())).status).toBe(400);
    expect((await post("not json", auth())).status).toBe(400);
  });
});
