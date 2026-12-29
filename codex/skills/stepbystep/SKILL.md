---
name: stepbystep
description: Execute a task list locally one item at a time when the user requests approval before each Git commit. Use for a supplied list or a plan already proposed in the conversation.
---

# Step by Step

Use the list the user identifies, defaulting to the latest actionable list in the conversation, including one you proposed. Preserve its order and numbering. Ask for clarification only if the intended list or next item is unclear. Keep track of progress in the conversation across turns.

## Work through each item

1. Start the first pending item immediately. Inspect Git status and existing changes. Implement only this item locally, run relevant checks, and review the diff. Leave the changes uncommitted.
2. Show **Step N of M — item title**, briefly summarize the changes and check results, and flag anything unverified. Ask “Approve this step for commit, or what should I change?” Stop here until the user replies, including on the last item.
3. If the user requests changes, stay on this item and discard any prior commit approval. Apply direct instructions locally. If you propose a revision for approval, ask only “Should I implement this plan locally?” and wait. A “yes” to a plan authorizes implementation only. After implementing any revision, rerun checks, review the diff, and return to step 2 for a separate commit decision. This applies even if the user approved the previous version while requesting changes.
4. Commit only after the user clearly approves the implemented result in response to the commit question in step 2. Never combine plan and commit approval in one question or carry approval forward to unseen changes. Answer questions without advancing. If approval is ambiguous, clarify before committing.

   Verify that the changes still match what the user reviewed. Isolate only this item's changes, preserving unrelated staged and unstaged work. Create one descriptive local Git commit and verify its contents. If the item needed no changes, report that and skip the empty commit. If the commit fails or the changes cannot be isolated safely, resolve the issue before advancing. Seek fresh approval for any substantive revision.
5. Report the short commit hash and immediately work on the next item in the same turn. Each approval covers only the reviewed item. After the last approval, summarize the completed items and their commits.

Keep the workflow local. Do not push, publish, or deploy unless separately requested.
