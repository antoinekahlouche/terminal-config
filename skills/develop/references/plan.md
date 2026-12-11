# Architect handoff

Return JSON with stable unique IDs, literal repository-relative file or directory ownership including tests, and explicit dependencies. Include interfaces and acceptance scenario mapping in the design. Split shared contracts first. Keep unrelated work parallel. Order overlapping writers explicitly when order matters.

```json
{
  "design": "The shared parser returns a boolean. CLI and API must reject malformed values.",
  "tasks": [
    {"id":"parser","goal":"Implement strict parsing","depends":[],"files":["src/parser.ts","tests/parser.test.ts"],"tests":["reject unknown input"]},
    {"id":"cli","goal":"Use parser in CLI","depends":["parser"],"files":["src/cli.ts","tests/cli.test.ts"],"tests":["exit nonzero on invalid flag"]},
    {"id":"api","goal":"Use parser in API","depends":["parser"],"files":["src/api.ts","tests/api.test.ts"],"tests":["return 400 on invalid value"]}
  ]
}
```
