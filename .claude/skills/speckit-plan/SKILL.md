---
name: "speckit-plan"
description: "Execute the implementation planning workflow using the plan template to generate design artifacts."
argument-hint: "Optional guidance for the planning phase"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/plan.md"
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

**Check for extension hooks (before planning)**:
- Check if `.specify/extensions.yml` exists in the project root.
- If it exists, read it and look for entries under the `hooks.before_plan` key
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

1. **Before changing a file**, copy it as it is into `FEATURE_DIR/drift/plan/before/`, under its own path. That
   includes files a bake or a command is about to write.
2. **When the work is finished**, write `FEATURE_DIR/drift/plan/changes.diff`: the `diff -u` of every file the step
   changed against its copy, and of every file it made against `/dev/null`. `git status` in core and in `games/` shows
   any file you forgot. `asked.md` and `drift/` are never in it.
3. **Launch the `speckit-drift-check` agent**, a new one every time, never a fork and never one that has already
   answered. Its whole prompt is these three lines:

   ```text
   ASKED: <absolute path of asked.md>
   TASK: Write plan.md, how what the user asked for will be built, with research.md, quickstart.md, and data-model.md and contracts/ when they are needed.
   CHANGES: <absolute path of changes.diff>
   ```

   Nothing is added to it: no reason, no summary, no background, and not the Hard Rules.
4. **`VERDICT: PASS`**: the step is done.
5. **`VERDICT: FAIL`**: undo everything the step did, ask the user what **Questions After a FAIL** (below) finds, then do
   the step over from its start, without the rows marked DRIFT and with the rows marked MISSING, and check it again.
   Never patch the failed work instead of undoing it, never argue with the verdict, and never go on without a PASS.

**Undoing** puts back the copy of each file the step changed, and removes each file it made, one at a time, by its exact
name. Never a wildcard, never a whole folder, and never `git reset`, `git checkout`, `git restore`, `git clean` or
`git stash`: the user's own uncommitted work is in the same folders.

## Questions After a FAIL

Drift can be Claude filling in something the user never said. When a plan is rejected for that, this step stops and asks
the user, after the failed work is undone and before the step is done over. It asks at no other time.

1. **Find them.** Take away each row marked DRIFT and look at what is left.
   - The asks can still be planned: the row was an addition. Leave it out and ask nothing about it.
   - Something the user would see, hear or feel in the finished program is now undecided, and their words, the docs and
     the code don't settle it: that is a question.
2. **Ask what is undecided, never whether they want the rejected row.** The user asked for two types of a thing, and a
   button to choose between them was rejected. "What decides which type you get?" is a question. "Do you want a button to
   choose the type?" is the drift again.
3. **Ask them all at once**, as many as there are, in plain words. Each says what will be seen either way, and has its answers
   lettered with the recommended one as A, so that "all A" answers everything. Then wait.
4. **Write each question and its answer, word for word, at the end of `asked.md`**, and add each answer to
   `## What was asked` in `spec.md` as the next ask. Then start the step over. Its copies are taken after the answers are
   in, so undoing it again never takes an answer out.

A question never brings up anything the Hard Rules forbid, or how the code is written.

**When the user has said no questions**, in any words, in `asked.md` or since, none is asked. Claude works out what is
needed and builds it, and what comes out wrong is Claude's to fix.

## Outline

1. **Setup**: Run `.specify/scripts/bash/setup-plan.sh --json` from repo root and parse JSON for FEATURE_SPEC, IMPL_PLAN, FEATURE_DIR, BRANCH. For single quotes in args like "I'm Groot", use escape syntax: e.g 'I'\''m Groot' (or double-quote if possible: "I'm Groot").

2. **Load context**: Read FEATURE_SPEC and `.specify/memory/constitution.md`. Load IMPL_PLAN template (already copied).

3. **Execute plan workflow**: Follow the structure in IMPL_PLAN template to:
   - Fill Technical Context (mark unknowns as "NEEDS CLARIFICATION")
   - Fill Constitution Check section from constitution
   - Evaluate gates (ERROR if violations unjustified)
   - Phase 0: Generate research.md (resolve all NEEDS CLARIFICATION)
   - Phase 1: Generate quickstart.md, and data-model.md and contracts/ when an ask needs them
   - Re-evaluate Constitution Check post-design

## Check the step

When Phase 0 and Phase 1 (below) are written and `IMPL_PLAN` has its `## What was asked` table, run the **Drift Check**
(above) on everything this step made. No hook runs and nothing is reported until it passes.

## Mandatory Post-Execution Hooks

**You MUST complete this section before reporting completion to the user.**

Check if `.specify/extensions.yml` exists in the project root.
- If it does not exist, or no hooks are registered under `hooks.after_plan`, skip to the Completion Report.
- If it exists, read it and look for entries under the `hooks.after_plan` key.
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

Command ends after Phase 1 design. Report branch, IMPL_PLAN path, and generated artifacts.

Then end the report with a table of every single thing the plan is going to do: every file it creates or changes,
every field, function, control, check and test it adds. Each row says what will be done and quotes, word for word,
the thing the user asked for, in the `/speckit-specify` description or in an answer they gave, that it carries out:

| # | What the plan will do | What the user asked for (quoted from the specify description or an answer) |
|---|---|---|

The test of a row is whether the user's goal needs it, not whether the user spelled it out. The user names the goal,
not every step: the steps the goal can't be reached without (the mechanism that makes it happen, the data it needs,
keeping what already works working, the docs of what changed) serve the goal, and they stay. So does everything
**Always allowed** in `.claude/agents/speckit-drift-check.md`. Quote the part of the
request each one serves. A row is taken out only when the goal is reached just as well without it: a feature, an
option, a cleanup, a tool or a tidy-up added on the side. Take those out before reporting, and write the same table
into `IMPL_PLAN` under `## What was asked`.

When the user asks whether the plan is theirs, don't hand them the job of judging each row. Say which rows, if any,
are not needed for their goal, cut them, and stand by the rest.

Proving that what was asked works is always part of what was asked, though the user never says it: the plan always
has rows for running the tests of every file it changes and for seeing the thing work, quoting the request it proves.
Those rows are never taken out.

## Phases

### Phase 0: Outline & Research

1. **Extract unknowns from Technical Context** above:
   - For each NEEDS CLARIFICATION → research task
   - Only an unknown that an ask can't be planned without. How the program already does it is the first answer to look for

2. **Generate and dispatch research agents**:

   ```text
   For each unknown in Technical Context:
     Task: "Research {unknown} for {feature context}"
   ```

3. **Consolidate findings** in `research.md` using format:
   - Decision: [what was chosen]
   - Rationale: [why chosen]
   - Alternatives considered: [what else evaluated]

**Output**: research.md with all NEEDS CLARIFICATION resolved

### Phase 1: Design & Contracts

**Prerequisites:** `research.md` complete

1. **Extract entities from feature spec** → `data-model.md` (skip when no ask adds or changes data):
   - Entity name, fields, relationships
   - Validation rules the user asked for, and no others
   - State transitions if applicable

2. **Define interface contracts** (when an ask adds or changes an interface) → `/contracts/`:
   - Identify what interfaces the project exposes to users or other systems
   - Document the contract format appropriate for the project type
   - Examples: public APIs for libraries, command schemas for CLI tools, endpoints for web services, grammars for parsers, UI contracts for applications
   - Skip if project is purely internal (build scripts, one-off tools, etc.)

3. **Create quickstart validation guide** → `quickstart.md`:
   - One runnable scenario per ask, showing it done
   - Include prerequisites, setup commands, test/run commands, and expected outcomes
   - Use links or references to contracts and data model details instead of duplicating them
   - Do not include full implementation code, model/service/controller bodies, migrations, or complete test suites
   - Keep this artifact as a validation/run guide; implementation details belong in `tasks.md` and the implementation phase

**Output**: quickstart.md, and data-model.md and /contracts/* when an ask needs them

## Key rules

- Use absolute paths for filesystem operations; use project-relative paths for references in documentation
- ERROR on gate failures or unresolved clarifications

## Done When

- [ ] The `speckit-drift-check` agent answered `VERDICT: PASS` on the finished step
- [ ] Plan workflow executed and design artifacts generated
- [ ] Extension hooks dispatched or skipped according to the rules in Mandatory Post-Execution Hooks above
- [ ] Completion reported to user with branch, plan path, and generated artifacts
