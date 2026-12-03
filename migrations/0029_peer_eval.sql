-- Peer evaluation of project groups (see docs/specs/2026-12-01-peer-eval-design.md §5.1).
CREATE TABLE project_groups (
  course_id   TEXT NOT NULL,
  group_id    TEXT NOT NULL,
  title       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  PRIMARY KEY (course_id, group_id)
);

-- Independent of enrollments so Moodle replaceEnrollments cannot wipe it.
CREATE TABLE group_members (
  course_id   TEXT NOT NULL,
  group_id    TEXT NOT NULL,
  student_id  TEXT NOT NULL,
  PRIMARY KEY (course_id, student_id)
);
CREATE INDEX idx_group_members_group ON group_members(course_id, group_id);

CREATE TABLE peer_eval_votes (
  course_id   TEXT NOT NULL,
  rater_id    TEXT NOT NULL,
  group_id    TEXT NOT NULL,
  grade       TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (course_id, rater_id, group_id)
);
CREATE INDEX idx_peer_votes_group ON peer_eval_votes(course_id, group_id);

CREATE TABLE peer_eval_config (
  course_id   TEXT PRIMARY KEY,
  open_at     TEXT,
  due_at      TEXT,
  min_votes   INTEGER NOT NULL DEFAULT 10,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
