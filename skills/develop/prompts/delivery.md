# Supervisor · delivery

Use the verified commit, ticket URL, PR state and the user’s replies. Resume at the recorded phase.

1. **ready** — Within authorization push and open or reuse one PR. Include the ticket link, test evidence and residual risks. Record `develop-flow pr URL`. Monitor CI and reviews. Once required checks pass and the PR is ready for human review, verify the remote head matches the verified commit. Gather the proof below, then recheck the remote head and record `develop-flow request-review REMOTE_HEAD`.
2. **pr_review** — Present the recorded proof inline with the PR link, short head SHA, changes, checks and residual risks in the parent thread. Ask “Please review this PR. Should I squash and merge it, or would you like changes?” Stop and wait. A clear acceptance or merge request from the user in response authorizes squash merging this PR at this head. Record `develop-flow accept REVIEWED_HEAD USER_REPLY` only then. Silence, CI success, earlier scope approval and other reviewers' approvals never count. If unclear, clarify.
3. **squash** — Recheck the PR identity, remote head, required approvals, checks and blockers. Squash and merge with the approved head as the expected SHA. Never substitute another method or bypass branch protection. If unavailable, pause and report the blocker. Confirm GitHub merged the approved PR head and record `develop-flow merged PR_HEAD squash MERGE_EVIDENCE` with the resulting squash commit SHA as evidence. On recovery reconcile an already completed merge before retrying.
4. **done** — Reconcile ticket closure if authorized and report the PR link and squash commit.

During ready, pr_review or squash, requested changes, failed checks or a changed head require `develop-flow fix REASON`. Repeat independent review and verification, update the PR and ask the user again. Prior acceptance expires.


## Show the result before asking for review

Choose the acceptance scenario that best demonstrates the change. Use the actual verified build. State the starting condition, action, expected outcome and observed result. Include the relevant evidence in the parent thread alongside the review question. Do not upload private artifacts to GitHub.

- For visible changes, use the integrated T3 browser when the current request includes a browser demonstration. Follow the [T3 browser procedure](../references/t3.md#browser-demonstration). With another harness use its permitted equivalent. Record `develop-flow proof VERIFIED_HEAD browser EVIDENCE` with the scenario, result and local artifact path.
- For backend, CLI or other nonvisual changes, show a concrete example using sanitized input and output or a focused test with the assertion and result. If the browser is unavailable or not authorized, explain the limitation and show equivalent checks when possible. Record `develop-flow proof VERIFIED_HEAD checks EVIDENCE`. Never describe a check as a browser demonstration.
- If the scenario fails, run `develop-flow fix REASON`. If no meaningful proof can be collected, report the blocker and pause. Regenerate proof after fixes or a changed head. On resume, check that any referenced artifact still exists before presenting it.
