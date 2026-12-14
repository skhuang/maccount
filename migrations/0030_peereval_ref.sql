-- Optional per-course reference link (e.g. a Google Drive folder of all student
-- reports) shown above the student peer-evaluation form. Managed by course staff
-- in the peer-eval admin page; NULL = no link rendered.
ALTER TABLE peer_eval_config ADD COLUMN ref_url TEXT;
