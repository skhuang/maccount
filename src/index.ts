import { Env, isAdmin, nycuConfig, csConfig } from "./env";
import {
  SessionData,
  signSession,
  verifySession,
  setCookie,
  clearCookie,
  readCookie,
} from "./session";
import { randomState } from "./util";
import { nycuAuthorizeUrl, exchangeNycuCode, fetchNycuUser } from "./oauth/nycu";
import {
  githubAuthorizeUrl, exchangeGithubCode, fetchGithubUser, inviteOrgMember,
  addTeamMembership, removeTeamMembership, removeOrgMember,
  listOrgMembers, listPendingOrgInvites,
} from "./oauth/github";
import {
  googleAuthorizeUrl, exchangeGoogleCode, fetchGoogleUser, refreshGoogleAccessToken,
  DEFAULT_GOOGLE_SCOPE,
} from "./oauth/google";
import { lineAuthorizeUrl, linePkceChallenge, exchangeLineCode, verifyLineIdToken } from "./oauth/line";
import { csAuthorizeUrl, exchangeCsCode, fetchCsUser } from "./oauth/cs";
import {
  shareFileWithUser, asDriveRole, scopeHasFullDrive, scopeHasGroupMember,
  parseDriveFileId, STAFF_GOOGLE_SCOPE,
} from "./oauth/drive";
import { createGoogleForm } from "./oauth/google_forms";
import { syncGoogleGroupMembers } from "./oauth/groups";
import { inviteToClassroom, parseClassroomId } from "./oauth/classroom";
import { encryptSecret, decryptSecret } from "./crypto";
import {
  upsertBinding,
  upsertGoogleBinding,
  upsertManualGoogleEmail,
  updateBindingContact,
  getGoogleTokenRow,
  listBindings,
  deleteBinding,
  getBinding,
  getBindingByGithubId,
  getBindingByGithubLogin,
  getBindingByGoogleSub,
  getBindingByGoogleEmail,
  orgBindingView,
  GithubConflictError,
  GoogleConflictError,
  upsertLineBinding,
  getBindingByLineSub,
  LineConflictError,
  upsertCsBinding,
  CsConflictError,
} from "./db/bindings";
import { allowedReturn, allowedOrigin, mintAppToken, verifyAppToken } from "./app_sso";
import {
  upsertGrades, listGradesFor, listGradesForProblem, listGradesForStudentAssignment, GradeInput,
  setAssignmentVisibility, listGradesForAssignment, listAssignmentsForCourse,
  setScoreboardVisible, getAssignmentMeta, setAssignmentWindow,
  listAssignmentWindows, listGradesForAssignmentAllCourses,
} from "./db/grades";
import { buildScoreboard, scoreboardCsv } from "./scoreboard";
import {
  enqueueRequest, claimNextRequest, finishRequest, listRequests, PROVISION_ACTIONS, isWriteAction,
} from "./db/provision";
import {
  listStaff, addStaff, removeStaff, isStaffAnywhere, isStaffMember, coursesForStaff,
} from "./db/staff";
import { listCourses, getCourse, getCourseByMoodleId, upsertCourse, type CourseRow } from "./db/courses";
import {
  listCourseForms, listFormsForCourses, addCourseForm, removeCourseForm,
} from "./db/forms";
import {
  bulkEnroll, replaceEnrollments, enrollmentCount, listEnrolledWithBinding, listEnrollments,
  coursesForStudent, studentIdsForMoodleEmail, isEnrolled, type EnrolledStudent,
} from "./db/enrollments";
import { replaceGroups, upsertGroups, listGroups, groupForStudent, getVotesByRater, replaceVotesByRater, getConfig, setConfig, listVotesForCourse } from "./db/peereval";
import { isValidGrade, windowState, aggregatePeerEval } from "./peereval";
import { toCsv, toRosterCsv, toPeerEvalCsv, toGithubAccessCsv, type GithubAccessRow } from "./csv";
import {
  adminPage, adminHomePage, bindingsPage, orgMembersPage, dashboardPage, examPage, coursePrejoinPage,
  peerEvalPage, peerEvalAdminPage, privacyPage, termsPage, scoreboardPage, provisionPage, studentScoreboardPage,
} from "./html";
import { pickLang, langCookie } from "./i18n";
import { accountLoginChooserPage, appLoginChooserPage } from "./ui/app_login";

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === "/auth/nycu/start") return await startNycu(req, env, url);
      if (p === "/auth/nycu/callback") return await nycuCallback(req, env, url);
      if (p === "/auth/github/start") return await startGithub(req, env);
      if (p === "/auth/github/login") return await startOAuthLogin(req, env, url, "github");
      if (p === "/auth/github/callback") return await githubCallback(req, env, url);
      if (p === "/auth/google/start") return await startGoogle(req, env, url);
      if (p === "/auth/google/login") return await startOAuthLogin(req, env, url, "google");
      if (p === "/auth/google/callback") return await googleCallback(req, env, url);
      if (p === "/auth/line/start") return await startLine(req, env, url, "bind");
      if (p === "/auth/line/login") return await startLine(req, env, url, "login");
      if (p === "/auth/line/callback") return await lineCallback(req, env, url);
      if (p === "/auth/cs/start") return await startCs(req, env, url, "bind");
      if (p === "/auth/cs/login") return await startCs(req, env, url, "login");
      if (p === "/auth/cs/callback") return await csCallback(req, env, url);
      if (p === "/auth/app/start") return await startApp(req, env, url);
      if (p === "/api/app/verify" && req.method === "OPTIONS") return appVerifyPreflight(req, env);
      if (p === "/api/app/verify" && req.method === "POST") return await verifyApp(req, env);
      if (p === "/privacy" && req.method === "GET") return publicPage(privacyPage(pickLang(url, req.headers.get("Cookie"))));
      if (p === "/terms" && req.method === "GET") return publicPage(termsPage(pickLang(url, req.headers.get("Cookie"))));
      if (p === "/login" && req.method === "GET") {
        const lang = pickLang(url, req.headers.get("Cookie"));
        const next = safeNext(url.searchParams.get("next")) ?? "";
        return new Response(accountLoginChooserPage(lang, next), {
          headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
        });
      }
      if (p === "/logout") return logout(req, url);
      if (p === "/me" && req.method === "GET") return await mePage(req, env, url);
      const esb = p.match(/^\/me\/exam\/([A-Za-z0-9._-]+)\/scoreboard$/);
      if (esb && req.method === "GET") return await meExamScoreboard(req, env, url, esb[1]);
      const em = p.match(/^\/me\/exam\/([A-Za-z0-9._-]+)$/);
      if (em && req.method === "GET") return await meExam(req, env, url, em[1]);
      const pes = p.match(/^\/me\/peereval\/([A-Za-z0-9_-]+)\/submit$/);
      if (pes && req.method === "POST") return await peerEvalSubmit(req, env, url, pes[1]);
      const pe = p.match(/^\/me\/peereval\/([A-Za-z0-9_-]+)$/);
      if (pe && req.method === "GET") return await peerEvalForm(req, env, url, pe[1]);
      const mc = p.match(/^\/me\/([A-Za-z0-9_-]+)$/);
      if (mc && req.method === "GET") return await meCourse(req, env, url, mc[1]);
      if (p === "/api/provision/claim" && req.method === "POST") return await provisionClaim(req, env);
      if (p === "/api/provision/result" && req.method === "POST") return await provisionResult(req, env);
      if (p === "/api/grades/ingest" && req.method === "POST")
        return await gradesIngest(req, env);
      if (p === "/api/assignment-visibility" && req.method === "POST")
        return await assignmentVisibility(req, env);
      if (p === "/api/roster" && req.method === "GET") return await apiRoster(req, env);
      if (p === "/api/courses" && req.method === "GET") return await apiCourses(req, env, url);
      if (p === "/api/enrolled" && req.method === "GET") return await apiEnrolled(req, env, url);
      if (p === "/api/resolve-google" && req.method === "GET")
        return await apiResolveGoogle(req, env, url);
      if (p === "/api/resolve-github" && req.method === "GET")
        return await apiResolveGithub(req, env, url);
      if (p === "/api/resolve-line" && req.method === "GET")
        return await apiResolveLine(req, env, url);
      if (p === "/api/grades" && req.method === "GET") return await apiGrades(req, env, url);
      if (p === "/api/scoreboard" && req.method === "GET") return await apiScoreboard(req, env, url);
      if (p === "/api/enrollments/ingest" && req.method === "POST")
        return await enrollmentsIngest(req, env);
      if (p === "/api/groups/ingest" && req.method === "POST") return await groupsIngest(req, env);
      if (p === "/admin" && req.method === "GET") return await adminHome(req, env, url);
      if (p === "/admin/github.csv" && req.method === "GET") return await adminGithubCsv(req, env);
      if (p === "/admin/bindings" && req.method === "GET") return await adminBindings(req, env, url);
      if (p === "/admin/bindings/edit" && req.method === "POST") return await adminBindingEdit(req, env);
      if (p === "/admin/bindings/delete" && req.method === "POST") return await adminBindingDelete(req, env);
      if (p === "/admin/courses" && req.method === "POST") return await courseUpsert(req, env);
      if (p === "/admin/manual-bind" && req.method === "POST") return await adminManualBind(req, env);
      const om = p.match(/^\/admin\/org\/([A-Za-z0-9_.-]+)$/);
      if (om && req.method === "GET") return await adminOrgView(req, env, url, om[1]);
      const cm = p.match(/^\/c\/([A-Za-z0-9_-]+)\/admin(\/[A-Za-z0-9._/-]*)?$/);
      if (cm) return await courseAdminRouter(req, env, url, cm[1], cm[2] ?? "");
      return new Response("Not found", { status: 404 });
    } catch (e) {
      // Log detail server-side; return a generic message so upstream status codes
      // and raw D1 errors don't leak to clients. Clear any in-flight session cookie.
      console.error("maccount error:", (e as Error).message);
      return new Response("Internal error", {
        status: 500,
        headers: { "Set-Cookie": clearCookie() },
      });
    }
  },
};

function publicPage(html: string): Response {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function redirect(location: string, cookie?: string | string[]): Response {
  const headers = new Headers({ Location: location });
  if (cookie) for (const c of Array.isArray(cookie) ? cookie : [cookie]) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

// A safe post-login redirect target: only our own protected GET pages, so
// `?next=` can't be used as an open redirect.
function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  let url: URL;
  try { url = new URL(next, "https://maccount.invalid"); } catch { return null; }
  const allowed = url.pathname === "/me" || url.pathname === "/admin" ||
    /^\/me\/[A-Za-z0-9._/-]+$/.test(url.pathname) ||
    /^\/me\/peereval\/[A-Za-z0-9_-]+$/.test(url.pathname) ||
    /^\/admin\/[A-Za-z0-9._/-]+$/.test(url.pathname) ||
    /^\/c\/[A-Za-z0-9_-]+\/admin(?:\/[A-Za-z0-9._/-]+)?$/.test(url.pathname);
  return allowed ? url.pathname + url.search : null;
}

function loginChooserRedirect(req: Request): Response {
  const url = new URL(req.url);
  const next = req.method === "GET" ? safeNext(url.pathname + url.search) : null;
  return redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login", clearCookie());
}

// Single entry point: log in with NYCU. The landing dashboard (/me) is where a
// user then binds GitHub, sees grades, or (if admin) reaches admin functions.
async function startNycu(req: Request, env: Env, url: URL): Promise<Response> {
  const nstate = randomState();
  const session: SessionData = { exp: Date.now() + TTL_MS, nstate };
  // Carry an intended destination (e.g. a prospective student opening
  // /me/<course_id> before logging in) through the OAuth flow.
  const next = safeNext(url.searchParams.get("next"));
  if (next) session.next = next;
  // Carry a pending relying-app SSO return (stashed by /auth/app/start in a
  // pre-login session) through the NYCU leg — otherwise nycuCallback's
  // postLoginDestination never fires and the app never gets its token.
  const prev = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (prev?.app_return) session.app_return = prev.app_return;
  const token = await signSession(session, env.SESSION_SECRET);
  const redirectUri = `${env.PUBLIC_BASE_URL}/auth/nycu/callback`;
  // Carry a language choice from the static landing page through the OAuth flow.
  const cookies = [setCookie(token)];
  const lang = url.searchParams.get("lang");
  if (lang === "en" || lang === "zh") cookies.push(langCookie(lang));
  const forceLogin = url.searchParams.get("prompt") === "login"; // logout→switch
  return redirect(nycuAuthorizeUrl(nycuConfig(env), redirectUri, nstate, forceLogin), cookies);
}

async function nycuCallback(req: Request, env: Env, url: URL): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  // NYCU returned an OAuth error (e.g. invalid_scope, access_denied) instead of a code.
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectDone(env, "err", `nycu_${oauthError}`);
  if (!session || !session.nstate || session.nstate !== state || !code) {
    return recoverLogin(env, session);
  }
  const cfg = nycuConfig(env);
  const redirectUri = `${env.PUBLIC_BASE_URL}/auth/nycu/callback`;
  const accessToken = await exchangeNycuCode(cfg, code, redirectUri);
  const user = await fetchNycuUser(cfg, accessToken);

  // Logged in. Admin-ness is derived from ADMIN_IDS at each admin request — no
  // separate login. Land on the intended page (validated) or the dashboard.
  const loggedIn: SessionData = { exp: Date.now() + TTL_MS, nycu: user };
  const appDest = await postLoginDestination(env, user.id, session.app_return);
  if (appDest) return appDest;
  const dest = safeNext(session.next) ?? "/me";
  return redirect(dest, setCookie(await signSession(loggedIn, env.SESSION_SECRET)));
}

// Bind GitHub, started from the logged-in dashboard (not chained off NYCU login).
async function startGithub(req: Request, env: Env): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const gstate = randomState();
  const next: SessionData = { exp: Date.now() + TTL_MS, nycu: s.nycu, gstate };
  const token = await signSession(next, env.SESSION_SECRET);
  const ghUrl = githubAuthorizeUrl(
    env.GITHUB_CLIENT_ID,
    `${env.PUBLIC_BASE_URL}/auth/github/callback`,
    gstate,
  );
  return redirect(ghUrl, setCookie(token));
}

// "Sign in with GitHub / Google" — an alternative to NYCU login for users who
// already bound that account. Unlike the bind flow, it needs NO existing
// session: it sets only a CSRF state, and the shared callback detects login
// mode by the absence of `nycu` in the session, then resolves the binding back
// to its NYCU identity. Google login requests just identity (no Drive/offline).
async function startOAuthLogin(
  req: Request, env: Env, url: URL, provider: "github" | "google",
): Promise<Response> {
  const state = randomState();
  const session: SessionData =
    provider === "github"
      ? { exp: Date.now() + TTL_MS, gstate: state }
      : { exp: Date.now() + TTL_MS, gostate: state, googleMode: "login" };
  const next = safeNext(url.searchParams.get("next"));
  if (next) session.next = next;
  // Carry a pending relying-app SSO return through this alternate-login leg too
  // (see startNycu) — so github/google login also returns to the app.
  const prev = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (prev?.app_return) session.app_return = prev.app_return;
  const cookies = [setCookie(await signSession(session, env.SESSION_SECRET))];
  const lang = url.searchParams.get("lang");
  if (lang === "en" || lang === "zh") cookies.push(langCookie(lang));
  const authUrl =
    provider === "github"
      ? githubAuthorizeUrl(env.GITHUB_CLIENT_ID, `${env.PUBLIC_BASE_URL}/auth/github/callback`, state)
      : googleAuthorizeUrl(
          googleClient(env, "login").id,
          `${env.PUBLIC_BASE_URL}/auth/google/callback`,
          state,
          "openid email",
          { offline: false },
        );
  return redirect(authUrl, cookies);
}

function lineConfig(env: Env) {
  const channelId = env.LINE_CHANNEL_ID?.trim();
  const channelSecret = env.LINE_CHANNEL_SECRET?.trim();
  if (!channelId || !channelSecret) throw new Error("LINE Login is not configured");
  return { channelId, channelSecret, redirectUri: `${env.PUBLIC_BASE_URL}/auth/line/callback` };
}

async function startLine(req: Request, env: Env, url: URL, mode: "bind" | "login"): Promise<Response> {
  const existing = mode === "bind" ? await requireLogin(req, env) : null;
  if (existing instanceof Response) return existing;
  const state = randomState();
  const nonce = randomState();
  const verifier = randomState() + randomState();
  const session: SessionData = {
    exp: Date.now() + TTL_MS,
    listate: state,
    linonce: nonce,
    liverifier: verifier,
    ...(existing ? { nycu: existing.nycu } : {}),
  };
  const next = safeNext(url.searchParams.get("next"));
  if (mode === "login" && next) session.next = next;
  const prev = mode === "login" ? await verifySession(readCookie(req), env.SESSION_SECRET, Date.now()) : null;
  if (prev?.app_return) session.app_return = prev.app_return;
  const challenge = await linePkceChallenge(verifier);
  const cookies = [setCookie(await signSession(session, env.SESSION_SECRET))];
  const lang = url.searchParams.get("lang");
  if (lang === "en" || lang === "zh") cookies.push(langCookie(lang));
  return redirect(lineAuthorizeUrl(lineConfig(env), state, nonce, challenge), cookies);
}

async function lineCallback(req: Request, env: Env, url: URL): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectDone(env, "err", `line_${oauthError}`);
  if (!session?.listate || session.listate !== state || !session.linonce || !session.liverifier || !code) {
    return recoverLogin(env, session);
  }
  const cfg = lineConfig(env);
  const idToken = await exchangeLineCode(cfg, code, session.liverifier);
  const line = await verifyLineIdToken(cfg.channelId, idToken, session.linonce);
  if (!session.nycu) {
    const binding = await getBindingByLineSub(env.DB, line.sub);
    if (!binding) return redirectDone(env, "err", "line_not_bound");
    const appDest = await postLoginDestination(env, binding.nycu_id, session.app_return);
    if (appDest) return appDest;
    return redirect(safeNext(session.next) ?? "/me", setCookie(await signSession(
      { exp: Date.now() + TTL_MS, nycu: { id: binding.nycu_id, name: binding.nycu_name ?? binding.nycu_id } },
      env.SESSION_SECRET,
    )));
  }
  try {
    await upsertLineBinding(env.DB, {
      nycu_id: session.nycu.id,
      nycu_name: session.nycu.name,
      line_sub: line.sub,
      line_name: line.name,
      now: new Date(Date.now()).toISOString(),
    });
  } catch (error) {
    if (error instanceof LineConflictError) return redirect("/me?error=line_already_bound");
    throw error;
  }
  return redirect("/me?lbound=1");
}

async function startCs(req: Request, env: Env, url: URL, mode: "bind" | "login"): Promise<Response> {
  const existing = mode === "bind" ? await requireLogin(req, env) : null;
  if (existing instanceof Response) return existing;
  const state = randomState();
  const session: SessionData = {
    exp: Date.now() + TTL_MS,
    csstate: state,
    ...(existing ? { nycu: existing.nycu } : {}),
  };
  const next = safeNext(url.searchParams.get("next"));
  if (mode === "login" && next) session.next = next;
  const prev = mode === "login" ? await verifySession(readCookie(req), env.SESSION_SECRET, Date.now()) : null;
  if (prev?.app_return) session.app_return = prev.app_return;
  const cookies = [setCookie(await signSession(session, env.SESSION_SECRET))];
  const lang = url.searchParams.get("lang");
  if (lang === "en" || lang === "zh") cookies.push(langCookie(lang));
  const redirectUri = `${env.PUBLIC_BASE_URL}/auth/cs/callback`;
  return redirect(csAuthorizeUrl(csConfig(env), redirectUri, state), cookies);
}

async function csCallback(req: Request, env: Env, url: URL): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectDone(env, "err", `cs_${oauthError}`);
  if (!session?.csstate || session.csstate !== state || !code) {
    return recoverLogin(env, session);
  }
  const cfg = csConfig(env);
  const redirectUri = `${env.PUBLIC_BASE_URL}/auth/cs/callback`;
  const accessToken = await exchangeCsCode(cfg, code, redirectUri);
  const cs = await fetchCsUser(cfg, accessToken);
  const now = new Date(Date.now()).toISOString();

  if (!session.nycu) {
    // LOGIN mode: CS OIDC carries the 學號 → open a session directly (like NYCU)
    // AND record the cs binding. source stays 'nycu' by design — CS is an
    // NYCU-family authoritative SSO (the source marker is SSO vs manual vs moodle).
    try {
      await upsertCsBinding(env.DB, {
        nycu_id: cs.student_id, nycu_name: cs.name, cs_sub: cs.sub, cs_account: cs.account, now,
      });
    } catch (error) {
      if (error instanceof CsConflictError) return redirectDone(env, "err", "cs_already_bound");
      throw error;
    }
    const appDest = await postLoginDestination(env, cs.student_id, session.app_return);
    if (appDest) return appDest;
    return redirect(safeNext(session.next) ?? "/me", setCookie(await signSession(
      { exp: Date.now() + TTL_MS, nycu: { id: cs.student_id, name: cs.name } },
      env.SESSION_SECRET,
    )));
  }
  // BIND mode: attach CS to the current logged-in student. Reject if the CS
  // account's 學號 differs from the session's (avoid binding someone else's).
  if (cs.student_id !== session.nycu.id) return redirect("/me?error=cs_id_mismatch");
  try {
    await upsertCsBinding(env.DB, {
      nycu_id: session.nycu.id, nycu_name: session.nycu.name, cs_sub: cs.sub, cs_account: cs.account, now,
    });
  } catch (error) {
    if (error instanceof CsConflictError) return redirect("/me?error=cs_already_bound");
    throw error;
  }
  return redirect("/me?csbound=1");
}

// ── relying-app SSO (B1): GET /auth/app/start?app=&return= ────────────────
async function providersFor(env: Env, nycu_id: string): Promise<{ github: boolean; google: boolean; line: boolean }> {
  const b = await getBinding(env.DB, nycu_id);
  return { github: !!b?.github_id, google: !!b?.google_sub, line: !!b?.line_sub };
}

async function appTokenRedirect(env: Env, nycu_id: string, app: string, ret: string): Promise<Response> {
  const providers = await providersFor(env, nycu_id);
  const token = await mintAppToken(env, { sub: nycu_id, providers, aud: app });
  const sep = ret.includes("#") ? "&" : "#";
  // Build the 302 with an explicit Location header (NOT Response.redirect, which
  // can normalize/strip the URL fragment we deliver the token in).
  return new Response(null, { status: 302,
    headers: new Headers({ Location: `${ret}${sep}mtoken=${encodeURIComponent(token)}` }) });
}

// Single entry point for a relying app (e.g. dsvisual) to obtain a maccount
// identity token: allowlist-validate `app`/`return`, then either mint+redirect
// (already logged in) or stash `app_return` and send through NYCU login first.
async function startApp(req: Request, env: Env, url: URL): Promise<Response> {
  const app = url.searchParams.get("app") || "";
  const ret = url.searchParams.get("return") || "";
  if (!allowedReturn(env, app, ret)) return new Response("bad app/return", { status: 400 });
  const cookie = readCookie(req);
  const session = cookie ? await verifySession(cookie, env.SESSION_SECRET, Date.now()) : null;
  if (session?.nycu?.id) {
    return await appTokenRedirect(env, session.nycu.id, app, ret);
  }
  // not logged in: stash app_return in a pre-login session, then show the
  // login-method chooser (NYCU / GitHub / Google). The chooser's buttons hit
  // same-origin login routes, so this cookie (and its app_return) rides along
  // and every callback returns to the app with an #mtoken.
  const pre: SessionData = { exp: Date.now() + TTL_MS, app_return: { app, return: ret } };
  const token = await signSession(pre, env.SESSION_SECRET);
  const lang = pickLang(url, req.headers.get("Cookie"));
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8" });
  headers.append("Set-Cookie", setCookie(token));
  headers.append("Set-Cookie", langCookie(lang));
  return new Response(appLoginChooserPage(lang, app), { status: 200, headers });
}

// After a successful login, if the pre-login session carried an `app_return`
// (stashed by /auth/app/start), send the user back to the relying app with an
// identity token instead of the normal /me destination. Re-validates
// `allowedReturn` (anti-tamper: the session is client-held, signed but not
// re-checked against the current allowlist) — returns null when absent/invalid
// so callers fall through to their existing redirect.
export async function postLoginDestination(
  env: Env,
  nycu_id: string,
  app_return: { app: string; return: string } | undefined,
): Promise<Response | null> {
  if (!app_return || !allowedReturn(env, app_return.app, app_return.return)) return null;
  return await appTokenRedirect(env, nycu_id, app_return.app, app_return.return);
}

// POST /api/app/verify (+ OPTIONS preflight): the only CORS-enabled endpoint.
// A relying app (e.g. dsvisual) posts the `mtoken` it received from
// /auth/app/start and gets back identity-only `{student_id, providers}`.
// CORS headers are set only when Origin matches an allowlisted app's
// return-prefix origin (`allowedOrigin`); non-allowlisted origins get none.
function corsHeaders(env: Env, req: Request): Headers {
  const h = new Headers();
  const origin = req.headers.get("Origin") || "";
  if (allowedOrigin(env, origin)) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Vary", "Origin");
    h.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Content-Type");
  }
  return h;
}

function appVerifyPreflight(req: Request, env: Env): Response {
  return new Response(null, { status: 204, headers: corsHeaders(env, req) });
}

async function verifyApp(req: Request, env: Env): Promise<Response> {
  const headers = corsHeaders(env, req);
  let token = "";
  try { token = String(((await req.json()) as any)?.token || ""); } catch { /* empty */ }
  const claims = await verifyAppToken(env, token);
  if (!claims) return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401, headers });
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify({ student_id: claims.sub, providers: claims.providers }), { status: 200, headers });
}

function redirectDone(env: Env, status: string, reason?: string): Response {
  const u = new URL(env.FRONTEND_DONE_URL);
  u.searchParams.set("status", status);
  if (reason) u.searchParams.set("reason", reason);
  return redirect(u.toString(), clearCookie());
}

// A benign callback-state mismatch (a stale or auto-initiated authorize, a lost
// state cookie, a double-submit, or Google silent `prompt=none` sign-in) should
// not dead-end at a 400. We never complete a login on a mismatched state, so
// CSRF protection is intact — this only replaces the raw 400 with a friendly
// path. If the (possibly stale) session still knows where the user was headed,
// bounce back to /auth/app/start to restart with a fresh state (the chooser is
// a 200, so there is no auto-redirect loop); otherwise go to the done page.
function recoverLogin(env: Env, session: SessionData | null): Response {
  const ar = session?.app_return;
  if (ar && allowedReturn(env, ar.app, ar.return)) {
    return redirect(
      `/auth/app/start?app=${encodeURIComponent(ar.app)}&return=${encodeURIComponent(ar.return)}`,
    );
  }
  return redirectDone(env, "err", "login_retry");
}

async function githubCallback(req: Request, env: Env, url: URL): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  // GitHub returned an OAuth error (e.g. access_denied) instead of a code.
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectDone(env, "err", `github_${oauthError}`);
  if (!session || !session.gstate || session.gstate !== state || !code) {
    return recoverLogin(env, session);
  }
  const accessToken = await exchangeGithubCode({
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    code,
    redirectUri: `${env.PUBLIC_BASE_URL}/auth/github/callback`,
  });
  const gh = await fetchGithubUser(accessToken);

  // LOGIN mode (no NYCU in session): identify the user via their bound GitHub
  // account and start a logged-in session as that NYCU identity.
  if (!session.nycu) {
    const b = await getBindingByGithubId(env.DB, gh.id);
    if (!b) return redirectDone(env, "err", "github_not_bound");
    const appDest = await postLoginDestination(env, b.nycu_id, session.app_return);
    if (appDest) return appDest;
    return redirect(
      safeNext(session.next) ?? "/me",
      setCookie(await signSession(
        { exp: Date.now() + TTL_MS, nycu: { id: b.nycu_id, name: b.nycu_name ?? b.nycu_id } },
        env.SESSION_SECRET,
      )),
    );
  }

  // BIND mode (logged-in NYCU session): link this GitHub to the current account.
  const now = new Date(Date.now()).toISOString();
  try {
    await upsertBinding(env.DB, {
      nycu_id: session.nycu.id,
      nycu_name: session.nycu.name,
      github_id: gh.id,
      github_login: gh.login,
      source: "nycu",
      now,
    });
  } catch (e) {
    if (e instanceof GithubConflictError) return redirect("/me?error=github_already_bound");
    throw e;
  }
  // Best-effort: invite the student to the GitHub org(s) of the courses they're
  // enrolled in (deduped effective orgs; falls back to the shared COURSE_ORG when
  // not yet enrolled), so the /me "join org" link is immediately actionable. A
  // failure must NOT affect the binding (dsjudge invite_org backfills any miss).
  if (env.ORG_INVITE_TOKEN) {
    for (const org of await studentOrgs(env, session.nycu.id)) {
      try {
        const m = await inviteOrgMember(org, gh.login, env.ORG_INVITE_TOKEN);
        console.log(`org invite: ${gh.login} -> ${m.state ?? "?"} (${org})`);
      } catch (e) {
        console.error(`org invite failed (${org}):`, (e as Error).message);
      }
    }
  }
  // Also add them to each enrolled course's student team (best-effort).
  await syncStudentTeamsOnBind(env, session.nycu.id, gh.login);
  // Stay logged in; back to the dashboard with a success flash.
  return redirect("/me?bound=1");
}

// The Google scope requested at consent (configurable; default = identity +
// drive.file). Single place so authorize stays in sync with what's stored.
function googleScope(env: Env): string {
  return env.GOOGLE_SCOPE?.trim() || DEFAULT_GOOGLE_SCOPE;
}

function googleClient(env: Env, mode: "bind" | "login"): { id: string; secret: string } {
  const loginId = env.GOOGLE_LOGIN_CLIENT_ID?.trim();
  const loginSecret = env.GOOGLE_LOGIN_CLIENT_SECRET?.trim();
  if (mode === "login" && loginId) {
    if (!loginSecret) {
      throw new Error("GOOGLE_LOGIN_CLIENT_SECRET is required when GOOGLE_LOGIN_CLIENT_ID is set");
    }
    return { id: loginId, secret: loginSecret };
  }
  return { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET };
}

function isAllowedEnrollmentLoginEmail(email: string): boolean {
  const domain = String(email || "").trim().toLowerCase().split("@").pop() || "";
  return domain === "gmail.com" || domain === "googlemail.com" || domain === "nycu.edu.tw";
}

// Bind a Google account, started from the logged-in dashboard. Requests offline
// access so we get a refresh token (encrypted, stored) for later Drive ops.
// `?drive=1` (staff "connect Drive") requests the full drive scope so the token
// can share existing staff files; the normal student bind uses GOOGLE_SCOPE.
async function startGoogle(req: Request, env: Env, url: URL): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const gostate = randomState();
  const next: SessionData = { exp: Date.now() + TTL_MS, nycu: s.nycu, gostate, googleMode: "bind" };
  const token = await signSession(next, env.SESSION_SECRET);
  const scope = url.searchParams.get("drive") === "1" ? STAFF_GOOGLE_SCOPE : googleScope(env);
  const gUrl = googleAuthorizeUrl(
    googleClient(env, "bind").id,
    `${env.PUBLIC_BASE_URL}/auth/google/callback`,
    gostate,
    scope,
  );
  return redirect(gUrl, setCookie(token));
}

async function googleCallback(req: Request, env: Env, url: URL): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  // Google returned an OAuth error (e.g. access_denied) instead of a code.
  const oauthError = url.searchParams.get("error");
  if (oauthError) return redirectDone(env, "err", `google_${oauthError}`);
  if (!session || !session.gostate || session.gostate !== state || !code) {
    return recoverLogin(env, session);
  }
  const client = googleClient(env, session.googleMode === "login" && !session.nycu ? "login" : "bind");
  const tokens = await exchangeGoogleCode({
    clientId: client.id,
    clientSecret: client.secret,
    code,
    redirectUri: `${env.PUBLIC_BASE_URL}/auth/google/callback`,
  });
  const g = await fetchGoogleUser(tokens.accessToken);

  // LOGIN mode (no NYCU in session): identify via the bound google_sub. Do NOT
  // touch the stored tokens for existing bindings (this flow has no refresh
  // token to save). If the Google account is not yet bound, a conservative
  // fallback allows login when the verified Google email is a Gmail or NYCU
  // Workspace address that uniquely matches a Moodle enrollment email. That
  // first login creates a Google binding, so subsequent logins use google_sub
  // directly.
  if (!session.nycu) {
    const b = await getBindingByGoogleSub(env.DB, g.sub);
    if (!b) {
      // Admin-created manual binding: match the verified email to a pre-registered
      // binding whose google_sub is still empty. The admin explicitly authorized
      // this exact email, so NO domain restriction applies here. First login
      // claims the sub so subsequent logins use the stable google_sub.
      const manual = await getBindingByGoogleEmail(env.DB, g.email);
      if (manual) {
        if (manual.google_sub && manual.google_sub !== g.sub) {
          return redirectDone(env, "err", "google_email_taken");
        }
        if (!manual.google_sub) {
          const now = new Date(Date.now()).toISOString();
          await upsertGoogleBinding(env.DB, {
            nycu_id: manual.nycu_id,
            nycu_name: manual.nycu_name ?? manual.nycu_id,
            google_sub: g.sub,
            google_email: g.email,
            refresh_token: null,
            scope: tokens.scope,
            source: "manual",
            now,
          });
        }
        const dest = await postLoginDestination(env, manual.nycu_id, session.app_return);
        if (dest) return dest;
        return redirect(
          safeNext(session.next) ?? "/me",
          setCookie(await signSession(
            { exp: Date.now() + TTL_MS, nycu: { id: manual.nycu_id, name: manual.nycu_name ?? manual.nycu_id } },
            env.SESSION_SECRET,
          )),
        );
      }
      // Moodle enrollment email fallback (domain-gated).
      if (!isAllowedEnrollmentLoginEmail(g.email)) return redirectDone(env, "err", "google_not_bound");
      const ids = await studentIdsForMoodleEmail(env.DB, g.email);
      if (ids.length === 0) return redirectDone(env, "err", "google_not_bound");
      if (ids.length > 1) return redirectDone(env, "err", "google_email_ambiguous");
      const now = new Date(Date.now()).toISOString();
      await upsertGoogleBinding(env.DB, {
        nycu_id: ids[0],
        nycu_name: ids[0],
        google_sub: g.sub,
        google_email: g.email,
        refresh_token: null,
        scope: tokens.scope,
        source: "moodle",
        now,
      });
      const appDestNew = await postLoginDestination(env, ids[0], session.app_return);
      if (appDestNew) return appDestNew;
      return redirect(
        safeNext(session.next) ?? "/me",
        setCookie(await signSession(
          { exp: Date.now() + TTL_MS, nycu: { id: ids[0], name: ids[0] } },
          env.SESSION_SECRET,
        )),
      );
    }
    const appDest = await postLoginDestination(env, b.nycu_id, session.app_return);
    if (appDest) return appDest;
    return redirect(
      safeNext(session.next) ?? "/me",
      setCookie(await signSession(
        { exp: Date.now() + TTL_MS, nycu: { id: b.nycu_id, name: b.nycu_name ?? b.nycu_id } },
        env.SESSION_SECRET,
      )),
    );
  }

  // BIND mode (logged-in NYCU session): link this Google account + store tokens.
  const now = new Date(Date.now()).toISOString();
  // Encrypt the refresh token before it touches D1 (null if Google withheld one
  // this round → upsert keeps any previously stored token).
  const refreshEnc = tokens.refreshToken
    ? await encryptSecret(tokens.refreshToken, env.GOOGLE_TOKEN_KEY)
    : null;
  try {
    await upsertGoogleBinding(env.DB, {
      nycu_id: session.nycu.id,
      nycu_name: session.nycu.name,
      google_sub: g.sub,
      google_email: g.email,
      refresh_token: refreshEnc,
      scope: tokens.scope,
      source: "nycu",
      now,
    });
  } catch (e) {
    if (e instanceof GoogleConflictError) return redirect("/me?error=google_already_bound");
    throw e;
  }
  // Stay logged in; back to the dashboard with a success flash.
  return redirect("/me?gbound=1");
}

// Clear the maccount session and show all supported sign-in methods. The NYCU
// button on that page requests a fresh credential prompt; GitHub account
// switching may still require signing out of GitHub or using a private window.
function logout(req: Request, url: URL): Response {
  const lang = pickLang(url, req.headers.get("Cookie"));
  return redirect(`/login?lang=${lang}`, clearCookie());
}

// A course's effective GitHub org: its own github_org, else the shared
// COURSE_ORG (model A + per-course override — see github-org-model).
function effectiveOrg(env: Env, course: { github_org?: string | null }): string {
  return (course.github_org ?? "").trim() || env.COURSE_ORG;
}

// The deduped GitHub orgs a student must belong to: the effective org of each
// course they're enrolled in. Falls back to the shared COURSE_ORG when the
// student has no enrollment yet (pre-Phase-3 sync), so the join link still shows.
async function studentOrgs(env: Env, studentId: string): Promise<string[]> {
  const ids = new Set(await coursesForStudent(env.DB, studentId));
  const orgs = new Set<string>();
  if (ids.size) {
    for (const c of await listCourses(env.DB)) {
      if (ids.has(c.course_id)) {
        const o = effectiveOrg(env, c);
        if (o) orgs.add(o);
      }
    }
  }
  if (orgs.size === 0 && env.COURSE_ORG) orgs.add(env.COURSE_ORG);
  return [...orgs];
}

// The deduped {org, team} pairs a student should be a team member of: for each
// enrolled course that defines a github_team_slug, its effective org + team.
export async function studentTeams(env: Env, studentId: string): Promise<{ org: string; team: string }[]> {
  const ids = new Set(await coursesForStudent(env.DB, studentId));
  const out: { org: string; team: string }[] = [];
  const seen = new Set<string>();
  if (ids.size) {
    for (const c of await listCourses(env.DB)) {
      if (!ids.has(c.course_id)) continue;
      const org = effectiveOrg(env, c);
      const team = (c.github_team_slug ?? "").trim();
      if (org && team && !seen.has(`${org}/${team}`)) {
        seen.add(`${org}/${team}`);
        out.push({ org, team });
      }
    }
  }
  return out;
}

// Best-effort: add a just-bound student to every enrolled course's GitHub team.
// A failure is logged but never propagated (must not break the binding).
export async function syncStudentTeamsOnBind(
  env: Env, studentId: string, login: string, fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!env.ORG_INVITE_TOKEN) return;
  for (const { org, team } of await studentTeams(env, studentId)) {
    try {
      await addTeamMembership(org, team, login, env.ORG_INVITE_TOKEN, fetcher);
      console.log(`team add: ${login} -> ${org}/${team}`);
    } catch (e) {
      console.error(`team add failed (${org}/${team}):`, (e as Error).message);
    }
  }
}

// ── dashboard (/me) ───────────────────────────────────────────────────────
async function requireLogin(req: Request, env: Env): Promise<SessionData | Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (!session || !session.nycu) return loginChooserRedirect(req);
  return session;
}

async function mePage(req: Request, env: Env, url: URL): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const studentId = s.nycu!.id; // == 學號
  const lang = pickLang(url, req.headers.get("Cookie"));
  const [binding, grades, courses, enrolledIds] = await Promise.all([
    getBinding(env.DB, studentId),
    listGradesFor(env.DB, studentId),
    listCourses(env.DB),
    coursesForStudent(env.DB, studentId),
  ]);
  const courseNames: Record<string, string> = {};
  for (const c of courses) courseNames[c.course_id] = c.name;
  // Courses the student is enrolled in (Moodle roster), so /me lists them even
  // before any grade/assignment exists. Names from the courses table, else id.
  const enrolledCourses = enrolledIds.map((id) => ({ course_id: id, name: courseNames[id] ?? id }));
  // Google Forms for the courses shown (enrolled ∪ has-grades), grouped per course.
  const displayIds = [...new Set([...enrolledIds, ...grades.map((g) => g.course_id)])];
  const formsByCourse: Record<string, { title: string; url: string }[]> = {};
  // Enrolled dashboard shows regular forms; pre-enrollment forms live on
  // /me/<course_id> for not-yet-enrolled students.
  for (const f of await listFormsForCourses(env.DB, displayIds)) {
    if (f.pre_enroll) continue;
    (formsByCourse[f.course_id] ??= []).push({ title: f.title, url: f.url });
  }
  // Per-course Google Meet link (manually set in course settings).
  const meetByCourse: Record<string, string> = {};
  for (const c of courses) if (c.google_meet_url) meetByCourse[c.course_id] = c.google_meet_url;
  const lineGroupByCourse: Record<string, string> = {};
  for (const c of courses) if (c.line_group_invite_url) lineGroupByCourse[c.course_id] = c.line_group_invite_url;
  // Exam windows for the courses shown, in one read — the exam list puts each
  // exam's deadline next to it so a student needn't open the exam to see it.
  const examWindows: Record<string, { open_at: string | null; due_at: string | null }> = {};
  for (const w of await listAssignmentWindows(env.DB, displayIds)) {
    examWindows[`${w.course_id}/${w.assignment_id}`] = { open_at: w.open_at, due_at: w.due_at };
  }
  // Peer-evaluation entry per enrolled course that has groups defined (groups
  // are the signal peer-eval is live). The form itself gates by enrollment, so
  // scope to enrolled courses here too. State/due drive the dashboard badge.
  const now = new Date();
  const peerEvalByCourse: Record<string, { state: "before" | "open" | "closed"; due: string | null }> = {};
  await Promise.all(enrolledIds.map(async (cid) => {
    const groups = await listGroups(env.DB, cid);
    if (!groups.length) return;
    const cfg = await getConfig(env.DB, cid);
    peerEvalByCourse[cid] = { state: windowState(cfg, now), due: cfg.due_at };
  }));
  const flash = {
    bound: url.searchParams.get("bound") === "1",
    gbound: url.searchParams.get("gbound") === "1",
    lbound: url.searchParams.get("lbound") === "1",
    csbound: url.searchParams.get("csbound") === "1",
    error: url.searchParams.get("error"),
  };
  // Join link(s) for the org(s) of the student's enrolled courses (deduped;
  // falls back to the shared COURSE_ORG when not yet enrolled).
  const orgJoins = (await studentOrgs(env, studentId)).map((org) => ({
    org,
    url: `https://github.com/orgs/${org}/invitation`,
  }));
  // Show the admin link to owners AND staff-table members (of any course).
  const staff = isAdmin(env, studentId) || (await isStaffAnywhere(env.DB, studentId));
  const html = dashboardPage(lang, s.nycu!, binding, grades, staff, flash, orgJoins, courseNames,
    enrolledCourses, formsByCourse, meetByCourse, examWindows, url.searchParams.get("course"), lineGroupByCourse,
    peerEvalByCourse);
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

// Mask a 學號 for the anonymised board: hide the first three characters
// (110612168 -> ***612168). Never expose a raw id (iron rule 2).
function maskSid(sid: string): string {
  return sid.length <= 3 ? "*".repeat(sid.length) : "***" + sid.slice(3);
}

// GET /me/exam/<assignment_id> — the student's own view of one exam: its coding
// problems with repo ("去解題") links + scores. Only the logged-in student's rows.
async function meExam(req: Request, env: Env, url: URL, assignmentId: string): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const lang = pickLang(url, req.headers.get("Cookie"));
  const rows = await listGradesForStudentAssignment(env.DB, s.nycu!.id, assignmentId);
  if (rows.length === 0) return new Response("Not found", { status: 404 });
  const meta = await getAssignmentMeta(env.DB, rows[0].course_id, assignmentId);
  return new Response(examPage(lang, assignmentId, rows, meta.scoreboard_visible, meta), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

// GET /me/peereval/<course_id> — student peer-evaluation form.
async function peerEvalForm(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const studentId = s.nycu!.id;
  if (!(await isEnrolled(env.DB, courseId, studentId))) return new Response("Forbidden", { status: 403 });
  const lang = pickLang(url, req.headers.get("Cookie"));
  const config = await getConfig(env.DB, courseId);
  const ws = windowState(config, new Date());
  const ownGroup = await groupForStudent(env.DB, courseId, studentId);
  const groups = (await listGroups(env.DB, courseId)).filter((g) => g.group_id !== ownGroup);
  const votes: Record<string, string> = {};
  for (const v of await getVotesByRater(env.DB, courseId, studentId)) votes[v.group_id] = v.grade;
  return new Response(peerEvalPage({
    lang, courseId, studentId, ownGroup, groups, votes, minVotes: config.min_votes,
    due: config.due_at, refUrl: config.ref_url,
    readOnly: ws !== "open", state: ws, saved: url.searchParams.get("saved") === "1",
  }), { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } });
}

// POST /me/peereval/<course_id>/submit — body JSON {votes:[{group_id,grade}]}.
// All-or-nothing: any own-group / unknown-group / invalid-grade vote -> 400.
async function peerEvalSubmit(req: Request, env: Env, _url: URL, courseId: string): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const studentId = s.nycu!.id;
  if (!(await isEnrolled(env.DB, courseId, studentId))) return new Response("Forbidden", { status: 403 });
  const config = await getConfig(env.DB, courseId);
  if (windowState(config, new Date()) !== "open") return new Response("Forbidden", { status: 403 });
  let body: unknown;
  try { body = await req.json(); } catch { return new Response("Bad Request", { status: 400 }); }
  const raw = (body as { votes?: unknown } | null)?.votes;
  if (!Array.isArray(raw)) return new Response("Bad Request", { status: 400 });
  const ownGroup = await groupForStudent(env.DB, courseId, studentId);
  const known = new Set((await listGroups(env.DB, courseId)).map((g) => g.group_id));
  const votes: { group_id: string; grade: string }[] = [];
  for (const v of raw) {
    const gid = String((v as { group_id?: unknown })?.group_id ?? "").trim();
    const grade = String((v as { grade?: unknown })?.grade ?? "");
    if (!gid || gid === ownGroup || !known.has(gid) || !isValidGrade(grade)) return new Response("Bad Request", { status: 400 });
    votes.push({ group_id: gid, grade });
  }
  await replaceVotesByRater(env.DB, courseId, studentId, votes, new Date().toISOString());
  return redirect(`/me/peereval/${encodeURIComponent(courseId)}?saved=1`);
}

// GET /me/exam/<assignment_id>/scoreboard — the student-facing ANONYMISED board
// for one assignment. Only when the instructor has opened it (scoreboard_visible)
// and only for a logged-in student who has a row in it. 學號 masked, own row
// highlighted, no raw student id ever leaves (iron rule 2). Points-weighted to
// match the dsjudge board.
async function meExamScoreboard(req: Request, env: Env, url: URL, assignmentId: string): Promise<Response> {
  const s = await requireLogin(req, env);
  if (s instanceof Response) return s;
  const lang = pickLang(url, req.headers.get("Cookie"));
  const me = s.nycu!.id;
  const mine = await listGradesForStudentAssignment(env.DB, me, assignmentId);
  if (mine.length === 0) return new Response("Not found", { status: 404 });
  const courseId = mine[0].course_id;
  const meta = await getAssignmentMeta(env.DB, courseId, assignmentId);
  if (!meta.scoreboard_visible) {
    return new Response("Scoreboard not open", { status: 404 });
  }
  const board = buildScoreboard(await listGradesForAssignment(env.DB, courseId, assignmentId));
  const title = mine.find((r) => r.assignment_title)?.assignment_title || assignmentId;
  const anon = {
    problems: board.problems,
    max_total: board.max_total,
    rows: board.rows.map((r) => ({
      rank: r.rank,
      student: maskSid(r.student_id),
      you: r.student_id === me,
      total: r.total,
      cells: Object.fromEntries(board.problems.map((p) => [p.problem_id, r.cells[p.problem_id]?.score ?? null])),
    })),
  };
  return new Response(studentScoreboardPage(lang, assignmentId, title, anon, meta), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

// GET /me/<course_id> — per-course landing for (esp. not-yet-enrolled) students:
// bind GitHub/Google + fill the course's pre-enrollment form(s). The teacher
// shares this link; an anonymous visitor is sent through NYCU login first and
// returned here (?next=). Any logged-in student may view it.
async function meCourse(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (!session || !session.nycu) {
    return loginChooserRedirect(req);
  }
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Not found", { status: 404 });
  const lang = pickLang(url, req.headers.get("Cookie"));
  const [binding, forms] = await Promise.all([
    getBinding(env.DB, session.nycu.id),
    listCourseForms(env.DB, courseId),
  ]);
  const preForms = forms.filter((f) => f.pre_enroll).map((f) => ({ title: f.title, url: f.url }));
  const flash = {
    bound: url.searchParams.get("bound") === "1",
    gbound: url.searchParams.get("gbound") === "1",
    lbound: url.searchParams.get("lbound") === "1",
    csbound: url.searchParams.get("csbound") === "1",
  };
  const html = coursePrejoinPage(lang, courseId, course.name, session.nycu, binding, preForms, flash);
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

// ── grades ingest (trusted OJ runner → D1) ────────────────────────────────
// Constant-time token compare (length leak on a random token is acceptable).
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Shared-secret check for the trusted OJ runner (ingest push + roster pull).
function bearerOk(req: Request, env: Env): boolean {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  return !!env.GRADES_INGEST_TOKEN && safeEqual(token, env.GRADES_INGEST_TOKEN);
}

// Machine-readable roster pull (github_login,student_id) for the OJ host's
// roster-sync timer — token-auth (no NYCU session), unlike /admin/roster.csv.
async function apiRoster(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const courseId = new URL(req.url).searchParams.get("course_id");
  let rows = await listBindings(env.DB);
  if (courseId) {
    // Per-course roster (github_login,student_id): enrolled ∩ bound — the same
    // set as /c/<id>/admin/roster.csv, but token-pullable so dsjudge can sync a
    // specific offering (e.g. a TA test course). Empty if the course has no
    // enrolled roster yet — never fall back to all bindings for a named course.
    const set = await enrolledSet(env, courseId);
    rows = set ? rows.filter((r) => set.has(r.nycu_id)) : [];
  }
  return new Response(toRosterCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8" },
  });
}

// GET /api/courses?student_id= — the courses a student is enrolled in (token
// auth). Lets dsjudge list courses for a google-only student it resolved by
// email. Unknown/never-enrolled student → empty list (200), not 404.
async function apiCourses(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const studentId = url.searchParams.get("student_id");
  if (!studentId) return json({ error: "need student_id" }, 400);
  const ids = await coursesForStudent(env.DB, studentId);
  const nameById = new Map((await listCourses(env.DB)).map((c) => [c.course_id, c.name]));
  const courses = ids.map((id) => ({ course_id: id, name: nameById.get(id) ?? id }));
  return json({ student_id: studentId, courses }, 200);
}

// GET /api/enrolled?course_id= — full enrolled roster for a course (token auth),
// INCLUDING google-only students (github_login null), so dsjudge can build
// non-program assignments for students without a repo. Only the four fields
// below are returned (no Moodle email / github_id) to limit PII exposure.
async function apiEnrolled(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const courseId = url.searchParams.get("course_id");
  if (!courseId) return json({ error: "need course_id" }, 400);
  if (!(await getCourse(env.DB, courseId))) return json({ error: "course not found" }, 404);
  const rows = await listEnrolledWithBinding(env.DB, courseId);
  const students = rows.map((s) => ({
    student_id: s.student_id,
    name: s.name,
    github_login: s.github_login,
    google_email: s.google_email,
    line_name: s.line_name,
  }));
  return json({ course_id: courseId, students }, 200);
}

// Resolve a bound Google account -> 學號 (token-auth). Used by oj-exam's
// "sign in with Google": the frontend runs its OWN Google OAuth, gets a verified
// google `sub` (stable across clients) / email, then asks here which NYCU
// account it is bound to. Returns ONLY the student_id (no other PII); 404 with
// {student_id:null} when the Google account isn't bound (frontend then refuses
// the login — a Google account alone never grants access).
async function apiResolveGoogle(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const sub = url.searchParams.get("sub");
  const email = url.searchParams.get("email");
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  if (!sub && !email) return json({ error: "need sub or email" }, 400);
  // Prefer the stable google_sub; fall back to email so google-only students
  // (manual bindings whose sub is not yet claimed) still resolve. Email match =
  // the caller verified control of the address via its own Google OAuth (same
  // trust boundary as maccount's manual-binding login).
  const row =
    (sub ? await getBindingByGoogleSub(env.DB, sub) : null) ??
    (email ? await getBindingByGoogleEmail(env.DB, email) : null);
  if (!row) return json({ student_id: null }, 404);
  return json({ student_id: row.nycu_id }, 200);
}

// Resolve a bound GitHub account -> 學號 (token-auth). Same shape as
// resolve-google, for oj-exam's "sign in with GitHub": the frontend runs its own
// GitHub OAuth, gets the stable numeric `github_id` (a login can be renamed) /
// login, then asks which NYCU account it is bound to. student_id only; 404
// {student_id:null} when unbound; a GitHub account alone never grants access.
async function apiResolveGithub(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const idParam = url.searchParams.get("github_id");
  const login = url.searchParams.get("login");
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  if (!idParam && !login) return json({ error: "need github_id or login" }, 400);
  let row = null;
  if (idParam) {
    const id = Number(idParam);
    if (!Number.isInteger(id)) return json({ error: "github_id must be an integer" }, 400);
    row = await getBindingByGithubId(env.DB, id);
  } else {
    row = await getBindingByGithubLogin(env.DB, login!);
  }
  if (!row) return json({ student_id: null }, 404);
  return json({ student_id: row.nycu_id }, 200);
}

// Resolve a LINE subject verified by a trusted relying service to its NYCU id.
// The stable subject is accepted as input but never returned in the response.
async function apiResolveLine(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const sub = url.searchParams.get("sub");
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  if (!sub) return json({ error: "need sub" }, 400);
  const row = await getBindingByLineSub(env.DB, sub);
  if (!row) return json({ student_id: null }, 404);
  return json({ student_id: row.nycu_id }, 200);
}

// Grades for one problem (token-auth) — the OJ→Moodle "程式作業自動批改" pulls
// this and fills the Moodle grader. score+verdict only (iron rule 2).
async function apiGrades(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const problemId = url.searchParams.get("problem_id");
  if (!problemId) return new Response("problem_id required", { status: 400 });
  const courseId = url.searchParams.get("course_id") || undefined;
  const assignmentId = url.searchParams.get("assignment_id") || undefined;
  const grades = await listGradesForProblem(env.DB, problemId, courseId, assignmentId);
  return new Response(JSON.stringify({ ok: true, grades }), {
    headers: { "Content-Type": "application/json" },
  });
}

// GET /api/scoreboard?assignment_id=X — token-authed per-assignment scoreboard
// (per-student weighted total + max_total) for the OJ→Moodle gradebook push.
// Scoped by assignment_id only (see /api/grades note re course_id).
async function apiScoreboard(req: Request, env: Env, url: URL): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const assignmentId = url.searchParams.get("assignment_id");
  if (!assignmentId) return new Response("assignment_id required", { status: 400 });
  const rows = await listGradesForAssignmentAllCourses(env.DB, assignmentId);
  const board = buildScoreboard(rows);
  return new Response(JSON.stringify({
    ok: true,
    problems: board.problems,
    rows: board.rows.map((r) => ({ rank: r.rank, student_id: r.student_id, total: r.total })),
    max_total: board.max_total,
  }), { headers: { "Content-Type": "application/json" } });
}

const MAX_INGEST_ROWS = 10000;

async function gradesIngest(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as unknown;
  const arr = Array.isArray(body)
    ? body
    : body && Array.isArray((body as { grades?: unknown[] }).grades)
      ? (body as { grades: unknown[] }).grades
      : null;
  if (!arr) return new Response("Bad request", { status: 400 });
  if (arr.length > MAX_INGEST_ROWS) {
    return new Response("Too many rows", { status: 413 });
  }

  const rows: GradeInput[] = [];
  for (const x of arr as Record<string, unknown>[]) {
    if (!x || typeof x.student_id !== "string" || typeof x.problem_id !== "string") continue;
    if (!x.student_id || !x.problem_id) continue;
    rows.push({
      // Course-offering tag; dsjudge sends it from Phase 2. Until then, rows
      // without one fall back to the default course (back-compat).
      course_id: (typeof x.course_id === "string" && x.course_id) || defaultCourse(env),
      student_id: x.student_id,
      problem_id: x.problem_id,
      // The student's own repo for this problem (not test data) — link target.
      repo: typeof x.repo === "string" && x.repo ? x.repo : null,
      // score + verdict ONLY of the grade fields. They're NULL for a repo-only
      // provisioning row (before solving) so /me shows "go solve", not 0.
      verdict: typeof x.verdict === "string" && x.verdict ? x.verdict : null,
      score: x.score == null || x.score === "" ? null : Number(x.score),
      max_score: x.max_score == null || x.max_score === "" ? null : Number(x.max_score),
      updated_at: String(x.updated_at ?? new Date(Date.now()).toISOString()),
      // Assignment grouping (provisioning sends these); lets /me list exams.
      assignment_id: typeof x.assignment_id === "string" && x.assignment_id ? x.assignment_id : null,
      assignment_type: x.assignment_type === "exam" ? "exam" : x.assignment_type === "lab" ? "lab" : null,
      assignment_title: typeof x.assignment_title === "string" && x.assignment_title ? x.assignment_title : null,
      problem_title: typeof x.problem_title === "string" && x.problem_title ? x.problem_title : null,
      // Per-problem assignment weight, so the student scoreboard can points-weight.
      points: x.points == null || x.points === "" ? null : Number(x.points),
    });
  }
  const upserted = await upsertGrades(env.DB, rows);
  return new Response(JSON.stringify({ ok: true, upserted }), {
    headers: { "Content-Type": "application/json" },
  });
}

// Assignment-level state pushed by dsjudge. Same Bearer token as
// /api/grades/ingest. Body: {course_id?, assignment_id, hidden?,
// scoreboard_visible?, open_at?, due_at?}. course_id falls back to the default
// course. Each field is independent and only applied when PRESENT, so dsjudge
// can push one switch without clobbering the others. Hidden assignments vanish
// from the student views (dashboard + /me/exam) without touching any grades;
// flip hidden:false to show. open_at/due_at are the exam window (考試期間), shown
// on /me/exam/<id> + its scoreboard; an explicit null clears that bound.
async function assignmentVisibility(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const x = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!x || typeof x.assignment_id !== "string" || !x.assignment_id) {
    return new Response("Bad request: assignment_id required", { status: 400 });
  }
  const course_id = (typeof x.course_id === "string" && x.course_id) || defaultCourse(env);
  const now = new Date(Date.now()).toISOString();
  const truthy = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
  // Two independent switches; set whichever the body carries. `hidden` removes the
  // assignment from /me entirely; `scoreboard_visible` opens the anonymised board.
  const out: Record<string, unknown> = { ok: true, course_id, assignment_id: x.assignment_id };
  if ("hidden" in x) {
    const hidden = truthy(x.hidden);
    await setAssignmentVisibility(env.DB, course_id, x.assignment_id, hidden, now);
    out.hidden = hidden;
  }
  if ("scoreboard_visible" in x) {
    const vis = truthy(x.scoreboard_visible);
    await setScoreboardVisible(env.DB, course_id, x.assignment_id, vis, now);
    out.scoreboard_visible = vis;
  }
  // Exam window. Written as a pair (dsjudge always pushes both bounds together
  // from one manifest window), so either key present sets both; a missing/empty
  // bound is stored as NULL = unbounded, which is a real state to represent.
  if ("open_at" in x || "due_at" in x) {
    const iso = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const open_at = iso(x.open_at);
    const due_at = iso(x.due_at);
    await setAssignmentWindow(env.DB, course_id, x.assignment_id, open_at, due_at, now);
    out.open_at = open_at;
    out.due_at = due_at;
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
}

// Owner = a bootstrap admin in ADMIN_IDS (manages staff + destructive ops).
async function requireAdmin(req: Request, env: Env): Promise<SessionData | Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (!session || !session.nycu) return loginChooserRedirect(req);
  if (!isAdmin(env, session.nycu.id)) {
    return new Response("Not authorized as admin", { status: 403 });
  }
  return session;
}

// Staff = an owner OR a member of the D1 staff table. May view /admin + export.
async function requireStaff(req: Request, env: Env): Promise<SessionData | Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (!session || !session.nycu) return loginChooserRedirect(req);
  if (!isAdmin(env, session.nycu.id) && !(await isStaffAnywhere(env.DB, session.nycu.id))) {
    return new Response("Not authorized", { status: 403 });
  }
  return session;
}

// Staff of a SPECIFIC course (owner is staff of every course). Gates the
// course-scoped admin views + exports.
async function requireCourseStaff(
  req: Request, env: Env, courseId: string,
): Promise<SessionData | Response> {
  const session = await verifySession(readCookie(req), env.SESSION_SECRET, Date.now());
  if (!session || !session.nycu) return loginChooserRedirect(req);
  if (!isAdmin(env, session.nycu.id) && !(await isStaffMember(env.DB, courseId, session.nycu.id))) {
    return new Response("Not authorized", { status: 403 });
  }
  return session;
}

// /admin — course picker. Owners see all courses + a create form; staff see
// only their courses.
// Distinct GitHub orgs across all courses (each course's effective org) + the
// shared COURSE_ORG — the set offered for the "query bindings by org" view.
async function effectiveOrgs(env: Env): Promise<string[]> {
  const orgs = new Set<string>();
  if (env.COURSE_ORG) orgs.add(env.COURSE_ORG);
  for (const c of await listCourses(env.DB)) {
    const o = effectiveOrg(env, c);
    if (o) orgs.add(o);
  }
  return [...orgs];
}

async function adminHome(req: Request, env: Env, url: URL): Promise<Response> {
  const s = await requireStaff(req, env);
  if (s instanceof Response) return s;
  const isOwner = isAdmin(env, s.nycu!.id);
  const lang = pickLang(url, req.headers.get("Cookie"));
  let courses = await listCourses(env.DB);
  if (!isOwner) {
    const mine = new Set(await coursesForStaff(env.DB, s.nycu!.id));
    courses = courses.filter((c) => mine.has(c.course_id));
  }
  const orgs = await effectiveOrgs(env);
  return new Response(
    adminHomePage(lang, courses, {
      isOwner,
      orgs,
      manual: url.searchParams.get("manual"),
      manualReason: url.searchParams.get("reason"),
    }),
    { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } },
  );
}

// GET /admin/bindings — the global binding registry (all bound students),
// independent of course/enrollment. The pre-enrollment catch-all.
async function adminBindings(req: Request, env: Env, url: URL): Promise<Response> {
  const s = await requireStaff(req, env);
  if (s instanceof Response) return s;
  const lang = pickLang(url, req.headers.get("Cookie"));
  const isOwner = isAdmin(env, s.nycu!.id);
  const [rows, orgs] = await Promise.all([listBindings(env.DB), effectiveOrgs(env)]);
  return new Response(
    bindingsPage(lang, rows, orgs, {
      isOwner,
      notice: url.searchParams.get("b"),
      noticeReason: url.searchParams.get("reason"),
    }),
    { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } },
  );
}

// Owner-only edit of a binding's name + Google email (see updateBindingContact).
async function adminBindingEdit(req: Request, env: Env): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const nycuId = String(form.get("nycu_id") ?? "").trim();
  if (!nycuId) return redirect("/admin/bindings?b=err&reason=input");
  try {
    await updateBindingContact(env.DB, {
      nycu_id: nycuId,
      nycu_name: String(form.get("nycu_name") ?? "").trim(),
      google_email: String(form.get("google_email") ?? "").trim(),
      now: new Date(Date.now()).toISOString(),
    });
  } catch (e) {
    if (e instanceof GoogleConflictError) return redirect("/admin/bindings?b=err&reason=email_taken");
    throw e;
  }
  return redirect("/admin/bindings?b=ok");
}

// Owner-only delete of an entire binding row (both providers). Destructive.
async function adminBindingDelete(req: Request, env: Env): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const nycuId = String(form.get("nycu_id") ?? "").trim();
  if (nycuId) await deleteBinding(env.DB, nycuId);
  return redirect("/admin/bindings?b=deleted");
}

// Live-fetch an org's members + pending invites (one paged call each). Never
// throws: on failure returns empty lists + the error message, so callers degrade
// to "membership unknown" instead of erroring. No-op ("" org / no token) → empty.
async function fetchOrgMembership(
  env: Env, org: string,
): Promise<{ members: string[]; pending: string[]; err: string }> {
  if (!org || !env.ORG_INVITE_TOKEN) return { members: [], pending: [], err: "" };
  try {
    const [members, pending] = await Promise.all([
      listOrgMembers(org, env.ORG_INVITE_TOKEN),
      listPendingOrgInvites(org, env.ORG_INVITE_TOKEN),
    ]);
    return { members, pending, err: "" };
  } catch (e) {
    return { members: [], pending: [], err: (e as Error).message };
  }
}

// GET /admin/org/<org> — query bindings by GitHub org: live-fetch the org's
// members + pending invites (once each) and join to the binding registry.
// Optional ?course=<id> scopes the rows to that course's enrolled roster (so an
// instructor can see, for one class, who is member/pending/not-in-org).
async function adminOrgView(req: Request, env: Env, url: URL, org: string): Promise<Response> {
  const s = await requireStaff(req, env);
  if (s instanceof Response) return s;
  if (!(await effectiveOrgs(env)).includes(org)) return new Response("Unknown org", { status: 404 });
  if (!env.ORG_INVITE_TOKEN) return new Response("ORG_INVITE_TOKEN not set", { status: 400 });
  const lang = pickLang(url, req.headers.get("Cookie"));
  const { members, pending, err } = await fetchOrgMembership(env, org);
  // Courses whose effective org is THIS org — the picker options + filter set.
  const orgCourses = (await listCourses(env.DB)).filter((c) => effectiveOrg(env, c) === org);
  const selectedCourse = orgCourses.some((c) => c.course_id === url.searchParams.get("course"))
    ? url.searchParams.get("course")!
    : "";
  let bindings = await listBindings(env.DB);
  if (selectedCourse) {
    const enrolledIds = new Set((await listEnrollments(env.DB, selectedCourse)).map((r) => r.student_id));
    bindings = bindings.filter((b) => enrolledIds.has(b.nycu_id));
  }
  const view = orgBindingView(bindings, members, pending);
  return new Response(
    orgMembersPage(lang, org, view, err, {
      courses: orgCourses.map((c) => ({ course_id: c.course_id, name: c.name })),
      selectedCourse,
    }),
    { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } },
  );
}

// POST /admin/courses — owner creates/updates a course-offering.
// Owner-only manual binding: assign a 學號 to a Google email for a student with
// no NYCU account and no Moodle-imported email. The student then signs in with
// that Google account (first login claims the sub). Independent of enrollment.
async function adminManualBind(req: Request, env: Env): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const studentId = String(form.get("student_id") ?? "").trim();
  const email = String(form.get("google_email") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  if (!studentId || !email || !email.includes("@")) {
    return redirect("/admin?manual=err&reason=input");
  }
  const now = new Date(Date.now()).toISOString();
  try {
    await upsertManualGoogleEmail(env.DB, {
      nycu_id: studentId,
      nycu_name: name || studentId,
      google_email: email,
      now,
    });
  } catch (e) {
    if (e instanceof GoogleConflictError) return redirect("/admin?manual=err&reason=email_taken");
    throw e;
  }
  return redirect("/admin?manual=ok");
}

async function courseUpsert(req: Request, env: Env): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const course_id = String(form.get("course_id") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  if (!course_id || !/^[A-Za-z0-9_-]+$/.test(course_id) || !name) return redirect("/admin");
  const statusIn = String(form.get("status") ?? "").trim();
  const lineGroupInviteUrl = String(form.get("line_group_invite_url") ?? "").trim();
  if (lineGroupInviteUrl && !/^https:\/\/line\.me\/ti\/g\/[A-Za-z0-9_-]+$/.test(lineGroupInviteUrl)) {
    return new Response("Invalid LINE group invitation URL", { status: 400 });
  }
  await upsertCourse(
    env.DB,
    {
      course_id,
      name,
      term: String(form.get("term") ?? "").trim() || null,
      moodle_course_id: String(form.get("moodle_course_id") ?? "").trim() || null,
      github_org: String(form.get("github_org") ?? "").trim() || null,
      github_team_slug: String(form.get("github_team_slug") ?? "").trim() || null,
      github_repos: String(form.get("github_repos") ?? "").trim() || null,
      google_classroom_id: String(form.get("google_classroom_id") ?? "").trim() || null,
      google_meet_url: String(form.get("google_meet_url") ?? "").trim() || null,
      google_group_email: String(form.get("google_group_email") ?? "").trim() || null,
      line_group_invite_url: lineGroupInviteUrl || null,
      status: statusIn === "archived" ? "archived" : "active",
    },
    new Date(Date.now()).toISOString(),
  );
  // Edits come from the course page; new courses from the picker. Return to
  // wherever makes sense: the course page if it now exists.
  return redirect(`/c/${encodeURIComponent(course_id)}/admin`);
}

// /c/<course_id>/admin[/...] dispatch.
async function courseAdminRouter(
  req: Request, env: Env, url: URL, courseId: string, sub: string,
): Promise<Response> {
  const m = req.method;
  if (sub === "" && m === "GET") return await courseAdmin(req, env, url, courseId);
  if (sub === "/scoreboard" && m === "GET") return await courseScoreboard(req, env, url, courseId);
  if (sub === "/scoreboard.csv" && m === "GET") return await courseScoreboardCsv(req, env, url, courseId);
  if (sub === "/peereval" && m === "GET") return await coursePeerEval(req, env, url, courseId);
  if (sub === "/peereval.csv" && m === "GET") return await coursePeerEvalCsv(req, env, courseId);
  if (sub === "/peereval/config" && m === "POST") return await coursePeerEvalConfig(req, env, courseId);
  if (sub === "/provision" && m === "GET") return await courseProvision(req, env, url, courseId);
  if (sub === "/provision/request" && m === "POST") return await courseProvisionRequest(req, env, courseId);
  if (sub === "/export.csv" && m === "GET") return await courseExport(req, env, courseId);
  if (sub === "/roster.csv" && m === "GET") return await courseRoster(req, env, courseId);
  if (sub === "/github.csv" && m === "GET") return await courseGithubCsv(req, env, courseId);
  if (sub === "/delete" && m === "POST") return await courseDelete(req, env, courseId);
  if (sub === "/staff/add" && m === "POST") return await staffAdd(req, env, courseId);
  if (sub === "/staff/remove" && m === "POST") return await staffRemove(req, env, courseId);
  if (sub === "/students/team/sync" && m === "POST") return await studentsTeamSync(req, env, courseId);
  if (sub === "/enroll" && m === "POST") return await courseEnroll(req, env, courseId);
  if (sub === "/drive/share" && m === "POST") return await driveShare(req, env, courseId);
  if (sub === "/forms/add" && m === "POST") return await formAdd(req, env, courseId);
  if (sub === "/forms/create" && m === "POST") return await formCreate(req, env, courseId);
  if (sub === "/forms/remove" && m === "POST") return await formRemove(req, env, courseId);
  if (sub === "/forms/group/sync" && m === "POST") return await formGroupSync(req, env, courseId);
  if (sub === "/classroom/invite" && m === "POST") return await classroomInvite(req, env, courseId);
  return new Response("Not found", { status: 404 });
}

async function courseAdmin(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Course not found", { status: 404 });
  const isOwner = isAdmin(env, s.nycu!.id);
  const lang = pickLang(url, req.headers.get("Cookie"));
  const [rows, staff, enrolled, forms] = await Promise.all([
    listBindings(env.DB),
    listStaff(env.DB, courseId),
    listEnrolledWithBinding(env.DB, courseId),
    listCourseForms(env.DB, courseId),
  ]);
  // Once a course has an enrolled roster, the bindings table scopes to it
  // (enrolled ∩ bound); before that it shows the global registry (back-compat).
  const scoped = enrolled.length ? rows.filter((r) => enrolled.some((e) => e.student_id === r.nycu_id)) : rows;
  const staffMsg = url.searchParams.get("staff_msg") ?? "";
  const driveMsg = url.searchParams.get("drive_msg") ?? "";
  const formsMsg = url.searchParams.get("forms_msg") ?? "";
  const classroomMsg = url.searchParams.get("classroom_msg") ?? "";
  const boundCount = enrolled.filter((e) => e.github_login).length;
  const autoInvite = url.searchParams.get("autoinvite") === "1";
  // Tag each enrolled student with their live org-membership state so the roster
  // shows who has actually joined the course org (vs. only bound GitHub).
  const org = effectiveOrg(env, course);
  const { members, pending, err: orgStatusErr } = await fetchOrgMembership(env, org);
  const mem = new Set(members.map((l) => l.toLowerCase()));
  const pend = new Set(pending.map((l) => l.toLowerCase()));
  const orgStatusOf = (login: string | null): "member" | "pending" | "none" | null =>
    login ? (mem.has(login.toLowerCase()) ? "member" : pend.has(login.toLowerCase()) ? "pending" : "none") : null;
  const enrolledWithOrg = enrolled.map((e) => ({ ...e, org_status: orgStatusOf(e.github_login) }));
  const showOrgStatus = !!(org && env.ORG_INVITE_TOKEN);
  return new Response(
    adminPage(lang, course, scoped, { isOwner, staff, staffMsg, boundCount, driveMsg, formsMsg, classroomMsg, enrolled: enrolledWithOrg, forms, inviteOrg: org, autoInvite, showOrgStatus, orgStatusErr }),
    { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } },
  );
}

// Staff/TA scoreboard for one assignment (score+verdict+repo only; iron rule 2).
// Reads maccount's own grades — never touches the judge host.
async function courseScoreboard(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const lang = pickLang(url, req.headers.get("Cookie"));
  const aid = url.searchParams.get("aid");
  const [assignments, rows] = await Promise.all([
    listAssignmentsForCourse(env.DB, courseId),
    aid ? listGradesForAssignment(env.DB, courseId, aid) : Promise.resolve([]),
  ]);
  const board = aid ? buildScoreboard(rows) : null;
  return new Response(scoreboardPage(lang, courseId, aid, board, assignments), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

async function courseScoreboardCsv(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const aid = url.searchParams.get("aid");
  if (!aid) return new Response("missing aid", { status: 400 });
  const board = buildScoreboard(await listGradesForAssignment(env.DB, courseId, aid));
  return new Response(scoreboardCsv(board), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="scoreboard-${aid}.csv"`,
    },
  });
}

// ── peer evaluation (instructor) ───────────────────────────────────────────
async function coursePeerEval(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Course not found", { status: 404 });
  const lang = pickLang(url, req.headers.get("Cookie"));
  const [groups, votes, config, enrolled] = await Promise.all([
    listGroups(env.DB, courseId),
    listVotesForCourse(env.DB, courseId),
    getConfig(env.DB, courseId),
    listEnrollments(env.DB, courseId),
  ]);
  const perRater = new Map<string, number>();
  for (const v of votes) perRater.set(v.rater_id, (perRater.get(v.rater_id) ?? 0) + 1);
  const incompleteCount = enrolled.filter((e) => (perRater.get(e.student_id) ?? 0) < config.min_votes).length;
  const participation = {
    enrolled: enrolled.length,
    voted: enrolled.filter((e) => (perRater.get(e.student_id) ?? 0) > 0).length,
    complete: enrolled.length - incompleteCount,
    totalVotes: votes.length,
  };
  const aggs = aggregatePeerEval(votes, groups);
  return new Response(
    peerEvalAdminPage({ lang, courseId, aggs, groups, config, incompleteCount, participation, saved: url.searchParams.get("saved") === "1" }),
    { headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) } },
  );
}

async function coursePeerEvalCsv(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const [groups, votes] = await Promise.all([listGroups(env.DB, courseId), listVotesForCourse(env.DB, courseId)]);
  return new Response(toPeerEvalCsv(aggregatePeerEval(votes, groups), groups), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="peereval-${courseId}.csv"`,
    },
  });
}

// Empty -> null; has tz offset -> verbatim; bare datetime-local -> Taipei (+08:00).
function normalizePeerEvalTime(raw: unknown): string | null {
  const v = typeof raw === "string" ? raw.trim() : "";
  if (!v) return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(v)) return v;
  const m = v.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?$/);
  return m ? `${m[1]}${m[2] ?? ":00"}+08:00` : v;
}

async function coursePeerEvalConfig(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const mv = parseInt(String(form.get("min_votes") ?? ""), 10);
  const refRaw = String(form.get("ref_url") ?? "").trim();
  // Only http(s) links are stored; anything else (incl. empty) clears the link,
  // so javascript:/data: can never reach the rendered href.
  const ref_url = /^https?:\/\//i.test(refRaw) ? refRaw : null;
  await setConfig(env.DB, courseId, {
    open_at: normalizePeerEvalTime(form.get("open_at")),
    due_at: normalizePeerEvalTime(form.get("due_at")),
    min_votes: Number.isNaN(mv) ? 10 : Math.max(0, mv),
    ref_url,
  }, new Date().toISOString());
  return redirect(`/c/${encodeURIComponent(courseId)}/admin/peereval?saved=1`);
}

// ── provisioning control plane ────────────────────────────────────────────
// TA-facing page: enqueue requests + see recent results (the runner executes).
async function courseProvision(req: Request, env: Env, url: URL, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const lang = pickLang(url, req.headers.get("Cookie"));
  const isOwner = isAdmin(env, s.nycu!.id);
  const [assignments, requests] = await Promise.all([
    listAssignmentsForCourse(env.DB, courseId),
    listRequests(env.DB, courseId, 20),
  ]);
  return new Response(provisionPage(lang, courseId, assignments, requests, isOwner), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": langCookie(lang) },
  });
}

async function courseProvisionRequest(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const assignment_id = String(form.get("assignment_id") ?? "");
  const action = String(form.get("action") ?? "");
  if (!assignment_id || !(PROVISION_ACTIONS as readonly string[]).includes(action)) {
    return new Response("bad request", { status: 400 });
  }
  // Write actions (push config / create repos) are OWNER-only; a plain TA can
  // only trigger read-only plan/status.
  if (isWriteAction(action) && !isAdmin(env, s.nycu!.id)) {
    return new Response("owner only", { status: 403 });
  }
  await enqueueRequest(env.DB, {
    course_id: courseId, assignment_id, action,
    requested_by: s.nycu!.id, now: new Date(Date.now()).toISOString(),
  });
  return redirect(`/c/${encodeURIComponent(courseId)}/admin/provision`);
}

// Runner-facing (same Bearer token as grades ingest): claim + report results.
function jsonResponse(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status, headers: { "Content-Type": "application/json" },
  });
}

async function provisionClaim(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { courses?: unknown };
  const courses = Array.isArray(body.courses)
    ? body.courses.filter((x): x is string => typeof x === "string")
    : undefined;
  const request = await claimNextRequest(env.DB, new Date(Date.now()).toISOString(), courses);
  return jsonResponse({ request });
}

async function provisionResult(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { id?: unknown; status?: unknown; result?: unknown } | null;
  const id = Number(body?.id);
  if (!body || !Number.isFinite(id) || id <= 0) return new Response("bad request", { status: 400 });
  const status = body.status === "error" ? "error" : "done";
  const ok = await finishRequest(
    env.DB, id, status, JSON.stringify(body.result ?? null), new Date(Date.now()).toISOString(),
  );
  return ok ? jsonResponse({ ok: true }) : new Response("unknown request", { status: 404 });
}

// Enrolled student_ids for a course, or null if the course has no roster yet
// (callers then fall back to the global binding list — back-compat).
async function enrolledSet(env: Env, courseId: string): Promise<Set<string> | null> {
  const rows = await listEnrollments(env.DB, courseId);
  return rows.length ? new Set(rows.map((r) => r.student_id)) : null;
}

function githubAccessRows(
  env: Env,
  course: CourseRow,
  enrolled: EnrolledStudent[],
): GithubAccessRow[] {
  const githubOrg = effectiveOrg(env, course);
  const repos = parseGithubRepos(course.github_repos);
  const targets = repos.length ? repos : [null];
  return enrolled.flatMap((r) => {
    if (!r.github_login) return [];
    return targets.map((repo) => ({
      course_id: course.course_id,
      course_name: course.name,
      student_id: r.student_id,
      name: r.name || r.nycu_name,
      github_login: r.github_login!,
      github_org: githubOrg,
      github_team_slug: course.github_team_slug,
      github_repo: repo,
      permission: "write",
    }));
  });
}

function parseGithubRepos(value: string | null | undefined): string[] {
  const seen = new Set<string>();
  for (const raw of String(value ?? "").split(/[\s,;]+/)) {
    const repo = raw.trim();
    if (repo && !seen.has(repo)) seen.add(repo);
  }
  return [...seen];
}

// Owner-only export for provisioning private GitHub course repositories across
// all active courses. This is a planning/export step only; it does not mutate
// GitHub org, team, or repository permissions.
async function adminGithubCsv(req: Request, env: Env): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const courses = (await listCourses(env.DB)).filter((c) => c.status !== "archived");
  const rows: GithubAccessRow[] = [];
  for (const course of courses) {
    rows.push(...githubAccessRows(env, course, await listEnrolledWithBinding(env.DB, course.course_id)));
  }
  return new Response(toGithubAccessCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="github-access-all-courses.csv"`,
    },
  });
}

// Per-course bindings CSV. Scoped to the enrolled roster once one exists.
async function courseExport(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const set = await enrolledSet(env, courseId);
  let rows = await listBindings(env.DB);
  if (set) rows = rows.filter((r) => set.has(r.nycu_id));
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bindings-${courseId}.csv"`,
    },
  });
}

// Per-course roster.csv (github_login,student_id). Scoped to enrolled ∩ bound.
async function courseRoster(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const set = await enrolledSet(env, courseId);
  let rows = await listBindings(env.DB);
  if (set) rows = rows.filter((r) => set.has(r.nycu_id));
  return new Response(toRosterCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="roster-${courseId}.csv"`,
    },
  });
}

// Per-course GitHub private-repo access CSV. Emits enrolled ∩ GitHub-bound
// students with the course's effective org and the intended write permission.
async function courseGithubCsv(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Course not found", { status: 404 });
  const rows = githubAccessRows(env, course, await listEnrolledWithBinding(env.DB, courseId));
  return new Response(toGithubAccessCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="github-access-${courseId}.csv"`,
    },
  });
}

// POST /c/<id>/admin/enroll — owner imports a roster (paste). `replace` swaps
// the whole roster (Moodle-authoritative); otherwise it's additive.
async function courseEnroll(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  if (!(await getCourse(env.DB, courseId))) return new Response("Course not found", { status: 404 });
  const form = await req.formData();
  const ids = parseStudentIds(String(form.get("student_ids") ?? ""));
  const replace = form.get("replace") != null;
  const now = new Date(Date.now()).toISOString();
  if (replace) await replaceEnrollments(env.DB, courseId, ids, now);
  else await bulkEnroll(env.DB, courseId, ids, now);
  // Invite the whole enrolled∩bound roster into the course GitHub org right after
  // import (bind-time invites miss students enrolled AFTER they bound). The invite
  // itself can't run inline — inviting everyone would blow the Workers subrequest
  // cap — so redirect with a flag and let the admin page auto-run the same bounded
  // chunk loop as the manual button, which walks the ENTIRE roster. Idempotent.
  return redirect(`/c/${encodeURIComponent(courseId)}/admin?autoinvite=1`);
}

function driveRedirect(courseId: string, msg: string): Response {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  return redirect(`${base}?drive_msg=${encodeURIComponent(msg)}`);
}

// A fresh Google access token for the acting staff member, from their connected
// Drive (full scope) token. Shared by Drive sharing + Forms creation. Returns an
// error code instead of throwing so callers can flash it.
async function staffGoogleAccessToken(
  env: Env, nycuId: string,
): Promise<{ token: string } | { error: "no-drive" | "token-error" }> {
  const tok = await getGoogleTokenRow(env.DB, nycuId);
  if (!tok?.google_refresh_token || !scopeHasFullDrive(tok.google_scope)) return { error: "no-drive" };
  try {
    const refresh = await decryptSecret(tok.google_refresh_token, env.GOOGLE_TOKEN_KEY);
    const { accessToken } = await refreshGoogleAccessToken({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      refreshToken: refresh,
    });
    return { token: accessToken };
  } catch (e) {
    console.error("staff google token:", (e as Error).message);
    return { error: "token-error" };
  }
}

// POST /c/<id>/admin/drive/share — share a staff-owned Drive file/folder with
// the course's enrolled+bound students by their Google email. Acts as the
// logged-in staff member via their own connected Google token (full drive
// scope). Per-student failures are counted, not fatal; students with no bound
// Google account are skipped.
async function driveShare(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  if (!(await getCourse(env.DB, courseId))) return new Response("Course not found", { status: 404 });
  const form = await req.formData();
  const fileId = parseDriveFileId(String(form.get("file_id") ?? ""));
  const role = asDriveRole(String(form.get("role") ?? "reader"));
  const notify = form.get("notify") != null;
  if (!fileId) return driveRedirect(courseId, "no-file");

  // Acting staff must have connected Drive (full scope) and have a stored token.
  const at = await staffGoogleAccessToken(env, s.nycu!.id);
  if ("error" in at) return driveRedirect(courseId, at.error);
  const accessToken = at.token;

  // Recipients: bound students, scoped to the enrolled roster once one exists
  // (else all bound — back-compat with the other course views). Students with no
  // bound Google account can't be shared with → skipped.
  const set = await enrolledSet(env, courseId);
  const bound = (await listBindings(env.DB)).filter((b) => !set || set.has(b.nycu_id));
  const recipients = bound.filter((b) => b.google_email);
  const skipped = bound.length - recipients.length;

  let shared = 0;
  let errors = 0;
  for (const r of recipients) {
    try {
      await shareFileWithUser(accessToken, fileId, r.google_email!, role, { notify });
      shared++;
    } catch (e) {
      errors++;
      console.error(`drive share failed for ${r.google_email}:`, (e as Error).message);
    }
  }
  return driveRedirect(courseId, `done:${shared}:${errors}:${skipped}`);
}

function formsRedirect(courseId: string, msg?: string): Response {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  return redirect(msg ? `${base}?forms_msg=${encodeURIComponent(msg)}` : base);
}

function formResponderEmailsFromEnrollments(
  enrolled: Array<{ email?: string | null; google_email?: string | null }>,
): string[] {
  const emails = new Map<string, string>();
  for (const e of enrolled) {
    for (const raw of [e.email, e.google_email]) {
      const email = (raw ?? "").trim();
      const key = email.toLocaleLowerCase();
      if (key.includes("@") && !emails.has(key)) emails.set(key, email);
    }
  }
  return [...emails.values()];
}

// POST /c/<id>/admin/forms/add — attach a Google Form (title + share URL) to the
// course. Students see it on /me and answer signed into Google (the form's own
// settings enforce sign-in / email collection). Course staff may manage forms.
async function formAdd(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  if (!(await getCourse(env.DB, courseId))) return new Response("Course not found", { status: 404 });
  const form = await req.formData();
  const title = String(form.get("title") ?? "").trim();
  const url = String(form.get("url") ?? "").trim();
  const preEnroll = form.get("pre_enroll") != null;
  // Only http(s) links — blocks javascript:/data: ever reaching the stored href.
  if (!title || !/^https?:\/\//i.test(url)) return formsRedirect(courseId, "bad");
  await addCourseForm(env.DB, courseId, title, url, new Date(Date.now()).toISOString(), null, preEnroll);
  return formsRedirect(courseId);
}

async function formRemove(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const id = Number(form.get("id"));
  if (Number.isInteger(id)) await removeCourseForm(env.DB, id, courseId);
  return formsRedirect(courseId);
}

// POST /c/<id>/admin/forms/create — create a NEW Google Form via the Forms API
// (as the acting staff's connected Google account) and attach it to the course.
// Staff then edit it in Google to add questions; students fill the responderUri.
async function formCreate(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  if (!(await getCourse(env.DB, courseId))) return new Response("Course not found", { status: 404 });
  const form = await req.formData();
  const title = String(form.get("title") ?? "").trim();
  const preEnroll = form.get("pre_enroll") != null;
  if (!title) return formsRedirect(courseId, "bad");
  const at = await staffGoogleAccessToken(env, s.nycu!.id);
  if ("error" in at) return formsRedirect(courseId, at.error); // "no-drive" | "token-error"
  try {
    const { formId, responderUri } = await createGoogleForm(at.token, title);
    await addCourseForm(env.DB, courseId, title, responderUri, new Date(Date.now()).toISOString(), formId, preEnroll);
  } catch (e) {
    console.error("form create failed:", (e as Error).message);
    return formsRedirect(courseId, "create-error");
  }
  return formsRedirect(courseId);
}

// POST /c/<id>/admin/forms/group/sync — sync Moodle emails + bound Google
// emails into the course Google Group so Google Forms responder access can be
// granted to one group. Removes only ordinary MEMBER users not in the target
// list; OWNER/MANAGER and nested GROUP members are protected.
async function formGroupSync(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Course not found", { status: 404 });
  const groupEmail = (course.google_group_email ?? "").trim();
  if (!groupEmail) return formsRedirect(courseId, "group-missing");

  const tok = await getGoogleTokenRow(env.DB, s.nycu!.id);
  if (!tok?.google_refresh_token || !scopeHasFullDrive(tok.google_scope)) return formsRedirect(courseId, "no-drive");
  if (!scopeHasGroupMember(tok.google_scope)) return formsRedirect(courseId, "group-scope");

  const at = await staffGoogleAccessToken(env, s.nycu!.id);
  if ("error" in at) return formsRedirect(courseId, at.error);

  const enrolled = await listEnrolledWithBinding(env.DB, courseId);
  const targetEmails = formResponderEmailsFromEnrollments(enrolled);
  try {
    const result = await syncGoogleGroupMembers(at.token, groupEmail, targetEmails);
    return formsRedirect(
      courseId,
      `group-done:${result.added}:${result.removed}:${result.kept}:${result.skippedProtected}:${result.errors}`,
    );
  } catch (e) {
    console.error("group sync failed:", (e as Error).message);
    return formsRedirect(courseId, "group-error");
  }
}

function classroomRedirect(courseId: string, msg: string): Response {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  return redirect(`${base}?classroom_msg=${encodeURIComponent(msg)}`);
}

// POST /c/<id>/admin/classroom/invite — invite the course's enrolled+bound
// students (by Google email) into the course's Google Classroom as students.
// Acts as the logged-in staff's connected Google account (must be a teacher of
// that Classroom). Needs the course's google_classroom_id set. Per-student
// failures counted; students with no bound Google account are skipped; ones
// already invited/enrolled count as "already".
async function classroomInvite(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  const course = await getCourse(env.DB, courseId);
  if (!course) return new Response("Course not found", { status: 404 });
  const classroomId = parseClassroomId(course.google_classroom_id ?? "");
  if (!classroomId) return classroomRedirect(courseId, "no-classroom");
  const at = await staffGoogleAccessToken(env, s.nycu!.id);
  if ("error" in at) return classroomRedirect(courseId, at.error); // no-drive | token-error

  const set = await enrolledSet(env, courseId);
  const bound = (await listBindings(env.DB)).filter((b) => !set || set.has(b.nycu_id));
  const recipients = bound.filter((b) => b.google_email);
  const skipped = bound.length - recipients.length;

  let invited = 0;
  let already = 0;
  let errors = 0;
  for (const r of recipients) {
    try {
      const res = await inviteToClassroom(at.token, classroomId, r.google_email!);
      if ("already" in res) already++;
      else invited++;
    } catch (e) {
      errors++;
      console.error(`classroom invite failed for ${r.google_email}:`, (e as Error).message);
    }
  }
  return classroomRedirect(courseId, `done:${invited}:${already}:${errors}:${skipped}`);
}

// Split a pasted blob of 學號 on commas / whitespace / newlines.
function parseStudentIds(blob: string): string[] {
  return blob.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
}

function normalizedFieldKey(key: string): string {
  return key.toLocaleLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
}

function fieldString(row: unknown, keys: string[]): string {
  if (typeof row !== "object" || row == null) return "";
  const wanted = new Set(keys.map(normalizedFieldKey));
  const seen = new Set<unknown>();
  const stack: unknown[] = [row];
  while (stack.length) {
    const cur = stack.shift();
    if (typeof cur !== "object" || cur == null || seen.has(cur)) continue;
    seen.add(cur);
    if (Array.isArray(cur)) {
      stack.push(...cur);
      continue;
    }
    const record = cur as Record<string, unknown>;
    for (const [key, raw] of Object.entries(record)) {
      if (wanted.has(normalizedFieldKey(key))) {
        const value = String(raw ?? "").trim();
        if (value && value !== "[object Object]") return value;
      }
    }
    for (const raw of Object.values(record)) {
      if (typeof raw === "object" && raw != null) stack.push(raw);
    }
  }
  return "";
}

function moodleStudentName(row: unknown): string {
  const direct = fieldString(row, [
    "name", "fullname", "full_name", "displayname", "display_name", "realname", "real_name",
    "姓名", "全名", "名字",
  ]);
  if (direct) return direct;
  const first = fieldString(row, ["firstname", "first_name", "firstName", "givenname", "given_name"]);
  const last = fieldString(row, ["lastname", "last_name", "lastName", "surname", "familyname", "family_name"]);
  return [first, last].filter(Boolean).join(" ").trim();
}

// POST /api/enrollments/ingest — token-auth roster import for automation
// (e.g. seminar-moodle pushing Moodle participants). Body supports either:
// { course_id | moodle_course_id, students: [{ student_id, name?/fullname?/user.fullname?/firstname+lastname?, email? }], replace?: bool }
// or the legacy { course_id | moodle_course_id, student_ids: [...], replace?: bool }.
// moodle_course_id is resolved to a course_id via courses.moodle_course_id, so
// the caller can send the Moodle numeric id it already has.
async function enrollmentsIngest(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { course_id?: unknown; moodle_course_id?: unknown; students?: unknown; student_ids?: unknown; replace?: unknown }
    | null;
  const studentRows = Array.isArray(body?.students)
    ? body!.students
        .map((x) => ({
          student_id: fieldString(x, ["student_id", "studentid", "username", "idnumber", "userid", "user_id", "學號"]),
          name: moodleStudentName(x),
          email: fieldString(x, ["email", "mail", "emailaddress", "email_address", "電子郵件", "信箱"]),
        }))
        .filter((x) => x.student_id)
    : null;
  const list = studentRows ?? (Array.isArray(body?.student_ids) ? body!.student_ids : null);
  if (!list) return new Response("Bad request", { status: 400 });
  let course_id = typeof body?.course_id === "string" ? body.course_id : "";
  const moodleId = body?.moodle_course_id != null ? String(body.moodle_course_id) : "";
  if (!course_id && moodleId) {
    const c = await getCourseByMoodleId(env.DB, moodleId);
    if (!c) return new Response(`No course mapped to moodle_course_id ${moodleId}`, { status: 404 });
    course_id = c.course_id;
  }
  if (!course_id) return new Response("Bad request", { status: 400 });
  if (!(await getCourse(env.DB, course_id))) return new Response("Unknown course", { status: 404 });
  const ids = studentRows ?? list.filter((x): x is string => typeof x === "string");
  if (ids.length > MAX_INGEST_ROWS) return new Response("Too many rows", { status: 413 });
  const now = new Date(Date.now()).toISOString();
  const n = body?.replace
    ? await replaceEnrollments(env.DB, course_id, ids, now)
    : await bulkEnroll(env.DB, course_id, ids, now);
  const withName = studentRows?.filter((x) => x.name).length ?? 0;
  const withEmail = studentRows?.filter((x) => x.email).length ?? 0;
  return new Response(JSON.stringify({ ok: true, course_id, enrolled: n, with_name: withName, with_email: withEmail }), {
    headers: { "Content-Type": "application/json" },
  });
}

// Trusted push of project groups (+ members) from seminar-moodle for peer
// evaluation. Accepts `course_id` directly, or `moodle_course_id` which is
// resolved via courses.moodle_course_id (mirrors `enrollmentsIngest`), so the
// pusher can send the Moodle numeric id it already has. When course_id is given
// it does NOT require a pre-existing `courses` row.
async function groupsIngest(req: Request, env: Env): Promise<Response> {
  if (!bearerOk(req, env)) return new Response("Unauthorized", { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { course_id?: unknown; moodle_course_id?: unknown; groups?: unknown; replace?: unknown }
    | null;
  if (!Array.isArray(body?.groups)) return new Response("Bad request", { status: 400 });
  let courseId = typeof body?.course_id === "string" ? body.course_id.trim() : "";
  const moodleId = body?.moodle_course_id != null ? String(body.moodle_course_id).trim() : "";
  if (!courseId && moodleId) {
    const c = await getCourseByMoodleId(env.DB, moodleId);
    if (!c) return new Response(`No course mapped to moodle_course_id ${moodleId}`, { status: 404 });
    courseId = c.course_id;
  }
  if (!courseId) return new Response("Bad request", { status: 400 });
  const groups: { group_id: string; title: string; members: string[] }[] = [];
  let memberCount = 0;
  for (const g of body!.groups as unknown[]) {
    const o = g as { group_id?: unknown; title?: unknown; members?: unknown } | null;
    const gid = typeof o?.group_id === "string" ? o.group_id.trim() : "";
    if (!gid || !Array.isArray(o?.members)) return new Response("Bad request", { status: 400 });
    const members = (o!.members as unknown[])
      .filter((m): m is string => typeof m === "string")
      .map((m) => m.trim())
      .filter(Boolean);
    memberCount += members.length;
    if (memberCount > MAX_INGEST_ROWS) return new Response("Too many rows", { status: 413 });
    groups.push({ group_id: gid, title: typeof o?.title === "string" ? o.title.trim() : "", members });
  }
  if (body!.replace === true) await replaceGroups(env.DB, courseId, groups);
  else await upsertGroups(env.DB, courseId, groups);
  return new Response(JSON.stringify({ ok: true, groups: groups.length, members: memberCount }), {
    headers: { "Content-Type": "application/json" },
  });
}

async function courseDelete(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireAdmin(req, env); // owner only — destructive
  if (s instanceof Response) return s;
  const form = await req.formData();
  const nycuId = String(form.get("nycu_id") ?? "");
  if (nycuId) await deleteBinding(env.DB, nycuId);
  return redirect(`/c/${encodeURIComponent(courseId)}/admin`);
}

// Fallback course for grade ingests that don't (yet) carry a course_id — dsjudge
// starts sending one in Phase 2. Admin routes are course-scoped (/c/<id>/) as
// of Phase 1b and no longer use this.
function defaultCourse(env: Env): string {
  return env.DEFAULT_COURSE_ID || "ds-2026";
}

export interface StudentTeamSyncResult {
  total: number;      // full enrolled∩bound count
  processed: number;  // handled in this chunk
  added: number;
  failed: number;
  done: boolean;      // nextOffset >= total
  nextOffset: number;
  skipped?: string;   // "not-configured" when org/team/token missing
}

// Add a bounded window of enrolled∩bound students to the course GitHub team.
// One subrequest/student (addTeamMembership also invites non-members to the org),
// and a `limit` (default 40) keeps each invocation under the Workers ~50
// subrequest cap — the caller loops with `offset` until `done`.
export async function syncStudentsToTeam(
  env: Env, courseId: string,
  opts: { offset?: number; limit?: number; fetcher?: typeof fetch } = {},
): Promise<StudentTeamSyncResult> {
  const fetcher = opts.fetcher ?? fetch;
  const course = await getCourse(env.DB, courseId);
  const org = course ? effectiveOrg(env, course) : "";
  const team = (course?.github_team_slug ?? "").trim();
  // An org is required; a team is optional. With a team we add membership (which
  // also org-invites non-members); without one we send a plain org invite — so a
  // teamless course can still pull its enrolled∩bound students into the org.
  if (!org || !env.ORG_INVITE_TOKEN)
    return { total: 0, processed: 0, added: 0, failed: 0, done: true, nextOffset: 0, skipped: "not-configured" };
  // Each chunk re-queries the enrolled∩bound list (per-chunk snapshot): a roster
  // change mid-run could shift the window, but re-running is safe because
  // addTeamMembership is add-only/idempotent.
  const all = (await listEnrolledWithBinding(env.DB, courseId)).filter((s) => s.github_login);
  const total = all.length;
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = opts.limit ?? 40;
  const slice = all.slice(offset, offset + limit);
  let added = 0, failed = 0;
  for (const s of slice) {
    try {
      if (team) await addTeamMembership(org, team, s.github_login!, env.ORG_INVITE_TOKEN, fetcher);
      else await inviteOrgMember(org, s.github_login!, env.ORG_INVITE_TOKEN, fetcher);
      added++;
    } catch (e) {
      failed++;
      console.error(`student org/team sync failed (${s.github_login}):`, (e as Error).message);
    }
  }
  const nextOffset = offset + slice.length;
  return { total, processed: slice.length, added, failed, done: nextOffset >= total, nextOffset };
}

// Sync a staff member to the GitHub org + staff team (scope: team+org).
// Best-effort, never throws. Returns a short status code for the /admin flash:
// "" (no GitHub sync configured), "ok", "no-binding" (TA hasn't bound GitHub),
// or "error". The staff DB row is the source of truth; GitHub is a side effect.
async function syncStaffToGitHub(env: Env, nycuId: string, add: boolean): Promise<string> {
  if (!(env.COURSE_ORG && env.ORG_INVITE_TOKEN && env.STAFF_TEAM)) return "";
  const b = await getBinding(env.DB, nycuId);
  const login = b?.github_login;
  if (!login) return "no-binding";
  const { COURSE_ORG: org, STAFF_TEAM: team, ORG_INVITE_TOKEN: tok } = env;
  try {
    if (add) {
      await inviteOrgMember(org, login, tok);          // org
      await addTeamMembership(org, team, login, tok);  // staff team
    } else {
      await removeTeamMembership(org, team, login, tok); // staff team
      await removeOrgMember(org, login, tok);            // org
    }
    return "ok";
  } catch (e) {
    console.error("staff github sync failed:", (e as Error).message);
    return "error";
  }
}

function adminRedirect(courseId: string, msg: string): Response {
  const base = `/c/${encodeURIComponent(courseId)}/admin`;
  return redirect(msg ? `${base}?staff_msg=${encodeURIComponent(msg)}` : base);
}

// Staff management — OWNER only (so a TA can't add/remove staff = no escalation).
async function staffAdd(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const id = String(form.get("nycu_id") ?? "").trim();
  if (!id) return redirect(`/c/${encodeURIComponent(courseId)}/admin`);
  await addStaff(env.DB, courseId, id, s.nycu!.id, new Date(Date.now()).toISOString());
  return adminRedirect(courseId, await syncStaffToGitHub(env, id, true));
}

async function staffRemove(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireAdmin(req, env);
  if (s instanceof Response) return s;
  const form = await req.formData();
  const id = String(form.get("nycu_id") ?? "").trim();
  if (!id) return redirect(`/c/${encodeURIComponent(courseId)}/admin`);
  await removeStaff(env.DB, courseId, id);
  return adminRedirect(courseId, await syncStaffToGitHub(env, id, false));
}

async function studentsTeamSync(req: Request, env: Env, courseId: string): Promise<Response> {
  const s = await requireCourseStaff(req, env, courseId);
  if (s instanceof Response) return s;
  let offset = 0;
  try { offset = Number((await req.json() as { offset?: number } | null)?.offset) || 0; } catch { offset = 0; }
  const r = await syncStudentsToTeam(env, courseId, { offset, limit: 40 });
  return new Response(JSON.stringify(r), { headers: { "content-type": "application/json" } });
}
