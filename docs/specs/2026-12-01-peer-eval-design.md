# 同儕互評（Peer Evaluation）設計文件

Date: 2026-12-01
Repo: `maccount`（Cloudflare Worker + D1）
Status: Draft for approval

## 1. 目的與動機（Intent & Why）

修課學生看過所有專題的簡報、聽過報告後，由**每位學生為每一組專題評一個等第**（A+/A/…），系統彙整成每組的分數，作為各組專題成績的**參考輸入**。老師保留最終裁量（決定權重、如何計入）。

這是「同儕互評」而非匿名投票：等第會計入成績，所以身分要可信、一人一票、不能評自己那組、事後可稽核。

對象：軟體測試（swtest）這門課的 ~46 組專題與 ~90 位修課學生；課堂現場用手機填寫。

## 2. 目標 / 非目標 / 反目標

**目標**
- 學生用 maccount（NYCU）登入，開一條共同連結，看到一頁 ~45 組、逐組選等第、送出。
- 自動擋掉「評自己那組」；一人對一組最多一票；截止前可修改。
- 學生自選要評哪幾組，但**至少評 10 組**才算完成。
- 老師端看到每組的平均分數、票數、等第分布，可匯出 CSV。
- 票數少的組做統計修正（向全班平均收縮），避免 2–3 票就衝到極端。

**非目標**
- 不自動把同儕分數加權成最終專題成績、也不自動寫回 Moodle（那是 seminar-moodle／老師那端的事；本功能只輸出彙整結果＋CSV）。
- 不做多向度評分表（內容／表達／技術分項）——每組只評**一個整體等第**。日後要分項再擴充。
- 不重用 `course_forms`（它只是外部 Google 表單的連結清單，不存作答）。
- 學生端不顯示任何彙整或他人投票（計入成績，保持私密）。

**反目標（即使功能可動也算失敗）**
- 票數少的組被一兩票左右、或因樣本少而不公平 → 用收縮修正 + 顯示票數。
- 變成「只有朋友來互評、互給高分」 → 用「至少 10 組」鼓勵廣泛覆蓋（完成要件）＋少票收縮修正。（註：使用者決定**計分納入所有已投票**，不以是否達 10 組過濾，見 §5.4；low-N 公平性因此主要靠收縮。）
- 身分可冒用、無法稽核 → 綁 maccount 登入 + 存 rater_id。

## 3. 限制（Constraints）

- maccount 架構：單一 `src/index.ts` router、D1（SQLite）、HMAC 簽章 session、`requireLogin`／`requireCourseStaff` 既有 gate、i18n（zh-Hant/en）、HTML 全程 `h()` XSS 跳脫、migration 命名 `NNNN_*.sql`、測試 `npm test`（vitest+workerd+D1）＋`npx tsc --noEmit`＋Playwright、**手動 `wrangler deploy`**、`main` 受保護（走 PR）。
- 本機環境 **D1 CLI 被封**：migration/資料變更部署後由老師在 admin UI／app 驗證，不在本機直接下 D1 query。
- `wrangler.toml` 為本機未提交檔（真值不進版控）；新非機密 var 要同步進 `wrangler.toml.example`。
- 現場 ~90 人用手機同時填 → 表單要單頁、行動裝置友善、快。
- **分組名單目前在 seminar-moodle**（`inventory.json`：group→members(學號)）；maccount 本身**沒有專題分組概念**（只有個人 enrollment），需新增分組資料並由 seminar-moodle 推入。

## 4. 考慮過的做法（Approaches）

- **A. 做進 maccount（採用）**：學生端表單＋儲存＋彙整都在 maccount。利用既有 NYCU 登入（session `nycu.id` = 學號）、per-course enrollment 名單、staff gate、D1、CSV、i18n。身分天生可信、一條共同連結、免發 90 條連結或短碼。
- **B. 獨立小網站＋自建登入**：等於把 maccount 的身分與名單再做一遍，費工又不穩。**不採用**。
- **C. 真的 Google Form**：無法自動擋自評、綁 maccount 身分、強制至少 10 組、也拿不到結構化資料做收縮彙整。**不採用**；改自建「長得像表單」的頁面。

使用者已選 **A**。

## 5. 設計（The How）

### 5.1 資料模型（新 migration `migrations/0029_peer_eval.sql`）

四張表，沿用現有鍵慣例（`course_id` 前綴、學號為 join key）：

```sql
-- 專題分組登錄（由 seminar-moodle 推入）
CREATE TABLE project_groups (
  course_id   TEXT NOT NULL,
  group_id    TEXT NOT NULL,          -- 'Group11' 等穩定代號
  title       TEXT NOT NULL DEFAULT '',  -- 專題題目（顯示於表單；由 ingest 帶入，取自 proposal）
  created_at  TEXT NOT NULL,
  PRIMARY KEY (course_id, group_id)
);

-- 分組成員（獨立於 enrollments，才不會被 Moodle replaceEnrollments 洗掉）
CREATE TABLE group_members (
  course_id   TEXT NOT NULL,
  group_id    TEXT NOT NULL,
  student_id  TEXT NOT NULL,          -- 學號
  PRIMARY KEY (course_id, student_id) -- 一生一組
);
CREATE INDEX idx_group_members_group ON group_members(course_id, group_id);

-- 同儕投票（一 rater 對一 group 一列；upsert = 可改）
CREATE TABLE peer_eval_votes (
  course_id   TEXT NOT NULL,
  rater_id    TEXT NOT NULL,          -- 評分者學號
  group_id    TEXT NOT NULL,          -- 被評的組
  grade       TEXT NOT NULL,          -- 'A+'|'A'|'A-'|'B+'|'B'|'B-'|'C'
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (course_id, rater_id, group_id)
);
CREATE INDEX idx_peer_votes_group ON peer_eval_votes(course_id, group_id);

-- 每課一個評分回合的設定
CREATE TABLE peer_eval_config (
  course_id   TEXT PRIMARY KEY,
  open_at     TEXT,                   -- ISO8601，可空=未設
  due_at      TEXT,                   -- 截止；過了唯讀
  min_votes   INTEGER NOT NULL DEFAULT 10,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
```

等第→分數對照為**程式常數**（`GRADE_POINTS`），預設可調：
`A+=100, A=93, A-=88, B+=84, B=80, B-=76, C=70`。（使用者已同意數字日後可調；先放常數，若要 per-course 可調再搬進 config。）

### 5.2 分組名單怎麼進 maccount

新增受信任 ingest 端點，鏡像既有 `/api/enrollments/ingest`：

- `POST /api/groups/ingest`，`Authorization: Bearer <GRADES_INGEST_TOKEN>`，body
  `{ course_id, groups: [{ group_id, title, members: [student_id,…] }], replace?: bool }`。
  `replace=true` → 以本批取代該課 `project_groups`+`group_members`（同步）；否則 upsert 累加。
- 由 **seminar-moodle 端一支小腳本**把 `inventory.json`（group→members 學號）轉成上述 payload 推來（companion task，見 §7）。
- 不含提交 PDF 的 Group45 等空組可照推（只是沒人評他們、或他們也要被評——由 §5.4 決定呈現）。

### 5.3 路由（在 `src/index.ts` dispatcher 註冊）

**學生端（`requireLogin`，巢狀在 `/me/` 之下以沿用 `safeNext` 登入回導）**
- `GET /me/peereval/<course_id>` — 評分表單頁（`peerEvalPage`）。
  - 驗 `isEnrolled(course_id, studentId)`（**全部修課學生皆可評**），否則婉拒。
  - 讀 `groupForStudent` 找出自己那組 → **從清單隱藏**；查無分組者（助教／旁聽等）不隱藏任何組，可評全部。
  - 列出該課所有其他 `project_groups`（**含未交／未上台的組，如 Group45**），每列顯示**組號＋專題題目**，配一排**等第按鈕**（7 級，點選／再點取消＝未評），**用現有投票預填**。
  - 顯示進度「已評 N／至少 10」與截止時間 banner（`due_at` 過了整頁唯讀）。
- `POST /me/peereval/<course_id>/submit` — `peerEvalSubmit`。
  - 伺服器端強制：僅限 `open_at`～`due_at` 之間；不得評自己那組；等第值合法；一 rater 一 group 一列（`ON CONFLICT … DO UPDATE`，batch）。
  - 「完成」= 評了 ≥ `min_votes` 組（**僅為完成標記，不過濾計分**）；未達門檻仍可**存草稿**並標示未完成，其票一樣計入（見 §5.4）。
  - 送出即 upsert，截止前可重複修改。

**老師端（`requireCourseStaff`，掛進 `courseAdminRouter`）**
- `GET /c/<course_id>/admin/peereval` — 彙整表（`peerEvalAdminPage`）：每組 **票數 N／原始平均／收縮後分數／等第分布**；另列「未完成評分的學生數／名單」。
- `GET /c/<course_id>/admin/peereval.csv` — 匯出（`toPeerEvalCsv`）。
- `POST /c/<course_id>/admin/peereval/config` — 設定 `open_at`／`due_at`／`min_votes`。時間以**台灣本地**輸入、存成 +08:00；handler 以絕對時刻比較。**`open_at` 空＝立即開放；`due_at` 空＝不自動關**（直到設定）。

### 5.4 彙整（純函式 `src/peereval.ts` 的 `aggregatePeerEval`，鏡像 `scoreboard.ts`）

對每組算：
- `count` = 收到票數；
- `average` = 等第映射分數的平均（原始）；
- `distribution` = 各等第張數；
- `shrunk` = 向全班平均收縮：`(count*average + m*globalMean) / (count + m)`，`m` 預設 5（pseudo-count，可調），`globalMean` = 全部投票的平均分。

**計分納入所有已投的票**（不因投票者未達 `min_votes` 而排除——使用者決定）；low-N 組的公平性由上述收縮處理。老師端同時顯示 `average`、`shrunk`、`count`，由老師判讀並決定如何計入。**本功能不自動定案最終成績。**

自己那組：不納入自己的投票（已在表單隱藏＋伺服器擋）。空組（無人提交專題，如 Group45）仍可被列為「可被評」的對象或排除——**預設列入可被評**（同學仍可對其簡報評分）；若老師要排除，用 config 或不 ingest 該組。

### 5.5 匿名與稽核

- `peer_eval_votes` 存 `rater_id`：用於一人一票、自我排除、事後稽核。
- 老師端彙整預設**以組為單位**（不逐筆顯示誰給誰），但 owner 可稽核原始投票。
- 學生端**永不**看到他人投票或任何彙整。

### 5.6 UI / i18n / 安全

- `peerEvalPage`／`peerEvalAdminPage` 放 `src/html.ts`，用 `documentStart(lang,…)`＋`h()` 跳脫；表單手機友善（單欄、大按鈕/下拉）。
- i18n 字串加進 `src/i18n.ts` 的 `Strings` 介面與 `T.zh`/`T.en`。
- CSV 用 `src/csv.ts` 的 `esc()` 樣式新增 `toPeerEvalCsv`。

### 5.7 測試與部署

- `test/peereval.test.ts`：`aggregatePeerEval` 純函式（含收縮、極端票數）、handler 規則（自評擋除、min_votes、截止唯讀、upsert 可改）、D1（`applyD1Migrations`）。
- `npm test` + `npx tsc --noEmit` + `npm run test:ui` 全綠。
- 走 PR 進 `main`（受保護）；合併後**手動** `npx wrangler deploy` + `npx wrangler d1 migrations apply maccount --remote`（本機 D1 CLI 被封 → 由老師執行／在 admin UI 驗證）。
- 新非機密 var（若有，如預設 `min_votes`）同步進 `wrangler.toml` 與 `wrangler.toml.example`；`GRADES_INGEST_TOKEN` 沿用既有。

## 6. 決策摘要（我的預設，經此文件核可即定案）

| 項目 | 決定 |
|---|---|
| 計入方式 | 輸出每組平均＋收縮分＋CSV 作參考；老師決定權重，不自動寫回 Moodle |
| 等第級距 | A+/A/A-/B+/B/B-/C 七級；映射 100/93/88/84/80/76/70（可調） |
| 評分向度 | 單一整體等第（非分項） |
| 表單呈現 | 每列組號＋專題題目；等第用**按鈕列**（非下拉）；**含未交／未上台的組** |
| 評分者 | 全部修課學生皆可評；查無分組者不隱藏任何組；完成度以修課名單為分母 |
| 門檻 | 至少評 10 組＝完成標記（**不過濾計分**）；低於門檻可存草稿，其票仍計入 |
| 時間 | 回合時間以台灣本地輸入存 +08:00；`open_at` 空＝立即開放、`due_at` 空＝不自動關 |
| 自評 | 隱藏＋伺服器擋 |
| 少票修正 | 向全班平均收縮，pseudo-count m=5（可調），並列原始平均＋票數 |
| 匿名 | 同學互相匿名；老師端以組彙整、owner 可稽核；學生看不到彙整 |
| 分組來源 | seminar-moodle 經 `/api/groups/ingest` 推入 |
| 家 | maccount，新表 migration 0029，不重用 course_forms |

## 7. 留給實作者（What's left to the builder）

- `migrations/0029_peer_eval.sql`、`src/db/peereval.ts`（`listGroups`/`groupForStudent`/`getVotesByRater`/`upsertVotes`(batch)/`listVotesForCourse`/config CRUD）、`src/peereval.ts`（`aggregatePeerEval`）、`src/html.ts`（兩頁）、`src/i18n.ts`、`src/csv.ts`、`src/index.ts`（路由＋`/api/groups/ingest`）、`test/peereval.test.ts`。欄位型別、索引、handler 驗證與表單 HTML/CSS 細節由實作者定。
- **Companion（seminar-moodle 端）**：一支小腳本/端點把 `inventory.json` 轉成 `/api/groups/ingest` payload 推入 maccount。可與 maccount 實作並行，獨立成另一個小任務。
- `/api/groups/ingest` 收 `student_id` 時 **trim 正規化**，並以 swtest 實際名單與 session `nycu.id` 逐字比對驗證（防 self-exclusion 因格式差異靜默失效）。
- 老師操作流程（設定回合→發連結→截止→看彙整／匯出→自行計入）寫進 `docs/TA_GUIDE.md`。
