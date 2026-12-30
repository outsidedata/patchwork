---
name: "speckit-tasks"
description: "Generate an actionable, dependency-ordered tasks.md for the feature based on available design artifacts."
argument-hint: "Optional task generation constraints"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/tasks.md"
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

**Check for extension hooks (before tasks generation)**:
- Check if `.specify/extensions.yml` exists in the project root.
- If it exists, read it and look for entries under the `hooks.before_tasks` key
- If the YAML cannot be parsed or is invalid, do not skip silently: tell the user that `.specify/extensions.yml` could not be read (include the parser error) and that no hooks were checked, including any mandatory (`optional: false`) hooks registered there, then continue normally
- Filter out hooks where `enabled` is explicitly `false`. Treat hooks without an `enabled` field as enabled by default.
- For each remaining hook, do **not** attempt to interpret or evaluate hook `condition` expressions:
  - If the hook has no `condition` field, or it is null/empty, treat the hook as executable
  - If the hook defines a non-empty `condition`, skip the hook and leave condition evaluation to the HookExecutor implementation
- When constructing command invocations from hook command names, replace dots (`.`) with hyphens (`-`). For example, `speckit.git.commit` → `/speckit-git-commit`.
- For each executable hook, output the following based on its `optional` flag:
  - **Optional hook** (`optional: true`):
    ```
    ## Extension Hooks

    **Optional Pre-Hook**: {extension}
    Command: `/{command}`
    Description: {description}

    Prompt: {prompt}
    To execute: `/{command}`
    ```
  - **Mandatory hook** (`optional: false`):
    ```
    ## Extension Hooks

    **Automatic Pre-Hook**: {extension}
    Executing: `/{command}`
    EXECUTE_COMMAND: {command}

    Wait for the result of the hook command before proceeding to the Outline.
    ```
    After emitting the block above you MUST actually invoke the hook and wait for it to finish before continuing. Run it the same way you would run the command yourself in this agent/session (the invocation may differ from the literal `{command}` id shown above, e.g. a skills-mode agent runs it as `/skill:speckit-...` or `$speckit-...`). Emitting the block alone does not run the hook.
- If no hooks are registered or `.specify/extensions.yml` does not exist, skip silently

## Drift Check

A separate agent checks what this step made against the user's own words. It never sees this session's reasons, and this session
never checks itself in its place.

`FEATURE_DIR/asked.md` holds those words: everything the user typed after `/speckit-specify`, and everything they have
said about the feature since, word for word and nothing else. Add each new thing they say to its end as they say it. In
a feature that has no `asked.md`, copy the **Input** line of `spec.md` into it first.

1. **Before changing a file**, copy it as it is into `FEATURE_DIR/drift/tasks/before/`, under its own path. That
   includes files a bake or a command is about to write.
2. **When the work is finished**, write `FEATURE_DIR/drift/tasks/changes.diff`: the `diff -u` of every file the step
   changed against its copy, and of every file it made against `/dev/null`. `git status` in core and in `games/` shows
   any file you forgot. `asked.md` and `drift/` are never in it.
3. **Launch the `speckit-drift-check` agent**, a new one every time, never a fork and never one that has already
   answered. Its whole prompt is these three lines:

   ```text
   ASKED: <absolute path of asked.md>
   TASK: Write tasks.md, the list of tasks that build what the user asked for.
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

## Outline

1. **Setup**: Run `.specify/scripts/bash/setup-tasks.sh --json` from repo root and parse FEATURE_DIR, TASKS_TEMPLATE_CONTENT, TASKS_TEMPLATE, and AVAILABLE_DOCS list. `FEATURE_DIR` and `TASKS_TEMPLATE` must be absolute paths when provided. `AVAILABLE_DOCS` is a list of document names/relative paths available under `FEATURE_DIR` (for example `research.md` or `contracts/`). For single quotes in args like "I'm Groot", use escape syntax: e.g 'I'\''m Groot' (or double-quote if possible: "I'm Groot").

2. **Load design documents**: Read from FEATURE_DIR:
   - **Required**: plan.md (tech stack, libraries, structure), spec.md (user stories with priorities)
   - **Optional**: data-model.md (entities), contracts/ (interface contracts), research.md (decisions), quickstart.md (test scenarios)
   - **IF EXISTS**: Load `.specify/memory/constitution.md` for project principles and governance constraints
   - Note: Not all projects have all documents. Generate tasks based on what's available.

3. **Execute task generation workflow**:
   - Load plan.md and extract tech stack, libraries, project structure
   - Load spec.md and extract user stories with their priorities (P1, P2, P3, etc.)
   - If data-model.md exists: Extract entities and constrained fields, including constraints encoded in field types, and map to user stories
   - If contracts/ exists: Map interface contracts to user stories
   - If research.md exists: Extract decisions for setup tasks
   - Generate tasks organized by user story (see Task Generation Rules below)
   - Generate dependency graph showing user story completion order
   - Create parallel execution examples per user story
   - Validate task completeness (each ask in `## What was asked` has every task it needs, and each task names its ask)
   - If data-model.md has constrained fields: Verify every constrained field has an explicit, resolving citation to `data-model.md` and its `Entity.field` in at least one implementing task; correct missing or unresolved citations before returning tasks.md

4. **Generate tasks.md**: Use TASKS_TEMPLATE_CONTENT (from the JSON output above) as the structure. For compatibility with older setup scripts that omit TASKS_TEMPLATE_CONTENT, read TASKS_TEMPLATE instead. Fill with:
   - Correct feature name from plan.md
   - Phase 1: Setup tasks, only when an ask needs something set up
   - Phase 2: Foundational tasks, only when several stories stand on the same new thing
   - Phase 3+: One phase per user story (in priority order from spec.md)
   - Each phase includes: story goal, independent test criteria, tests (if requested), implementation tasks
   - Final Phase: Proof, each ask seen working as quickstart.md says. There is no polish phase: no cleanup, refactoring, hardening or logging the user didn't ask for
   - All tasks must follow the strict checklist format (see Task Generation Rules below)
   - Clear file paths for each task
   - Dependencies section showing story completion order
   - Parallel execution examples per story
   - Every ask is delivered whole. There is no smaller first version

## Check the step

Run the **Drift Check** (above) on everything this step made. Nothing below happens until it passes.

## Mandatory Post-Execution Hooks

**You MUST complete this section before reporting completion to the user.**

Check if `.specify/extensions.yml` exists in the project root.
- If it does not exist, or no hooks are registered under `hooks.after_tasks`, skip to the Completion Report.
- If it exists, read it and look for entries under the `hooks.after_tasks` key.
- If the YAML cannot be parsed or is invalid, do not skip silently: tell the user that `.specify/extensions.yml` could not be read (include the parser error) and that no hooks were checked, including any mandatory (`optional: false`) hooks registered there, then continue to the Completion Report.
- Filter out hooks where `enabled` is explicitly `false`. Treat hooks without an `enabled` field as enabled by default.
- For each remaining hook, do **not** attempt to interpret or evaluate hook `condition` expressions:
  - If the hook has no `condition` field, or it is null/empty, treat the hook as executable
  - If the hook defines a non-empty `condition`, skip the hook and leave condition evaluation to the HookExecutor implementation
- When constructing command invocations from hook command names, replace dots (`.`) with hyphens (`-`). For example, `speckit.git.commit` → `/speckit-git-commit`.
- For each executable hook, output the following based on its `optional` flag:
  - **Mandatory hook** (`optional: false`) — **You MUST emit `EXECUTE_COMMAND:` for each mandatory hook**:
    ```
    ## Extension Hooks

    **Automatic Hook**: {extension}
    Executing: `/{command}`
    EXECUTE_COMMAND: {command}
    ```
    After emitting the block above you MUST actually invoke the hook and wait for it to finish before continuing. Run it the same way you would run the command yourself in this agent/session (the invocation may differ from the literal `{command}` id shown above, e.g. a skills-mode agent runs it as `/skill:speckit-...` or `$speckit-...`). Emitting the block alone does not run the hook.
  - **Optional hook** (`optional: true`):
    ```
    ## Extension Hooks

    **Optional Hook**: {extension}
    Command: `/{command}`
    Description: {description}

    Prompt: {prompt}
    To execute: `/{command}`
    ```

## Completion Report

Output path to generated tasks.md and summary:
- Total task count
- Task count per user story
- Parallel opportunities identified
- Independent test criteria for each story
- Each ask, and the tasks that carry it out
- Format validation: Confirm ALL tasks follow the checklist format (checkbox, ID, labels, file paths)

Context for task generation: $ARGUMENTS

The tasks.md should be immediately executable - each task must be specific enough that an LLM can complete it without context beyond the feature's design documents. This does not require copying those documents into task descriptions.

## Task Generation Rules

**CRITICAL**: Tasks MUST be organized by user story to enable independent implementation and testing.

**Tests are OPTIONAL**: Only generate test tasks if explicitly requested in the feature specification or if user requests TDD approach.

### Checklist Format (REQUIRED)

Every task MUST strictly follow this format:

```text
- [ ] [TaskID] [P?] [Story?] Description with file path (ask)
```

**Format Components**:

1. **Checkbox**: ALWAYS start with `- [ ]` (markdown checkbox)
2. **Task ID**: Sequential number (T001, T002, T003...) in execution order
3. **[P] marker**: Include ONLY if task is parallelizable (different files, no dependencies on incomplete tasks)
4. **[Story] label**: REQUIRED for user story phase tasks only
   - Format: [US1], [US2], [US3], etc. (maps to user stories from spec.md)
   - Setup phase: NO story label
   - Foundational phase: NO story label
   - User Story phases: MUST have story label
   - Proof phase: NO story label
5. **Description**: Clear action with exact file path
6. **(ask)**: REQUIRED on every task, the ask it carries out from `## What was asked`: `(A1)`. A task with no ask isn't written. One for something **Always allowed** in `.claude/agents/speckit-drift-check.md` names the ask it comes with

**Examples**:

- ✅ CORRECT: `- [ ] T005 [P] Implement authentication middleware in src/middleware/auth.py (A2)`
- ✅ CORRECT: `- [ ] T012 [P] [US1] Create User model in src/models/user.py (A1)`
- ❌ WRONG: `- [ ] T016 [US1] Add validation and error handling` (nobody asked for it)
- ❌ WRONG: `- [ ] Create User model` (missing ID and Story label)
- ❌ WRONG: `T001 [US1] Create model` (missing checkbox)
- ❌ WRONG: `- [ ] [US1] Create User model` (missing Task ID)
- ❌ WRONG: `- [ ] T001 [US1] Create model` (missing file path)

### Task Organization

1. **From User Stories (spec.md)** - PRIMARY ORGANIZATION:
   - Each user story (P1, P2, P3...) gets its own phase
   - Map all related components to their story:
     - Models needed for that story
     - Services needed for that story
     - Interfaces/UI needed for that story
     - If tests requested: Tests specific to that story
   - Mark story dependencies (most stories should be independent)

2. **From Contracts**:
   - Map each interface contract → to the user story it serves
   - If tests requested: Each interface contract → contract test task [P] before implementation in that story's phase

3. **From Data Model**:
   - Map each entity to the user story(ies) that need it
   - If entity serves multiple stories: Put in earliest story or Setup phase
   - Relationships → service layer tasks in appropriate story phase
   - data-model.md is the canonical source for field constraints (max/min length, nullable/required, enum values, validation rules), including constraints encoded in field types
   - Cite each constrained field explicitly using `data-model.md` and its exact `Entity.field` in the implementing task description; plain text or links are acceptable when both are unambiguous. A shared implementing task may cite multiple fields
   - Associate each cited field explicitly with its canonical definition. A field mention elsewhere in the task is not a citation merely because other fields in that task cite data-model.md
   - Use citations instead of duplicated constraint prose. Do not require verbatim copies of constraints in tasks.md. Do not restate unchanged constraints; state a constraint only when the task adds to or narrows the canonical rule, and identify that task-specific addition or narrowing. Task-specific constraints MUST NOT contradict the canonical field definition

4. **From Setup/Infrastructure**:
   - Shared infrastructure → Setup phase (Phase 1)
   - Foundational/blocking tasks → Foundational phase (Phase 2)
   - Story-specific setup → within that story's phase

### Phase Structure

- **Phase 1**: Setup (project initialization)
- **Phase 2**: Foundational (blocking prerequisites - MUST complete before user stories)
- **Phase 3+**: User Stories in priority order (P1, P2, P3...)
  - Within each story: Tests (if requested) → Models → Services → Endpoints → Integration
  - Each phase should be a complete, independently testable increment
- **Final Phase**: Proof

## Done When

- [ ] The `speckit-drift-check` agent answered `VERDICT: PASS` on the finished step
- [ ] tasks.md generated with all phases, task IDs, and file paths
- [ ] Extension hooks dispatched or skipped according to the rules in Mandatory Post-Execution Hooks above
- [ ] Completion reported to user with task count and the tasks that carry out each ask
