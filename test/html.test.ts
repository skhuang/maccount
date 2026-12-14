import { describe, it, expect } from "vitest";
import {
  adminPage,
  adminHomePage,
  bindingsPage,
  courseDeadlineStatus,
  coursePrejoinPage,
  dashboardPage,
  examPage,
  studentScoreboardPage,
  orgMembersPage,
  privacyPage,
  termsPage,
} from "../src/html";
import type { BindingRow } from "../src/csv";
import type { GradeRow } from "../src/db/grades";

const course = { course_id: "ds-2026", name: "資料結構 2026" };

const rows: BindingRow[] = [
  {
    nycu_id: "0856001",
    nycu_name: "<script>x</script>",
    github_id: 42,
    github_login: "octo",
    created_at: "2026-06-16T00:00:00.000Z",
    updated_at: "2026-06-16T00:00:00.000Z",
  },
];

describe("adminPage", () => {
  it("includes the shared responsive UI foundation", () => {
    const html = adminPage("zh", course, rows);
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain("--brand:#087f5b");
    expect(html).toContain("overflow-x:auto");
  });

  it("shows the count and a course-scoped export link", () => {
    const html = adminPage("zh", course, rows);
    expect(html).toContain("(1)");
    expect(html).toContain('href="/c/ds-2026/admin/export.csv"');
    expect(html).toContain('href="/c/ds-2026/admin/github.csv"');
    expect(html).toContain("資料結構 2026");
  });

  it("groups admin tools into navigable sections with summary stats", () => {
    const html = adminPage("zh", course, rows, {
      isOwner: true,
      staff: [],
      enrolled: [{ student_id: "0856001", github_login: "octo", google_email: null }],
    });
    expect(html).toContain('class="section-nav"');
    expect(html).toContain('href="#bindings"');
    expect(html).toContain('id="enrollment"');
    expect(html).toContain('id="settings"');
    expect(html).toContain('class="stats-grid"');
  });

  it("adds searchable binding and filterable enrollment tables", () => {
    const html = adminPage("zh", course, rows, {
      isOwner: true,
      staff: [],
      enrolled: [
        { student_id: "a01", github_login: "alice", google_email: "a@example.com", line_name: "Alice LINE" },
        { student_id: "b02", github_login: null, google_email: null },
      ],
    });
    expect(html).toContain('data-table-id="course-bindings-table"');
    expect(html).toContain('data-table-id="enrollment-table"');
    expect(html).toContain('data-status="complete"');
    expect(html).toContain('data-status="missing"');
    expect(html).toContain(`<option value="missing">未完整綁定</option>`);
    expect(html).toContain("data-table-search");
    expect(html).toContain('id="course-bindings-table" class="mobile-compact"');
    expect(html).toContain('class="mobile-secondary" data-sort-column="3"');
  });

  it("provides a copy action for the prospective-student link", () => {
    const html = adminPage("en", course, [], { isOwner: true, staff: [] });
    expect(html).toContain('data-copy-path="/me/ds-2026"');
    expect(html).toContain(">Copy link</button>");
    expect(html).toContain("navigator.clipboard.writeText");
  });

  it("gives admin form controls persistent labels and marks risky replacement", () => {
    const html = adminPage("zh", course, [], { isOwner: true, staff: [] });
    expect(html).toContain(`<label>學生學號<textarea name="student_ids"`);
    expect(html).toContain(`<label>Drive 檔案或資料夾<input name="file_id"`);
    expect(html).toContain(`<label>分享權限<select name="role"`);
    expect(html).toContain(`<label>問卷標題<input name="title"`);
    expect(html).toContain('class="check-row check-row--danger"');
    expect(html).toContain('data-confirm-when="replace"');
    expect(html).toContain("未列出的學生會從本課移除");
  });

  it("renders an explicit empty state when there are no bindings", () => {
    const html = adminPage("en", course, [], { isOwner: false, staff: [] });
    expect(html).toContain('class="empty-cell">No account bindings yet.</td>');
  });

  it("shows the Google column with the bound email", () => {
    const html = adminPage("zh", course, [{ ...rows[0], google_email: "octo@gmail.com" }]);
    expect(html).toContain('<th class="mobile-secondary">Google</th>');
    expect(html).toContain("octo@gmail.com");
  });

  it("escapes HTML in user-controlled fields", () => {
    const html = adminPage("zh", course, rows);
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
  });

  it("renders a course-scoped delete form per row (owner only)", () => {
    const html = adminPage("zh", course, rows, { isOwner: true, staff: [] });
    expect(html).toContain('action="/c/ds-2026/admin/delete"');
    expect(html).toContain('name="nycu_id" value="0856001"');
  });

  it("hides delete forms for non-owner staff", () => {
    const html = adminPage("zh", course, rows, { isOwner: false, staff: [] });
    expect(html).not.toContain("/admin/delete");
  });

  it("owner sees the staff-management section (course-scoped); staff does not", () => {
    expect(adminPage("zh", course, rows, { isOwner: true, staff: [] })).toContain(
      'action="/c/ds-2026/admin/staff/add"',
    );
    expect(adminPage("zh", course, rows, { isOwner: false, staff: [] })).not.toContain("/admin/staff/");
  });

  it("renders the enrollment section (bound/unbound) and a prefilled settings form for owners", () => {
    const html = adminPage(
      "zh",
      {
        ...course,
        term: "2026",
        moodle_course_id: "12345",
        github_team_slug: "ds2026-students",
        github_repos: "ds2026",
        google_classroom_id: "CR-789",
        status: "archived",
      },
      [],
      {
        isOwner: true,
        staff: [],
        enrolled: [
          { student_id: "a01", name: "王小明", github_login: "alice" },
          { student_id: "b02", name: "李小華", github_login: null },
        ],
      },
    );
    expect(html).toContain("選課名單（2）");
    expect(html).toContain(">姓名<");
    expect(html).toContain("王小明");
    expect(html).toContain("李小華");
    expect(html).toContain("alice");
    expect(html).toContain("未綁定"); // b02 has no binding
    expect(html).toContain(`action="/c/ds-2026/admin/enroll"`);
    // settings form prefilled
    expect(html).toContain('name="moodle_course_id" value="12345"');
    expect(html).toContain('name="github_team_slug" value="ds2026-students"');
    expect(html).toContain('name="github_repos" value="ds2026"');
    expect(html).toContain('name="google_classroom_id" value="CR-789"');
    expect(html).toContain('<option value="archived" selected>');
  });

  it("enrollment roster shows Google bound/unbound per student", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      enrolled: [
        { student_id: "a01", name: "Alice", github_login: "alice", google_email: "a01@gmail.com" },
        { student_id: "b02", name: "Bob", github_login: null, google_email: null },
      ],
    });
    expect(html).toContain('<th class="mobile-secondary">Google</th>');
    expect(html).toContain("Alice");
    expect(html).toContain("a01@gmail.com"); // a01's bound Google
    expect(html).toContain("未綁定"); // b02 unbound (github + google)
  });

  it("shows the Google Forms section with attached forms, add + create forms", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      forms: [{ id: 1, title: "意見調查", url: "https://docs.google.com/forms/d/abc/viewform" }],
    });
    expect(html).toContain("Google 問卷");
    expect(html).toContain("意見調查");
    expect(html).toContain('href="https://docs.google.com/forms/d/abc/viewform"');
    expect(html).toContain('action="/c/ds-2026/admin/forms/add"');    // paste a link
    expect(html).toContain('action="/c/ds-2026/admin/forms/create"'); // create via API
  });

  it("shows suggested Google Form responder emails from Moodle and bound Google", () => {
    const html = adminPage("zh", { ...course, google_group_email: "maccount-ds-2026@example.edu" }, [], {
      isOwner: true,
      staff: [],
      enrolled: [
        { student_id: "a01", email: "alice@nycu.edu.tw", github_login: "alice", google_email: "alice@gmail.com" },
        { student_id: "b02", email: "bob@gmail.com", github_login: null, google_email: "BOB@gmail.com" },
      ],
    });
    expect(html).toContain("問卷建議允許名單（3）");
    expect(html).toContain("<code>alice@nycu.edu.tw</code>");
    expect(html).toContain("<code>alice@gmail.com</code>");
    expect(html).toContain("<code>bob@gmail.com</code>");
    expect(html).toContain("Moodle + 綁定 Google");
    expect(html).toContain("Google Forms 的發布/管理權限");
    expect(html).toContain("課程 Google Group");
    expect(html).toContain("<code>maccount-ds-2026@example.edu</code>");
    expect(html).toContain("目前建議同步 3 個填答帳號");
    expect(html).toContain('action="/c/ds-2026/admin/forms/group/sync"');
    expect(html).toContain("同步 Google Group 成員");
    expect(html).toContain("OWNER、MANAGER");
    expect(html).toContain("Google Groups 匯入名單");
    expect(html).toContain('id="forms-group-email-list" readonly');
    expect(html).toContain("alice@gmail.com\nalice@nycu.edu.tw\nbob@gmail.com");
    expect(html).toContain('data-copy-target="forms-group-email-list"');
    expect(html).toContain("複製 email 名單");
  });

  it("shows an edit link for an API-created form (has form_id)", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      forms: [{ id: 2, title: "小考", url: "https://docs.google.com/forms/d/e/F9/viewform", form_id: "F9" }],
    });
    expect(html).toContain('href="https://docs.google.com/forms/d/F9/edit"');
  });

  it("shows the Classroom invite form when a classroom id is set, else a notice", () => {
    const withId = adminPage("zh", { ...course, google_classroom_id: "CR-789" }, [], { isOwner: true, staff: [] });
    expect(withId).toContain("Google Classroom");
    expect(withId).toContain("CR-789");
    expect(withId).toContain('action="/c/ds-2026/admin/classroom/invite"');
    const noId = adminPage("zh", course, [], { isOwner: true, staff: [] });
    expect(noId).not.toContain('action="/c/ds-2026/admin/classroom/invite"');
    expect(noId).toContain("尚未設定 Google Classroom ID");
  });

  it("forms section has the pre-enroll checkbox, prospective entry link + badge", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      forms: [{ id: 1, title: "報到問卷", url: "https://forms.gle/pre", pre_enroll: 1 }],
    });
    expect(html).toContain('name="pre_enroll"');     // checkbox on the add/create forms
    expect(html).toContain("/me/ds-2026");            // prospective-student entry link
    expect(html).toContain("（尚未選課）");            // badge on the pre-enroll form
  });

  it("hides import + settings from non-owner staff", () => {
    const html = adminPage("zh", course, [], {
      isOwner: false,
      staff: [],
      enrolled: [{ student_id: "a01", github_login: "alice" }],
    });
    expect(html).toContain("選課名單（1）"); // staff can see the roster
    expect(html).not.toContain("/admin/enroll"); // but not import
    expect(html).not.toContain("課程設定"); // nor edit settings
  });

  it("escapes user data in accessible confirmation details without inline confirm JS", () => {
    const html = adminPage("zh", course, [{ ...rows[0], nycu_id: "O'Brien" }], { isOwner: true, staff: [] });
    expect(html).not.toContain("confirm(");
    expect(html).toContain('data-confirm-title="刪除帳號綁定？"');
    expect(html).toContain("將刪除 O&#39;Brien 的全域 GitHub／Google／LINE 帳號綁定");
    expect(html).toContain('class="confirm-dialog"');
    expect(html).toContain('value="O&#39;Brien"');
  });

  it("shows an org-status column on the roster when showOrgStatus is set", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      showOrgStatus: true,
      enrolled: [
        { student_id: "a01", github_login: "alice", org_status: "member" },
        { student_id: "a02", github_login: "bob", org_status: "pending" },
        { student_id: "a03", github_login: "carol", org_status: "none" },
        { student_id: "a04", github_login: null, org_status: null }, // unbound → —
      ],
    });
    expect(html).toContain(">org 狀態</th>"); // sortable column header (server-rendered <th>)
    expect(html).toContain("已加入");
    expect(html).toContain("待接受");
    expect(html).toContain("未加入");
  });

  it("omits the org-status column when showOrgStatus is not set", () => {
    const html = adminPage("zh", course, [], {
      isOwner: true,
      staff: [],
      enrolled: [{ student_id: "a01", github_login: "alice", org_status: "member" }],
    });
    expect(html).not.toContain("org 狀態");
  });
});

describe("bindingsPage source column + owner management", () => {
  const brows: BindingRow[] = [
    {
      nycu_id: "0857001", nycu_name: "外校生", github_id: null as unknown as number,
      github_login: null, google_sub: null, google_email: "ext@corp.edu",
      source: "manual", created_at: "t", updated_at: "t",
    },
  ];

  it("shows the source column with a localized label", () => {
    const html = bindingsPage("zh", brows);
    expect(html).toContain("方式"); // column header
    expect(html).toContain("手動"); // manual source label
  });

  it("shows edit + delete actions only to owners", () => {
    const owner = bindingsPage("zh", brows, [], { isOwner: true });
    expect(owner).toContain('action="/admin/bindings/delete"');
    expect(owner).toContain('action="/admin/bindings/edit"');
    expect(owner).toContain('name="google_email"');
    expect(owner).toContain('name="nycu_id" value="0857001"');
    const staff = bindingsPage("zh", brows, [], { isOwner: false });
    expect(staff).not.toContain("/admin/bindings/delete");
    expect(staff).not.toContain("/admin/bindings/edit");
  });

  it("renders the management result notice", () => {
    expect(bindingsPage("zh", brows, [], { isOwner: true, notice: "ok" })).toContain("已更新綁定。");
    expect(bindingsPage("zh", brows, [], { isOwner: true, notice: "deleted" })).toContain("已刪除綁定。");
  });

  it("surfaces the Google email in a mobile-only details cell (hidden columns reachable on phones)", () => {
    const html = bindingsPage("zh", brows);
    expect(html).toContain('<th class="mobile-only">詳細資料</th>');
    expect(html).toContain('<td class="mobile-only"><details class="mobile-row-details">');
    // the email lives in the mobile details block (the plain column is hidden ≤640px)
    const cell = html.slice(html.indexOf('<td class="mobile-only">'));
    expect(cell).toContain("ext@corp.edu");
  });
});

describe("admin list tools", () => {
  it("adds client-side search to the global bindings list", () => {
    const html = bindingsPage("en", rows);
    expect(html).toContain('data-table-id="bindings-table"');
    expect(html).toContain('<table id="bindings-table"');
    expect(html).toContain("Showing {visible} of {total}");
    expect(html).toContain('data-sort-column="0"');
    expect(html).toContain('header.setAttribute("aria-sort",ascending?"ascending":"descending")');
    expect(html).toContain("No rows match the current filters.");
  });

  it("adds membership status filters to the org list", () => {
    const html = orgMembersPage("zh", "example-org", {
      rows: [{ student_id: "a01", nycu_name: "甲", github_login: "alice", status: "pending" }],
      unbound: [],
    });
    expect(html).toContain('data-table-id="org-members-table"');
    expect(html).toContain('<option value="pending">待接受</option>');
    expect(html).toContain('data-status="pending"');
  });

  it("renders a course filter picker and marks the selected course", () => {
    const html = orgMembersPage("zh", "example-org",
      { rows: [{ student_id: "a01", nycu_name: "甲", github_login: "alice", status: "member" }], unbound: [] },
      "",
      { courses: [{ course_id: "st-2026-fall", name: "軟體測試" }, { course_id: "ds-2026", name: "資結" }], selectedCourse: "st-2026-fall" });
    expect(html).toContain('name="course"');
    expect(html).toContain("— 全部課程 —");
    expect(html).toContain('<option value="st-2026-fall" selected>軟體測試</option>');
  });

  it("suppresses the unbound section when a course filter is active", () => {
    const view = { rows: [], unbound: ["ghost"] };
    expect(orgMembersPage("zh", "example-org", view, "")).toContain("ghost"); // no filter → shown
    expect(orgMembersPage("zh", "example-org", view, "",
      { courses: [{ course_id: "c1", name: "C1" }], selectedCourse: "c1" })).not.toContain("ghost");
  });
});

describe("dashboardPage", () => {
  const grade: GradeRow = {
    course_id: "ds-2026",
    student_id: "0856001",
    problem_id: "lab01-stack",
    verdict: "AC",
    score: 100,
    max_score: 100,
    updated_at: "2026-06-24T00:00:00Z",
    repo: "octo/lab01-stack",
    assignment_id: "lab01",
    assignment_type: "lab",
    assignment_title: "Lab 1",
    points: null,
  };

  it("lists courses first and renders details only after a valid selection", () => {
    const courses = [
      { course_id: "ds-2026", name: "資料結構 2026" },
      { course_id: "algo-2026", name: "演算法 2026" },
    ];
    const names = Object.fromEntries(courses.map((course) => [course.course_id, course.name]));
    const list = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [grade], false, {}, [], names, courses);
    expect(list).toContain('class="course-picker"');
    expect(list).toContain('href="/me?course=ds-2026"');
    expect(list).toContain('href="/me?course=algo-2026"');
    expect(list).not.toContain('class="course-summary');
    expect(list).not.toContain('data-label="題目"');

    const detail = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [grade], false, {}, [], names, courses, {}, {}, {}, "ds-2026");
    expect(detail).toContain('class="course-detail"');
    expect(detail).toContain("返回課程清單");
    expect(detail).toContain('data-label="題目"');
    expect(detail).not.toContain('href="/me?course=algo-2026"');

    const invalid = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [grade], false, {}, [], names, courses, {}, {}, {}, "not-mine");
    expect(invalid).toContain('class="course-picker"');
    expect(invalid).not.toContain('class="course-detail"');
  });

  it("renders account status cards, course cards, and accessible verdict badges", () => {
    const html = dashboardPage(
      "zh",
      { id: "0856001", name: "學生" },
      { ...rows[0], google_email: "octo@gmail.com" },
      [grade],
      false,
      {},
      [],
      { "ds-2026": "資料結構 2026" },
      [{ course_id: "ds-2026", name: "資料結構 2026" }],
      {}, {}, {}, "ds-2026",
    );
    expect(html).toContain('class="account-grid account-grid--complete"');
    expect(html).toContain('class="course-card"');
    expect(html).toContain('class="mobile-card-table"');
    expect(html).toContain('data-label="題目"');
    expect(html).toContain('class="badge badge--success">AC</span>');
    expect(html).toContain("octo@gmail.com");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });

  it("summarizes graded work, accepted results, score, and latest update", () => {
    const html = dashboardPage(
      "zh", { id: "0856001", name: "學生" }, null,
      [
        grade,
        { ...grade, problem_id: "lab02", verdict: "WA", score: 30, max_score: 50, updated_at: "2026-06-24T02:00:00Z" },
        { ...grade, problem_id: "lab03", verdict: null, score: null, max_score: 50, updated_at: "2026-06-24T01:00:00Z" },
      ],
      false, {}, [], {}, [], {}, {}, {}, "ds-2026",
    );
    expect(html).toContain('class="stats-grid course-summary"');
    expect(html).toContain('<span class="stat__value">2 / 3</span>');
    expect(html).toContain('<span class="stat__value">1</span><span class="stat__label">已通過');
    expect(html).toContain('<span class="stat__value">130 / 150</span>');
    expect(html).toContain('aria-label="總分 130 / 150"');
    expect(html).toContain("2026/06/24 10:00");
  });

  it("renders the peer-eval entry with a state badge and due time", () => {
    const base = (pe: Record<string, { state: "before" | "open" | "closed"; due: string | null }>) =>
      dashboardPage(
        "zh", { id: "0856001", name: "學生" }, null, [grade], false, {}, [],
        { "ds-2026": "資料結構 2026" }, [{ course_id: "ds-2026", name: "資料結構 2026" }],
        {}, {}, {}, "ds-2026", {}, pe,
      );
    const open = base({ "ds-2026": { state: "open", due: "2026-12-29T23:59:00+08:00" } });
    expect(open).toContain('href="/me/peereval/ds-2026"');
    expect(open).toContain("同儕互評");
    expect(open).toContain('class="badge badge--success">開放中');
    expect(open).toContain("2026/12/29");
    expect(base({ "ds-2026": { state: "before", due: null } })).toContain('class="badge badge--neutral">即將開放');
    expect(base({ "ds-2026": { state: "closed", due: null } })).toContain('class="badge badge--warning">已截止');
    expect(base({}).includes('href="/me/peereval/ds-2026"')).toBe(false);
  });

  it("keeps unknown verdict text escaped and uses a warning badge", () => {
    const html = dashboardPage(
      "en", { id: "0856001", name: "Student" }, null,
      [{ ...grade, verdict: "<pending>" }], false, {}, [], {}, [], {}, {}, {}, "ds-2026",
    );
    expect(html).toContain('class="badge badge--warning">&lt;pending&gt;</span>');
    expect(html).not.toContain("<pending>");
  });

  it("shows the CS account bind link when unbound, and the escaped account when bound", () => {
    const unbound = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [], false, {});
    expect(unbound).toContain('href="/auth/cs/start"');
    expect(unbound).toContain("綁定 CS 帳號 →");

    const bound = dashboardPage(
      "zh", { id: "0856001", name: "學生" },
      { ...rows[0], cs_account: "<script>cs</script>" },
      [], false, {},
    );
    expect(bound).toContain('href="/auth/cs/start"');
    expect(bound).toContain("&lt;script&gt;cs&lt;/script&gt;");
    expect(bound).not.toContain("<script>cs</script>");
  });

  it("shows a CS-bound success flash and a friendly id-mismatch error", () => {
    const ok = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [], false, { csbound: true });
    expect(ok).toContain("CS 帳號綁定成功");

    const err = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [], false, { error: "cs_id_mismatch" });
    expect(err).toContain("CS 學號與目前帳號不符");
    expect(err).not.toContain("cs_id_mismatch");
  });

  it("shows the generic error flash (with raw code) for cs_already_bound, mirroring line_already_bound", () => {
    const err = dashboardPage("zh", { id: "0856001", name: "學生" }, null, [], false, { error: "cs_already_bound" });
    expect(err).toContain("操作未完成：cs_already_bound");
  });
});

describe("courseDeadlineStatus", () => {
  const now = Date.parse("2026-09-01T00:00:00Z");

  it("prioritizes the nearest upcoming deadline and counts additional work", () => {
    expect(courseDeadlineStatus("zh", ["2026-09-03T00:00:00Z", "2026-09-01T12:00:00Z"], now)).toEqual({
      dueAt: "2026-09-01T12:00:00Z", tone: "danger", label: "即將截止", additional: 1,
    });
  });

  it("falls back to the most recently ended deadline", () => {
    expect(courseDeadlineStatus("en", ["2026-08-01T00:00:00Z", "2026-08-31T00:00:00Z"], now)).toEqual({
      dueAt: "2026-08-31T00:00:00Z", tone: "neutral", label: "Ended", additional: 0,
    });
  });

  it("ignores invalid dates", () => {
    expect(courseDeadlineStatus("zh", ["invalid"], now)).toBeNull();
  });
});

describe("coursePrejoinPage", () => {
  it("shows binding actions + the pre-enroll forms", () => {
    const html = coursePrejoinPage(
      "zh", "ds-2026", "資料結構 2026", { id: "S1", name: "生" }, null,
      [{ title: "報到問卷", url: "https://forms.gle/pre" }], {},
    );
    expect(html).toContain("資料結構 2026");
    expect(html).toContain("報到問卷");
    expect(html).toContain('href="https://forms.gle/pre"');
    expect(html).toContain("/auth/github/start");
    expect(html).toContain("/auth/google/start");
    expect(html).toContain("尚未綁定"); // not-bound state for both
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });
});

describe("privacyPage", () => {
  it("renders a public privacy policy suitable for OAuth configuration", () => {
    const html = privacyPage("zh");
    expect(html).toContain("maccount 隱私權政策");
    expect(html).toContain("Google OAuth 權限");
    expect(html).toContain("Directory group member");
    expect(html).toContain("保存與刪除");
    expect(html).toContain('href="/privacy?lang=en"');
  });

  it("renders the English policy", () => {
    const html = privacyPage("en");
    expect(html).toContain("maccount Privacy Policy");
    expect(html).toContain("Google OAuth permissions");
    expect(html).toContain("Retention and deletion");
  });
});

describe("termsPage", () => {
  it("renders a public terms page suitable for OAuth configuration", () => {
    const html = termsPage("zh");
    expect(html).toContain("maccount 服務條款");
    expect(html).toContain("服務用途");
    expect(html).toContain("可接受使用");
    expect(html).toContain("第三方服務");
    expect(html).toContain('href="/terms?lang=en"');
    expect(html).toContain('href="/privacy"');
  });

  it("renders the English terms", () => {
    const html = termsPage("en");
    expect(html).toContain("maccount Terms of Service");
    expect(html).toContain("Acceptable use");
    expect(html).toContain("Third-party services");
  });
});

describe("help hints", () => {
  it("renders accessible help buttons with localized text", () => {
    const html = adminPage("zh", course, rows, { isOwner: true, staff: [] });
    expect(html).toContain('class="help-hint" data-help-hint');
    expect(html).toContain('aria-label="說明：綁定名單是學生全域帳號對應');
    expect(html).toContain('data-help-toggle');
    expect(html).toContain('data-help-panel');
  });
});

describe("adminHomePage (course picker)", () => {
  const courses = [
    { course_id: "ds-2026", name: "資料結構 2026", term: "2026", status: "active" },
    { course_id: "swtest-2027", name: "軟體測試 2027", term: "2027", status: "archived" },
  ];

  it("lists each course linking to its course-scoped admin", () => {
    const html = adminHomePage("zh", courses, { isOwner: true });
    expect(html).toContain('href="/c/ds-2026/admin"');
    expect(html).toContain('href="/c/swtest-2027/admin"');
    expect(html).toContain("資料結構 2026");
    expect(html).toContain('class="course-grid"');
    expect(html).toContain("進行中");
    expect(html).toContain("已封存");
    expect(html).toContain('class="course-admin-card course-admin-card--archived"');
    expect(html).toContain("共 2 門課程");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });

  it("shows the create-course form to owners only", () => {
    const html = adminHomePage("zh", courses, { isOwner: true });
    expect(html).toContain('action="/admin/courses"');
    expect(html).toContain('href="/admin/github.csv"');
    expect(html).toContain('class="admin-disclosure"');
    expect(html).toContain("新增或更新課程");
    expect(html).toContain(`<label>課程名稱（如 資料結構 2026）<input name="name"`);
    const staffHtml = adminHomePage("zh", courses, { isOwner: false });
    expect(staffHtml).not.toContain('action="/admin/courses"');
    expect(staffHtml).not.toContain('href="/admin/github.csv"');
  });

  it("escapes course names", () => {
    const html = adminHomePage("zh", [{ course_id: "x", name: "<b>x</b>", term: null, status: "active" }], {
      isOwner: false,
    });
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("shows the manual-binding form to owners only", () => {
    const owner = adminHomePage("zh", courses, { isOwner: true });
    expect(owner).toContain('action="/admin/manual-bind"');
    expect(owner).toContain('name="student_id"');
    expect(owner).toContain('name="google_email"');
    expect(owner).toContain("手動綁定學生（無 NYCU／無 Moodle）");
    const staff = adminHomePage("zh", courses, { isOwner: false });
    expect(staff).not.toContain('action="/admin/manual-bind"');
  });

  it("renders the manual-binding result notice OUTSIDE the collapsed form disclosure", () => {
    const okHtml = adminHomePage("zh", courses, { isOwner: true, manual: "ok" });
    expect(okHtml).toContain("已建立手動綁定。");
    // the success notice must appear before the manual-bind <details> so it's
    // visible without expanding the disclosure (the bug we're fixing)
    expect(okHtml.indexOf("已建立手動綁定。")).toBeLessThan(okHtml.indexOf("手動綁定學生（無 NYCU"));
    // and the disclosure auto-opens after an action so the form context shows
    expect(okHtml).toContain('<details class="admin-disclosure" open>');
    expect(
      adminHomePage("zh", courses, { isOwner: true, manual: "err", manualReason: "email_taken" }),
    ).toContain("這個 Google email 已綁定其他學號。");
  });
});

// ── exam window (考試期間) on the student exam page + its scoreboard ──────────
// The window is a dsjudge snapshot on assignment_visibility; both student pages
// render it so a student always sees when the exam opens and closes.
describe("exam window banner", () => {
  const gradeRow = (over: Partial<GradeRow> = {}): GradeRow => ({
    course_id: "ds-2026",
    student_id: "314561004",
    problem_id: "trie-prefix",
    verdict: "AC",
    score: 20,
    max_score: 20,
    updated_at: "2026-07-29T14:00:00.000Z",
    repo: "nycu/ds2026-lab9-trie-prefix-octo",
    assignment_id: "ds2026-lab9",
    assignment_type: "exam",
    assignment_title: "Lab9",
    points: 20,
    ...over,
  });
  const WINDOW = { open_at: "2026-07-29T13:40:00+08:00", due_at: "2026-07-29T16:30:00+08:00" };
  const board = {
    problems: [{ problem_id: "trie-prefix", max_score: 20 }],
    max_total: 20,
    rows: [{ rank: 1, student: "***561004", you: true, total: 20, cells: { "trie-prefix": 20 } }],
  };

  it("exam page shows both bounds in Asia/Taipei", () => {
    const html = examPage("zh", "ds2026-lab9", [gradeRow()], false, WINDOW);
    expect(html).toContain("考試期間");
    expect(html).toContain("2026/07/29 13:40");
    expect(html).toContain("2026/07/29 16:30");
  });

  it("scoreboard shows the same window", () => {
    const html = studentScoreboardPage("zh", "ds2026-lab9", "Lab9", board, WINDOW);
    expect(html).toContain("考試期間");
    expect(html).toContain("2026/07/29 16:30");
  });

  it("marks an exam whose deadline has passed as ended", () => {
    const html = examPage("zh", "ds2026-lab9", [gradeRow()], false, WINDOW);
    expect(html).toContain("已結束");           // now is well past 2026-07-29
  });

  it("a half-set window renders the unset bound as 未設定, not a bogus date", () => {
    const html = examPage("zh", "ds2026-lab9", [gradeRow()], false,
      { open_at: null, due_at: "2026-07-29T16:30:00+08:00" });
    expect(html).toContain("未設定");
    expect(html).toContain("2026/07/29 16:30");
  });

  it("no window pushed (or a lab) → no banner at all", () => {
    expect(examPage("zh", "ds2026-lab9", [gradeRow()], false, null)).not.toContain("考試期間");
    expect(examPage("zh", "ds2026-lab9", [gradeRow()], false,
      { open_at: null, due_at: null })).not.toContain("考試期間");
    expect(studentScoreboardPage("zh", "ds2026-lab9", "Lab9", board)).not.toContain("考試期間");
  });

  it("English page uses the English labels", () => {
    const html = examPage("en", "ds2026-lab9", [gradeRow()], false, WINDOW);
    expect(html).toContain("Exam window");
    expect(html).toContain("Opens");
  });

  it("shows problem_title, then assignment_title, then the id (3-level fallback)", () => {
    // The problem cell is `<td data-label=…>VALUE</td>`; assert on that cell so the
    // repo URL (which also contains the slug) doesn't confuse the check.
    const withTitle = examPage("zh", "ds2026-lab9", [gradeRow({ problem_title: "字首樹前綴查詢" })], false, null);
    expect(withTitle).toContain(">字首樹前綴查詢</td>");
    // assignment_title fallback when the problem has no title of its own
    const asgTitle = examPage("zh", "ds2026-lab9", [gradeRow({ problem_title: null, assignment_title: "Lab9 前綴樹" })], false, null);
    expect(asgTitle).toContain(">Lab9 前綴樹</td>");
    // id only when neither title is set
    const idOnly = examPage("zh", "ds2026-lab9", [gradeRow({ problem_title: null, assignment_title: null })], false, null);
    expect(idOnly).toContain(">trie-prefix</td>");
  });
});

// The dashboard's exam LIST carries each exam's deadline, so a student sees it
// without opening the exam (the list is the page they actually land on).
describe("dashboard exam list window", () => {
  const examGrade: GradeRow = {
    course_id: "ds-2026",
    student_id: "0856001",
    problem_id: "trie-prefix",
    verdict: "AC",
    score: 20,
    max_score: 20,
    updated_at: "2026-07-29T14:00:00Z",
    repo: "nycu/ds2026-lab9-trie-prefix-octo",
    assignment_id: "ds2026-lab9",
    assignment_type: "exam",
    assignment_title: "Lab9",
    points: 20,
  };
  const dash = (examWindows = {}, grades: GradeRow[] = [examGrade]) =>
    dashboardPage("zh", { id: "0856001", name: "學生" }, null, grades, false, {}, [],
      { "ds-2026": "資料結構 2026" }, [{ course_id: "ds-2026", name: "資料結構 2026" }],
      {}, {}, examWindows, "ds-2026");

  it("shows the deadline next to the exam link", () => {
    const html = dash({ "ds-2026/ds2026-lab9": { open_at: "2026-07-29T13:40:00+08:00", due_at: "2026-07-29T16:30:00+08:00" } });
    expect(html).toContain('href="/me/exam/ds2026-lab9"');
    expect(html).toContain("截止 2026/07/29 16:30");
    expect(html).toContain("已結束");          // now is well past that date
  });

  it("falls back to the open time when only a start bound is set", () => {
    const html = dash({ "ds-2026/ds2026-lab9": { open_at: "2026-07-29T13:40:00+08:00", due_at: null } });
    expect(html).toContain("開始 2026/07/29 13:40");
    expect(html).not.toContain("截止");
  });

  it("no window pushed → the list renders exactly as before", () => {
    const html = dash();
    expect(html).toContain('href="/me/exam/ds2026-lab9"');
    expect(html).not.toContain("截止");
    expect(html).not.toContain("開始");
  });

  it("keys the window per course, so two offerings don't share a time", () => {
    const html = dash(
      { "ds-2027/ds2026-lab9": { open_at: null, due_at: "2027-07-29T16:30:00+08:00" } },
    );
    expect(html).not.toContain("2027/07/29");  // the ds-2026 row must not pick it up
  });
});
