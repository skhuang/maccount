import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { env, applyD1Migrations } from "cloudflare:test";
import {
  replaceGroups, listGroups, groupForStudent, getVotesByRater, upsertVotes,
  getConfig, setConfig,
} from "../src/db/peereval";

const db = env.DB;

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
beforeEach(async () => {
  for (const t of ["project_groups", "group_members", "peer_eval_votes", "peer_eval_config"]) {
    await env.DB.prepare(`DELETE FROM ${t}`).run();
  }
});

describe("peereval db", () => {
  it("replaceGroups then listGroups returns ordered groups", async () => {
    await replaceGroups(db, "sw", [{group_id:"Group2",title:"B",members:["s2"]},{group_id:"Group1",title:"A",members:["s1a","s1b"]}]);
    const gs = await listGroups(db, "sw");
    expect(gs.map(g=>g.group_id)).toEqual(["Group1","Group2"]);
  });
  it("groupForStudent finds the member's group, null when none", async () => {
    await replaceGroups(db, "sw", [{group_id:"Group1",title:"A",members:["s1"]}]);
    expect(await groupForStudent(db,"sw","s1")).toBe("Group1");
    expect(await groupForStudent(db,"sw","sX")).toBeNull();
  });
  it("upsertVotes is idempotent and edits in place", async () => {
    await upsertVotes(db,"sw","r1",[{group_id:"Group1",grade:"A"}],"t1");
    await upsertVotes(db,"sw","r1",[{group_id:"Group1",grade:"B+"}],"t2");
    const v = await getVotesByRater(db,"sw","r1");
    expect(v.length).toBe(1); expect(v[0].grade).toBe("B+");
  });
  it("getConfig defaults min_votes=10 with no row; setConfig persists", async () => {
    expect((await getConfig(db,"sw")).min_votes).toBe(10);
    await setConfig(db,"sw",{open_at:null,due_at:"2026-12-05T17:00:00+08:00",min_votes:8,ref_url:null},"t");
    const c = await getConfig(db,"sw"); expect(c.min_votes).toBe(8); expect(c.due_at).toBe("2026-12-05T17:00:00+08:00");
  });
  it("getConfig defaults ref_url null; setConfig round-trips and can clear it", async () => {
    expect((await getConfig(db,"sw")).ref_url).toBeNull();
    await setConfig(db,"sw",{open_at:null,due_at:null,min_votes:10,ref_url:"https://drive.google.com/drive/folders/abc"},"t");
    expect((await getConfig(db,"sw")).ref_url).toBe("https://drive.google.com/drive/folders/abc");
    await setConfig(db,"sw",{open_at:null,due_at:null,min_votes:10,ref_url:null},"t");
    expect((await getConfig(db,"sw")).ref_url).toBeNull();
  });
  it("orders groups numerically (Group10 after Group2) and replace drops old data", async () => {
    await replaceGroups(db, "sw", [{group_id:"Group10",title:"x",members:["a"]},{group_id:"Group2",title:"y",members:["b"]}]);
    expect((await listGroups(db,"sw")).map(g=>g.group_id)).toEqual(["Group2","Group10"]);
    await replaceGroups(db, "sw", [{group_id:"Group3",title:"z",members:["c"]}]);
    expect((await listGroups(db,"sw")).map(g=>g.group_id)).toEqual(["Group3"]);
    expect(await groupForStudent(db,"sw","a")).toBeNull();
  });
});
