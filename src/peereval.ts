// Peer-evaluation pure helpers: grade scale, per-group aggregation (with
// shrinkage toward the global mean), and the open/closed window state.
// No I/O, no Worker imports — fully unit-testable.

export const GRADE_POINTS: Record<string, number> = {
  "A+": 100, A: 93, "A-": 88, "B+": 84, B: 80, "B-": 76, C: 70,
};
export const GRADES: string[] = ["A+", "A", "A-", "B+", "B", "B-", "C"];
export const SHRINK_M = 5;

export function gradeToPoints(g: string): number | null {
  return Object.prototype.hasOwnProperty.call(GRADE_POINTS, g) ? GRADE_POINTS[g] : null;
}

export function isValidGrade(g: string): boolean {
  return gradeToPoints(g) !== null;
}

export interface GroupAgg {
  group_id: string;
  count: number;
  average: number;
  shrunk: number;
  distribution: Record<string, number>;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export function aggregatePeerEval(
  votes: { group_id: string; grade: string }[],
  groups: { group_id: string }[],
  m: number = SHRINK_M,
): GroupAgg[] {
  const sums = new Map<string, { sum: number; count: number; dist: Record<string, number> }>();
  let totalSum = 0;
  let totalCount = 0;
  for (const v of votes) {
    const pts = gradeToPoints(v.grade);
    if (pts === null) continue;
    let e = sums.get(v.group_id);
    if (!e) {
      e = { sum: 0, count: 0, dist: Object.fromEntries(GRADES.map((g) => [g, 0])) };
      sums.set(v.group_id, e);
    }
    e.sum += pts;
    e.count += 1;
    e.dist[v.grade] += 1;
    totalSum += pts;
    totalCount += 1;
  }
  const globalMean = totalCount > 0 ? totalSum / totalCount : 0;
  return groups.map(({ group_id }) => {
    const e = sums.get(group_id);
    const count = e?.count ?? 0;
    const avg = count > 0 ? e!.sum / count : 0;
    const shrunk = (count * avg + m * globalMean) / (count + m);
    return {
      group_id,
      count,
      average: round1(avg),
      shrunk: round1(shrunk),
      distribution: e ? e.dist : Object.fromEntries(GRADES.map((g) => [g, 0])),
    };
  });
}

export function windowState(
  cfg: { open_at: string | null; due_at: string | null },
  now: Date,
): "before" | "open" | "closed" {
  const t = now.getTime();
  // Fail safe on unparseable times: malformed due closes, malformed open stays "before".
  if (cfg.due_at !== null && Number.isNaN(Date.parse(cfg.due_at))) return "closed";
  if (cfg.open_at !== null && Number.isNaN(Date.parse(cfg.open_at))) return "before";
  if (cfg.open_at !== null && t < Date.parse(cfg.open_at)) return "before";
  if (cfg.due_at !== null && t >= Date.parse(cfg.due_at)) return "closed";
  return "open";
}
