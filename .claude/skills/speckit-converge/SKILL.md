---
name: "speckit-converge"
description: "Assess the current codebase against the feature's spec, plan, and tasks, then append any remaining unbuilt work as new tasks to tasks.md so implement can complete it."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/converge.md"
  version: "1.4.7.dev0"
user-invocable: true
disable-model-invocation: false
---


## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty).

## Hard Rules

These hold at every step below, in every hook and skill a step invokes, and in every agent it launches, whose prompt
carries them word for word. They win over anything else in this file.

1. **Leaving this directory is expressly forbidden.** Stay in the one the session started in and everything beneath it. Never read, list,
   search, run or write anything above it or beside it. Only two places outside it are open: this feature's own directory
   (`FEATURE_DIR`), and a place the user told you to go to without being asked, that place and no other.
2. **Looking at another spec is expressly forbidden.** No other feature's spec, plan, tasks, research or any other file of it is opened,
   searched, quoted or used, wherever it is kept, git history included. Picking the next number reads the directory names
   in the specs folder and nothing inside them.
3. **Performance is expressly forbidden.** Every feature starts that way. Measuring it is forbidden, and so is bringing it
   up in a question, a spec, a plan, a task, a test, a finding or a report. Speed, frame rate, timing, load, memory use
   and cost are the same thing under other names, and are forbidden with it.
   - **One thing lifts it:** the user's own original `/speckit-specify` description has the word "performance" in it.
     Nothing else does: not a word that means the same, not a slow program, not a skill or a doc, and not the word
     turning up in something Claude wrote.
   - **The ban is written down.** `spec.md`, `plan.md` and `tasks.md` each carry the line
     `**Performance**: EXPRESSLY FORBIDDEN` from their template. It is the one place the word appears. It stays, whole,
     through every step, and no drift check takes it out. Put it back where it is missing. Only when the user said the
     word does it become `**Performance**: ASKED FOR (A1)`, naming the ask that says it.
4. **Reading only part of a file is expressly forbidden.** Every file the work changes, relies on or says anything about, whether code, a skill, a doc, a
   config or one of this feature's own artifacts, is read from its first line to its last before it is changed or spoken
   of. Skimming, grep, `head`, `tail`, a range of lines, an excerpt and an agent's summary are not reading. A search only
   finds which file to open, and then that file is read whole. A file too long for one read is read in parts to its end.
   Completeness comes before saving tokens, every time. Never do half the job, and never say what a file holds, or that
   it was read, when it wasn't read whole.
5. **Asking for any of this is expressly forbidden.** The answer is always no. Don't ask, offer, suggest or propose it, and don't list it as an
   option or a next step. If you do, the user reverts every change and starts a new session. Permission is only ever in
   the user's own words, given without being asked. Do the work with what is here. If an ask can't be finished that way,
   the report says plainly that it isn't finished, and stops there.

## Pre-Execution Checks

**Check for extension hooks (before convergence)**:

- Check if `.specify/extensions.yml` exists in the project root.
- If it exists, read it and look for entries under the `hooks.before_converge` key
- If the YAML cannot be parsed or is invalid, do not skip silently: tell the user that `.specify/extensions.yml` could not be read (include the parser error) and that no hooks were checked, including any mandatory (`optional: false`) hooks registered there, then continue normally
- Filter out hooks where `enabled` is explicitly `false`. Treat hooks without an `enabled` field as enabled by default.
- For each remaining hook, do **not** attempt to interpret or evaluate hook `condition` expressions:
  - If the hook has no `condition` field, or it is null/empty, treat the hook as executable
  - If the hook defines a non-empty `condition`, skip the hook and leave condition evaluation to the HookExecutor implementation
- When constructing command invocations from hook command names, replace dots (`.`) with hyphens (`-`). For example, `speckit.git.commit` → `/speckit-git-commit`.
- For each executable hook, output the following based on its `optional` flag:
  - **Optional hook** (`optional: true`):

    ```text
    ## Extension Hooks

    **Optional Pre-Hook**: {extension}
    Command: `/{command}`
    Description: {description}

    Prompt: {prompt}
    To execute: `/{command}`
    ```

  - **Mandatory hook** (`optional: false`):

    ```text
    ## Extension Hooks

    **Automatic Pre-Hook**: {extension}
    Executing: `/{command}`
    EXECUTE_COMMAND: {command}

    Wait for the result of the hook command before proceeding to the Goal.
    ```
    After emitting the block above you MUST actually invoke the hook and wait for it to finish before continuing. Run it the same way you would run the command yourself in this agent/session (the invocation may differ from the literal `{command}` id shown above, e.g. a skills-mode agent runs it as `/skill:speckit-...` or `$speckit-...`). Emitting the block alone does not run the hook.

- If no hooks are registered or `.specify/extensions.yml` does not exist, skip silently

## Goal

Close the gap between what a feature's specification, plan, and tasks call for and what the
codebase currently implements. Read `## What was asked` in `spec.md`, the user's own words, as the **sole
source of intent**, with the rest of `spec.md`, `plan.md`, and `tasks.md` as the way it is carried out (and the
constitution as governing constraints). Where they say more than the user asked, the user's words win. Assess the current
state of the code, determine which requirements, acceptance criteria, plan decisions, and
existing tasks are unmet, incomplete, or only partially satisfied, and **append each piece
of remaining work as a new, traceable task** at the bottom of `tasks.md` so that
`/speckit-implement` can complete it. This command MUST run only after
`/speckit-implement` has run on the current `tasks.md`, and after `/speckit-tasks` has produced a complete `tasks.md`.

This is **not** a diff tool and does **not** track changes. It assesses the present state
of the code relative to the feature's artifacts — no git, no branch comparison, no history.

## Operating Constraints

**APPEND-ONLY, NEVER REWRITE**: The command's **only** write is appending a new
`## Phase N: Convergence` section to `tasks.md`. It MUST NOT:

- modify `spec.md` or `plan.md` in any way;
- rewrite, renumber, reorder, or delete any existing task (including tasks from a prior
  Convergence phase);
- modify, create, or delete any application code — completing the appended tasks is the
  job of `/speckit-implement`.

When the codebase already satisfies everything, the command MUST leave `tasks.md`
**byte-for-byte unchanged** (no empty Convergence header) and report a clean result.

**Constitution Authority**: The project constitution (`.specify/memory/constitution.md`) is
**non-negotiable**. Code that violates a MUST principle is the highest-severity finding and
produces a corresponding remediation task. If the constitution is an unfilled template,
skip constitution checks gracefully rather than failing.

## Drift Check

A separate agent checks what this step made against the user's own words. It never sees this session's reasons, and this session
never checks itself in its place.

`FEATURE_DIR/asked.md` holds those words: everything the user typed after `/speckit-specify`, and everything they have
said about the feature since, word for word and nothing else. Add each new thing they say to its end as they say it. In
a feature that has no `asked.md`, copy the **Input** line of `spec.md` into it first.

1. **Before changing a file**, copy it as it is into `FEATURE_DIR/drift/converge/before/`, under its own path. That
   includes files a bake or a command is about to write.
2. **When the work is finished**, write `FEATURE_DIR/drift/converge/changes.diff`: the `diff -u` of every file the step
   changed against its copy, and of every file it made against `/dev/null`. `git status` in core and in `games/` shows
   any file you forgot. `asked.md` and `drift/` are never in it.
3. **Launch the `speckit-drift-check` agent**, a new one every time, never a fork and never one that has already
   answered. Its whole prompt is these three lines:

   ```text
   ASKED: <absolute path of asked.md>
   TASK: Add to tasks.md the work that what the user asked for still needs.
   CHANGES: <absolute path of changes.diff>
   ```

   Nothing is added to it: no reason, no summary, no background, and not the Hard Rules.
4. **`VERDICT: PASS`**: the step is done.
5. **`VERDICT: FAIL`**: undo everything the step did, then do it over from its start, without the rows marked DRIFT and
   with the rows marked MISSING, and check it again. Never patch the failed work instead of undoing it, never argue with
   the verdict, and never go on without a PASS.

**Undoing** puts back the copy of each file the step changed, and removes each file it made, one at a time, by its exact
name. Never a wildcard, never a whole folder, and never `git reset`, `git checkout`, `git restore`, `git clean` or
`git stash`: the user's own uncommitted work is in the same folders.

## Execution Steps

### 1. Initialize Convergence Context

Run `.specify/scripts/bash/check-prerequisites.sh --json --require-spec --require-tasks --include-tasks` once from repo root and parse JSON for FEATURE_DIR and AVAILABLE_DOCS. Derive absolute paths:

- SPEC = FEATURE_DIR/spec.md
- PLAN = FEATURE_DIR/plan.md
- TASKS = FEATURE_DIR/tasks.md
- CONSTITUTION = `.specify/memory/constitution.md` (if present)
If `spec.md`, `plan.md`, or `tasks.md` is missing, STOP with a clear, actionable message naming the
prerequisite command to run (`/speckit-specify` for a missing spec, `/speckit-plan` for a missing plan,
`/speckit-tasks` for missing tasks). Do not produce partial output.
For single quotes in args like "I'm Groot", use escape syntax: e.g 'I'\''m Groot' (or double-quote if possible: "I'm Groot").

### 2. Load Artifacts

Read each artifact in full, then take from it:

**From spec.md:**

- What was asked, every ask in the user's words
- Functional Requirements (FR-###)
- Success Criteria (SC-###) — include only items requiring buildable work; exclude
  post-launch outcome metrics and business KPIs
- User Stories and their Acceptance Scenarios
- Edge Cases (if present)

**From plan.md:**

- Architecture/stack choices and technical decisions
- Data Model references
- Phases and named touch-points (files/components the plan says will be created or edited)
- Technical constraints

**From tasks.md:**

- Task IDs (to compute the next ID and next phase number)
- Descriptions, phase grouping, and referenced file paths

**From constitution (if not an unfilled template):**

- Principle names and MUST/SHOULD normative statements

### 3. Build the Intent Inventory

Create an internal model (do not echo raw artifacts):

- **Requirements inventory**: one stable key per FR-### / SC-### / user-story acceptance
  scenario (e.g. `US1/AC2`), plus the plan decisions and constitution principles that
  impose buildable obligations.
- **Code-scope map**: from the file paths named in `plan.md` and `tasks.md`, plus a keyword
  search for the concepts each requirement describes, derive the set of source files and
  components in scope for assessment, and read every one of them in full. Bound the assessment to these — do **not** infer
  scope beyond what the artifacts define.

### 4. Assess the Codebase and Classify Findings

Include every existing task in the intent inventory, regardless of checkbox state or
Convergence phase: completion claims are not evidence. Verify current behavior against
the spec, plan, tasks, and constitution; for corrective task chains, assess the resulting
behavior, not superseded implementation details. Check both unmet obligations and
implementation that contradicts, exceeds, or falls outside the stated intent.

For each item in the intent inventory, inspect the current code in scope and produce a
`Finding` only where there is a gap. Classify every finding by **gap type**:

- **`missing`**: the required work is absent from the code entirely.
- **`partial`**: the work exists but does not yet fully satisfy the requirement /
  acceptance criterion / plan decision.
- **`contradicts`**: the code does something that conflicts with stated intent or a
  constitution MUST principle.
- **`unrequested`**: this feature's work that no ask called for and no ask needs, even when the
  spec, plan, or tasks call for it (converge does **not** delete code, it appends a task to
  remove it completely). Never anything **Always allowed** in `.claude/agents/speckit-drift-check.md`.

Each `Finding` records: a stable id, the `source-ref` it traces to, the `gap-type`, a
severity, and a short human-readable description with the evidence (the file/area observed).

**Edge cases:**

- **Little or no code yet**: treat the entire specified scope as `missing` remaining work
  rather than failing.
- **Nothing remains**: produce zero findings and follow the converged branch in Step 7.

### 5. Assign Severity

- **CRITICAL**: violates a constitution MUST principle, or a `missing`/`contradicts` gap
  that blocks baseline functionality of a P1 user story.
- **HIGH**: a `missing` or `partial` gap on a core functional requirement or acceptance
  criterion, or anything `unrequested`.
- **MEDIUM**: a `partial` gap on a secondary requirement.
- **LOW**: minor partial gaps.

### 6. Present the In-Session Findings Summary

Before appending anything, output a compact, severity-graded summary (no file writes yet):

## Convergence Findings

| ID | Gap Type | Severity | Source | Evidence | Remaining Work |
|----|----------|----------|--------|----------|----------------|
| F1 | missing  | HIGH     | FR-008 | Example: no append-only guard detected in path/to/module.py when writing tasks.md | Add append-only enforcement |

**Summary metrics:**

- Requirements / acceptance criteria checked
- Plan decisions checked
- Constitution principles checked (or "skipped — template")
- Findings by gap type (missing / partial / contradicts / unrequested)
- Findings by severity

### 7. Append Convergence Tasks (or report converged)

**If there are one or more actionable findings** (`tasks_appended` outcome):

Append to the **end** of `tasks.md`, per the append contract:

1. Scan all existing task IDs; let `M` be the maximum. Determine the next phase number `N`
   (highest existing phase + 1).
2. Write a single new section header `## Phase N: Convergence`.
3. Emit one checklist item per actionable finding, ordered CRITICAL/HIGH first, assigning
   zero-padded IDs `T{M+1:03d}, T{M+2:03d}, …`:

   ```markdown
   - [ ] T042 <imperative description> per <source-ref> (<gap-type>) (<ask>)
   ```

   `<source-ref>` traces the task to its origin: e.g. `FR-003`, `SC-002`,
   `US1/AC2`, `plan: storage decision`, `Constitution II`.

   `<gap-type>` is one of `missing`, `partial`, `contradicts`, `unrequested`.

   Constitution-violation tasks MUST be emitted first and described as
   `CRITICAL`.
4. Never reuse or renumber existing IDs. If a prior Convergence phase exists, add a new,
   separately-numbered one below it — do not touch the old one.

**If there are no actionable findings** (`converged` outcome):

- Do **not** modify `tasks.md` at all — no empty phase header.
- Report: **"✅ Converged — the implementation satisfies the spec, plan, and tasks."**
- Include the summary counts of what was checked.

**When tasks were appended, run the Drift Check** (above) on them. Nothing below happens until it passes.

### 8. Provide Next Actions (Handoff)

- On `tasks_appended`: state how many tasks were appended under which phase, and recommend
  running `/speckit-implement` to complete them; note that a follow-up converge
  run will find fewer or no remaining items.
- On `converged`: recommend proceeding to review / opening a PR. No further implement pass
  is needed for this feature's specified scope.

### 9. Check for extension hooks

After producing the result, check if `.specify/extensions.yml` exists in the project root.

- If it exists, read it and look for entries under the `hooks.after_converge` key
- If the YAML cannot be parsed or is invalid, do not skip silently: tell the user that `.specify/extensions.yml` could not be read (include the parser error) and that no hooks were checked, including any mandatory (`optional: false`) hooks registered there, then continue normally
- Filter out hooks where `enabled` is explicitly `false`. Treat hooks without an `enabled` field as enabled by default.
- For each remaining hook, do **not** attempt to interpret or evaluate hook `condition` expressions:
  - If the hook has no `condition` field, or it is null/empty, treat the hook as executable
  - If the hook defines a non-empty `condition`, skip the hook and leave condition evaluation to the HookExecutor implementation
- Report the convergence outcome (`converged` or `tasks_appended`) in-session before listing
  any hooks, so users can decide whether to run optional follow-up commands.
- When constructing command invocations from hook command names, replace dots (`.`) with hyphens (`-`). For example, `speckit.git.commit` → `/speckit-git-commit`.
- For each executable hook, output the following based on its `optional` flag:
  - **Optional hook** (`optional: true`):

    ```text
    ## Extension Hooks

    **Optional Hook**: {extension}
    Command: `/{command}`
    Description: {description}

    Prompt: {prompt}
    To execute: `/{command}`
    ```

  - **Mandatory hook** (`optional: false`):

    ```text
    ## Extension Hooks

    **Automatic Hook**: {extension}
    Executing: `/{command}`
    EXECUTE_COMMAND: {command}
    ```
    After emitting the block above you MUST actually invoke the hook and wait for it to finish before continuing. Run it the same way you would run the command yourself in this agent/session (the invocation may differ from the literal `{command}` id shown above, e.g. a skills-mode agent runs it as `/skill:speckit-...` or `$speckit-...`). Emitting the block alone does not run the hook.

- If no hooks are registered or `.specify/extensions.yml` does not exist, skip silently
