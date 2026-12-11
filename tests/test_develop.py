import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "skills/develop/scripts/flow.ts"
ISSUE = "https://github.com/owner/repo/issues/142"
OTHER = "https://github.com/owner/repo/issues/143"


class DevelopTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.env = dict(os.environ, HOME=str(self.root), XDG_CONFIG_HOME=str(self.root / "config"))
        self.git("init", "-q")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                 "commit", "--allow-empty", "-qm", "base")
        self.flow("init", ISSUE)

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.repo, env=self.env, check=True)

    def flow(self, *args, fail=False, issue=None):
        prefix = [issue] if issue else []
        result = subprocess.run(["bun", SCRIPT, *prefix, *args], env=self.env,
                                cwd=self.repo, text=True, capture_output=True)
        if fail:
            self.assertNotEqual(result.returncode, 0)
            return
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def plan(self, *tasks, fail=False):
        path = self.root / "plan.json"
        path.write_text(json.dumps(dict(design="contracts", tasks=[
            dict(id=i, goal=i, files=[f], depends=d, tests=["check"])
            for i, f, d in tasks])))
        return self.flow("plan", path, fail=fail)

    def design(self):
        self.flow("spec", "criteria")
        self.flow("approve", "human approved")

    def test_github_issues_only(self):
        for value in ["ABC-123", "https://example.org/owner/repo/issues/142",
                      "https://github.com/owner/repo/pull/142",
                      "https://github.com/owner/repo/issues/0"]:
            self.flow("init", issue=value, fail=True)
        self.flow("spec", "criteria", issue="https://github.com/Owner/Repo/issues/142?x=1#comment")
        self.assertEqual(self.flow("status")["phase"], "approval")

    def test_binding(self):
        self.flow("init", OTHER, fail=True)
        self.flow("--issue", OTHER, "init")
        self.flow("--issue", OTHER, "spec", "second")
        self.assertEqual(self.flow("status")["phase"], "analysis")
        self.assertEqual(self.flow("init", ISSUE)["issue"], ISSUE)
        primary = self.repo
        self.git("worktree", "add", "-q", "--detach", str(self.root / "other"))
        self.repo = self.root / "other"
        self.flow("status", fail=True)
        self.assertEqual(self.flow("init", OTHER)["requirements"], "second")
        self.flow("approve", "yes")
        self.assertEqual(self.flow("status")["issue"], OTHER)
        self.repo = primary
        self.assertEqual(self.flow("status")["issue"], ISSUE)
        self.assertEqual(self.flow("--issue", OTHER, "status")["phase"], "design")
        self.assertEqual(self.flow("status")["phase"], "analysis")

    def test_graph(self):
        self.flow("plan", "missing", fail=True)
        self.design()
        self.plan(("a", "src", ["b"]), ("b", "tests", ["a"]), fail=True)
        self.plan(("a", "src", ["missing"]), fail=True)
        state = self.plan(("a", "src", []), ("b", "src/file", []),
                          ("c", "tests", []), ("d", "docs", ["a"]))
        self.assertEqual(state["ready"], ["a", "c"])
        self.flow("start", "a")
        self.flow("start", "b", fail=True)
        self.flow("start", "d", fail=True)
        self.flow("pass", "a", "green", fail=True)
        self.flow("red", "a", "expected failure")
        self.assertEqual(self.flow("pass", "a", "green")["ready"], ["b", "c", "d"])

    def test_retry_resume(self):
        self.design()
        self.plan(("a", "src", []))
        for _ in range(3):
            self.flow("start", "a")
            self.flow("fail", "a", "bad test")
        self.flow("start", "a", fail=True)
        self.flow("pause", "input")
        self.flow("replan", "retry", fail=True)
        self.git("worktree", "add", "-q", "--detach", str(self.root / "other"))
        self.repo = self.root / "other"
        self.assertEqual(self.flow("init", ISSUE)["paused"], "input")
        self.flow("resume")
        self.assertEqual(self.flow("replan", "retry")["phase"], "analysis")

    def test_delivery(self):
        self.design()
        self.plan(("a", "src", []))
        self.flow("start", "a")
        self.flow("red", "a", "red")
        self.flow("pass", "a", "green")
        self.flow("integrated", "suite")
        self.flow("verified", "skip", fail=True)
        self.flow("reviewed", "clean")
        self.flow("refactored", "minor", "clean")
        self.flow("fix", "CI failure")
        self.assertEqual(self.flow("refactored", "minor", "fixed")["phase"], "review")
        self.flow("reviewed", "clean")
        self.flow("refactored", "minor", "none")
        head = self.flow("verified", "full suite")["verified"]
        self.flow("merged", head, "confirmed", fail=True)
        self.flow("request-review", head, fail=True)
        self.flow("pr", "https://github.com/owner/repo/pull/143")
        self.flow("accept", head, "merge", fail=True)
        self.flow("request-review", head, fail=True)
        self.flow("proof", "wrong", "browser", "demo", fail=True)
        self.flow("proof", head, "browser", "", fail=True)
        self.flow("proof", head, "browser", "Saved setting survives reload")
        self.assertEqual(self.flow("status")["proof"]["head"], head)
        self.flow("request-review", "wrong", fail=True)
        self.assertEqual(self.flow("request-review", head)["phase"], "pr_review")
        self.flow("merged", head, "squash", "confirmed", fail=True)
        self.flow("accept", "wrong", "yes", fail=True)
        self.flow("accept", head, "", fail=True)
        self.assertEqual(self.flow("accept", head, "accepted")["phase"], "squash")
        self.flow("fix", "requested changes")
        self.flow("refactored", "material", "updated")
        self.flow("reviewed", "clean")
        self.flow("refactored", "minor", "none")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                 "commit", "--allow-empty", "-qm", "updated")
        updated = self.flow("verified", "full suite")["verified"]
        self.assertNotIn("proof", self.flow("status"))
        self.flow("request-review", updated, fail=True)
        self.flow("proof", updated, "checks", "Persistence test passed after reload")
        self.flow("request-review", updated)
        self.flow("merged", updated, "squash", "confirmed", fail=True)
        self.flow("accept", head, "merge", fail=True)
        self.flow("accept", updated, "merge")
        self.flow("merged", updated, "rebase", "confirmed", fail=True)
        self.flow("merged", head, "squash", "confirmed", fail=True)
        self.assertEqual(self.flow("merged", updated, "squash", "confirmed")["phase"], "done")

        self.assertEqual(self.flow("init", OTHER)["issue"], OTHER)
        self.assertEqual(self.flow("status")["issue"], OTHER)
        self.assertEqual(self.flow("status", issue=ISSUE)["phase"], "done")

    def test_role_routing(self):
        skill = self.root / "develop"
        shutil.copytree(SCRIPT.parents[1], skill)
        script = skill / "scripts/flow.ts"
        config = skill / "prompts/worker.md"

        def provider(name, key):
            return dict(providerInstanceId=name, canRunChildTask=True,
                        canRunCrossProviderChildTask=True, models=[
                            dict(id="shared", options=[dict(id=key, values=["medium", "high"])])])

        providers = [provider("one", "reasoningEffort"), provider("two", "effort")]
        catalog = dict(inheritedProviderInstanceId="one", inheritedModel="shared", providers=providers)

        def resolve(rule, fail=False):
            config.write_text("---\n" + json.dumps(rule) + "\n---\nWorker assignment")
            result = subprocess.run(["bun", script, "--resolve", "worker"], env=self.env,
                                    cwd=self.repo, text=True, capture_output=True,
                                    input=json.dumps(catalog))
            if fail:
                self.assertNotEqual(result.returncode, 0)
                return
            self.assertEqual(result.returncode, 0, result.stderr)
            return json.loads(result.stdout)

        self.assertEqual(resolve({}), {})
        self.assertEqual(resolve(dict(reasoning="high"))["options"], {"reasoningEffort": "high"})
        resolve(dict(model="shared", providerInstanceId="two"), fail=True)
        resolve(dict(options={"effort": "high"}), fail=True)
        resolve(dict(reasoning=True), fail=True)
        rule = dict(model="shared", reasoning="medium")
        self.assertEqual(resolve(dict(model="shared")), {"providerInstanceId": "one", "model": "shared"})
        catalog["inheritedProviderInstanceId"] = "other"
        resolve(rule, fail=True)
        providers[0]["canRunChildTask"] = False
        self.assertEqual(resolve(rule)["options"], {"effort": "medium"})
        providers[1]["canRunChildTask"] = False
        resolve(rule, fail=True)
        catalog["inheritedProviderInstanceId"] = "one"
        providers[0]["canRunChildTask"] = True
        config.write_text("---\nreasoning: high\n---\nWorker assignment")
        state = subprocess.check_output(["bun", script, "status"], cwd=self.repo, env=self.env)
        self.assertEqual(json.loads(state)["roles"]["worker"], {"reasoning": "high"})
        resolve(dict(reasoning="unknown"), fail=True)
        resolve(dict(model="absent"), fail=True)

    def test_deploy(self):
        for _ in range(2):
            subprocess.run(["make", "-s", "deploy-develop"], env=self.env, cwd=ROOT, check=True)
        for directory in [".agents", ".claude", ".gemini/config", ".grok", "config/opencode"]:
            self.assertTrue((self.root / directory / "skills/develop/SKILL.md").is_file())
            prompts = self.root / directory / "skills/develop/prompts"
            self.assertEqual(len(list(prompts.glob("*.md"))), 8)
        cli = self.root / ".local/bin/develop-flow"
        state = subprocess.check_output([cli, "status"], cwd=self.repo, env=self.env)
        self.assertEqual(json.loads(state)["roles"], self.flow("status")["roles"])
        worker = self.root / ".agents/skills/develop/prompts/worker.md"
        worker.write_text("---\nmodel: example\nreasoning: high\n---\nTest role")
        state = subprocess.check_output([cli, "status"], cwd=self.repo, env=self.env)
        self.assertEqual(json.loads(state)["roles"]["worker"], dict(model="example", reasoning="high"))
