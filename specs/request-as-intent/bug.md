## Repro

Test: tests/request-as-intent.test.mjs (5 tests) and tests/no-spec-code.test.mjs (3 tests)
Steps: in a project thread, Arun asked "assess how good we are working autonomously, build a .net backend service CRUD something like product catalog". A light-lane feature then waited at Define for a typed `sdlc intent` line, which the repo rules forbid asking for ("never make them type a command"). The agent then wrote the whole service on a plain branch with no spec, and nothing said so.
Report: autonomy test, project thread "Test autonomy with a .NET product catalog" (2026-12-20), findings 1 and 6; asked for by the project coordinator on Arun's behalf after he said he does not want to type sdlc lines.

## Expected and actual

Expected: the person's request starts the work as its intent, attributed to them; code on a branch with no open spec is flagged.
Actual: on 7633c66 a feature cannot leave Define without a typed line or the question tool, and a branch full of code with no spec passes every hook silently (all 8 tests red on 7633c66).

## Root cause

The intent could only come from a typed line or a question-tool answer, both read in the moment by a hook, so what the person had already asked for was lost: nothing kept it. The hooks also only judged single tool calls, so work that never opened a spec had nothing to be judged against.
Trap: a rule that needs a person's words, with the words they already gave thrown away.

## Fix

scripts/lib.mjs: `recordRequests`, `readRequests` keep the last 10 requests in .git/ai-sdlc/person-requests.json; `.git/ai-sdlc/**` joins denyPaths so an agent cannot write them; the PRD's Intent comment says "Taken from <person>'s request".
scripts/hooks/user-prompt.mjs: keeps a typed prompt, a person's own thread message, and messages the server copied into a relay (`<cited author="user">`); never a relay's note, an agent, a peer, a system note or an sdlc line.
scripts/sdlc.mjs: `sdlc requests` lists them; `sdlc init <slug> --request <n>` starts the work with one as the intent; smallest and drop-if read "not stated in the request".
scripts/hooks/stop.mjs: once per branch, blocks the stop with a message when a branch that no open work lists changes code (docs, specs and .md files do not count), in a repo that runs ai-sdlc and never on a protected branch.
commands/define.md: step 0 starts from the kept request; the three questions stay for when none asked for this work.

## Test results

Repro: the 8 new tests red on 7633c66, green here
Suite: 494 passed, 0 failed, 0 skipped (node --test "tests/*.test.mjs"; baseline 486)
Removed, skipped or quarantined: none

## Pre-review

<!-- Written by the pre-reviewer agent before any human looks. -->

Open findings: 0
Lenses run: security, correctness, tests
Revert: git revert the squash commit of this PR; no state or data migration.

Risk: high. This changes where a feature's intent comes from, and the intent is what a person's review trusts.

Look first at:
- scripts/lib.mjs recordRequests: what counts as a person's request (thread wake, relay cited entries outside the note, plain prompts) and what is dropped (sdlc lines, secrets, replies under 5 words).
- scripts/hooks/pre-tool.mjs: the kept requests file is refused to the Write tool from any checkout, to shell writes and to inline programs (F1, the one blocker, fixed).
- scripts/hooks/stop.mjs noSpecCode: runs on Stop only, once per branch, base from baseCommit.

Two findings are wontfix with reasons in review.md: F4 (plain prompts count as the git user's, the rule fromPerson already uses) and F5 (reminders with attributes keep nothing, which fails safe).

## Not verified

A live thread or relay prompt through the hook: the tests build wakes and relays in the shapes this thread receives, but the synced plugin here is the released one.
That the stop hook's block reads well in a project thread: it is shown to the agent, who has to pass it on.
How this sits with PR 131 (guard rework, open): both touch scripts/lib.mjs; checked that 131 does not change the lines changed here, not merged together.

<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB6AViMoPnsuPC2Gkj8Finft)_
