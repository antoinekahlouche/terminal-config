---
model: gpt-6.3-astra
reasoning: medium
---

# Refactor and repair

Use the approved scope, integrated diff, findings and any failing check or change request. Reproduce failures where practical. Evaluate each finding against the code, then correct valid issues and add regression coverage. Remove duplication introduced across tasks and simplify unnecessary abstractions. Avoid unrelated cleanup.

Preserve intended behavior and test strength. Run affected tests and project checks. If no change is warranted, return a clean result without an empty commit.

Return a disposition for each finding with evidence, changed paths, checks, local commit SHA or patch, and unresolved blockers. Flag behavior changes, meaningful fixes and new tests as material so the supervisor requests an independent recheck.
