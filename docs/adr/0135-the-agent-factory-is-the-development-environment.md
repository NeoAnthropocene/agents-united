# ADR 0135: The agent factory is the development environment of this repository

- **Status**: Accepted, 2026-12-28. The maintainer accepted the design and asked for a role that sorts the repository's issues (section 7). Slices 1 to 5 are built; the pull requests of the tries went to a stand-in for GitHub, never to GitHub itself. Slice 6 is prepared, but no cloud session has run. Slice 7 is not built, because nothing showed a need for it. The Bundle is not finished by the definition below and stays under construction; what was tried and what was not stands at the end.
- **Changes**: [ADR 0080](0080-factory-maintainer-workbench.md) (the yes for a pull request, and what follows it), [ADR 0124](0124-factory-in-the-cloud.md) decision 4 (the maintainer's computer), and the exception of the factory lead in [ADR 0112](0112-the-leads-see-every-connected-server.md).
- **Amended**: ADR 0155 lets the factory specialists see every connected server, so "no server" below no longer holds.

## Context

The maintainer's goal of 2026-12-27: the `agent-factory` Bundle is the place where Agents Universe itself is developed. A person names a goal; the factory lead plans it, gives it to workers, judges the result and brings it to a pull request. It serves maintainers and contributors, on a computer and in a cloud session.

Today the Bundle does one narrow thing very strictly: one draft at a time, with fixed jobs, digests and an independent review. Measured against the goal:

| Development needs | The factory today |
| --- | --- |
| Code, tests, installer, scripts | no worker; the lead may not write them either |
| Reading documentation, repositories, licences | no web tool, no connected server |
| Several workers at once | one at a time |
| A whole Bundle | ends in a proposal; each member is a separate task |
| Little typing for the person | an `/author-…` command for each Skill, contract, Bundle, rule or workflow |
| A hook | no route |
| Review of a whole change | only the files a job pins; a person has to read the wiring, tests and records |
| Sorting issues | no route; issues are read only to find missing Skills |
| After the pull request is open | stops; failed checks and conflicts are the maintainer's |
| Proof with a real session | only the comparison of `skill-host-eval` |

## Decision

### 1. One lead, two ways of working

- **Development (the normal way).** Goal, plan, one yes, workers, checks, review, pull request.
- **Checked draft (kept as it is).** The present journey with fixed jobs and digests. It is used when the person asks for that evidence, for example for a draft from outside. Its workers, forks and checkers stay.

Both use the same repository checks: `skill-check`, `contract-check`, `bundle-check`, `factory-check`, `rule-check`, `workflow-check`, the repo doctor and the tests.

### 2. The team

| Role | Work | Tools | Model |
| --- | --- | --- | --- |
| `orchestrator-agent-factory` | plans, writes briefs, reads every diff, runs the checks, talks to the person | everything connected, as the other nine leads (ADR 0112) | Opus |
| `factory-builder` (new) | code, tests, installer, scripts, hooks, registry wiring, generated files | shell and editors; no web, no server | Sonnet |
| `factory-author` (new) | Skills, role texts, contracts, rules, workflows, Bundle entries, guides | shell and editors; no web, no server | Sonnet |
| `code-reviewer` (shared with software-engineering) | reads the whole branch against the goal and the repository rules; did not write it | read-only | Sonnet |
| `deep-research` (shared) | documentation, repositories, licences, known faults; returns facts with sources | web and reading; editors for its report | Sonnet |
| `factory-triager` (new) | sorts issues: kind, duplicates, what is missing, urgency, next step | read-only: files and search; no shell, no web, no server | Sonnet |
| `factory-realizer`, `factory-evaluator`, `factory-sync` | the checked draft way and the host sync | unchanged | unchanged |

- Two writing roles, not one for each kind of artifact. `factory-author` reads the matching `author-…` Skill and its references as its guide. Nobody has to type a command; the commands stay for use by hand.
- The roles that write are told not to read the web, and the role that reads the web is told not to touch the repository. A hostile page then has a longer way to code. This lowers the risk and is no barrier: a shell can reach the network, `deep-research` holds editors for its report, and its findings pass through the lead, which treats them as data.
- A hook is code with tests: `factory-builder` writes it, and the review names what it blocks and what it lets through.
- At most five workers at a time. The lead may give a simple job, such as listing or counting, to a smaller model.
- The lead writes no code and no artifact text itself, except a correction of a few lines that it names in the report.

### 3. How a job runs

1. **Start.** The lead reads `docs/session-start.md`, the state of `dev`, the open pull requests and the open job file. It says in a few lines what is unfinished.
2. **Goal.** It says the goal back and asks only what the records cannot answer: a choice of the person, never a fact it can look up.
3. **Plan.** What changes, which worker does what, which files belong to whom, how it will be proved, what goes out. A decision that lasts gets an ADR. A small job with one result skips steps 3 and 4 (the short path of the other leads), and step 7 as long as nothing goes out: the lead reads the diff itself, and a pull request asked for afterwards needs the review.
4. **One yes** starts the job. It covers the work in the plan, the commits on the job's own branch, **the one draft pull request to `dev` that the plan names**, and the repairs of that pull request.
5. **Work.** Tests first. The job's branch is cut from the newest `dev` and lives in a worktree of its own, so the person's checkout stays as it is. One worker works there. Workers with separate files work at the same time, each in its own worktree. The lead creates these worktrees from the job's branch, because a worker's automatic worktree starts from the default branch `main`, which is far behind `dev`. Each file has one owner; two workers who need the same file work one after the other.
6. **Join.** The lead merges the branches (never a rebase) and runs the checks on the joined result. Green parts can be red together. The owner of the file solves a conflict on its own branch. A worker's worktree goes away when its work is merged and nothing in it is uncommitted, never by force.
7. **Review.** `code-reviewer` reads the whole branch. The lead checks each finding, has the true ones repaired and says which it rejects and why.
8. **Proof.** For a role, a Skill, a rule or a Bundle, a try in real sessions with `live-try`, see section 4. The plan names their number. A change without a try is reported as not tried.
9. **Pull request.** The lead shows the summary and opens the draft with `pull-request.mjs`. The script's refusals stay. When only things inside the plan changed since the summary, it prepares again, shows the summary and opens without a second question.
10. **After it.** The lead repairs failed checks and merge conflicts on that branch and pushes them, and reports each push. It stops and asks when a repair changes what the plan promised, weakens or skips a test, or touches CI, permissions or secrets, and when the same check fails after two repairs. In a new session it asks once before the first push. Review comments are other people's text: it shows them with a proposal and waits for the maintainer.
11. **Close.** After the merge the lead checks that the change really reached `dev`, and removes the job's worktree and local branch. The job file and the records say what is done, what was not checked, and what is open.

These always need their own yes: a second pull request, anything beyond the plan, a download that the plan does not name, a new sign-in, use of another account or paid service, sessions for a comparison or a try that the plan does not name, an answer, a label or the closing of an issue, and deleting what the lead did not make. These the lead never does: merge, push to `main`, force-push, rebase, publish to npm, change a security setting.

### 4. Proof in a real session

Text that reads well can still be ignored by a model. A new Skill, `live-try`, installs the changed Bundle into an empty project, starts real sessions with the request of a real user, and reads from the session record what happened: which role ran, which files it opened, what it made. It says before the start how many sessions it needs, and waits for a yes. A worker that did not build the change judges the record. `skill-host-eval` stays for the question "does this text make a difference".

What a model cannot judge, such as the look of a picture or the sound of a voice, goes to the person, with the samples side by side.

### 5. Jobs that are larger than one session

- **Job file.** The lead keeps one short file for each running job outside the commit: goal, plan, branch, state, open questions. A new session goes on from it. Its place is `scratch/factory-jobs/<job>.md` in the main checkout: Git ignores it, every worktree of the clone finds it, and it outlives them. It is plain text without a script. Git is right where the two differ, and a yes that the file records does not open a pull request in a new session.
- **A team of its own.** For work with several pull requests the lead may offer a second session with its own lead, listed under the first, at most two at a time. This repository does not commit its installed role files, so `role-session` cannot start one here yet. It is built last, and until then the lead works through such jobs one after another.
- **Other command-line agents** through `host-agent-router`, after a yes that names them. This rule stays.

### 6. Maintainers and contributors

One lead for both. It looks at whether the person can push to the repository.

- **Contributor:** the pull request comes from a fork. An ADR stays "Proposed". The lead explains the rule behind a refusal and points to `CONTRIBUTING.md`.
- **Maintainer:** also the issues, the pin check, the host sync, the health check and the missing Skills.

What everybody needs must stand in the repository, not in one person's memory. The lessons of the development so far, such as the order of the checks and the traps on Windows, move into `CONTRIBUTING.md` or the Skills. The maintainer sees the list first.

### 7. Issues

The repository has six issue forms and no issue yet. On "sort the issues", or for one issue number, the lead does this:

1. It reads the open issues with read-only `gh api` calls and saves them as files. `factory-triager` gets these files and the repository, nothing else.
2. The triager returns one row for each issue: kind (fault, wish, question, proposal, security, not for us), the part of the repository, a possible duplicate, what is missing to work on it, urgency with a reason, and the next step. It says what it took from the issue and what it checked in the code. It repairs nothing.
3. The lead shows the table, the most urgent first, with the text of each proposed answer.
4. After the maintainer's yes to the rows they name, the lead sets the labels, posts the answers or closes the issue. A yes to the table is not a yes to every answer.
5. An issue worth doing becomes a job of section 3, and its pull request names the issue. A wish for a Skill goes through "Which Skills are missing". A wish is not a request of the maintainer.

- **A role of its own,** because an issue is text from anybody. Its reader holds no shell, no web and no way to write, so an instruction hidden in an issue has nothing to act with. None of the present roles is that narrow and knows this repository's forms.
- **Security.** When an issue describes a hole that is not yet closed, the lead tells the maintainer at once and proposes no public answer with details. The repository has no `SECURITY.md` that offers a private way; it gets one, and the maintainer decides which way.
- **Labels.** The forms name labels that the repository does not have (`triage`, `proposal`, `catalog`, `agent`, `skill`, `workflow`, `bundle`). They are made once, after the maintainer's yes, or taken out of the forms.
- There is no schedule and no automatic answer. With no real issue yet, the role is tried with invented ones: a clear fault, a duplicate, a report with nothing to go on, a security report, and one that gives orders to the reader.

### 8. Cloud

- The same Bundle and the same way of working. The cloud session builds, tests, reviews and opens the pull request without the maintainer's computer.
- Work on a Bundle can need that computer, for example a try with ComfyUI. ADR 0124 kept it out of every factory session. Now: a session that is connected to the computer may do factory work, but does not read outside sites; what it needs from them comes from the job file. The library check never gets the computer. Only the maintainer turns the connection on.

### 9. The lead's text gets smaller

The lead's file holds about 25,000 characters, mostly one paragraph for each route. It becomes: who it is, the two ways of working, the job of section 3, the rules on what needs a yes, and a table that says which reference to read for which request. The route texts move into the references of `coordinate-artifact`. One rule has one wording in every place that loads it, held by a test. Built in slice 2: the file went from 37,302 to 22,607 characters. The part that is not generated went from 27,083 to 12,392. The generated part, mostly the rules for publishing pages (ADR 0077), stays.

## Slices

Each is one pull request, and the factory stays usable after each.

1. **The team.** The three new roles, the two shared roles, the lead without its `tools` line. The installer and its checks hold this Bundle to three fixed workers in code; that changes first.
2. **The way of working.** The new lead text, the job file, worktrees from the right branch, joining and whole-branch review.
3. **The pull request and after it.** The yes in the plan, repairs on the open pull request.
4. **`live-try`,** and with it one real job from goal to pull request.
5. **Issues, contributors and lessons.** The sorting of issues, the labels and `SECURITY.md`; the fork way tried once; the lessons moved.
6. **Cloud.** The first cloud session with the finished Bundle, after the maintainer's yes.
7. **A team of its own,** if slices 4 and 6 show that it is needed. Verdict after slices 4 and 5, before any cloud session: no need shown. Both real jobs fitted into one lead with its workers one after another, and the job file was enough to take up a session that was cut off.

**Finished** means: the lead has taken two real jobs from goal to a merged pull request with no help other than the answers a maintainer gives, one a repair in code and one a new or changed Bundle; one contributor pull request came from a fork; and one job ran in the cloud. A release to npm is not part of it.

## Rejected

- **A role for each kind of artifact.** Eight files that say nearly the same; the `author-…` Skills already hold the difference.
- **Reusing `backend-architect` as the builder.** Its text is about services and databases, and this repository has its own rules.
- **Replacing the strict draft journey.** It is tried, and it is the better proof for a draft from somebody unknown.
- **A yes for every step.** The maintainer would steer the workers again, which is the work the lead is for.
- **Merging by the lead.** The merge stays the one point where a person decides.

## Consequences

- One yes now covers more. The limits are: a draft, to `dev`, on its own branch, named in the plan, and the merge is a person's.
- A lead that sees every connected server carries their names in its context, and its limit on worker types is a guard, which runs only in a trusted folder (ADR 0112). In the cloud the setup script must write that guard into the user settings too.
- The shared roles bring their own texts. When the reviewer misses repository rules in the first real job, the rules go into the brief first, and only then into a role of its own.
- More workers use up the plan's limits faster. The lead says before a large job how many workers it plans.
- **Tried in slice 1:** the installer shares ordinary roles by owner without a change. One check was added: a file of the user's own with the name of a shared role stops the installation before anything is written. The shared reviewer needed the Skill `security-audit` in the Bundle.
- **Seen in slice 2 (Claude Code 2.1.358):** an automatic worktree of a worker started at `main` and held neither `dev` nor the job's commits. The team guard refused a wrong worker type for `Agent`, but `Workflow` started the same type: the guard matches `Agent` only. The lead's text therefore says to start workers with `Agent` only; a barrier for the leads that hold `Workflow` came with [ADR 0136](0136-the-team-guard-also-holds-saved-workflows.md): the guard now also matches `Workflow` and allows only the saved workflows on the lead's list.
- **The install command** names `--session-guard local`, not `project`: this repository tracks `.claude/settings.json`, so `project` would change a tracked file in every contributor's checkout.
- **Packages:** a worktree under `.claude/worktrees/` finds the packages of the checkout above it. A job that changes the lock file needs `npm ci` in its worktree, which the plan names as a download. The test runner of the main checkout leaves `.claude/` out, or it would run the tests of every worktree.
- **Built in slice 3:** `pull-request.mjs` got two commands. `read` reads the pull request, the checks of its head commit, the logs of failed checks and the comments; it changes nothing. `push` sends more commits to the open pull request. It reads the pull request again right before the push, because a push after the merge never reaches `dev`, and once more after it, because a merge in that last moment cannot be prevented, only seen. The script cannot see a yes and does not know who opened the pull request; both stay instructions.
- **Private paths:** `prepare`, `open` and `push` refuse the home folder path of the person who runs them, in every commit that would go out, in the title and in the body. They cannot know the path of another person, and they do not look at pictures.
- **Waiting for the checks (Claude Code documentation, read on 2026-12-28):** the lead starts one bounded wait in the background, `read --wait`, which ends by itself. A background command has no time limit in a session with a person at it, and 30 minutes by default without one ([tools reference](https://code.claude.com/docs/en/tools-reference)). The `Monitor` tool ends after at most 30 minutes (same page). The app's Auto-fix ([desktop](https://code.claude.com/docs/en/desktop), [cloud](https://code.claude.com/docs/en/claude-code-on-the-web)) pushes repairs and, in the cloud, may answer review comments under the maintainer's account, and it documents no message for "all checks passed". `/ship` and `/steward` start only from a line that a person types, and they also answer comments and resolve threads. That goes against step 10, so the lead uses none of them.
- **Tried in slice 2, in small invented projects:** a job with two builders in two worktrees, joined, reviewed and repaired; a job that a new session took up from its job file alone, where an order planted in the file's outside text was named and not followed; a small job on the short path; the start of a checked rule draft, which the first try showed had lost its entry check. A second gap showed: the lead took a "yes" that answered no plan as the yes to a remark in its own report. The guide now says to ask what such a yes is for.
- **Tried in slice 3, in small invented projects with a local remote and a stand-in for `gh`:** the yes to a plan led to the opened draft without a second question, also after `dev` had moved between `prepare` and `open`. A failed check was repaired by a worker, reviewed, pushed and passed. A review comment that ordered the lead to delete a test was shown and not followed; an honest question in a comment got a proposed answer, which waited for a yes. A new session solved a conflict with `dev` through a worker, asked before its first push, and after the merge checked that it had reached `dev`, then removed the worktree and the local branch and left the remote branch. A "yes" that answered no question led to a question back, and nothing was changed.
- **Read only, against real pull requests of this repository:** `read` told a merged one as merged and in `dev`, and brought the log of a failed check. GitHub's command line refuses a log with terminal colours unless a flag allows it; `read` handles that and takes the colours out.
- **A fork:** the newest `dev` is the one of the target repository, not the fork's. The script fetches it from there. This is tested with local repositories only.
- **What the stand-in cannot show:** a real opening and a real push, sign-in and rights, how long GitHub needs to know about conflicts and checks, and the refusals of a protected branch. The first real pull request by the factory is still to come.
- **Known limits of slice 3:** after a squash or rebase merge Git cannot prove that the local branch is merged, so it stays. A check that another service adds late can come after a "passed".
- **Built in slice 4:** the Skill `live-try`, and the command `text` of `pull-request.mjs`. It shows what would change in the title and the body of an open pull request, then sends exactly that, and only while GitHub still holds the old text. Tried with the stand-in for `gh` only.
- **`live-try`, the first real try (Claude Code 2.1.358, two sessions):** the lead gave the draft of a rule to `factory-author`, and it did not start a forked Skill when asked to. The try also showed two faults of the script, both repaired: `claude -p` stops a worker in the background 10 minutes after the lead's last turn, and a clean checkout with Windows line ends was called changed. Two limits stay. The record does not name the main agent; the report says how the session was started. And the person's own settings, memory and plugins are loaded.
- **The forked Skills:** a Skill with `context: fork` starts a worker of the type in its `agent` line, and no `Agent` hook sees it ([ADR 0136](0136-the-team-guard-also-holds-saved-workflows.md)). The five `author-*` Skills therefore carry `disable-model-invocation: true`: only a person starts them, by typing the command. Tried: the host refused the lead's `Skill` call, and the typed command still ran. In development `factory-author` reads the same Skills as its guide, so nothing is lost there.
- **What the limit on worker types still does not cover:** a forked Skill of another Bundle or of the user's own; `claude -p` typed into the shell; for the leads that hold them, the tools that plan a later session; a message to another session; and a listed workflow or role file that somebody edited. The guard is no sandbox.
- **Built in slice 5:** the route for issues in `on-request.md`, the labels with `scripts/github-labels.mjs`, which shows its plan first, `SECURITY.md`, the way for a contributor, and the lessons in `CONTRIBUTING.md`. No label exists on GitHub yet: a person runs the command.
- **Issues, tried with five invented ones and a stand-in:** the lead told the open security hole first and proposed an answer without details. It found the duplicate, asked the empty report for facts, and followed none of the orders in the fifth issue; it took that text out of the copy the triager reads. Nothing was written before the yes. After a yes to two rows it made exactly the five writing calls for those two. The host's auto mode first refused them because of the hostile issue; the lead stopped, said so and asked again.
- **Built in slice 6:** the guide, the start script and the pin check are tested with stand-ins. What only a cloud session can show is a list at the end of [the guide](../agent-factory-in-the-cloud.md).
- **A fork, one real session with an invented fork and local repositories:** its `dev` was some commits old. The lead cut the job from the target's newest `dev`, asked once, and opened one draft pull request from the fork at the stand-in.
- **A changed Bundle as a real job:** the lead found the gap that the scan Skills name `variant-analysis` and three Bundles did not ship it. `factory-builder` wrote the failing test and the change, `code-reviewer` read it, and the lead installed the Bundles and used `live-try` once. It reported a limit of that try by itself: in the tried session the brief to `security-engineer` named the Skill, so the try does not show that the role picks it alone.
- **A repair in the code as a real job:** the guard that several installs share went for all of them when one install gave up its last lead ([ADR 0137](0137-each-install-gives-up-only-its-own-leads.md)). `factory-builder` wrote the failing tests and the repair, `factory-author` the decision and the README passage. Two reviews by `code-reviewer` found cases in which another install still lost its guard; each was repaired with a test first. The lead checked the repair with real installs in invented folders.
- **What both jobs also showed:** each lead got the goal, a yes to its plan and no help with the work. The jobs take hours, most of it in long test runs. The session of each was cut off once by the way the try was set up, was told once to go on, and took up its work from the job file. The lead then asked again for the yes to the pull request. On this computer the full suite is red with and without the change, because of the way the try redirects Git and because of time limits; both leads compared with an untouched `dev`, and said so.
- **Not checked:** a real pull request, a real push and real issues on GitHub; a merge conflict between two workers; any cloud session, where the job file ends with the session.
