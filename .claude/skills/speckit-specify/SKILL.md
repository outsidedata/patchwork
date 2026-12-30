---
name: "speckit-specify"
description: "Create or update the feature specification from a natural language feature description."
argument-hint: "Describe the feature you want to specify"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/specify.md"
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

**Check for extension hooks (before specification)**:
- Check if `.specify/extensions.yml` exists in the project root.
- If it exists, read it and look for entries under the `hooks.before_specify` key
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

1. **Before changing a file**, copy it as it is into `FEATURE_DIR/drift/specify/before/`, under its own path. That
   includes files a bake or a command is about to write.
2. **When the work is finished**, write `FEATURE_DIR/drift/specify/changes.diff`: the `diff -u` of every file the step
   changed against its copy, and of every file it made against `/dev/null`. `git status` in core and in `games/` shows
   any file you forgot. `asked.md` and `drift/` are never in it.
3. **Launch the `speckit-drift-check` agent**, a new one every time, never a fork and never one that has already
   answered. Its whole prompt is these three lines:

   ```text
   ASKED: <absolute path of asked.md>
   TASK: Write spec.md, the user's request pinned down, and its checklist checklists/requirements.md.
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

## Clarifying Questions

This step asks the user its questions before `spec.md` is written: after step 5 of the Outline and before step 6.

1. **Find them.** Read the docs, the code and the things the user named. List everything a later step would have to decide
   that the user would see, hear or feel in the finished program and that their words don't say: how a thing they ordered is set
   when it has settings, what it does while it is used, and what happens at its ends.
2. **Ask them all at once**, as many as there are, in plain words. Each says what will be seen either way, and has its answers
   lettered with the recommended one as A, so that "all A" answers everything. Then wait.
3. **Write each question and its answer, word for word, at the end of `asked.md`.** Each answer is an ask in `## What was asked`.

Never a question: what the user's words, the docs or the code already settle, how the code is written, and anything the Hard
Rules forbid.

**When the user says no questions**, in any words ("don't ask", "just build it"), none is asked, here or in any later step.
Claude works out what is needed and builds it. Not understanding is Claude's burden: what comes out wrong is Claude's to fix,
and is never put on the user for not having said it.

## Outline

The text the user typed after `/speckit-specify` in the triggering message **is** the feature description. Assume you always have it available in this conversation even if `$ARGUMENTS` appears literally below. Do not ask the user to repeat it unless they provided an empty command.

**What this step is for.** The spec is the user's request made airtight, and nothing else. It adds no idea of Claude's. It
pins down each thing they asked for so tightly that no later step can read it another way, shrink it or add to it.

Given that feature description, do this:

1. **Generate a concise short name** (2-4 words) for the feature:
   - Analyze the feature description and extract the most meaningful keywords
   - Create a 2-4 word short name that captures the essence of the feature
   - Use action-noun format when possible (e.g., "add-user-auth", "fix-payment-bug")
   - Preserve technical terms and acronyms (OAuth2, API, JWT, etc.)
   - Keep it concise but descriptive enough to understand the feature at a glance
   - Examples:
     - "I want to add user authentication" → "user-auth"
     - "Implement OAuth2 integration for the API" → "oauth2-api-integration"
     - "Create a dashboard for analytics" → "analytics-dashboard"
     - "Fix payment processing timeout bug" → "fix-payment-timeout"

2. **Branch**: none is made here. The feature's branch has the name of its spec directory, such as `123-add-a-button`, and `/speckit-implement` makes it before the first change to code.

3. **Create the spec feature directory**:

   Specs are never committed to any repo. They live in patchwork-cache, under `${PATCHWORK_CACHE:-~/patchwork-cache}/specs/` (call it `SPECS_ROOT`, written out as an absolute path such as `~/patchwork-cache/specs`), unless the user explicitly provides `SPECIFY_FEATURE_DIRECTORY`. Never create a `specs/` directory inside the repo.

   **Resolution order for `SPECIFY_FEATURE_DIRECTORY`**:
   1. If the user explicitly provided `SPECIFY_FEATURE_DIRECTORY` (e.g., via environment variable, argument, or configuration), use it as-is
   2. Otherwise, auto-generate it under `SPECS_ROOT`:
      - Check `.specify/init-options.json` for `feature_numbering` (preferred) or `branch_numbering` (deprecated, migration only — will be removed in a future release)
      - If `"timestamp"`: prefix is `YYYYMMDD-HHMMSS` (current timestamp)
      - If `"sequential"` or absent: prefix is `NNN` (the 3-digit number after the highest one among the directory names in `SPECS_ROOT`; only the names are read)
      - Construct the directory name: `<prefix>-<short-name>` (e.g., `003-user-auth` or `20260319-143022-user-auth`)
      - Set `SPECIFY_FEATURE_DIRECTORY` to the absolute path `SPECS_ROOT/<directory-name>`
      - If `branch_numbering` was used (and `feature_numbering` was absent), emit a one-line warning: "⚠️ `branch_numbering` in init-options.json is deprecated. Rename to `feature_numbering`."

   **Create the directory and spec file**:
   - Run `.specify/scripts/bash/resolve-template.sh spec-template --json` from the repository root and parse `TEMPLATE_CONTENT` as the active `spec-template`. The shared resolver composes project overrides, preset layers, and extension layers over the core template, including `append`, `prepend`, and `wrap` strategies. If it fails, stop and report the resolution error; do not continue with only one contributing template layer.
   - `mkdir -p SPECIFY_FEATURE_DIRECTORY`
   - Write the user's description to `SPECIFY_FEATURE_DIRECTORY/asked.md`, word for word, with nothing added, fixed or left out
   - Write `TEMPLATE_CONTENT` to `SPECIFY_FEATURE_DIRECTORY/spec.md` as the starting point. Do not copy a template file from disk instead: when a preset composes `spec-template`, no single file holds the full template.
   - Set `SPEC_FILE` to `SPECIFY_FEATURE_DIRECTORY/spec.md`
   - Persist the resolved path to `.specify/feature.json`:
     ```json
     {
       "feature_directory": "<resolved feature dir>"
     }
     ```
     Write the actual resolved directory path value (the absolute path, for example `~/patchwork-cache/specs/003-user-auth`), not the literal string `SPECIFY_FEATURE_DIRECTORY`.
     This allows downstream commands (`/speckit-plan`, `/speckit-tasks`, etc.) to locate the feature directory without relying on git branch name conventions.

   **IMPORTANT**:
   - You must only create one feature per `/speckit-specify` invocation
   - The git branch has the same name as the spec directory
   - The spec directory and file are always created by this command, never by the hook

4. Use `TEMPLATE_CONTENT` to understand required sections.

5. **IF EXISTS**: Load `.specify/memory/constitution.md` for project principles and governance constraints.

6. Follow this execution flow:
    1. Parse user description from arguments
       If empty: ERROR "No feature description provided"
    2. Extract key concepts from description
       Identify: actors, actions, data, constraints
    3. Lock the request, in the spec's `## What was asked`:
       - Quote the user's description word for word, then split it into its asks, `A1`, `A2`, ..., each a quote of their
         words with nothing added. What they said about how it should be done is an ask too.
       - Under each ask, pin it down in plain words: what changes, where, what is seen when it is done, and what they
         said must stay as it is.
       - Settle anything unclear from what the user has said, their answers (Clarifying Questions, above) among it, then
         from the docs and the code.
       - Something unclear that turns up only now is marked [NEEDS CLARIFICATION: specific question], and asked in step 8.
         When the user said no questions, settle it and mark nothing. Never cover both readings by building more.
    4. Fill User Scenarios & Testing section
       If no clear user flow: ERROR "Cannot determine user scenarios"
    5. Generate Functional Requirements
       Each requirement must be testable, and ends with the ask it pins down: `(A1)`. One with no ask isn't written
    6. Define Success Criteria
       What the user will see when each ask is done, each ending with its ask. No metric they didn't ask for
    7. Identify Key Entities (if data involved)
    8. Return: SUCCESS (spec ready for planning)

7. Write the specification to SPEC_FILE using the template structure, replacing placeholders with concrete details derived from the feature description (arguments) while preserving section order and headings. Every story, edge case, requirement and criterion names its ask. A section the asks have nothing for is left out.

8. **Specification Quality Validation**: After writing the initial spec, validate it against quality criteria:

   a. **Create Spec Quality Checklist**: Generate a checklist file at `SPECIFY_FEATURE_DIRECTORY/checklists/requirements.md` using the checklist template structure with these validation items:

      ```markdown
      # Specification Quality Checklist: [FEATURE NAME]

      **Purpose**: Validate specification completeness and quality before proceeding to planning
      **Created**: [DATE]
      **Feature**: [Link to spec.md]

      ## The Request

      - [ ] Every ask is quoted in the user's own words in `## What was asked`
      - [ ] Every line of the spec carries out an ask, and names it
      - [ ] Every ask is covered whole, as big as the user made it
      - [ ] No ask can be read two ways

      ## Content Quality

      - [ ] No implementation details (languages, frameworks, APIs) the user didn't give
      - [ ] Focused on user value and business needs
      - [ ] Written for non-technical stakeholders
      - [ ] All mandatory sections completed

      ## Requirement Completeness

      - [ ] No [NEEDS CLARIFICATION] markers remain
      - [ ] Requirements are testable and unambiguous
      - [ ] Success criteria are measurable
      - [ ] Success criteria are technology-agnostic (no implementation details)
      - [ ] All acceptance scenarios are defined
      - [ ] Edge cases are identified
      - [ ] Scope is clearly bounded
      - [ ] Dependencies and assumptions identified

      ## Feature Readiness

      - [ ] All functional requirements have clear acceptance criteria
      - [ ] User scenarios cover primary flows
      - [ ] Feature meets measurable outcomes defined in Success Criteria
      - [ ] No implementation details leak into specification

      ## Notes

      - Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`
      ```

   b. **Run Validation Check**: Review the spec against each checklist item:
      - For each item, determine if it passes or fails
      - Document specific issues found (quote relevant spec sections)

   c. **Handle Validation Results**:

      - **If all items pass**: Mark checklist complete and proceed to the Mandatory Post-Execution Hooks section

      - **If items fail (excluding [NEEDS CLARIFICATION])**:
        1. List the failing items and specific issues
        2. Update the spec to address each issue
        3. Re-run validation until all items pass (max 3 iterations)
        4. If still failing after 3 iterations, document remaining issues in checklist notes and warn user

      - **If [NEEDS CLARIFICATION] markers remain**:
        1. Extract all [NEEDS CLARIFICATION: ...] markers from the spec
        2. Ask them as Clarifying Questions (above) says, each in this format:

           ```markdown
           ## Question [N]: [Topic]

           [What isn't settled, in plain words]

           | Option | Answer | What you'll see |
           |--------|--------|-----------------|
           | A (recommended) | [First answer] | [What this makes] |
           | B      | [Second answer] | [What this makes] |
           ```

        3. **CRITICAL - Table Formatting**: Ensure markdown tables are properly formatted:
           - Use consistent spacing with pipes aligned
           - Each cell should have spaces around content: `| Content |` not `|Content|`
           - Header separator must have at least 3 dashes: `|--------|`
           - Test that the table renders correctly in markdown preview
        4. Number questions sequentially (Q1, Q2, Q3, ...)
        5. Present all questions together before waiting for responses
        6. Wait for user to respond with their choices for all questions (e.g., "Q1: A, Q2: [their own words], Q3: B", or "all A")
        7. Update the spec by replacing each [NEEDS CLARIFICATION] marker with the user's selected or provided answer, and add that answer, quoted, to `## What was asked` and to `asked.md`
        8. Re-run validation after all clarifications are resolved

   d. **Update Checklist**: After each validation iteration, update the checklist file with current pass/fail status

## Check the step

Run the **Drift Check** (above) on everything this step made. Nothing below happens until it passes.

## Mandatory Post-Execution Hooks

**You MUST complete this section before reporting completion to the user.**

Check if `.specify/extensions.yml` exists in the project root.
- If it does not exist, or no hooks are registered under `hooks.after_specify`, skip to the Completion Report.
- If it exists, read it and look for entries under the `hooks.after_specify` key.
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

Report completion to the user with:
- `SPECIFY_FEATURE_DIRECTORY` — the feature directory path
- `SPEC_FILE` — the spec file path
- Checklist results summary
- Readiness for the next phase (`/speckit-clarify` or `/speckit-plan`)

## Quick Guidelines

- Focus on **WHAT** users need and **WHY**.
- Avoid HOW to implement (no tech stack, APIs, code structure).
- Written for business stakeholders, not developers.
- DO NOT create any checklists that are embedded in the spec. That will be a separate command.

### Section Requirements

- **Mandatory sections**: Must be completed for every feature
- **Optional sections**: Include only when relevant to the feature
- When a section doesn't apply, remove it entirely (don't leave as "N/A")

### For AI Generation

When creating this spec from a user prompt:

1. **Add nothing**: A gap in the request is settled from the user's words, the docs or the code, or asked about. It is never filled from industry standards or common patterns
2. **Assumptions are facts, not additions**: The Assumptions section holds only what was found to be true and an ask depends on. It never holds something Claude decided to include or leave out
3. **Ask first**: Everything the user would see and didn't say is asked before the spec is written, unless they said no questions
4. **Think like a tester**: Every vague requirement should fail the "testable and unambiguous" checklist item

### Success Criteria Guidelines

Success criteria must be:

1. **Measurable**: Someone can look and say yes or no
2. **Technology-agnostic**: No mention of frameworks, languages, databases, or tools
3. **User-focused**: Describe outcomes from user/business perspective, not system internals
4. **Verifiable**: Can be tested/validated without knowing implementation details

**Good example**: "The sauce is on the menu, and an order that doesn't mention it goes out as before (A1)"

**Bad example**: "95% of orders go out in under 3 minutes" (nobody asked for it)

## Done When

- [ ] The clarifying questions were asked and answered before the spec was written, or the user said no questions
- [ ] The `speckit-drift-check` agent answered `VERDICT: PASS` on the finished step
- [ ] Specification written to `SPEC_FILE` and validated against quality checklist
- [ ] Extension hooks dispatched or skipped according to the rules in Mandatory Post-Execution Hooks above
- [ ] Completion reported to user with feature directory, spec file path, and checklist results
