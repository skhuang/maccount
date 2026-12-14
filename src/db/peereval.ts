// Peer evaluation of project groups. See migrations/0029_peer_eval.sql and
// docs/specs/2026-12-01-peer-eval-design.md. All ids are trimmed on write.

export interface ProjectGroup { group_id: string; title: string }
export interface VoteRow { rater_id: string; group_id: string; grade: string; updated_at: string }
export interface PeerEvalConfig {
  course_id: string;
  open_at: string | null;
  due_at: string | null;
  min_votes: number;
  ref_url: string | null;
}
export interface GroupInput { group_id: string; title: string; members: string[] }

const t = (s: unknown): string => String(s ?? "").trim();

function groupStatements(db: D1Database, courseId: string, groups: GroupInput[], now: string): D1PreparedStatement[] {
  const course = t(courseId);
  const insGroup = db.prepare(
    `INSERT INTO project_groups (course_id, group_id, title, created_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(course_id, group_id) DO UPDATE SET title = ?3`,
  );
  const insMember = db.prepare(
    `INSERT INTO group_members (course_id, group_id, student_id) VALUES (?1, ?2, ?3)
     ON CONFLICT(course_id, student_id) DO UPDATE SET group_id = ?2`,
  );
  const ops: D1PreparedStatement[] = [];
  for (const g of groups) {
    const gid = t(g.group_id);
    if (!gid) continue;
    ops.push(insGroup.bind(course, gid, String(g.title ?? "").trim(), now));
    for (const m of g.members ?? []) {
      const sid = t(m);
      if (sid) ops.push(insMember.bind(course, gid, sid));
    }
  }
  return ops;
}

// Replace the course's groups + membership wholesale.
export async function replaceGroups(db: D1Database, courseId: string, groups: GroupInput[]): Promise<void> {
  const course = t(courseId);
  const ops: D1PreparedStatement[] = [
    db.prepare("DELETE FROM group_members WHERE course_id = ?").bind(course),
    db.prepare("DELETE FROM project_groups WHERE course_id = ?").bind(course),
    ...groupStatements(db, courseId, groups, new Date().toISOString()),
  ];
  await db.batch(ops);
}

// Additive: upsert groups/members without deleting anything.
export async function upsertGroups(db: D1Database, courseId: string, groups: GroupInput[]): Promise<void> {
  const ops = groupStatements(db, courseId, groups, new Date().toISOString());
  if (ops.length) await db.batch(ops);
}

export async function listGroups(db: D1Database, courseId: string): Promise<ProjectGroup[]> {
  const { results } = await db
    .prepare(
      `SELECT group_id, title FROM project_groups WHERE course_id = ?
       ORDER BY CAST(replace(group_id,'Group','') AS INTEGER), group_id`,
    )
    .bind(t(courseId))
    .all<ProjectGroup>();
  return results ?? [];
}

export async function groupForStudent(db: D1Database, courseId: string, studentId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT group_id FROM group_members WHERE course_id = ? AND student_id = ?")
    .bind(t(courseId), t(studentId))
    .first<{ group_id: string }>();
  return row?.group_id ?? null;
}

export async function getVotesByRater(db: D1Database, courseId: string, raterId: string): Promise<VoteRow[]> {
  const { results } = await db
    .prepare(
      `SELECT rater_id, group_id, grade, updated_at FROM peer_eval_votes
       WHERE course_id = ? AND rater_id = ? ORDER BY group_id`,
    )
    .bind(t(courseId), t(raterId))
    .all<VoteRow>();
  return results ?? [];
}

export async function upsertVotes(
  db: D1Database, courseId: string, raterId: string, votes: { group_id: string; grade: string }[], now: string,
): Promise<void> {
  if (votes.length === 0) return;
  const stmt = db.prepare(
    `INSERT INTO peer_eval_votes (course_id, rater_id, group_id, grade, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(course_id, rater_id, group_id) DO UPDATE SET grade = ?4, updated_at = ?5`,
  );
  await db.batch(votes.map((v) => stmt.bind(t(courseId), t(raterId), t(v.group_id), v.grade, now)));
}

// Replace ALL of a rater's votes for the course with the submitted set (the
// form posts the full current selection, so deselected groups are cleared).
// One batch = all-or-nothing. An empty set clears every vote.
export async function replaceVotesByRater(
  db: D1Database, courseId: string, raterId: string, votes: { group_id: string; grade: string }[], now: string,
): Promise<void> {
  const course = t(courseId);
  const rater = t(raterId);
  const ins = db.prepare(
    `INSERT INTO peer_eval_votes (course_id, rater_id, group_id, grade, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(course_id, rater_id, group_id) DO UPDATE SET grade = ?4, updated_at = ?5`,
  );
  await db.batch([
    db.prepare("DELETE FROM peer_eval_votes WHERE course_id = ?1 AND rater_id = ?2").bind(course, rater),
    ...votes.map((v) => ins.bind(course, rater, t(v.group_id), v.grade, now)),
  ]);
}

export async function listVotesForCourse(db: D1Database, courseId: string): Promise<VoteRow[]> {
  const { results } = await db
    .prepare(
      `SELECT rater_id, group_id, grade, updated_at FROM peer_eval_votes
       WHERE course_id = ? ORDER BY group_id, rater_id`,
    )
    .bind(t(courseId))
    .all<VoteRow>();
  return results ?? [];
}

export async function getConfig(db: D1Database, courseId: string): Promise<PeerEvalConfig> {
  const course = t(courseId);
  const row = await db
    .prepare("SELECT course_id, open_at, due_at, min_votes, ref_url FROM peer_eval_config WHERE course_id = ?")
    .bind(course)
    .first<PeerEvalConfig>();
  return row ?? { course_id: course, open_at: null, due_at: null, min_votes: 10, ref_url: null };
}

export async function setConfig(
  db: D1Database, courseId: string,
  cfg: { open_at: string | null; due_at: string | null; min_votes: number; ref_url: string | null }, now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO peer_eval_config (course_id, open_at, due_at, min_votes, ref_url, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?6, ?5, ?5)
       ON CONFLICT(course_id) DO UPDATE SET open_at = ?2, due_at = ?3, min_votes = ?4, ref_url = ?6, updated_at = ?5`,
    )
    .bind(t(courseId), cfg.open_at, cfg.due_at, cfg.min_votes, now, cfg.ref_url)
    .run();
}
