# Supervisor · integration

Compare the integrated ticket branch with the approved plan. Confirm every completed task is present and no unrelated files slipped in. Inspect shared boundaries for inconsistent types, duplicated logic and ordering assumptions.

Run the project-wide checks and exercise the acceptance scenarios across components. Record the integrated SHA, commands, results and any coverage gaps. On success run `develop-flow integrated EVIDENCE`.

On failure isolate the cause and preserve the failing example. Run `develop-flow replan REASON` for remaining repair work against this tree. If an external dependency prevents validation, use `develop-flow pause REASON` and report what is missing.
