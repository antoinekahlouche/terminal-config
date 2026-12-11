#!/usr/bin/env bun
import { Database } from "bun:sqlite"
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"

type Task = {
  id: string
  goal: string
  files: string[]
  depends: string[]
  tests: string[]
  status: "pending" | "running" | "done" | "blocked"
  attempts: number
  handle?: string
  red?: string
  result?: string
}
type State = {
  phase: string
  tasks: Task[]
  requirements?: string
  design?: string
  pr?: string
  verified?: string
  proof?: { head: string; kind: string; evidence: string }
  paused?: string
  reviews: number
  needsReview?: boolean
  child?: string
  history: { event: string; args: string[]; at: string }[]
}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
const nonempty = (v: unknown) => typeof v === "string" && v.trim().length > 0
const strings = (v: unknown) => Array.isArray(v) && v.every(nonempty)
const read = (file: string) => JSON.parse(readFileSync(file, "utf8"))
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()
const overlaps = (a: string, b: string) => a === b || a.startsWith(b + "/") || b.startsWith(a + "/")

function plan(input: any): Task[] {
  check(Array.isArray(input) && input.length, "Expected a nonempty task array")
  const ids = new Set()
  const tasks = input.map(({ id, goal, files, depends, tests }) => {
    check(nonempty(id) && /^[\w-]+$/.test(id) && !ids.has(id), "Invalid or duplicate task id")
    ids.add(id)
    check(
      nonempty(goal) &&
        strings(depends) &&
        strings(tests) &&
        tests.length &&
        strings(files) &&
        files.length,
      "Invalid task " + id,
    )
    for (const path of files) {
      check(
        !/[\\*?\[\]]/.test(path) &&
          path.split("/").every((s: string) => s && s !== "." && s !== ".."),
        "Use literal repo-relative files or directories",
      )
    }
    return { id, goal, files, depends, tests, status: "pending" as const, attempts: 0 }
  })
  const reachable = new Set()
  for (let i = 0; i < tasks.length; i++) {
    for (const t of tasks) if (t.depends.every((d: string) => reachable.has(d))) reachable.add(t.id)
    if (reachable.size === tasks.length) return tasks
  }
  throw Error("Cycle or missing dependency")
}

function ready(s: State) {
  if (s.paused || s.phase !== "build") return []
  const active = s.tasks.filter((t) => t.status === "running").flatMap((t) => t.files)
  const done = new Set(s.tasks.filter((t) => t.status === "done").map((t) => t.id))
  return s.tasks
    .filter((t) => {
      if (
        t.status !== "pending" ||
        !t.depends.every((d) => done.has(d)) ||
        t.files.some((f) => active.some((a) => overlaps(a.toLowerCase(), f.toLowerCase())))
      )
        return false
      active.push(...t.files)
      return true
    })
    .map((t) => t.id)
}

function transition(s: State, event: string, args: string[]) {
  const [a, b] = args
  const need = (n: number) =>
    check(args.length === n && args.every(nonempty), "Invalid arguments, see develop-flow --help")
  const inPhase = (...allowed: string[]) =>
    check(allowed.includes(s.phase), "Invalid transition from " + s.phase)
  const task = s.tasks.find((t) => t.id === a)
  check(!s.paused || event === "resume", "Paused, resolve the blocker then resume")
  switch (event) {
    case "init":
      need(0)
      break
    case "child":
      inPhase("design", "review", "refactor")
      need(1)
      s.child = a
      break
    case "pause":
      need(1)
      check(s.phase !== "done", "Already merged")
      s.paused = a
      break
    case "resume":
      need(0)
      check(s.paused, "Not paused")
      delete s.paused
      break
    case "spec":
      inPhase("analysis", "approval")
      need(1)
      s.requirements = a
      s.phase = "approval"
      break
    case "approve":
      inPhase("approval")
      need(1)
      s.phase = "design"
      break
    case "plan": {
      inPhase("design")
      need(1)
      const input = read(a)
      check(nonempty(input.design), "Missing design")
      s.design = input.design
      s.tasks = plan(input.tasks)
      s.phase = "build"
      break
    }
    case "replan":
      inPhase(
        "design",
        "build",
        "integration",
        "review",
        "refactor",
        "verify",
        "ready",
        "pr_review",
        "squash",
      )
      need(1)
      check(!s.tasks.some((t) => t.status === "running"), "Stop active workers first")
      s.phase = "analysis"
      s.tasks = []
      s.reviews = 0
      delete s.verified
      delete s.proof
      delete s.design
      delete s.requirements
      break
    case "start":
      need(1)
      check(task && ready(s).includes(a), "Task unavailable")
      task.status = "running"
      task.attempts++
      break
    case "handle":
    case "red":
    case "fail":
    case "pass":
      inPhase("build")
      need(2)
      check(task?.status === "running", "Task not running")
      if (event === "handle") task.handle = b
      if (event === "red") task.red = b
      if (event === "fail") {
        task.status = task.attempts >= 3 ? "blocked" : "pending"
        task.result = b
        delete task.handle
      }
      if (event === "pass") {
        check(task.red, "Record failing test evidence first")
        task.status = "done"
        task.result = b
        if (s.tasks.every((t) => t.status === "done")) s.phase = "integration"
      }
      break
    case "integrated":
      inPhase("integration")
      need(1)
      s.phase = "review"
      break
    case "reviewed":
      inPhase("review")
      need(1)
      s.reviews++
      s.phase = "refactor"
      break
    case "refactored":
      inPhase("refactor")
      need(2)
      check(["minor", "material"].includes(a), "Expected minor or material")
      s.phase = s.needsReview || a === "material" ? "review" : "verify"
      if (s.phase === "review" && s.reviews >= 3) s.paused = "Review budget reached"
      break
    case "fix":
      inPhase("verify", "ready", "pr_review", "squash")
      need(1)
      s.phase = "refactor"
      s.needsReview = true
      delete s.verified
      delete s.proof
      break
    case "verified":
      inPhase("verify")
      need(1)
      check(!git("status", "--porcelain"), "Commit changes before verification")
      s.verified = git("rev-parse", "HEAD")
      s.phase = "ready"
      break
    case "pr":
      inPhase("ready")
      need(1)
      check(/^https?:\/\//.test(a), "Expected PR URL")
      s.pr = a
      break
    case "proof":
      inPhase("ready")
      need(3)
      check(s.pr && a === s.verified, "Proof requires the verified PR head")
      check(["browser", "checks"].includes(b), "Expected browser or checks")
      s.proof = { head: a, kind: b, evidence: args[2] }
      break
    case "request-review":
      inPhase("ready")
      need(1)
      check(s.pr && a === s.verified, "Need PR and verified remote head")
      check(s.proof?.head === a, "Record proof for this head before requesting review")
      s.phase = "pr_review"
      break
    case "accept":
      inPhase("pr_review")
      need(2)
      check(a === s.verified, "Approval must match the reviewed head")
      s.phase = "squash"
      break
    case "merged":
      inPhase("squash")
      need(3)
      check(
        s.pr && a === s.verified && b === "squash",
        "Need confirmed squash merge of approved head",
      )
      s.phase = "done"
      break
    default:
      throw Error("Unknown event " + event)
  }
  if (["reviewed", "replan"].includes(event)) delete s.needsReview
  if (["plan", "reviewed", "refactored", "replan"].includes(event)) delete s.child
  s.history.push({ event, args, at: new Date().toISOString() })
}

type Catalog = {
  inheritedProviderInstanceId?: string
  inheritedModel?: string
  providers: {
    providerInstanceId: string
    canRunChildTask: boolean
    canRunCrossProviderChildTask: boolean
    models: { id: string; options?: { id: string; values: (string | boolean)[] }[] }[]
  }[]
}

const roleNames = ["architect", "worker", "reviewer", "refactor"]
type Roles = Record<string, { model?: string; reasoning?: string }>

function readRoles(): Roles {
  const roles: Roles = {}
  for (const role of roleNames) {
    const file = join(import.meta.dir, "..", "prompts", role + ".md")
    const prompt = readFileSync(file, "utf8")
    const header = /^---\r?\n([\s\S]*?)^---\r?$/m.exec(prompt)
    check(header?.index === 0 && prompt.slice(header[0].length).trim(), "Invalid prompt " + file)
    const rule = Bun.YAML.parse(header[1]) ?? {}
    check(typeof rule === "object" && !Array.isArray(rule), "Expected a mapping in " + file)
    for (const [key, value] of Object.entries(rule)) {
      check(
        key === "model" || key === "reasoning",
        `Unknown setting ${role}.${key}. Only model and reasoning are allowed.`,
      )
      check(nonempty(value), `Invalid ${role}.${key}`)
    }
    roles[role] = rule
  }
  return roles
}

function resolveTarget(roles: Roles, role: string, catalog: Catalog) {
  check(roleNames.includes(role), "Unknown role " + role)
  const rule = roles[role] ?? {}
  if (!Object.keys(rule).length) return {}
  const model = rule.model ?? catalog.inheritedModel
  const candidates = catalog.providers.filter(
    (p) =>
      p.canRunChildTask &&
      (p.providerInstanceId === catalog.inheritedProviderInstanceId ||
        p.canRunCrossProviderChildTask) &&
      (rule.model || p.providerInstanceId === catalog.inheritedProviderInstanceId) &&
      p.models.some((m) => m.id === model),
  )
  check(
    candidates.length,
    "No runnable provider in supplied catalog for " +
      model +
      ". Check provider settings and omitted models.",
  )
  const provider =
    candidates.find((p) => p.providerInstanceId === catalog.inheritedProviderInstanceId) ??
    (candidates.length === 1 ? candidates[0] : undefined)
  check(
    provider,
    "Multiple providers offer " +
      model +
      ". Select the desired provider in T3 or choose another model.",
  )
  const target = { providerInstanceId: provider.providerInstanceId, model }
  if (!rule.reasoning) return target
  const available = provider.models.find((m) => m.id === model)?.options ?? []
  const keys = available.filter((o) =>
    ["reasoningEffort", "effort", "thinkingLevel", "reasoning_effort"].includes(o.id),
  )
  check(keys.length === 1, "No unique reasoning setting for " + model)
  const [option] = keys
  check(option.values.includes(rule.reasoning), "Expected reasoning in " + option.values.join(", "))
  return { ...target, options: { [option.id]: rule.reasoning } }
}

function main() {
  const [input, ...rest] = process.argv.slice(2)
  if (!input || input === "--help") {
    console.log(`develop-flow init https://github.com/OWNER/REPO/issues/NUMBER
develop-flow [--issue URL] EVENT [arguments]
status | child HANDLE | spec TEXT | approve EVIDENCE | plan FILE
start ID | handle ID CHILD | red ID EVIDENCE | fail ID REASON | pass ID EVIDENCE
integrated EVIDENCE | reviewed FINDINGS | refactored minor|material NOTES
fix REASON | verified EVIDENCE | pr URL
proof VERIFIED_HEAD browser|checks EVIDENCE | request-review REMOTE_HEAD
accept REVIEWED_HEAD USER_REPLY | merged PR_HEAD squash MERGE_EVIDENCE
pause REASON | resume | replan REASON
develop-flow --resolve ROLE < capabilities.json`)
    return
  }
  const roles = readRoles()
  if (input === "--resolve") {
    const catalog = JSON.parse(readFileSync(0, "utf8"))
    console.log(JSON.stringify(resolveTarget(roles, rest[0], catalog)))
    return
  }
  // URL-first invocations remain explicit and never change the worktree default.
  const override = input === "--issue" || /^https?:/i.test(input)
  const bind = input === "init"
  const url = input === "--issue" || bind ? rest.shift() : override ? input : undefined
  const event = override ? (rest.shift() ?? "status") : input
  const args = rest
  const match = url?.match(
    /^https:\/\/github\.com\/[a-z0-9-]+\/[a-z0-9_.-]+\/issues\/[1-9]\d*(?=\/?(?:[?#]|$))/i,
  )
  if (bind || override)
    check(match, "Expected a GitHub issue URL like https://github.com/OWNER/REPO/issues/142")
  if (event === "init" || event === "status") check(!args.length, "Unexpected arguments")
  const binding = join(git("rev-parse", "--absolute-git-dir"), "develop-issue")
  const dir = join(realpathSync(git("rev-parse", "--git-common-dir")), "develop")
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const db = new Database(join(dir, "runs.sqlite"))
  db.exec(
    "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS runs(issue TEXT PRIMARY KEY, state TEXT NOT NULL)",
  )
  db.transaction(() => {
    // The shared SQLite writer lock also serializes worktree binding changes.
    const current =
      !override && existsSync(binding) ? readFileSync(binding, "utf8").trim() : undefined
    const issue = match?.[0] ?? current
    check(issue, "No issue bound to this worktree. Run develop-flow init URL or use --issue URL.")
    if (bind && current && current.toLowerCase() !== issue.toLowerCase()) {
      const previous = db
        .query("SELECT state FROM runs WHERE issue=? COLLATE NOCASE")
        .get(current) as { state: string } | null
      check(
        previous && JSON.parse(previous.state).phase === "done",
        `Worktree already bound to ${current}. Use develop-flow --issue ${issue} init and repeat --issue for every command.`,
      )
    }
    const row = db
      .query("SELECT issue, state FROM runs WHERE issue=? COLLATE NOCASE")
      .get(issue) as {
      issue: string
      state: string
    } | null
    check(row || event === "init", "Unknown issue, use init with the canonical issue URL")
    const s: State = row
      ? JSON.parse(row.state)
      : { phase: "analysis", tasks: [], reviews: 0, history: [] }
    if (event && event !== "status" && !(row && event === "init")) {
      transition(s, event, args)
      db.query("INSERT OR REPLACE INTO runs VALUES (?,?)").run(
        row?.issue ?? issue,
        JSON.stringify(s),
      )
    }
    if (bind && current !== (row?.issue ?? issue)) {
      const temp = binding + "." + process.pid
      writeFileSync(temp, row?.issue ?? issue, { mode: 0o600, flag: "wx" })
      renameSync(temp, binding)
    }
    console.log(
      JSON.stringify({ issue: row?.issue ?? issue, ...s, ready: ready(s), roles }, null, 2),
    )
  }).immediate()
  db.close()
}
try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
