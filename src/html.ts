import type { BindingRow } from "./csv";
import type { GradeRow } from "./db/grades";
import type { Scoreboard } from "./scoreboard";
import type { ProvisionRequest } from "./db/provision";
import type { ProjectGroup, PeerEvalConfig } from "./db/peereval";
import { GRADES, GRADE_POINTS, type GroupAgg } from "./peereval";
import { T, langToggle, type Lang, type Strings } from "./i18n";
import { accountStatusCard, confirmAttrs, fmtTime, h, helpHint, repoHref, verdictBadge } from "./ui/components";
import { documentStart } from "./ui/layout";
import { sortableTh, tableTools, uiEnhancements } from "./ui/tables";

export { fmtTime } from "./ui/components";

// Shared, dependency-free UI foundation for every Worker-rendered page. Keep
// this inline so authenticated pages do not depend on a separate static host.
export const UI_CSS = `
:root{color-scheme:light;--bg:#f4f7f6;--surface:#fff;--surface-soft:#f8faf9;--text:#17211d;--muted:#5f6f67;--line:#dbe4df;--brand:#087f5b;--brand-hover:#066b4c;--danger:#c92a2a;--danger-soft:#fff0f0;--success-soft:#eaf8f1;--warning-soft:#fff8db;--radius:12px;--shadow:0 12px 32px rgba(20,45,34,.08);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}
html{min-height:100%;background:var(--bg)}
body{max-width:780px!important;margin:2rem auto!important;padding:clamp(1.25rem,3vw,2.5rem)!important;background:var(--surface);color:var(--text);line-height:1.65!important;border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow)}
body:has(table){max-width:1040px!important}
h1,h2,h3{line-height:1.25;letter-spacing:-.02em;color:var(--text)}
h1{font-size:clamp(1.75rem,4vw,2.3rem);margin:.4rem 0 1.4rem}
h2{font-size:1.25rem;margin:2.25rem 0 .75rem;padding-top:1.25rem;border-top:1px solid var(--line)}
h3{font-size:1.05rem}
p{margin:.75rem 0}
a{color:var(--brand);text-underline-offset:3px;text-decoration-thickness:1px}
a:hover{color:var(--brand-hover)}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid rgba(8,127,91,.28);outline-offset:2px}
ul{padding-left:1.35rem}li+li{margin-top:.35rem}
form{max-width:560px}
label{display:block;color:var(--text);font-weight:600}
label input:not([type=checkbox]),label select{display:block;width:100%;margin-top:.35rem}
.form-stack{display:grid!important;gap:1rem!important}.field-hint{display:block;margin-top:.3rem;color:var(--muted);font-size:.82rem;font-weight:400}.check-row{display:flex;align-items:flex-start;gap:.55rem;padding:.55rem .65rem;border-radius:8px;background:var(--surface-soft);font-weight:500}.check-row input{flex:0 0 auto;margin-top:.3rem}.check-row--danger{border:1px solid #efc3c3;background:var(--danger-soft);color:#8f1f1f}
input:not([type=checkbox]):not([type=hidden]),select,textarea{width:100%;min-height:44px;padding:.65rem .75rem;border:1px solid #b9c7c0;border-radius:8px;background:#fff;color:var(--text);font:inherit}
textarea{min-height:7rem;resize:vertical}
input::placeholder,textarea::placeholder{color:#73827a}
button,.button{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:.58rem 1rem;border:1px solid transparent;border-radius:8px;background:var(--brand);color:#fff;font-family:inherit;font-size:.95rem;font-weight:600;line-height:1.2;cursor:pointer;text-decoration:none;transition:background .15s ease,transform .15s ease}
button:hover,.button:hover{background:var(--brand-hover);color:#fff}
button:active,.button:active{transform:translateY(1px)}
form[action$="/delete"] button,form[action$="/remove"] button{border-color:#f1b6b6;background:#fff;color:var(--danger)}
form[action$="/delete"] button:hover,form[action$="/remove"] button:hover{background:var(--danger-soft)}
table{display:block;width:100%;overflow-x:auto;border:0!important;border-collapse:collapse;white-space:nowrap;-webkit-overflow-scrolling:touch}
thead{background:var(--surface-soft)}
th,td{padding:.7rem .8rem!important;border:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:.86rem;color:#405047}
tbody tr:nth-child(even){background:#fbfcfb}
tbody tr:hover{background:#f2f8f5}
td form{margin:0}
details{margin:.8rem 0;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft)}
summary{padding:.75rem 1rem;cursor:pointer;font-weight:650}
details table{margin:0;border-radius:0}
code{padding:.12rem .35rem;border-radius:5px;background:#eef2f0;font-size:.9em}
body>p[style*="background"]{padding:.75rem 1rem!important;border:1px solid var(--line);border-radius:9px!important}
body>p[style*="#d4edda"]{background:var(--success-soft)!important;border-color:#b8e4ce}
body>p[style*="#f8d7da"],body>p[style*="#fee"]{background:var(--danger-soft)!important;border-color:#f1b6b6}
body>p[style*="#fff3cd"]{background:var(--warning-soft)!important;border-color:#eedc93}
.topbar{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1.5rem;color:var(--muted);font-size:.9rem}.topbar p{margin:0!important}.topbar__actions{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
.identity{margin-bottom:1.25rem}.identity h1{margin-bottom:.25rem}.identity__meta{margin:0;color:var(--muted)}
.account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin:1.25rem 0 1.5rem}.account-grid--complete{gap:.65rem}.account-grid--complete .status-card{padding:.75rem .85rem}.account-grid--complete .status-card__value{min-height:0;margin:.2rem 0;font-size:.9rem}.account-grid--complete .status-card__action{margin:0;text-align:right;font-size:.8rem}.status-card{padding:1rem;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface-soft)}.status-card__head{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin-bottom:.55rem}.status-card__title{font-weight:700}.status-card__value{min-height:1.65rem;margin:0 0 .75rem;overflow-wrap:anywhere}.status-card__action{margin:0;font-size:.9rem}
.badge{display:inline-flex;align-items:center;gap:.35rem;padding:.18rem .5rem;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--muted);font-size:.78rem;font-weight:700;line-height:1.3;white-space:nowrap}.badge::before{content:"";width:.45rem;height:.45rem;border-radius:50%;background:currentColor}.badge--success{border-color:#a8dac1;background:var(--success-soft);color:#08734f}.badge--warning{border-color:#ead483;background:var(--warning-soft);color:#8a6500}.badge--danger{border-color:#efb4b4;background:var(--danger-soft);color:var(--danger)}.badge--neutral{color:#647269}
.with-help{display:inline-flex;align-items:center;gap:.4rem;flex-wrap:wrap}.help-hint{position:relative;display:inline-flex;align-items:center;margin-left:.35rem;vertical-align:middle}.help-hint__button{width:1.35rem;min-width:1.35rem;height:1.35rem;min-height:1.35rem;padding:0;border:1px solid #aac0b6;border-radius:999px;background:#fff;color:var(--brand);font-size:.82rem;font-weight:800;line-height:1}.help-hint__button:hover{background:var(--surface-soft);color:var(--brand-hover)}.help-hint__button[aria-expanded=true]{border-color:var(--brand);background:var(--brand);color:#fff}.help-hint__panel{position:absolute;right:0;top:calc(100% + .45rem);z-index:6;width:min(18rem,80vw);padding:.65rem .75rem;border:1px solid var(--line);border-radius:10px;background:#17211d;color:#fff;box-shadow:0 12px 32px rgba(20,45,34,.18);font-size:.85rem;font-weight:500;line-height:1.5;letter-spacing:0;white-space:normal}.help-hint__panel::before{content:"";position:absolute;top:-.4rem;right:.45rem;border:.4rem solid transparent;border-top:0;border-bottom-color:#17211d}
.alert{padding:.8rem 1rem;border:1px solid var(--line);border-radius:9px}.alert--success{border-color:#b8e4ce;background:var(--success-soft)}.alert--warning{border-color:#eedc93;background:var(--warning-soft)}.alert--danger{border-color:#f1b6b6;background:var(--danger-soft)}
.confirm-dialog{width:min(32rem,calc(100% - 2rem));padding:0;border:1px solid var(--line);border-radius:14px;background:#fff;color:var(--text);box-shadow:0 24px 70px rgba(20,45,34,.24)}.confirm-dialog::backdrop{background:rgba(14,25,20,.56)}.confirm-dialog__body{padding:1.35rem}.confirm-dialog h2{margin:0 0 .65rem;padding:0;border:0}.confirm-dialog p{margin:.5rem 0 1.25rem;color:var(--muted)}.confirm-dialog__actions{display:flex;justify-content:flex-end;gap:.65rem}.button--danger{background:var(--danger)}.button--danger:hover{background:#a61e1e}
.course-list{display:grid;gap:1rem}.course-card{padding:1.1rem;border:1px solid var(--line);border-radius:var(--radius);background:#fff}.course-card__head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:.85rem}.course-card__head h3{margin:0}.course-card__head-status{display:grid;justify-items:end;gap:.35rem}.course-card__meta{margin:.2rem 0 0;color:var(--muted);font-size:.84rem}.course-card__section{margin-top:1rem;padding-top:.85rem;border-top:1px solid var(--line)}.course-card__section-title{margin:0 0 .45rem;font-size:.92rem;font-weight:750}.course-card>p:last-child{margin-bottom:0}.course-card table{margin-top:.45rem}
.course-picker{display:grid;gap:.75rem;margin:1rem 0}.course-picker__item{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem;border:1px solid var(--line);border-radius:var(--radius);background:#fff;color:var(--text);text-decoration:none}.course-picker__item:hover{border-color:#9db2a7;background:var(--surface-soft);color:var(--text)}.course-picker__name{font-weight:750}.course-picker__meta{display:flex;align-items:center;justify-content:flex-end;gap:.45rem;flex-wrap:wrap}.course-detail-back{margin:.25rem 0 1rem}.course-detail>.course-card{border-color:#b9d7ca;box-shadow:0 8px 24px rgba(20,45,34,.06)}
.section-nav{position:sticky;top:0;z-index:2;display:flex;gap:.5rem;margin:0 -1rem 1.25rem;padding:.7rem 1rem;overflow-x:auto;border-block:1px solid var(--line);background:rgba(255,255,255,.96);box-shadow:0 5px 16px rgba(20,45,34,.05);white-space:nowrap}.section-nav a{padding:.3rem .55rem;border-radius:6px;text-decoration:none;font-size:.88rem;font-weight:650}.section-nav a:hover{background:var(--surface-soft)}
.stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem;margin:1rem 0 1.5rem}.stat{padding:.85rem;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft)}.stat__value{display:block;font-size:1.45rem;font-weight:750;line-height:1.2}.stat__label{display:block;margin-top:.25rem;color:var(--muted);font-size:.82rem}
.course-summary{margin:.25rem 0 1rem}.course-summary .stat{padding:.7rem}.course-summary .stat__value{font-size:1.1rem}.course-summary progress{display:block;width:100%;height:.45rem;margin-top:.45rem;accent-color:var(--brand)}
.admin-sections{display:grid;gap:1rem}.admin-section{scroll-margin-top:5rem;padding:1.2rem;border:1px solid var(--line);border-radius:var(--radius);background:#fff}.admin-section>h2:first-child{margin:0 0 .75rem;padding:0;border:0}.admin-section+.admin-section{margin-top:0}.admin-section form:last-child{margin-bottom:0}
.admin-group{display:grid;gap:1rem}.admin-group__title{margin:1.25rem 0 0;padding:0;border:0;color:var(--muted);font-size:.88rem;letter-spacing:.06em;text-transform:uppercase}.admin-group-disclosure{margin:0;border:1px solid var(--line);background:#fff}.admin-group-disclosure>summary{padding:1rem 1.2rem}.admin-group-disclosure__body{display:grid;gap:1rem;padding:0 1rem 1rem}.admin-group-disclosure .admin-section{background:var(--surface-soft)}.export-menu{display:inline-block;margin:.25rem .5rem .75rem 0;background:#fff}.export-menu>summary{padding:.45rem .7rem;color:var(--brand);font-size:.9rem}.export-menu__links{display:grid;gap:.45rem;padding:0 .8rem .8rem}
.lang-toggle{display:inline-flex;align-items:center;gap:.5rem;color:var(--muted);font-size:.9rem}.lang-toggle [aria-current="true"]{padding:.2rem .45rem;border-radius:6px;background:var(--surface-soft);color:var(--text);font-weight:700}.empty-state{margin:.8rem 0;padding:1rem;border:1px dashed #b9c7c0;border-radius:10px;background:var(--surface-soft);color:var(--muted);text-align:center;list-style:none}.empty-cell{padding:1.4rem!important;color:var(--muted);text-align:center}.inline-actions{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}.text-danger{color:var(--danger)}.muted{color:var(--muted)}.text-small{font-size:.9em}.mobile-only{display:none}
.table-tools{display:grid;grid-template-columns:minmax(220px,1fr) minmax(160px,auto) auto;align-items:end;gap:.75rem;margin:.85rem 0}.table-tools label{font-size:.82rem}.table-tools input,.table-tools select{margin-top:.25rem}.table-count{align-self:center;margin:1.35rem 0 0;color:var(--muted);font-size:.85rem;white-space:nowrap}.copy-field{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin:.75rem 0}.button--secondary{min-height:34px;padding:.4rem .7rem;border-color:var(--line);background:#fff;color:var(--brand);font-size:.85rem}.button--secondary:hover{border-color:#9db2a7;background:var(--surface-soft);color:var(--brand-hover)}tr[hidden]{display:none}
.sort-button{display:flex;width:100%;min-height:0;padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit;text-align:left}.sort-button:hover{background:transparent;color:var(--brand)}.sort-icon{margin-left:.4rem;color:var(--muted)}.course-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin:1rem 0}.course-admin-card{display:flex;min-height:150px;flex-direction:column;padding:1.1rem;border:1px solid var(--line);border-radius:var(--radius);background:#fff}.course-admin-card--archived{background:var(--surface-soft)}.course-admin-card__head{display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem}.course-admin-card h2{margin:0;padding:0;border:0;font-size:1.1rem}.course-admin-card__meta{margin:.45rem 0 1rem;color:var(--muted);font-size:.88rem}.course-admin-card__action{margin:auto 0 0}.admin-disclosure{margin:1.5rem 0;background:#fff}.admin-disclosure>summary{font-size:1.05rem}.admin-disclosure__body{padding:0 1rem 1rem}.email-list{display:grid;gap:.45rem;margin:.8rem 0;padding:0;list-style:none}.email-list li{display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.5rem .65rem;border:1px solid var(--line);border-radius:8px;background:#fff}.email-list code{overflow-wrap:anywhere}.copy-list{display:grid;gap:.6rem;margin:1rem 0}.copy-list textarea{min-height:9rem;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88rem;line-height:1.45;white-space:pre}.utility-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}.utility-card{padding:1rem;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft)}.utility-card p{margin:.35rem 0 0;color:var(--muted);font-size:.86rem}
@media(max-width:760px){.stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){html{background:var(--surface)}body{width:100%;margin:0!important;padding:1.15rem!important;border:0;border-radius:0;box-shadow:none}h1{margin-top:.75rem}h2{margin-top:1.75rem}th,td{padding:.6rem!important}button{width:100%}.help-hint__button{width:1.45rem;min-width:1.45rem}.help-hint__panel{right:auto;left:50%;transform:translateX(-50%);width:min(18rem,calc(100vw - 2rem))}.help-hint__panel::before{right:auto;left:50%;transform:translateX(-50%)}td button,li button,.button--secondary,.sort-button{width:auto}form[style*="display:inline"]{display:inline!important}.topbar{align-items:flex-start}.topbar__actions{justify-content:flex-end}.account-grid{grid-template-columns:1fr}.section-nav{margin-inline:-1.15rem;padding-inline:1.15rem}.admin-section{padding:1rem}.course-card{padding:1rem}.table-tools{grid-template-columns:1fr}.table-count{margin:0}.copy-field{align-items:stretch}.copy-field code{flex:1;overflow-wrap:anywhere}.course-grid,.utility-grid{grid-template-columns:1fr}.mobile-compact{display:table;table-layout:auto;overflow:visible;white-space:normal}.mobile-compact th,.mobile-compact td{overflow-wrap:anywhere}.mobile-compact .mobile-secondary,.mobile-compact th:nth-child(5){display:none}.mobile-compact .mobile-only{display:table-cell}.mobile-row-details{margin:0;border:0;background:transparent}.mobile-row-details summary{padding:.25rem 0;color:var(--brand);font-size:.85rem}.mobile-row-details dl{display:grid;grid-template-columns:auto 1fr;gap:.25rem .65rem;margin:.4rem 0 0}.mobile-row-details dt{color:var(--muted);font-size:.8rem;font-weight:700}.mobile-row-details dd{margin:0;overflow-wrap:anywhere}.course-card__head{gap:.5rem}.course-card__head-status{min-width:max-content}.mobile-card-table{overflow:visible;white-space:normal}.mobile-card-table thead{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}.mobile-card-table tbody,.mobile-card-table tr,.mobile-card-table td{display:block;width:100%}.mobile-card-table tr{margin-bottom:.75rem;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#fff}.mobile-card-table td{display:grid;grid-template-columns:minmax(6.5rem,40%) minmax(0,1fr);gap:.75rem;border:0;border-bottom:1px solid var(--line);white-space:normal;overflow-wrap:anywhere}.mobile-card-table td:last-child{border-bottom:0}.mobile-card-table td::before{content:attr(data-label);color:var(--muted);font-size:.82rem;font-weight:700}.mobile-card-table tbody tr:nth-child(even),.mobile-card-table tbody tr:hover{background:#fff}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;

function legalFooter(t: (typeof T)[Lang]): string {
  return `<footer class="muted text-small" style="margin-top:2rem;padding-top:1rem;border-top:1px solid var(--line)"><a href="/privacy">${t.privacy_link}</a><span aria-hidden="true"> · </span><a href="/terms">${t.terms_link}</a></footer>`;
}

function listItems(items: string[]): string {
  return items.map((item) => `<li>${h(item)}</li>`).join("\n");
}

export function privacyPage(lang: Lang): string {
  const t = T[lang];
  return `${documentStart(lang, t.privacy_title, UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<header class="topbar"><div>${langToggle("/privacy", lang)}</div><div class="topbar__actions"><a href="/me">${t.acct_heading}</a></div></header>
<h1>${t.privacy_title}</h1>
<p class="identity__meta">${t.privacy_updated}</p>
<p>${t.privacy_intro}</p>
<h2>${t.privacy_collect_heading}</h2>
<ul>${listItems(t.privacy_collect_items)}</ul>
<h2>${t.privacy_use_heading}</h2>
<ul>${listItems(t.privacy_use_items)}</ul>
<h2>${t.privacy_oauth_heading}</h2>
<ul>${listItems(t.privacy_oauth_items)}</ul>
<h2>${t.privacy_share_heading}</h2>
<ul>${listItems(t.privacy_share_items)}</ul>
<h2>${t.privacy_retention_heading}</h2>
<ul>${listItems(t.privacy_retention_items)}</ul>
<h2>${t.privacy_contact_heading}</h2>
<p>${t.privacy_contact}</p>
${legalFooter(t)}
</body></html>`;
}

export function termsPage(lang: Lang): string {
  const t = T[lang];
  return `${documentStart(lang, t.terms_title, UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<header class="topbar"><div>${langToggle("/terms", lang)}</div><div class="topbar__actions"><a href="/me">${t.acct_heading}</a></div></header>
<h1>${t.terms_title}</h1>
<p class="identity__meta">${t.terms_updated}</p>
<p>${t.terms_intro}</p>
<h2>${t.terms_use_heading}</h2>
<ul>${listItems(t.terms_use_items)}</ul>
<h2>${t.terms_account_heading}</h2>
<ul>${listItems(t.terms_account_items)}</ul>
<h2>${t.terms_acceptable_heading}</h2>
<ul>${listItems(t.terms_acceptable_items)}</ul>
<h2>${t.terms_thirdparty_heading}</h2>
<ul>${listItems(t.terms_thirdparty_items)}</ul>
<h2>${t.terms_changes_heading}</h2>
<ul>${listItems(t.terms_changes_items)}</ul>
<h2>${t.terms_contact_heading}</h2>
<p>${t.terms_contact}</p>
${legalFooter(t)}
</body></html>`;
}

interface StaffLite {
  nycu_id: string;
  added_by: string | null;
}

interface CourseLite {
  course_id: string;
  name: string;
  term?: string | null;
  status?: string;
}

// /admin course picker: owners see all courses + a create form; staff see only
// the courses they belong to. Each links to /c/<course_id>/admin.
export function adminHomePage(
  lang: Lang,
  courses: CourseLite[],
  opts: {
    isOwner: boolean;
    orgs?: string[];
    manual?: string | null;
    manualReason?: string | null;
  } = { isOwner: false },
): string {
  const t = T[lang];
  // Owner-only manual binding (學號 + Google email) for students with no NYCU /
  // no Moodle email. Independent of enrollment.
  const manualNotice =
    opts.manual === "ok"
      ? `<p style="color:#087f5b">${t.manual_bind_ok}</p>`
      : opts.manual === "err"
        ? `<p style="color:#c92a2a">${opts.manualReason === "email_taken" ? t.manual_bind_err_taken : t.manual_bind_err_input}</p>`
        : "";
  const manualBindForm = opts.isOwner
    ? `<details class="admin-disclosure"${opts.manual ? " open" : ""}><summary>${t.manual_bind_heading}</summary><div class="admin-disclosure__body">
<p class="muted text-small">${t.manual_bind_note}</p>
<form method="post" action="/admin/manual-bind" class="form-stack" style="max-width:440px">
  <label>${t.student_id}<input name="student_id" required autocomplete="off"></label>
  <label>Google email<input name="google_email" type="email" required autocomplete="off"></label>
  <label>${t.manual_bind_name}<input name="name" autocomplete="off"></label>
  <button type="submit">${t.manual_bind_submit}</button>
</form>
</div></details>`
    : "";
  // Query bindings by GitHub org — for students who bound but aren't enrolled
  // in any course yet (so the per-course views don't show them).
  const orgs = opts.orgs ?? [];
  const orgLinks = orgs
    .map((o) => `<article class="utility-card"><a href="/admin/org/${encodeURIComponent(o)}"><b>${h(o)}</b></a><p>GitHub org</p></article>`)
    .join("\n");
  const ownerExports = opts.isOwner
    ? `<p><a href="/admin/github.csv">${t.export_all_github}</a>${helpHint(t.help_exports, t.help_label)}</p>`
    : "";
  const bindingsSection = `<h2>${t.bindings_query_heading}</h2>
<div class="utility-grid">
  <article class="utility-card"><a href="/admin/bindings"><b>${t.bindings_all_link}</b></a><p>${t.bindings_query_heading}</p></article>
  ${orgLinks}
</div>
<p class="muted text-small">${t.bindings_query_note}</p>`;
  const items = courses.length
    ? `<div class="course-grid">${courses
        .map(
          (c) => {
            const archived = c.status === "archived";
            return `<article class="course-admin-card${archived ? " course-admin-card--archived" : ""}">
  <div class="course-admin-card__head"><h2>${h(c.name)}</h2><span class="badge badge--${archived ? "neutral" : "success"}">${archived ? t.course_archived : t.course_active}</span></div>
  <p class="course-admin-card__meta"><code>${h(c.course_id)}</code>${c.term ? " · " + h(c.term) : ""}</p>
  <p class="course-admin-card__action"><a class="button button--secondary" href="/c/${encodeURIComponent(c.course_id)}/admin">${t.course_manage} →</a></p>
</article>`;
          },
        )
        .join("\n")}</div>`
    : `<p class="empty-state">${t.no_courses}</p>`;
  const createForm = opts.isOwner
    ? `<details class="admin-disclosure"${courses.length ? "" : " open"}><summary>${t.course_create_expand}</summary><div class="admin-disclosure__body">
<p class="muted text-small">${t.course_create_note}${helpHint(t.help_course_create, t.help_label)}</p>
<form method="post" action="/admin/courses" class="form-stack" style="max-width:440px">
  <label>${t.ph_course_id}<input name="course_id" placeholder="ds-2026" required pattern="[A-Za-z0-9_-]+" autocomplete="off"></label>
  <label>${t.ph_course_name}<input name="name" placeholder="${t.ph_course_name}" required></label>
  <label>${t.ph_course_term}<input name="term" placeholder="${t.ph_course_term}"></label>
  <label>${t.ph_course_moodle}<input name="moodle_course_id" placeholder="${t.ph_course_moodle}" inputmode="numeric"></label>
  <label>${t.ph_course_org}<input name="github_org" placeholder="${t.ph_course_org}" autocomplete="off"></label>
  <label>${t.ph_course_team}<input name="github_team_slug" placeholder="ds2026-students" autocomplete="off"></label>
  <label>${t.ph_course_repos}<input name="github_repos" placeholder="ds2026, dsvisual" autocomplete="off"></label>
  <label>${t.ph_course_classroom}<input name="google_classroom_id" placeholder="${t.ph_course_classroom}" autocomplete="off"></label>
  <label>${t.ph_course_meet}<input name="google_meet_url" type="url" placeholder="https://meet.google.com/…"></label>
  <label>${t.ph_course_line_group}<input name="line_group_invite_url" type="url" placeholder="https://line.me/ti/g/…"></label>
  <label>${t.ph_course_group}<input name="google_group_email" type="email" placeholder="maccount-ds-2026@example.edu" autocomplete="off"></label>
  <button type="submit">${t.course_create}</button>
</form>
</div></details>`
    : "";
  return `${documentStart(lang, t.admin_title, UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<header class="topbar"><div>${langToggle("/admin", lang)}</div><div class="topbar__actions"><a href="/me">${t.acct_heading}</a><a href="/logout">${t.logout}</a></div></header>
<h1>${t.admin_courses_heading}</h1>
<p class="identity__meta">${t.course_count.replace("{n}", String(courses.length))}</p>
${manualNotice}
${items}
${createForm}
${manualBindForm}
${ownerExports}
${bindingsSection}
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

// All bindings (the global registry), independent of course/enrollment — the
// pre-enrollment catch-all. orgs link to the per-org join view.
export function bindingsPage(
  lang: Lang,
  rows: BindingRow[],
  orgs: string[] = [],
  opts: { isOwner?: boolean; notice?: string | null; noticeReason?: string | null } = {},
): string {
  const t = T[lang];
  const isOwner = !!opts.isOwner;
  const srcLabel = (s: string | null | undefined) =>
    s === "manual" ? t.source_manual : s === "nycu" ? "NYCU" : s === "moodle" ? "Moodle" : t.source_unknown;
  // confirm() text is a static i18n string (no user data) → safe in inline JS.
  const actions = (r: BindingRow) => `<td>
  <form method="post" action="/admin/bindings/delete" onsubmit="return confirm('${t.confirm_delete}')" style="display:inline">
    <input type="hidden" name="nycu_id" value="${h(r.nycu_id)}"><button type="submit">${t.delete}</button>
  </form>
  <details><summary>${t.forms_edit}</summary>
  <form method="post" action="/admin/bindings/edit" class="form-stack" style="max-width:320px;margin-top:.4rem">
    <input type="hidden" name="nycu_id" value="${h(r.nycu_id)}">
    <label>${t.th_name}<input name="nycu_name" value="${h(r.nycu_name)}"></label>
    <label>Google email<input name="google_email" type="email" value="${h(r.google_email)}"></label>
    <button type="submit">${t.save}</button>
  </form></details>
</td>`;
  const trs = rows
    .map(
      (r) => `<tr data-row><td>${h(r.nycu_id)}</td><td>${h(r.nycu_name)}</td>
  <td>${h(r.github_login)}</td><td class="mobile-secondary">${h(r.github_id)}</td><td class="mobile-secondary">${h(r.google_email)}</td><td>${h(r.line_name)}</td><td class="mobile-secondary">${h(r.cs_account)}</td><td class="mobile-secondary">${h(srcLabel(r.source))}</td><td class="mobile-secondary">${h(fmtTime(r.updated_at))}</td><td class="mobile-only"><details class="mobile-row-details"><summary>${lang === "en" ? "Full details" : "查看完整資料"}</summary><dl><dt>${t.th_github_id}</dt><dd>${h(r.github_id) || "-"}</dd><dt>Google</dt><dd>${h(r.google_email) || "-"}</dd><dt>LINE</dt><dd>${h(r.line_name) || "-"}</dd><dt>CS</dt><dd>${h(r.cs_account) || "-"}</dd><dt>${t.source_label}</dt><dd>${h(srcLabel(r.source))}</dd><dt>${t.th_updated}</dt><dd>${h(fmtTime(r.updated_at)) || "-"}</dd></dl></details></td>${isOwner ? actions(r) : ""}</tr>`,
    )
    .join("\n");
  const orgLinks = orgs
    .map((o) => `<a href="/admin/org/${encodeURIComponent(o)}">${h(o)}</a>`)
    .join("　");
  const notice =
    opts.notice === "ok"
      ? `<p style="color:#087f5b">${t.bindings_edit_ok}</p>`
      : opts.notice === "deleted"
        ? `<p style="color:#087f5b">${t.bindings_deleted}</p>`
        : opts.notice === "err"
          ? `<p style="color:#c92a2a">${opts.noticeReason === "email_taken" ? t.manual_bind_err_taken : t.manual_bind_err_input}</p>`
          : "";
  const cols = isOwner ? 11 : 10; // +1 for the mobile-only details column
  return `${documentStart(lang, t.admin_title, UI_CSS)}
<body style="font-family:system-ui;max-width:900px;margin:2rem auto;padding:0 1rem">
${langToggle("/admin/bindings", lang)}
<p style="font-size:.9em"><a href="/admin">← ${t.admin_courses_heading}</a></p>
<h1>${t.bindings_all_link}（${rows.length}）</h1>
${notice}
${orgs.length ? `<p>${t.bindings_query_heading}：${orgLinks}</p>` : ""}
${rows.length ? tableTools(t, "bindings-table", rows.length) : ""}
<table id="bindings-table" class="mobile-compact" border="1" cellpadding="6" cellspacing="0">
<thead><tr>${sortableTh("NYCU id", 0)}${sortableTh(t.th_name, 1)}${sortableTh("GitHub", 2)}${sortableTh(t.th_github_id, 3, "number", "mobile-secondary")}<th>Google</th>${sortableTh("LINE", 5)}${sortableTh("CS", 6, "text", "mobile-secondary")}${sortableTh(t.source_label, 7, "text", "mobile-secondary")}${sortableTh(t.th_updated, 8, "text", "mobile-secondary")}<th class="mobile-only">${lang === "en" ? "Details" : "詳細資料"}</th>${isOwner ? `<th>${t.actions_label}</th>` : ""}</tr></thead>
<tbody>
${trs || `<tr><td colspan="${cols}" class="empty-cell">${t.no_bindings}</td></tr>`}
</tbody></table>
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

// Query bindings by GitHub org: each binding tagged with its membership of this
// org (member/pending/—), plus org members/invitees with no maccount binding.
export function orgMembersPage(
  lang: Lang,
  org: string,
  view: { rows: { student_id: string; nycu_name: string | null; github_login: string | null; status: string }[]; unbound: string[] },
  err = "",
  opts: { courses?: { course_id: string; name: string }[]; selectedCourse?: string } = {},
): string {
  const t = T[lang];
  const badge: Record<string, string> = {
    member: orgStatusBadge(t, "member"),
    pending: orgStatusBadge(t, "pending"),
    none: orgStatusBadge(t, "none"),
  };
  // Optional course filter: scope the rows to one course's roster. When active,
  // the "org members not in maccount" (unbound) list is suppressed — it would
  // otherwise list every OTHER course's members relative to this narrow roster.
  const courses = opts.courses ?? [];
  const selectedCourse = opts.selectedCourse ?? "";
  const coursePicker = courses.length
    ? `<form method="GET" action="/admin/org/${encodeURIComponent(org)}" style="margin:.6rem 0">
  <label>${t.org_course_filter} <select name="course" onchange="this.form.submit()">
  <option value="">${t.org_course_filter_all}</option>${courses
    .map((c) => `<option value="${h(c.course_id)}"${c.course_id === selectedCourse ? " selected" : ""}>${h(c.name || c.course_id)}</option>`)
    .join("")}</select></label></form>`
    : "";
  // Bound students sorted: in-org first (member, pending), then not-in-org.
  const order: Record<string, number> = { member: 0, pending: 1, none: 2 };
  const sorted = [...view.rows].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  const trs = sorted
    .map(
      (r) => `<tr data-row data-status="${h(r.status)}"><td>${h(r.github_login)}</td><td>${h(r.student_id)}</td>
  <td class="mobile-secondary">${h(r.nycu_name)}</td><td>${badge[r.status] ?? h(r.status)}</td></tr>`,
    )
    .join("\n");
  const unbound = view.unbound.length && !selectedCourse
    ? `<h2>${t.org_unbound_heading}（${view.unbound.length}）</h2>
<p class="muted text-small">${t.org_unbound_note}</p>
<p>${view.unbound.map((l) => h(l)).join("、")}</p>`
    : "";
  return `${documentStart(lang, t.admin_title, UI_CSS)}
<body style="font-family:system-ui;max-width:900px;margin:2rem auto;padding:0 1rem">
${langToggle(`/admin/org/${encodeURIComponent(org)}`, lang)}
<p style="font-size:.9em"><a href="/admin">← ${t.admin_courses_heading}</a>　|　<a href="/admin/bindings">${t.bindings_all_link}</a></p>
<h1>GitHub org：${h(org)}</h1>
${coursePicker}
${err ? `<p style="padding:8px;border:1px solid #c00;background:#fee">${t.org_fetch_error}：${h(err)}</p>` : ""}
${sorted.length ? tableTools(t, "org-members-table", sorted.length, [
    { value: "member", label: t.org_status_member },
    { value: "pending", label: t.org_status_pending },
    { value: "none", label: t.org_status_none },
  ]) : ""}
<table id="org-members-table" class="mobile-compact" border="1" cellpadding="6" cellspacing="0">
<thead><tr>${sortableTh("GitHub", 0)}${sortableTh("NYCU id", 1)}${sortableTh(t.th_name, 2, "text", "mobile-secondary")}${sortableTh(t.org_status_col, 3)}</tr></thead>
<tbody>
${trs || `<tr><td colspan="4" class="empty-cell">${t.no_bindings}</td></tr>`}
</tbody></table>
${unbound}
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

interface EnrolledLite {
  student_id: string;
  name?: string | null;
  email?: string | null;
  nycu_name?: string | null;
  github_login: string | null;
  google_email?: string | null;
  line_name?: string | null;
  org_status?: "member" | "pending" | "none" | null;
}

// GitHub org membership badge, shared by the org view and the course roster.
// null/undefined (student hasn't bound GitHub → can't be in the org) → "—".
function orgStatusBadge(t: Strings, status: string | null | undefined): string {
  if (status === "member") return `<span class="badge badge--success">${t.org_status_member}</span>`;
  if (status === "pending") return `<span class="badge badge--warning">${t.org_status_pending}</span>`;
  if (status === "none") return `<span class="badge badge--neutral">${t.org_status_none}</span>`;
  return `<span class="muted">—</span>`;
}

interface FormLite {
  id: number;
  title: string;
  url: string;
  form_id?: string | null; // present when created via the Forms API → edit link
  pre_enroll?: number;     // 1 = shown to not-yet-enrolled students on /me/<course_id>
}

export interface DeadlineStatus {
  dueAt: string;
  tone: "danger" | "warning" | "neutral";
  label: string;
  additional: number;
}

// Pick the deadline a student should act on: the nearest upcoming deadline,
// otherwise the most recently ended one. Labels are intentionally short so
// they remain scannable in a narrow course-card header.
export function courseDeadlineStatus(lang: Lang, dueDates: string[], now = Date.now()): DeadlineStatus | null {
  const valid = dueDates
    .filter((date) => Number.isFinite(Date.parse(date)))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  if (!valid.length) return null;
  const upcoming = valid.filter((date) => Date.parse(date) >= now);
  const dueAt = upcoming[0] ?? valid.at(-1)!;
  const remaining = Date.parse(dueAt) - now;
  const ended = remaining < 0;
  const urgent = !ended && remaining <= 24 * 60 * 60 * 1000;
  return {
    dueAt,
    tone: ended ? "neutral" : urgent ? "danger" : "warning",
    label: lang === "en" ? (ended ? "Ended" : urgent ? "Due soon" : "Upcoming") : ended ? "已結束" : urgent ? "即將截止" : "即將到來",
    additional: Math.max(0, (upcoming.length || 1) - 1),
  };
}

// Only render a clickable link for an http(s) URL; otherwise show plain text.
// Defense-in-depth on top of the http(s) check at insert time.
function linkOrText(url: string, label: string): string {
  return /^https?:\/\//i.test(url)
    ? `<a href="${h(url)}" target="_blank" rel="noopener">${h(label)} ↗</a>`
    : h(label);
}

export function adminPage(
  lang: Lang,
  course: {
    course_id: string;
    name: string;
    term?: string | null;
    moodle_course_id?: string | null;
    github_org?: string | null;
    github_team_slug?: string | null;
    github_repos?: string | null;
    google_classroom_id?: string | null;
    google_meet_url?: string | null;
    google_group_email?: string | null;
    line_group_invite_url?: string | null;
    status?: string;
  },
  rows: BindingRow[],
  opts: {
    isOwner: boolean;
    staff: StaffLite[];
    staffMsg?: string;
    boundCount?: number;
    driveMsg?: string;
    formsMsg?: string;
    classroomMsg?: string;
    enrolled?: EnrolledLite[];
    forms?: FormLite[];
    inviteOrg?: string;
    autoInvite?: boolean;
    showOrgStatus?: boolean;
    orgStatusErr?: string;
  } = { isOwner: false, staff: [] },
): string {
  const t = T[lang];
  const { isOwner, staff } = opts;
  const enrolled = opts.enrolled ?? [];
  const base = `/c/${encodeURIComponent(course.course_id)}/admin`;
  // Flash from a staff add/remove → GitHub org/team sync (see syncStaffToGitHub).
  const syncMsg: Record<string, string> = {
    ok: t.staff_sync_ok,
    "no-binding": t.staff_sync_nobinding,
    error: t.staff_sync_error,
  };
  const banner =
    isOwner && opts.staffMsg && syncMsg[opts.staffMsg]
      ? `<p class="alert alert--${opts.staffMsg === "ok" ? "success" : opts.staffMsg === "error" ? "danger" : "warning"}" role="${opts.staffMsg === "error" ? "alert" : "status"}">${syncMsg[opts.staffMsg]}</p>`
      : "";
  const trs = rows
    .map(
      (r) => `<tr data-row>
  <td>${h(r.nycu_id)}</td><td>${h(r.nycu_name)}</td>
  <td>${h(r.github_login)}</td><td class="mobile-secondary">${h(r.github_id)}</td>
  <td class="mobile-secondary">${h(r.google_email)}</td>
  <td>${h(r.line_name)}</td>
  <td class="mobile-secondary">${h(fmtTime(r.updated_at))}</td>
  <td class="mobile-only"><details class="mobile-row-details"><summary>${lang === "en" ? "Full details" : "查看完整資料"}</summary><dl>
    <dt>GitHub id</dt><dd>${h(r.github_id)}</dd><dt>Google</dt><dd>${h(r.google_email) || "-"}</dd><dt>LINE</dt><dd>${h(r.line_name) || "-"}</dd><dt>${t.th_updated}</dt><dd>${h(fmtTime(r.updated_at))}</dd>
  </dl></details></td>${
    isOwner
      ? `
  <td><form method="post" action="${base}/delete" ${confirmAttrs(
    t.confirm_delete,
    t.confirm_delete_detail.replace("{id}", r.nycu_id),
    t.delete,
  )}>
    <input type="hidden" name="nycu_id" value="${h(r.nycu_id)}"><button type="submit">${t.delete}</button></form></td>`
      : ""
  }
</tr>`,
    )
    .join("\n");

  // Staff/TA management — owner only.
  const staffRows = staff
    .map(
      (s) => `<tr><td>${h(s.nycu_id)}</td><td class="mobile-secondary">${h(s.added_by)}</td>
  <td><form method="post" action="${base}/staff/remove" ${confirmAttrs(
    t.staff_remove_confirm,
    t.staff_remove_confirm_detail.replace("{id}", s.nycu_id),
    t.staff_remove,
  )}>
    <input type="hidden" name="nycu_id" value="${h(s.nycu_id)}"><button type="submit">${t.staff_remove}</button></form></td></tr>`,
    )
    .join("\n");
  const staffSection = isOwner
    ? `<section class="admin-section" id="staff"><h2 class="with-help">${t.staff_heading}${helpHint(t.help_staff, t.help_label)}</h2>
<p class="muted text-small">${t.staff_note}</p>
<table class="mobile-compact" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>NYCU id</th><th class="mobile-secondary">${t.staff_added_by}</th><th></th></tr></thead>
<tbody>${staffRows}</tbody></table>
<form method="post" action="${base}/staff/add" class="form-stack" style="margin-top:12px">
  <label>${t.staff_id_label}<input name="nycu_id" placeholder="${t.staff_id_placeholder}" required autocomplete="off"></label>
  <button type="submit">${t.staff_add}</button>
</form></section>`
    : "";

  // Enrollment (course roster). Bound = has a GitHub binding; unbound students
  // still need to bind. Import is owner-only.
  const bound = enrolled.filter((e) => e.github_login).length;
  const gbound = enrolled.filter((e) => e.google_email).length;
  const lbound = enrolled.filter((e) => e.line_name).length;
  const showOrgStatus = !!opts.showOrgStatus;
  const enrolledRows = enrolled
    .map(
      (e) => {
        const displayName = e.name || e.nycu_name || "";
        const orgCell = showOrgStatus ? `<td>${orgStatusBadge(t, e.org_status)}</td>` : "";
        const orgDetail = showOrgStatus ? `<dt>${t.org_status_col}</dt><dd>${orgStatusBadge(t, e.org_status)}</dd>` : "";
        return `<tr data-row data-status="${e.github_login && e.google_email && e.line_name ? "complete" : "missing"}"><td>${h(e.student_id)}</td><td>${
          displayName ? h(displayName) : ""
        }</td><td class="mobile-secondary">${
        e.email ? h(e.email) : ""
      }</td><td>${
        e.github_login ? h(e.github_login) : `<span class="badge badge--danger">${t.enroll_unbound}</span>`
      }</td><td class="mobile-secondary">${
        e.google_email ? h(e.google_email) : `<span class="badge badge--danger">${t.enroll_unbound}</span>`
      }</td><td>${
        e.line_name ? h(e.line_name) : `<span class="badge badge--danger">${t.enroll_unbound}</span>`
      }</td>${orgCell}<td class="mobile-only"><details class="mobile-row-details"><summary>${lang === "en" ? "Full details" : "查看完整資料"}</summary><dl>
        <dt>Moodle email</dt><dd>${h(e.email) || "-"}</dd><dt>Google</dt><dd>${h(e.google_email) || "-"}</dd><dt>LINE</dt><dd>${h(e.line_name) || "-"}</dd>${orgDetail}
      </dl></details></td></tr>`;
      },
    )
    .join("\n");
  const enrollImport = isOwner
    ? `<form method="post" action="${base}/enroll" class="form-stack" style="margin-top:12px" ${confirmAttrs(
      t.enroll_replace_confirm,
      t.enroll_replace_confirm_detail,
      t.enroll_import,
      "replace",
    )}>
  <label>${t.enroll_ids_label}<textarea name="student_ids" rows="4" cols="40" placeholder="${t.enroll_placeholder}" required spellcheck="false"></textarea></label>
  <label class="check-row check-row--danger"><input type="checkbox" name="replace" value="1"> <span>${t.enroll_replace}${helpHint(t.help_roster_replace, t.help_label)}</span></label>
  <button type="submit">${t.enroll_import}</button>
</form>`
    : "";
  const enrollSection = `<section class="admin-section" id="enrollment"><h2 class="with-help">${t.enroll_heading.replace("{n}", String(enrolled.length))}${helpHint(t.help_enrollment, t.help_label)}</h2>
<p class="muted text-small">${t.enroll_note.replace("{bound}", String(bound)).replace("{gbound}", String(gbound)).replace("{lbound}", String(lbound))}</p>${
    enrolled.length
      ? `
<details><summary>${t.enroll_show_list}</summary>${
    showOrgStatus && opts.orgStatusErr ? `\n<p class="muted text-small">${t.org_fetch_error}：${h(opts.orgStatusErr)}</p>` : ""
  }
${tableTools(t, "enrollment-table", enrolled.length, [{ value: "missing", label: t.table_filter_unbound }])}
<table id="enrollment-table" class="mobile-compact" border="1" cellpadding="6" cellspacing="0">
<thead><tr>${sortableTh("NYCU id", 0)}${sortableTh(t.th_name, 1)}${sortableTh("Moodle email", 2, "text", "mobile-secondary")}${sortableTh("GitHub", 3)}<th class="mobile-secondary">Google</th><th>LINE</th>${showOrgStatus ? sortableTh(t.org_status_col, 6) : ""}<th class="mobile-only">${lang === "en" ? "Details" : "詳細資料"}</th></tr></thead>
<tbody>${enrolledRows}</tbody></table></details>`
      : ""
  }
${enrollImport}</section>`;

  // Invite enrolled+bound students into the course GitHub org (owner/staff only);
  // if the course also defines a team, they're added to that team too. Shown
  // whenever there's an effective org — a team is optional (org-invite only).
  const boundCount = opts.boundCount ?? 0;
  const inviteOrg = (opts.inviteOrg ?? "").trim();
  const studentsTeamSection = course.github_team_slug || inviteOrg
    ? `<section class="admin-section" id="students-team">
<button id="sync-students-team" type="button">${course.github_team_slug ? t.syncStudentsTeam : t.inviteStudentsOrg}</button>
<span class="muted" id="sync-students-status">${boundCount} ${t.enrolledBound}</span>
<script>
(function () {
  var URL_ = ${JSON.stringify(`${base}/students/team/sync`)};
  var SYNCING = ${JSON.stringify(t.syncing)}, DONE = ${JSON.stringify(t.syncDone)}, ERR = ${JSON.stringify(t.syncError)};
  var NOTCONF = ${JSON.stringify(t.syncNotConfigured)};
  var AUTO = ${opts.autoInvite ? "true" : "false"};
  var btn = document.getElementById('sync-students-team');
  var out = document.getElementById('sync-students-status');
  var running = false;
  // Drive the whole roster in bounded chunks (offset/limit) so no single request
  // hits the Workers subrequest cap — the loop itself is unbounded, inviting ALL
  // enrolled∩bound students, not just the first chunk.
  async function runSync() {
    if (running) return;
    running = true;
    btn.disabled = true;
    var offset = 0, added = 0, failed = 0, total = 0;
    try {
      while (true) {
        var res = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ offset: offset }) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var d = await res.json();
        if (d.skipped) { out.textContent = d.skipped === 'not-configured' ? NOTCONF : d.skipped; break; }
        added += d.added; failed += d.failed; total = d.total;
        if (d.done) { out.textContent = DONE + ': added ' + added + ', failed ' + failed + ' (of ' + total + ')'; break; }
        offset = d.nextOffset;
        out.textContent = SYNCING + ' ' + offset + '/' + total;
      }
    } catch (e) {
      out.textContent = ERR + ': ' + e.message;
      btn.disabled = false;
    }
    running = false;
  }
  btn.addEventListener('click', runSync);
  // Auto-run once right after a roster import, so newly-added students are invited
  // without a manual click (idempotent: already-member/pending students no-op).
  if (AUTO) runSync();
})();
</script>
</section>`
    : "";

  // Share a staff-owned Drive file with the class (any course staff). Acts as
  // the logged-in staff's own connected Google Drive; recipients are the
  // enrolled+bound students' Google emails.
  const dm = opts.driveMsg ?? "";
  let driveBannerText = "";
  if (dm.startsWith("done:")) {
    const [, shared = "0", errors = "0", skipped = "0"] = dm.split(":");
    driveBannerText = t.drive_msg_done
      .replace("{shared}", shared).replace("{errors}", errors).replace("{skipped}", skipped);
  } else if (dm === "no-file") driveBannerText = t.drive_msg_nofile;
  else if (dm === "no-drive") driveBannerText = t.drive_msg_nodrive;
  else if (dm === "token-error") driveBannerText = t.drive_msg_tokenerror;
  const driveBanner = driveBannerText
    ? `<p class="alert alert--${dm.startsWith("done:") ? "success" : dm === "token-error" ? "danger" : "warning"}" role="${dm === "token-error" ? "alert" : "status"}">${driveBannerText}</p>`
    : "";
  const driveSection = `<section class="admin-section" id="drive"><h2 class="with-help">${t.drive_heading}${helpHint(t.help_drive, t.help_label)}</h2>
<p class="muted text-small">${t.drive_note} <a href="/auth/google/start?drive=1">${t.drive_connect}</a></p>
${driveBanner}
<form method="post" action="${base}/drive/share" class="form-stack" style="max-width:440px">
  <label>${t.drive_file_label}<input name="file_id" placeholder="${t.drive_file_placeholder}" required autocomplete="off"></label>
  <label>${t.drive_role_label}<select name="role">
    <option value="reader">${t.drive_role_reader}</option>
    <option value="commenter">${t.drive_role_commenter}</option>
    <option value="writer">${t.drive_role_writer}</option>
  </select></label>
  <label class="check-row"><input type="checkbox" name="notify" value="1"> <span>${t.drive_notify}</span></label>
  <button type="submit">${t.drive_share_btn}</button>
</form></section>`;

  // Google Forms attached to the course (any course staff). Students see these
  // on /me under the matching course and answer signed into Google.
  const forms = opts.forms ?? [];
  const fm = opts.formsMsg ?? "";
  let formsBannerText = "";
  if (fm.startsWith("group-done:")) {
    const [, added = "0", removed = "0", kept = "0", protectedCount = "0", errors = "0"] = fm.split(":");
    formsBannerText = t.forms_msg_groupdone
      .replace("{added}", added).replace("{removed}", removed)
      .replace("{kept}", kept).replace("{protected}", protectedCount).replace("{errors}", errors);
  } else if (fm === "bad") formsBannerText = t.forms_msg_bad;
  else if (fm === "no-drive") formsBannerText = t.forms_msg_nodrive;
  else if (fm === "token-error") formsBannerText = t.forms_msg_tokenerror;
  else if (fm === "create-error") formsBannerText = t.forms_msg_createerror;
  else if (fm === "group-missing") formsBannerText = t.forms_msg_groupmissing;
  else if (fm === "group-scope") formsBannerText = t.forms_msg_groupscope;
  else if (fm === "group-error") formsBannerText = t.forms_msg_grouperror;
  const formsBanner = formsBannerText
    ? `<p class="alert alert--${fm.startsWith("group-done:") ? "success" : fm === "bad" || fm === "group-missing" || fm === "group-scope" ? "warning" : "danger"}" role="${fm.startsWith("group-done:") ? "status" : "alert"}">${formsBannerText}</p>`
    : "";
  const formResponderEmails = new Map<string, { email: string; moodle: boolean; google: boolean }>();
  const addResponderEmail = (raw: string | null | undefined, source: "moodle" | "google") => {
    const email = (raw ?? "").trim();
    if (!email || !email.includes("@")) return;
    const key = email.toLocaleLowerCase();
    const item = formResponderEmails.get(key) ?? { email, moodle: false, google: false };
    item[source] = true;
    formResponderEmails.set(key, item);
  };
  for (const e of enrolled) {
    addResponderEmail(e.email, "moodle");
    addResponderEmail(e.google_email, "google");
  }
  const responderRows = [...formResponderEmails.values()]
    .sort((a, b) => a.email.localeCompare(b.email, undefined, { sensitivity: "base" }))
    .map((r) => {
      const sources = [
        r.moodle ? t.forms_responder_source_moodle : "",
        r.google ? t.forms_responder_source_google : "",
      ].filter(Boolean).join(" + ");
      return `<li><code>${h(r.email)}</code><span class="badge badge--neutral">${h(sources)}</span></li>`;
    })
    .join("\n");
  const responderEmailLines = [...formResponderEmails.values()]
    .map((r) => r.email)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .join("\n");
  const responderCopyList = formResponderEmails.size
    ? `<section class="utility-card" aria-labelledby="forms-group-copy-heading">
  <h3 id="forms-group-copy-heading">${t.forms_group_copy_heading}</h3>
  <p class="muted text-small">${t.forms_group_copy_note}</p>
  <label class="copy-list">${t.forms_group_copy_label}
    <textarea id="forms-group-email-list" readonly spellcheck="false">${h(responderEmailLines)}</textarea>
  </label>
  <button type="button" class="button button--secondary" data-copy-target="forms-group-email-list">${t.forms_group_copy_btn}</button>
</section>`
    : "";
  const responderAllowlist = `<details class="admin-disclosure"><summary>${t.forms_responder_heading.replace("{n}", String(formResponderEmails.size))}</summary><div class="admin-disclosure__body">
<p class="muted text-small">${t.forms_responder_note}${helpHint(t.help_forms_responders, t.help_label)}</p>
${formResponderEmails.size ? `<ul class="email-list">${responderRows}</ul>` : `<p class="empty-state">${t.forms_responder_empty}</p>`}
${responderCopyList}
</div></details>`;
  const groupEmail = (course.google_group_email ?? "").trim();
  const googleGroupPanel = `<div class="utility-card">
  <p><b>${t.forms_group_heading}</b>${helpHint(t.help_forms_group, t.help_label)}</p>
  ${
    groupEmail
      ? `<p><code>${h(groupEmail)}</code></p>
  <p>${t.forms_group_ready.replace("{n}", String(formResponderEmails.size))}</p>
  <p class="muted text-small">${t.forms_group_next}</p>
  <form method="post" action="${base}/forms/group/sync" ${confirmAttrs(
    t.forms_group_sync_confirm,
    t.forms_group_sync_confirm_detail,
    t.forms_group_sync,
  )}>
    <button type="submit">${t.forms_group_sync}</button>
  </form>`
      : `<p class="alert alert--warning">${t.forms_group_missing}</p>`
  }
</div>`;
  const formsRows = forms.length
    ? `<ul>${forms
        .map((f) => {
          const editLink = f.form_id
            ? ` — <a href="https://docs.google.com/forms/d/${encodeURIComponent(f.form_id)}/edit" target="_blank" rel="noopener">${t.forms_edit} ↗</a>`
            : "";
          const preBadge = f.pre_enroll ? ` <span class="badge badge--neutral">${t.forms_pre_enroll_badge}</span>` : "";
          return `<li>${linkOrText(f.url, f.title)}${preBadge}${editLink}
  <form method="post" action="${base}/forms/remove" style="display:inline" ${confirmAttrs(
    t.forms_remove_confirm,
    t.forms_remove_confirm_detail.replace("{title}", f.title),
    t.forms_remove,
  )}>
    <input type="hidden" name="id" value="${h(f.id)}"><button type="submit">${t.forms_remove}</button></form></li>`;
        })
        .join("\n")}</ul>`
    : `<p class="empty-state">${t.forms_none}</p>`;
  const preEnrollLabel = `<label class="check-row"><input type="checkbox" name="pre_enroll" value="1"> <span>${t.forms_pre_enroll_label}</span></label>`;
  const formsSection = `<section class="admin-section" id="forms"><h2 class="with-help">${t.forms_heading}${helpHint(t.help_forms, t.help_label)}</h2>
<p class="muted text-small">${t.forms_note}</p>
<div class="copy-field"><span>${t.prejoin_link_label}${helpHint(t.help_prejoin_link, t.help_label)}：</span><code>/me/${h(course.course_id)}</code><button type="button" class="button button--secondary" data-copy-path="/me/${h(course.course_id)}">${t.copy_link}</button></div>
${googleGroupPanel}
${responderAllowlist}
${formsBanner}
${formsRows}
<form method="post" action="${base}/forms/add" class="form-stack" style="max-width:440px">
  <label>${t.forms_title_label}<input name="title" placeholder="${t.forms_title_ph}" required></label>
  <label>${t.forms_url_label}<input name="url" type="url" placeholder="${t.forms_url_ph}" required inputmode="url"></label>
  ${preEnrollLabel}
  <button type="submit">${t.forms_add}</button>
</form>
<p class="muted text-small" style="margin-top:.8rem">${t.forms_create_note}</p>
<form method="post" action="${base}/forms/create" class="form-stack" style="max-width:440px">
  <label>${t.forms_title_label}<input name="title" placeholder="${t.forms_create_title_ph}" required></label>
  ${preEnrollLabel}
  <button type="submit">${t.forms_create_btn}</button>
</form></section>`;

  // Google Classroom — invite enrolled+bound students into the course's
  // Classroom (acts as the staff's connected Google account; needs the
  // google_classroom_id set in course settings).
  const classroomId = (course.google_classroom_id ?? "").trim();
  const cm = opts.classroomMsg ?? "";
  let classroomBannerText = "";
  if (cm.startsWith("done:")) {
    const [, invited = "0", already = "0", errors = "0", skipped = "0"] = cm.split(":");
    classroomBannerText = t.classroom_msg_done
      .replace("{invited}", invited).replace("{already}", already)
      .replace("{errors}", errors).replace("{skipped}", skipped);
  } else if (cm === "no-classroom") classroomBannerText = t.classroom_msg_noid;
  else if (cm === "no-drive") classroomBannerText = t.classroom_msg_nodrive;
  else if (cm === "token-error") classroomBannerText = t.classroom_msg_tokenerror;
  const classroomBanner = classroomBannerText
    ? `<p class="alert alert--${cm.startsWith("done:") ? "success" : cm === "token-error" ? "danger" : "warning"}" role="${cm === "token-error" ? "alert" : "status"}">${classroomBannerText}</p>`
    : "";
  const classroomSection = `<section class="admin-section" id="classroom"><h2 class="with-help">${t.classroom_heading}${helpHint(t.help_classroom, t.help_label)}</h2>
<p class="muted text-small">${t.classroom_note}</p>
${classroomBanner}
${
    classroomId
      ? `<p>Classroom ID：<code>${h(classroomId)}</code></p>
<form method="post" action="${base}/classroom/invite"><button type="submit">${t.classroom_invite_btn}</button></form>`
      : `<p class="alert alert--warning">${t.classroom_no_id}</p>`
  }</section>`;

  // Course settings — owner edits name/term/Moodle/org/status (re-submits the
  // upsert with the same course_id).
  const settingsSection = isOwner
    ? `<section class="admin-section" id="settings"><h2 class="with-help">${t.course_settings}${helpHint(t.help_settings, t.help_label)}</h2>
<form method="post" action="/admin/courses" class="form-stack" style="max-width:440px">
  <input type="hidden" name="course_id" value="${h(course.course_id)}">
  <label>${t.ph_course_name}<input name="name" value="${h(course.name)}" required></label>
  <label>${t.ph_course_term}<input name="term" value="${h(course.term ?? "")}"></label>
  <label>${t.ph_course_moodle}<input name="moodle_course_id" value="${h(course.moodle_course_id ?? "")}"></label>
  <label>${t.ph_course_org}<input name="github_org" value="${h(course.github_org ?? "")}"></label>
  <label>${t.ph_course_team}<input name="github_team_slug" value="${h(course.github_team_slug ?? "")}"></label>
  <label>${t.ph_course_repos}<input name="github_repos" value="${h(course.github_repos ?? "")}"></label>
  <label>${t.ph_course_classroom}<input name="google_classroom_id" value="${h(course.google_classroom_id ?? "")}"></label>
  <label>${t.ph_course_meet}<input name="google_meet_url" value="${h(course.google_meet_url ?? "")}"></label>
  <label>${t.ph_course_line_group}<input name="line_group_invite_url" type="url" value="${h(course.line_group_invite_url ?? "")}" placeholder="https://line.me/ti/g/…"></label>
  <label>${t.ph_course_group}<input name="google_group_email" type="email" value="${h(course.google_group_email ?? "")}"></label>
  <label>${t.course_status}
    <select name="status">
      <option value="active"${course.status !== "archived" ? " selected" : ""}>active</option>
      <option value="archived"${course.status === "archived" ? " selected" : ""}>archived</option>
    </select></label>
  <button type="submit">${t.course_save}</button>
</form></section>`
    : "";

  const adminNav = `<nav class="section-nav" aria-label="${h(course.name)}">
  <a href="#bindings">${t.admin_bindings.replace("{n}", String(rows.length))}</a>
  <a href="#enrollment">${t.enroll_heading.replace("{n}", String(enrolled.length))}</a>
  <a href="#drive">${t.drive_heading}</a>
  <a href="#forms">${t.forms_heading}</a>
  <a href="#classroom">${t.classroom_heading}</a>
  ${isOwner ? `<a href="#staff">${t.staff_heading}</a><a href="#settings">${t.course_settings}</a>` : ""}
</nav>`;
  const stats = `<div class="stats-grid" aria-label="${t.enroll_heading.replace("{n}", String(enrolled.length))}">
  <div class="stat"><span class="stat__value">${rows.length}</span><span class="stat__label">${t.admin_bindings.replace("{n}", String(rows.length))}</span></div>
  <div class="stat"><span class="stat__value">${enrolled.length}</span><span class="stat__label">${t.enroll_heading.replace("{n}", String(enrolled.length))}</span></div>
  <div class="stat"><span class="stat__value">${bound}</span><span class="stat__label">${t.github} ${t.bound}</span></div>
  <div class="stat"><span class="stat__value">${gbound}</span><span class="stat__label">${t.google} ${t.bound}</span></div>
  <div class="stat"><span class="stat__value">${lbound}</span><span class="stat__label">${t.line} ${t.bound}</span></div>
</div>`;

  const groups = lang === "en"
    ? { students: "Students & accounts", content: "Course content", services: "External services", settings: "Course administration", open: "Open", exports: "Export data" }
    : { students: "學生與帳號", content: "課程內容", services: "外部服務", settings: "課程管理", open: "展開", exports: "匯出資料" };
  const exportMenu = `<details class="export-menu"><summary>${groups.exports}</summary><div class="export-menu__links">
  <a href="${base}/export.csv">${t.export_full}</a><a href="${base}/roster.csv">${t.export_roster}</a><a href="${base}/github.csv">${t.export_github}</a>
</div></details>${helpHint(t.help_exports, t.help_label)}`;

  return `${documentStart(lang, t.admin_title, UI_CSS)}
<body style="font-family:system-ui;max-width:900px;margin:2rem auto">
<header class="topbar"><div>${langToggle(base, lang)}</div><div class="topbar__actions"><a href="/admin">← ${t.admin_courses_heading}</a></div></header>
<div class="identity"><h1>${h(course.name)}</h1><p class="identity__meta">${h(course.course_id)}${course.term ? ` · ${h(course.term)}` : ""}</p></div>
${stats}
${adminNav}
<div class="admin-sections">
<div class="admin-group" aria-labelledby="admin-group-students"><h2 class="admin-group__title" id="admin-group-students">${groups.students}</h2>
<section class="admin-section" id="bindings"><h2 class="with-help">${t.admin_bindings.replace("{n}", String(rows.length))}${helpHint(t.help_bindings, t.help_label)}</h2>
${banner}
${exportMenu}
<p><a href="${base}/scoreboard">📊 記分板 / Scoreboard</a>　|　<a href="${base}/provision">🚀 Provisioning 遙控</a>　|　<a href="${base}/peereval">📝 ${h(t.peereval_admin_link)}</a></p>
${rows.length ? tableTools(t, "course-bindings-table", rows.length) : ""}
<table id="course-bindings-table" class="mobile-compact" border="1" cellpadding="6" cellspacing="0">
<thead><tr>${sortableTh("NYCU id", 0)}${sortableTh(t.th_name, 1)}${sortableTh("GitHub", 2)}${sortableTh(t.th_github_id, 3, "number", "mobile-secondary")}<th class="mobile-secondary">Google</th>${sortableTh(t.th_updated, 5, "text", "mobile-secondary")}<th class="mobile-only">${lang === "en" ? "Details" : "詳細資料"}</th>${isOwner ? `<th>${t.th_actions}</th>` : ""}</tr></thead>
<tbody>
${trs || `<tr><td colspan="${isOwner ? "8" : "7"}" class="empty-cell">${t.no_bindings}</td></tr>`}
</tbody></table></section>
${enrollSection}
${studentsTeamSection}
</div>
<div class="admin-group" aria-labelledby="admin-group-content"><h2 class="admin-group__title" id="admin-group-content">${groups.content}</h2>
${formsSection}
</div>
<details class="admin-group-disclosure"><summary><b>${groups.services}</b> · ${groups.open}</summary><div class="admin-group-disclosure__body">
${driveSection}
${classroomSection}
</div></details>
${isOwner ? `<details class="admin-group-disclosure"><summary><b>${groups.settings}</b> · ${groups.open}</summary><div class="admin-group-disclosure__body">` : ""}
${staffSection}
${settingsSection}
${isOwner ? `</div></details>` : ""}
</div>
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

// Logged-in dashboard: NYCU↔GitHub binding (+ bind action), OJ results, and an
// admin link when the user is an admin. Grades show verdict + score ONLY (iron
// rule 2) — never any test data.
export function dashboardPage(
  lang: Lang,
  nycu: { id: string; name: string },
  binding: BindingRow | null,
  grades: GradeRow[],
  admin: boolean,
  flash: { bound?: boolean; gbound?: boolean; lbound?: boolean; csbound?: boolean; error?: string | null },
  orgJoins: { org: string; url: string }[] = [],
  courseNames: Record<string, string> = {},
  enrolledCourses: { course_id: string; name: string }[] = [],
  formsByCourse: Record<string, { title: string; url: string }[]> = {},
  meetByCourse: Record<string, string> = {},
  // Exam windows keyed `${course_id}/${assignment_id}` — shown next to each exam
  // in the list so a student sees the deadline without opening the exam.
  examWindows: Record<string, ExamWindow> = {},
  selectedCourseId: string | null = null,
  lineGroupByCourse: Record<string, string> = {},
  // Peer-eval entry per course — present only for courses that have groups
  // defined (the signal peer-eval is live). State drives the badge/CTA.
  peerEvalByCourse: Record<string, { state: "before" | "open" | "closed"; due: string | null }> = {},
): string {
  const t = T[lang];
  const accountCards = `<div class="account-grid${binding?.github_login && binding?.google_email ? " account-grid--complete" : ""}" aria-label="${t.acct_heading}">
  ${accountStatusCard(t, t.github, binding?.github_login, "/auth/github/start", t.bind_action, t.help_account_binding)}
  ${accountStatusCard(t, t.google, binding?.google_email, "/auth/google/start", t.bind_google_action, t.help_account_binding)}
  ${accountStatusCard(t, t.line, binding?.line_name, "/auth/line/start", t.bind_line_action, t.help_account_binding)}
  ${accountStatusCard(t, t.cs, binding?.cs_account, "/auth/cs/start", t.bind_cs_action, t.help_account_binding)}
</div>`;

  // The student's own repo for the problem; link to it when present. A bare
  // owner/name → github.com; a full http(s) URL is used as-is.
  const problemCell = (g: GradeRow) => {
    const pid = h(g.problem_title || g.assignment_title || g.problem_id);
    const url = repoHref(g.repo);
    return url ? `<a href="${h(url)}" target="_blank" rel="noopener">${pid} ↗</a>` : pid;
  };
  const renderRows = (rs: GradeRow[]) =>
    rs
      .map(
        (g) => `<tr>
  <td data-label="${h(t.col_problem)}">${problemCell(g)}</td>
  <td data-label="${h(t.col_result)}">${verdictBadge(g.verdict)}</td>
  <td data-label="${h(t.col_score)}">${g.score == null ? "-" : h(g.score)} / ${g.max_score == null ? "-" : h(g.max_score)}</td>
  <td data-label="${h(t.col_updated)}">${h(fmtTime(g.updated_at))}</td>
</tr>`,
      )
      .join("\n");

  // Grades grouped by course (arrive ordered by course_id from listGradesFor).
  const gradesByCourse = new Map<string, GradeRow[]>();
  for (const g of grades) {
    const arr = gradesByCourse.get(g.course_id) ?? [];
    arr.push(g);
    gradesByCourse.set(g.course_id, arr);
  }
  const courseTable = (rs: GradeRow[]) => `<table class="mobile-card-table" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>${t.col_problem}</th><th>${t.col_result}</th><th>${t.col_score}</th><th>${t.col_updated}</th></tr></thead>
<tbody>
${renderRows(rs)}
</tbody></table>`;

  const courseSummary = (rs: GradeRow[]) => {
    const withResults = rs.filter((g) => g.verdict != null || g.score != null);
    const accepted = withResults.filter((g) =>
      ["AC", "PASS", "PASSED", "OK"].includes((g.verdict ?? "").trim().toUpperCase()),
    ).length;
    const scored = rs.filter((g) => g.score != null && g.max_score != null);
    const score = scored.reduce((sum, g) => sum + Number(g.score), 0);
    const max = scored.reduce((sum, g) => sum + Number(g.max_score), 0);
    const latest = rs
      .map((g, index) => ({ raw: g.updated_at, time: Date.parse(g.updated_at ?? ""), index }))
      .filter((item) => Number.isFinite(item.time))
      .sort((a, b) => b.time - a.time || b.index - a.index)[0]?.raw ?? rs.at(-1)?.updated_at;
    const scoreText = max > 0 ? `${score} / ${max}` : "-";
    const progressLabel = h(t.grade_summary_progress.replace("{score}", String(score)).replace("{max}", String(max)));
    const progress = max > 0
      ? `<progress value="${h(score)}" max="${h(max)}" aria-label="${progressLabel}">${scoreText}</progress>`
      : "";
    return `<div class="stats-grid course-summary" aria-label="${h(t.grade_summary_label)}">
  <div class="stat"><span class="stat__value">${withResults.length} / ${rs.length}</span><span class="stat__label">${t.grade_summary_graded}</span></div>
  <div class="stat"><span class="stat__value">${accepted}</span><span class="stat__label">${t.grade_summary_accepted}${helpHint(t.help_verdict, t.help_label)}</span></div>
  <div class="stat"><span class="stat__value">${scoreText}</span><span class="stat__label">${t.grade_summary_score}</span>${progress}</div>
  <div class="stat"><span class="stat__value text-small">${h(fmtTime(latest))}</span><span class="stat__label">${t.grade_summary_latest}</span></div>
</div>`;
  };

  // Within a course: labs/assignments (and untyped) shown flat; exams grouped
  // into an exam list the student enters at /me/exam/<assignment_id>.
  const courseBlock = (rs: GradeRow[]) => {
    const labRows = rs.filter((g) => g.assignment_type !== "exam");
    // assignment_id -> {title, window}. The window is looked up per course so
    // the same assignment_id in two offerings keeps its own time.
    const exams = new Map<string, { title: string; window: ExamWindow | null }>();
    for (const g of rs) {
      if (g.assignment_type === "exam" && g.assignment_id) {
        exams.set(g.assignment_id, {
          title: g.assignment_title || g.assignment_id,
          window: examWindows[`${g.course_id}/${g.assignment_id}`] ?? null,
        });
      }
    }
    const labs = labRows.length
      ? `<section class="course-card__section"><h4 class="course-card__section-title">${t.assignments_heading}</h4>
${courseTable(labRows)}</section>`
      : "";
    const examList = exams.size
      ? `<section class="course-card__section"><h4 class="course-card__section-title">${t.exam_list_heading}</h4>
<ul>${[...exams].map(([aid, e]) =>
          `<li><a href="/me/exam/${encodeURIComponent(aid)}">${h(e.title)} ↗</a>` +
          `${examWindowInline(t, e.window)}</li>`).join("")}</ul></section>`
      : "";
    return labs + examList;
  };

  // Course list = enrolled courses (Moodle roster, shown even with no data yet)
  // ∪ any course the student has grades in (back-compat when not yet enrolled).
  const courseOrder: string[] = [];
  const seenCourse = new Set<string>();
  for (const c of enrolledCourses) {
    if (!seenCourse.has(c.course_id)) { courseOrder.push(c.course_id); seenCourse.add(c.course_id); }
  }
  for (const cid of [...gradesByCourse.keys()].sort()) {
    if (!seenCourse.has(cid)) { courseOrder.push(cid); seenCourse.add(cid); }
  }
  const courseName = (cid: string) =>
    enrolledCourses.find((c) => c.course_id === cid)?.name || courseNames[cid] || cid;
  // Google Forms attached to the course; the student opens them and answers
  // signed into Google (the form enforces sign-in / email collection).
  const formsFor = (cid: string) => {
    const fs = formsByCourse[cid] ?? [];
    if (!fs.length) return "";
    return `<section class="course-card__section"><h4 class="course-card__section-title">${t.forms_student_heading}</h4>
<ul>${fs.map((f) => `<li>${linkOrText(f.url, f.title)}</li>`).join("")}</ul></section>`;
  };
  // Peer-evaluation entry for the course (shown only when groups exist). Students
  // open it in any state: "open" to rate, "before"/"closed" to preview/review.
  const peerEvalFor = (cid: string) => {
    const pe = peerEvalByCourse[cid];
    if (!pe) return "";
    const tone = pe.state === "open" ? "success" : pe.state === "before" ? "neutral" : "warning";
    const label = pe.state === "open" ? t.peereval_state_open : pe.state === "before" ? t.peereval_state_before : t.peereval_state_closed;
    const due = pe.due ? ` <span class="course-card__meta">${t.peereval_due}：${h(fmtTime(pe.due))}</span>` : "";
    return `<section class="course-card__section"><h4 class="course-card__section-title">${t.peereval_student_heading}</h4>
<p><a class="button button--secondary" href="/me/peereval/${encodeURIComponent(cid)}">${t.peereval_go} →</a> <span class="badge badge--${tone}">${label}</span>${due}</p></section>`;
  };
  const courseView = (cid: string, details: boolean) => {
          const rs = gradesByCourse.get(cid) ?? [];
          const completed = rs.filter((g) => g.verdict != null || g.score != null).length;
          const dueDates = rs
            .filter((g) => g.assignment_type === "exam" && g.assignment_id)
            .map((g) => examWindows[`${g.course_id}/${g.assignment_id}`]?.due_at)
            .filter((v): v is string => Boolean(v))
            .sort((a, b) => Date.parse(a) - Date.parse(b));
          const deadline = courseDeadlineStatus(lang, dueDates);
          const courseMeta = deadline ? `${t.exam_window_due} ${h(fmtTime(deadline.dueAt))}${deadline.additional ? ` · +${deadline.additional}` : ""}` : "";
          const parts: string[] = [];
          const meet = meetByCourse[cid];
          if (meet) parts.push(`<p>${linkOrText(meet, t.meet_join)}</p>`);
          const lineGroup = lineGroupByCourse[cid];
          if (lineGroup) parts.push(`<p><a class="button button--secondary" href="${h(lineGroup)}" target="_blank" rel="noopener">${t.line_group_join}</a></p>`);
          if (rs.length) parts.push(courseSummary(rs), courseBlock(rs));
          const fhtml = formsFor(cid);
          if (fhtml) parts.push(fhtml);
          const pehtml = peerEvalFor(cid);
          if (pehtml) parts.push(pehtml);
          const inner = parts.length ? parts.join("") : `<p class="empty-state">${t.course_no_data}</p>`;
          const status = `${deadline ? `<span class="badge badge--${deadline.tone}">${deadline.label}</span>` : ""}${rs.length ? `<span class="badge badge--${completed === rs.length ? "success" : "warning"}">${completed} / ${rs.length}</span>` : ""}`;
          if (!details) {
            return `<a class="course-picker__item" href="/me?course=${encodeURIComponent(cid)}"><span><span class="course-picker__name">${h(courseName(cid))}</span>${courseMeta ? `<span class="course-card__meta">${courseMeta}</span>` : ""}</span><span class="course-picker__meta">${status}<span aria-hidden="true">→</span></span></a>`;
          }
          return `<div class="course-detail"><p class="course-detail-back"><a href="/me">← ${t.course_back}</a></p><article class="course-card"><header class="course-card__head"><div><h3>${h(courseName(cid))}${rs.length ? helpHint(t.help_grade_summary, t.help_label) : ""}</h3>${courseMeta ? `<p class="course-card__meta">${courseMeta}</p>` : ""}</div><div class="course-card__head-status">${status}</div></header>\n${inner}</article></div>`;
  };
  const selectedCourse = selectedCourseId && courseOrder.includes(selectedCourseId) ? selectedCourseId : null;
  const table = !courseOrder.length
    ? `<p class="empty-state">${t.no_grades}</p>`
    : selectedCourse
      ? courseView(selectedCourse, true)
      : `<p class="muted">${t.course_select_hint}</p><nav class="course-picker" aria-label="${t.my_courses_heading}">${courseOrder.map((cid) => courseView(cid, false)).join("\n")}</nav>`;

  const okFlash = flash.bound ? t.flash_bound_ok
    : flash.gbound ? t.flash_gbound_ok
    : flash.lbound ? t.flash_lbound_ok
    : flash.csbound ? t.flash_csbound_ok
    : "";
  const flashHtml = okFlash
    ? `<p class="alert alert--success" role="status">${okFlash}</p>`
    : flash.error === "cs_id_mismatch"
      ? `<p class="alert alert--danger" role="alert">${t.cs_id_mismatch}</p>`
      : flash.error
        ? `<p class="alert alert--danger" role="alert">${t.flash_error_prefix}${h(flash.error)}</p>`
        : "";

  const adminHtml = admin
    ? `<p style="margin-top:1.5rem"><a class="button" href="/admin">${t.admin_link}</a></p>`
    : "";

  const orgHtml = orgJoins.length
    ? `<p class="alert alert--warning">${t.join_org_prompt} ` +
      orgJoins
        .map((j) => `<a href="${h(j.url)}" target="_blank" rel="noopener"><b>${h(j.org)}</b></a>`)
        .join("　") +
      `</p>`
    : "";

  return `${documentStart(lang, t.acct_title, UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<header class="topbar"><div>${langToggle("/me", lang)}</div><div class="topbar__actions"><a href="/logout">${t.logout}</a></div></header>
<div class="identity"><h1>${t.acct_heading}</h1><p class="identity__meta">${t.student_id}：<b>${h(nycu.id)}</b>${nycu.name ? ` · ${h(nycu.name)}` : ""}</p></div>
${flashHtml}
${accountCards}
${orgHtml}
<h2>${t.my_courses_heading}</h2>
${table}
<p class="muted text-small">${t.privacy_note}</p>
${adminHtml}
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

// The exam window (考試期間) banner, shared by the exam page and its scoreboard.
// Times are a dsjudge snapshot pushed to assignment_visibility; an unset bound
// renders as "未設定" rather than a bogus date. Marked ended once past due_at so
// a student looking at an old exam isn't misled into thinking it's still live.
export interface ExamWindow {
  open_at: string | null;
  due_at: string | null;
}
export function examWindowBanner(t: Strings, w: ExamWindow | null | undefined, now = Date.now()): string {
  if (!w || (!w.open_at && !w.due_at)) return "";
  const at = (v: string | null) => (v ? h(fmtTime(v)) : `<span class="muted">${t.exam_window_unset}</span>`);
  const dueMs = w.due_at ? Date.parse(w.due_at) : NaN;
  const ended = Number.isFinite(dueMs) && now > dueMs;
  const tag = ended ? ` <span class="muted">(${t.exam_ended})</span>` : "";
  return `<p class="text-small"><b>${t.exam_window}</b> ${t.exam_window_open} ${at(w.open_at)}` +
    ` ~ ${t.exam_window_due} ${at(w.due_at)}${tag}</p>`;
}

// Compact one-liner for the dashboard's exam LIST, where a full banner per item
// would drown the list. Leads with the deadline (what a student scans for) and
// falls back to the open time for an exam that only has a start bound.
export function examWindowInline(t: Strings, w: ExamWindow | null | undefined, now = Date.now()): string {
  if (!w || (!w.open_at && !w.due_at)) return "";
  const dueMs = w.due_at ? Date.parse(w.due_at) : NaN;
  const ended = Number.isFinite(dueMs) && now > dueMs;
  const text = w.due_at
    ? `${t.exam_window_due} ${h(fmtTime(w.due_at))}${ended ? ` (${t.exam_ended})` : ""}`
    : `${t.exam_window_open} ${h(fmtTime(w.open_at))}`;
  return ` <span class="muted text-small">· ${text}</span>`;
}

// One exam, the logged-in student's view: each coding problem with its repo
// ("去解題") link + score. Reached from /me's exam list.
export function examPage(
  lang: Lang, assignmentId: string, rows: GradeRow[], boardOpen = false,
  window: ExamWindow | null = null,
): string {
  const t = T[lang];
  const title = rows.find((r) => r.assignment_title)?.assignment_title || assignmentId;
  const boardLink = boardOpen
    ? `<p><a href="/me/exam/${encodeURIComponent(assignmentId)}/scoreboard">📊 計分板 / Scoreboard</a></p>`
    : "";
  const trs = rows
    .map((g) => {
      const url = repoHref(g.repo);
      const repoCell = url
        ? `<a href="${h(url)}" target="_blank" rel="noopener">${t.exam_go_solve} ↗</a>${helpHint(t.help_exam_repo, t.help_label)}`
        : `<span class="muted">${t.exam_no_repo}</span>`;
      return `<tr><td data-label="${h(t.col_problem)}">${h(g.problem_title || g.assignment_title || g.problem_id)}</td><td data-label="repo">${repoCell}</td>
  <td data-label="${h(t.col_result)}">${verdictBadge(g.verdict)}</td>
  <td data-label="${h(t.col_score)}">${g.score == null ? "-" : h(g.score)} / ${g.max_score == null ? "-" : h(g.max_score)}</td></tr>`;
    })
    .join("\n");
  return `${documentStart(lang, h(title), UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
${langToggle(`/me/exam/${encodeURIComponent(assignmentId)}`, lang)}
<p style="font-size:.9em"><a href="/me">← ${t.acct_heading}</a></p>
<h1>${h(title)}</h1>
${examWindowBanner(t, window)}
<p class="muted text-small">${t.exam_intro}</p>
${boardLink}
<table class="mobile-card-table" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>${t.col_problem}</th><th>repo</th><th>${t.col_result}</th><th>${t.col_score}</th></tr></thead>
<tbody>
${trs}
</tbody></table>
<p class="muted text-small">${t.privacy_note}</p>
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

// Student-facing ANONYMISED scoreboard for one assignment (/me/exam/<id>/scoreboard).
// 學號 masked, own row highlighted; score + rank only — no repo, no raw id
// (iron rule 2). Points-weighted totals (matches the dsjudge board).
export interface AnonBoard {
  problems: { problem_id: string; max_score: number | null; title?: string | null }[];
  max_total: number;
  rows: { rank: number; student: string; you: boolean; total: number; cells: Record<string, number | null> }[];
}
export function studentScoreboardPage(
  lang: Lang, assignmentId: string, title: string, board: AnonBoard,
  window: ExamWindow | null = null,
): string {
  const t = T[lang];
  const thP = board.problems
    .map((p) => `<th>${h(p.title || p.problem_id)}<br><span class="muted text-small">${p.max_score ?? "?"}</span></th>`)
    .join("");
  const trs = board.rows
    .map((r) => {
      const cells = board.problems
        .map((p) => `<td>${r.cells[p.problem_id] == null ? "·" : h(r.cells[p.problem_id]!)}</td>`)
        .join("");
      return `<tr${r.you ? ' style="background:var(--success-soft);font-weight:600"' : ""}>` +
        `<td>${r.rank}</td><td>${h(r.student)}${r.you ? " (你 / you)" : ""}</td>${cells}<td><b>${r.total}</b></td></tr>`;
    })
    .join("\n");
  const body = board.rows.length === 0
    ? `<p class="muted">尚無成績。 / No scores yet.</p>`
    : `<p class="muted text-small">滿分 ${board.max_total} · ${board.rows.length} 人 · 學號已遮罩 / masked</p>
<table class="mobile-card-table" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>#</th><th>學號 / ID</th>${thP}<th>總分 / Total</th></tr></thead>
<tbody>${trs}</tbody></table>`;
  return `${documentStart(lang, h(title), UI_CSS)}
<body style="font-family:system-ui;max-width:900px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<p style="font-size:.9em"><a href="/me/exam/${encodeURIComponent(assignmentId)}">← ${h(title)}</a></p>
<h1>📊 計分板 / Scoreboard</h1>
${examWindowBanner(t, window)}
${body}
<p class="muted text-small">只顯示名次與分數,學號已遮罩;不含測資或他人 repo。 / Rank + score only; ids masked; no test data.</p>
</body></html>`;
}

// Staff/TA scoreboard for one assignment (per-course /admin). Shows score +
// verdict + the student's own repo only (iron rule 2) — the full board is
// instructor/TA-facing. Picks the assignment from a dropdown; empty aid → picker.
export function scoreboardPage(
  lang: Lang,
  courseId: string,
  aid: string | null,
  board: Scoreboard | null,
  assignments: { assignment_id: string; title: string | null }[],
): string {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  const opts = assignments
    .map((a) => `<option value="${h(a.assignment_id)}"${a.assignment_id === aid ? " selected" : ""}>${h(a.title || a.assignment_id)}</option>`)
    .join("");
  const picker = `<form method="GET" action="${base}/scoreboard" style="max-width:none">
  <label>作業 / Assignment
  <select name="aid" onchange="this.form.submit()">
  <option value="">— 選擇 / choose —</option>${opts}</select></label></form>`;

  let table = "";
  if (aid && board) {
    if (board.rows.length === 0) {
      table = `<p class="muted">此作業尚無成績資料。 / No grades yet for this assignment.</p>`;
    } else {
      const thProblems = board.problems
        .map((p) => `<th>${h(p.title || p.problem_id)}<br><span class="muted text-small">${p.max_score ?? "?"}</span></th>`)
        .join("");
      const trs = board.rows
        .map((r) => {
          const cells = board.problems
            .map((p) => {
              const c = r.cells[p.problem_id];
              if (!c) return `<td class="muted">—</td>`;
              const val = c.score == null ? "·" : h(c.score);
              const url = repoHref(c.repo);
              const inner = url
                ? `<a href="${h(url)}" target="_blank" rel="noopener" title="${h(c.verdict || "")}">${val}</a>`
                : `<span title="${h(c.verdict || "")}">${val}</span>`;
              return `<td>${inner} ${verdictBadge(c.verdict)}</td>`;
            })
            .join("");
          return `<tr${r.rank === 1 ? ' style="background:var(--success-soft)"' : ""}><td>${r.rank}</td><td>${h(r.student_id)}</td>${cells}<td><b>${r.total}</b></td></tr>`;
        })
        .join("\n");
      table = `<p><a href="${base}/scoreboard.csv?aid=${encodeURIComponent(aid)}">⬇ 下載 CSV</a> · 滿分 ${board.max_total} · ${board.rows.length} 人</p>
<table class="mobile-card-table" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>#</th><th>學號</th>${thProblems}<th>總分</th></tr></thead>
<tbody>${trs}</tbody></table>`;
    }
  }

  return `${documentStart(lang, "Scoreboard", UI_CSS)}
<body>
<p style="font-size:.9em"><a href="${base}">← ${h(courseId)} admin</a></p>
<h1>記分板 / Scoreboard</h1>
${picker}
${table}
<p class="muted text-small">只顯示分數、判定與學生自己的 repo(不含測資)。 / Score, verdict, and the student's own repo only.</p>
</body></html>`;
}

// Provisioning remote control (staff/TA). Buttons enqueue a request; the dsjudge
// runner polls, executes locally, and writes the result back. MVP: read-only
// actions (plan/status). Refresh to see results.
export function provisionPage(
  lang: Lang,
  courseId: string,
  assignments: { assignment_id: string; title: string | null }[],
  requests: ProvisionRequest[],
  isOwner = false,
): string {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  const actForm = (aid: string, action: string, label: string, confirm?: string) =>
    `<form method="POST" action="${base}/provision/request" style="display:inline;max-width:none"${confirm ? ` onsubmit="return confirm('${confirm}')"` : ""}>
    <input type="hidden" name="assignment_id" value="${h(aid)}">
    <input type="hidden" name="action" value="${action}">
    <button type="submit">${label}</button></form>`;
  const actions = (aid: string) => {
    let b = `${actForm(aid, "plan", "Plan (dry-run)")} ${actForm(aid, "status", "Status")}`;
    if (isOwner) {
      // Write actions — OWNER only. Suggested order: create repos, then push config.
      b += ` ${actForm(aid, "repos_apply", "Create repos (APPLY)", "APPLY：建立真實學生 repo?")}`;
      b += ` ${actForm(aid, "config", "Push config")}`;
      // maccount-only pushes (no repo create): register /me + scoreboard visibility.
      b += ` ${actForm(aid, "register", "Register on /me")}`;
      b += ` ${actForm(aid, "scoreboard_open", "Open scoreboard")}`;
      b += ` ${actForm(aid, "scoreboard_close", "Close scoreboard")}`;
    }
    return b;
  };
  const aRows =
    assignments
      .map(
        (a) =>
          `<tr><td>${h(a.title || a.assignment_id)}<br><span class="muted text-small">${h(a.assignment_id)}</span></td>
      <td>${actions(a.assignment_id)}</td></tr>`,
      )
      .join("") ||
    `<tr><td colspan="2" class="muted">此課程尚無作業(先在 runner 建 manifest)。</td></tr>`;
  const reqRows =
    requests
      .map((r) => {
        const res = r.result
          ? `<tr><td colspan="5"><pre style="max-height:12em;overflow:auto">${h(r.result)}</pre></td></tr>`
          : "";
        return `<tr><td>${r.id}</td><td>${h(r.assignment_id)}</td><td>${h(r.action)}</td><td>${h(r.status)}</td><td>${h(r.requested_by)}</td></tr>${res}`;
      })
      .join("") || `<tr><td colspan="5" class="muted">尚無請求。</td></tr>`;
  return `${documentStart(lang, "Provisioning", UI_CSS)}
<body>
<p style="font-size:.9em"><a href="${base}">← ${h(courseId)} admin</a></p>
<h1>Provisioning 遙控 / Remote</h1>
<p class="muted text-small">按動作 → runner 輪詢並在本地執行。Plan / Status 為唯讀(任何助教);${
    isOwner
      ? "Create repos (APPLY) / Push config 為寫入動作(僅課程 owner)。建議順序:先 Create repos → 再 Push config。"
      : "寫入動作(建 repo / push config)僅課程 owner 可執行。"
  }重新整理看結果。</p>
<h2>任意作業 / By assignment id</h2>
<p class="muted text-small">下方清單只列「已 provision 過」的作業;要對<b>尚未 provision</b> 的新作業(如剛在 runner 建好 manifest 的)觸發,在此輸入 assignment_id。</p>
<form method="POST" action="${base}/provision/request">
<input name="assignment_id" placeholder="assignment_id, e.g. ds2026-lab-polyshapes" required style="min-width:22rem">
<button type="submit" name="action" value="plan">Plan (dry-run)</button>
<button type="submit" name="action" value="status">Status</button>${
    isOwner
      ? `\n<button type="submit" name="action" value="repos_apply" onclick="return confirm('APPLY:建立真實學生 repo?')">Create repos (APPLY)</button>
<button type="submit" name="action" value="config">Push config</button>
<button type="submit" name="action" value="register">Register on /me</button>
<button type="submit" name="action" value="scoreboard_open">Open scoreboard</button>
<button type="submit" name="action" value="scoreboard_close">Close scoreboard</button>`
      : ""
  }
</form>
<h2>已知作業 / Known assignments</h2>
<table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>作業 / Assignment</th><th>動作 / Action</th></tr></thead>
<tbody>${aRows}</tbody></table>
<h2>最近請求 / Recent requests</h2>
<table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>#</th><th>作業</th><th>動作</th><th>狀態</th><th>由</th></tr></thead>
<tbody>${reqRows}</tbody></table>
</body></html>`;
}

// Per-course landing for (esp. not-yet-enrolled) students: bind GitHub/Google +
// fill the course's pre-enrollment form(s). Reached at /me/<course_id>.
export function coursePrejoinPage(
  lang: Lang,
  courseId: string,
  courseName: string,
  nycu: { id: string; name: string },
  binding: BindingRow | null,
  forms: { title: string; url: string }[],
  flash: { bound?: boolean; gbound?: boolean; lbound?: boolean; csbound?: boolean } = {},
): string {
  const t = T[lang];
  const okFlash = flash.bound ? t.flash_bound_ok
    : flash.gbound ? t.flash_gbound_ok
    : flash.lbound ? t.flash_lbound_ok
    : flash.csbound ? t.flash_csbound_ok
    : "";
  const flashHtml = okFlash
    ? `<p class="alert alert--success" role="status">${okFlash}</p>`
    : "";
  const formsHtml = forms.length
    ? `<ul>${forms.map((f) => `<li>${linkOrText(f.url, f.title)}</li>`).join("")}</ul>`
    : `<p class="empty-state">${t.forms_none}</p>`;
  return `${documentStart(lang, h(courseName), UI_CSS)}
<body style="font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">
<header class="topbar"><div>${langToggle(`/me/${encodeURIComponent(courseId)}`, lang)}</div><div class="topbar__actions"><a href="/me">${t.acct_heading}</a><a href="/logout">${t.logout}</a></div></header>
<div class="identity"><h1>${h(courseName)}</h1><p class="identity__meta">${t.student_id}：<b>${h(nycu.id)}</b>${nycu.name ? ` · ${h(nycu.name)}` : ""}</p></div>
<p style="color:#555">${t.prejoin_intro}</p>
${flashHtml}
<div class="account-grid" aria-label="${t.acct_heading}">
${accountStatusCard(t, t.github, binding?.github_login, "/auth/github/start", t.bind_action, t.help_account_binding)}
${accountStatusCard(t, t.google, binding?.google_email, "/auth/google/start", t.bind_google_action, t.help_account_binding)}
${accountStatusCard(t, t.line, binding?.line_name, "/auth/line/start", t.bind_line_action, t.help_account_binding)}
${accountStatusCard(t, t.cs, binding?.cs_account, "/auth/cs/start", t.bind_cs_action, t.help_account_binding)}
</div>
<h2 class="with-help">${t.forms_student_heading}${helpHint(t.help_forms, t.help_label)}</h2>
${formsHtml}
${legalFooter(t)}
${uiEnhancements(t)}
</body></html>`;
}

export interface PeerEvalPageOpts {
  lang: Lang;
  courseId: string;
  studentId: string;
  ownGroup: string | null;
  groups: ProjectGroup[];
  votes: Record<string, string>;
  minVotes: number;
  due: string | null;
  refUrl?: string | null;
  readOnly: boolean;
  state?: "before" | "open" | "closed";
  saved?: boolean;
}

// Student peer-eval form: one row per group (own group already filtered out by
// the caller, filtered again here defensively), 7 grade buttons per row.
export function peerEvalPage(o: PeerEvalPageOpts): string {
  const t = T[o.lang];
  const groups = o.groups.filter((g) => g.group_id !== o.ownGroup);
  const rated = groups.filter((g) => o.votes[g.group_id] && GRADES.includes(o.votes[g.group_id])).length;
  const banner = o.state === "before" ? t.peereval_not_open
    : o.readOnly ? t.peereval_closed : "";
  const dueTxt = o.due ? `${t.peereval_due}：${h(fmtTime(o.due))}` : t.peereval_no_due;
  // Only render an http(s) link (defence-in-depth; the handler already filters).
  const refOk = !!o.refUrl && /^https?:\/\//i.test(o.refUrl);
  const rows = groups.map((g) => {
    const cur = o.votes[g.group_id] ?? "";
    const btns = GRADES.map((gr) =>
      `<button type="button" class="pe-g${gr === cur ? " pe-sel" : ""}" data-grade="${h(gr)}" aria-pressed="${gr === cur}"${o.readOnly ? " disabled" : ""}>${h(gr)}</button>`).join("");
    return `<section class="pe-row" data-group="${h(g.group_id)}" data-grade="${h(cur)}"><h3>${h(g.group_id)}</h3><p class="pe-title">${h(g.title)}</p><div class="pe-grades">${btns}</div></section>`;
  }).join("\n");
  // Condensed bilingual grading guidance, collapsible (open by default) so it
  // sits atop the form without pushing every group off-screen on mobile.
  const guide = `<details class="pe-guide" open><summary>${t.peereval_guide_heading}</summary>
<div class="pe-guide__body">
<p>${t.peereval_guide_basis}</p>
<ol><li>${t.peereval_guide_p1}</li><li>${t.peereval_guide_p2}</li><li>${t.peereval_guide_p3}</li><li>${t.peereval_guide_p4}</li></ol>
<p>${t.peereval_guide_encourage.replace("{n}", String(Number(o.minVotes) || 0))}</p>
<p class="pe-guide__h">${t.peereval_guide_grades_heading}</p>
<ul><li>${t.peereval_guide_grade_a}</li><li>${t.peereval_guide_grade_b}</li><li>${t.peereval_guide_grade_c}</li><li>${t.peereval_guide_grade_d}</li></ul>
<p class="pe-guide__note">${t.peereval_guide_shrink}</p>
</div></details>`;
  const css = `.pe-ref{margin:.5rem 0 .9rem;padding:.6rem .8rem;border-radius:8px;background:var(--surface-soft);border:1px solid var(--line)}.pe-ref a{font-weight:600}
.pe-guide{margin:.6rem 0 1rem;border:1px solid var(--line);border-radius:8px;background:var(--surface-soft)}
.pe-guide>summary{padding:.6rem .8rem;font-weight:600;cursor:pointer}
.pe-guide__body{padding:0 .9rem .85rem}.pe-guide__body ol,.pe-guide__body ul{margin:.4rem 0;padding-left:1.3rem}.pe-guide__body li{margin:.3rem 0}
.pe-guide__h{margin:.7rem 0 .2rem;font-weight:600}.pe-guide__note{margin:.7rem 0 0;color:var(--muted);font-size:.9rem}
.pe-bar{position:sticky;top:0;z-index:5;background:var(--surface);border-bottom:1px solid var(--line);padding:.6rem 0;font-weight:600}
.pe-banner{padding:.6rem .8rem;border-radius:8px;background:var(--warning-soft);margin:.75rem 0}
.pe-row{padding:.9rem 0;border-bottom:1px solid var(--line)}.pe-row h3{margin:0}.pe-title{margin:.2rem 0 .6rem;color:var(--muted)}
.pe-grades{display:grid;grid-template-columns:repeat(auto-fit,minmax(3.2rem,1fr));gap:.4rem}
.pe-g{min-height:46px;background:#fff;color:var(--brand);border-color:var(--line)}.pe-g:hover{background:var(--surface-soft);color:var(--brand-hover)}
.pe-g.pe-sel,.pe-g.pe-sel:hover{background:var(--brand);color:#fff}.pe-g:disabled{opacity:.6;cursor:default}`;
  const script = `<script>(function(){var min=${Number(o.minVotes) || 0};var rows=document.querySelectorAll('.pe-row');var cnt=document.getElementById('pe-count');
function upd(){var n=0;rows.forEach(function(r){if(r.dataset.grade)n++;});cnt.textContent=n;}
rows.forEach(function(r){r.addEventListener('click',function(e){var b=e.target.closest('.pe-g');if(!b||b.disabled)return;var on=b.classList.contains('pe-sel');
r.querySelectorAll('.pe-g').forEach(function(x){x.classList.remove('pe-sel');x.setAttribute('aria-pressed','false');});
if(on){r.dataset.grade='';}else{b.classList.add('pe-sel');b.setAttribute('aria-pressed','true');r.dataset.grade=b.dataset.grade;}upd();});});
var save=document.getElementById('pe-save');if(save)save.addEventListener('click',function(){var v=[];rows.forEach(function(r){if(r.dataset.grade)v.push({group_id:r.dataset.group,grade:r.dataset.grade});});
save.disabled=true;fetch(location.pathname+'/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({votes:v})}).then(function(res){if(res.ok){location.href=res.url;}else{save.disabled=false;alert('Error '+res.status);}}).catch(function(){save.disabled=false;});});
upd();})();</script>`;
  return `${documentStart(o.lang, h(t.peereval_title), UI_CSS)}
<style>${css}</style>
<body>
<header class="topbar"><div>${langToggle(`/me/peereval/${encodeURIComponent(o.courseId)}`, o.lang)}</div><div class="topbar__actions"><a href="/me">${t.acct_heading}</a><a href="/logout">${t.logout}</a></div></header>
<h1>${h(t.peereval_title)}</h1>
<p class="identity__meta">${t.student_id}：<b>${h(o.studentId)}</b> · ${dueTxt}</p>
${o.saved ? `<p class="alert alert--success" role="status">${t.peereval_saved}</p>` : ""}
${banner ? `<p class="pe-banner" role="status">${banner}</p>` : ""}
<p>${t.peereval_intro}</p>
${refOk ? `<p class="pe-ref"><a href="${h(o.refUrl!)}" target="_blank" rel="noopener noreferrer">📄 ${h(t.peereval_ref)}</a></p>` : ""}
${guide}
<div class="pe-bar" aria-live="polite">${t.peereval_progress} <span id="pe-count">${rated}</span>／${t.peereval_progress_of} ${Number(o.minVotes) || 0}</div>
${groups.length ? rows : `<p class="empty-state">${t.peereval_none}</p>`}
${o.readOnly ? "" : `<p><button type="button" id="pe-save">${t.peereval_save}</button></p><p class="field-hint">${t.peereval_hint}</p>`}
${script}
</body></html>`;
}

// datetime-local value for a stored ISO time (Taipei wall clock), or "".
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return m ? m[1] : "";
}

export interface PeerEvalAdminOpts {
  lang: Lang;
  courseId: string;
  aggs: GroupAgg[];
  groups: { group_id: string; title: string }[];
  config: PeerEvalConfig;
  incompleteCount: number;
  participation: { enrolled: number; voted: number; complete: number; totalVotes: number };
  saved?: boolean;
}

// Instructor view: per-group aggregate + round config + CSV link.
export function peerEvalAdminPage(o: PeerEvalAdminOpts): string {
  const t = T[o.lang];
  const base = `/c/${encodeURIComponent(o.courseId)}/admin`;
  const titles = new Map(o.groups.map((g) => [g.group_id, g.title]));
  const rows = o.aggs.map((a) => {
    const dist = GRADES.map((g) => `${h(g)}:${h(a.distribution[g] ?? 0)}`).join(" ");
    return `<tr><td>${h(a.group_id)}</td><td>${h(titles.get(a.group_id) ?? "")}</td><td>${h(a.count)}</td><td>${h(a.average)}</td><td>${h(a.shrunk)}</td><td>${dist}</td></tr>`;
  }).join("\n");

  // ── visualization: participation + score ranking (shrunk) + distribution ──
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const pts = Object.values(GRADE_POINTS);
  const lo = Math.min(...pts), hi = Math.max(...pts); // 70..100
  const gColor: Record<string, string> = {
    "A+": "#15803d", A: "#22c55e", "A-": "#84cc16", "B+": "#eab308", B: "#f59e0b", "B-": "#f97316", C: "#ef4444",
  };
  const barPct = (x: number) => (hi > lo ? Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100)) : 0);
  // Ranked high→low by shrunk score; shows every stored vote, incl. raters below the minimum.
  const ranked = [...o.aggs].sort((a, b) => b.shrunk - a.shrunk || a.group_id.localeCompare(b.group_id, undefined, { numeric: true }));
  const p = o.participation;
  const complPct = p.enrolled > 0 ? Math.round((p.complete / p.enrolled) * 100) : 0;
  const legend = GRADES.map((g) => `<span><i style="background:${gColor[g]}"></i>${h(g)}</span>`).join("");
  const rankRows = ranked.map((a, i) => {
    const title = titles.get(a.group_id) ?? "";
    const dist = a.count > 0
      ? GRADES.map((g) => { const n = a.distribution[g] ?? 0; return n > 0 ? `<i style="width:${r1((n / a.count) * 100)}%;background:${gColor[g]}" title="${h(g)}:${h(n)}"></i>` : ""; }).join("")
      : "";
    return `<div class="pv-row"><div class="pv-rank">${i + 1}</div><div class="pv-name"><b>${h(a.group_id)}</b> <span>${h(title)}</span></div><div class="pv-barwrap"><div class="pv-score"><i style="width:${r1(barPct(a.shrunk))}%"></i><em>${h(a.shrunk)}（${h(a.count)}）</em></div><div class="pv-dist" aria-hidden="true">${dist}</div></div></div>`;
  }).join("");
  const vizCss = `.pv{margin:1rem 0 1.6rem}.pv h2{margin:0 0 .5rem}
.pv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(7rem,1fr));gap:.6rem;margin:.5rem 0}
.pv-stat{background:var(--surface-soft);border:1px solid var(--line);border-radius:8px;padding:.55rem .7rem}
.pv-stat b{display:block;font-size:1.4rem;line-height:1.15}.pv-stat span{color:var(--muted);font-size:.82rem}
.pv-prog{height:10px;background:var(--surface-soft);border:1px solid var(--line);border-radius:6px;overflow:hidden;margin:.2rem 0}
.pv-prog i{display:block;height:100%;background:var(--brand)}
.pv-axis{color:var(--muted);font-size:.8rem;margin:.25rem 0 .5rem}
.pv-leg{display:flex;flex-wrap:wrap;gap:.6rem;margin:.3rem 0 .6rem;font-size:.8rem;color:var(--muted)}
.pv-leg span{display:inline-flex;align-items:center;gap:.25rem}.pv-leg i{width:.7rem;height:.7rem;border-radius:2px}
.pv-row{display:grid;grid-template-columns:2.2rem minmax(6rem,13rem) 1fr;gap:.5rem;align-items:center;padding:.3rem 0;border-bottom:1px solid var(--line)}
.pv-rank{color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
.pv-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pv-name span{color:var(--muted);font-size:.8rem}
.pv-barwrap{display:flex;flex-direction:column;gap:3px;min-width:0}
.pv-score{position:relative;height:18px;background:var(--surface-soft);border-radius:4px;overflow:hidden}
.pv-score i{display:block;height:100%;background:var(--brand)}
.pv-score em{position:absolute;right:.4rem;top:0;line-height:18px;font-style:normal;font-size:.78rem;font-variant-numeric:tabular-nums}
.pv-dist{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--surface-soft)}.pv-dist i{display:block;height:100%}`;
  const viz = `<style>${vizCss}</style>
<section class="pv">
<h2>${h(t.pv_participation)}</h2>
<div class="pv-stats">
<div class="pv-stat"><b>${h(p.enrolled)}</b><span>${h(t.pv_enrolled)}</span></div>
<div class="pv-stat"><b>${h(p.voted)}</b><span>${h(t.pv_participated)}</span></div>
<div class="pv-stat"><b>${h(p.complete)}</b><span>${h(t.pv_completed.replace("{n}", String(o.config.min_votes)))}</span></div>
<div class="pv-stat"><b>${h(p.totalVotes)}</b><span>${h(t.pv_total_votes)}</span></div>
</div>
<div class="pv-prog" role="progressbar" aria-valuenow="${complPct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${complPct}%"></i></div>
<p class="pv-axis">${h(t.pv_completion)} ${complPct}%（${h(p.complete)}/${h(p.enrolled)}）</p>
</section>
<section class="pv">
<h2>${h(t.pv_ranking)}</h2>
<p class="pv-axis">${h(t.pv_note.replace("{lo}", String(lo)).replace("{hi}", String(hi)))}</p>
<div class="pv-leg">${legend}</div>
${o.aggs.length ? rankRows : ""}
</section>`;

  return `${documentStart(o.lang, h(t.peereval_admin_title), UI_CSS)}
<body>
<p style="font-size:.9em"><a href="${base}">← ${h(o.courseId)} ${h(t.peereval_admin_back)}</a></p>
<h1>${h(t.peereval_admin_title)}</h1>
${o.saved ? `<p class="alert alert--success" role="status">${h(t.peereval_admin_saved)}</p>` : ""}
${viz}
<p>${h(t.peereval_admin_incomplete.replace("{n}", String(o.incompleteCount)))}</p>
<p><a href="${base}/peereval.csv">⬇ ${h(t.peereval_admin_csv)}</a></p>
<table class="mobile-card-table" border="1" cellpadding="6" cellspacing="0">
<thead><tr><th>${h(t.peereval_admin_th_group)}</th><th>${h(t.peereval_admin_th_title)}</th><th>${h(t.peereval_admin_th_count)}</th><th>${h(t.peereval_admin_th_avg)}</th><th>${h(t.peereval_admin_th_shrunk)}</th><th>${h(t.peereval_admin_th_dist)}</th></tr></thead>
<tbody>${rows}</tbody></table>
<h2>${h(t.peereval_admin_config)}</h2>
<form method="POST" action="${base}/peereval/config" style="max-width:none">
<label>${h(t.peereval_admin_open_at)} <input type="datetime-local" name="open_at" value="${h(toLocalInput(o.config.open_at))}"></label>
<label>${h(t.peereval_admin_due_at)} <input type="datetime-local" name="due_at" value="${h(toLocalInput(o.config.due_at))}"></label>
<label>${h(t.peereval_admin_min_votes)} <input type="number" min="0" name="min_votes" value="${h(o.config.min_votes)}"></label>
<label>${h(t.peereval_admin_ref_url)} <input type="url" name="ref_url" value="${h(o.config.ref_url ?? "")}" placeholder="https://…"></label>
<p class="muted text-small">${h(t.peereval_admin_tz)}</p>
<button type="submit">${h(t.peereval_admin_save)}</button>
</form>
</body></html>`;
}
