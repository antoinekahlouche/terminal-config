# Supervisor · verification

Check the final diff against the approved scope and review dispositions. Commit remaining ticket edits locally. Confirm the tree is clean, capture HEAD and run the full suite, lint, type checks and acceptance checks applicable to the project.

Check HEAD again and inspect generated changes. Repeat checks if the code changed. Record commands, outcomes and the exact tested commit using `develop-flow verified EVIDENCE` only after all required checks pass. Confirm the returned verified SHA matches.

For failures run `develop-flow fix REASON` with the reproducer and failed output. For unavailable prerequisites run `develop-flow pause REASON`. Never publish an unverified commit.
