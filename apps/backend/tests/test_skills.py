import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.skills import router


class SkillTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.enterContext(patch.object(Path, "home", return_value=self.home))
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app)
        self.source = self.home / ".workbuddy/skills/example"
        (self.source / "assets").mkdir(parents=True)
        (self.source / "assets/demo.txt").write_text("test")
        (self.source / "SKILL.md").write_text(
            "---\nname: example\ndisplay_name: 测试\ndescription: >\n  first\n  second\n---\n"
        )

    def sync(self, *targets):
        return self.client.post("/api/skills/sync", json={
            "name": "example", "source": "WorkBuddy", "targets": targets,
        })

    def test_copy_and_merge(self):
        self.assertEqual(self.sync("Claude", "豆包").json(), {"errors": {}})
        for root in [".claude", "Doubao"]:
            copied = self.home / root / "skills/example"
            self.assertEqual((copied / "assets/demo.txt").read_text(), "test")
            self.assertEqual((copied / "SKILL.md").read_bytes(), (self.source / "SKILL.md").read_bytes())
        items = self.client.get("/api/skills").json()["items"]
        self.assertEqual(len(items[0].pop("installs")), 3)
        self.assertEqual(items[0].pop("states")["豆包"]["state"], "unknown")
        self.assertEqual(items, [{
            "name": "example", "display": "测试", "description": "first second",
            "platforms": ["WorkBuddy", "豆包", "Claude"],
        }])

    def test_no_overwrite(self):
        target = self.home / ".qoder/skills/example"
        target.mkdir(parents=True)
        (target / "keep").write_text("keep")
        self.assertEqual(set(self.sync("WorkBuddy", "Qoder", "Codex").json()["errors"]), {"WorkBuddy", "Qoder"})
        self.assertEqual((target / "keep").read_text(), "keep")
        self.assertTrue((self.home / ".codex/skills/example/SKILL.md").exists())

    def test_external_link_and_invalid_platform(self):
        self.assertEqual(self.sync("../escape").status_code, 400)
        (self.source / "bad").symlink_to(self.home)
        self.assertIn("Claude", self.sync("Claude").json()["errors"])
        self.assertFalse((self.home / ".claude/skills/example").exists())

    def installs(self):
        return self.client.get("/api/skills").json()["items"][0]["installs"]

    def uninstall(self, *ids):
        return self.client.post("/api/skills/uninstall", json={"name": "example", "ids": ids})

    def test_uninstall_multiple_then_last(self):
        self.sync("Claude", "Qoder")
        selected = [i["id"] for i in self.installs() if i["platform"] != "WorkBuddy"]
        self.assertEqual(self.uninstall(*selected).json(), {"removed": 2, "errors": []})
        self.assertTrue(self.source.exists())
        self.assertEqual(len(self.installs()), 1)
        self.assertEqual(self.uninstall(self.installs()[0]["id"]).json()["removed"], 1)
        self.assertEqual(self.client.get("/api/skills").json()["items"], [])
        files = list((self.home / ".ming-dashboard/skill-backups").rglob("demo.txt"))
        self.assertEqual([f.read_text() for f in files], ["test"] * 3)

    def test_duplicate_platform_and_link(self):
        self.sync("Codex")
        link = self.home / ".agents/skills/linked"
        link.parent.mkdir(parents=True)
        link.symlink_to(self.source)
        installs = self.installs()
        self.assertEqual(len(installs), 3)
        self.assertEqual(self.uninstall(installs[0]["id"]).status_code, 409)
        linked = next(i for i in installs if i["link"])
        self.assertEqual(self.uninstall(linked["id"]).json()["removed"], 1)
        self.assertFalse(link.is_symlink())
        self.assertTrue(self.source.exists())
        self.assertEqual(len(self.installs()), 2)

    def test_uninstall_rejects_invalid_and_stale_selection(self):
        original = self.installs()[0]["id"]
        self.assertEqual(self.uninstall(original, "../escape").status_code, 409)
        self.source.rename(self.source.with_name("moved"))
        self.assertEqual(self.uninstall(original).status_code, 409)
        self.assertEqual(len(self.installs()), 1)

    def setting(self, platform):
        return self.client.get("/api/skills").json()["items"][0]["states"][platform]

    def change(self, platform, state, revision=None):
        return self.client.post("/api/skills/state", json={
            "name": "example", "platform": platform, "state": state,
            "revision": revision or self.setting(platform).get("revision", "missing"),
        })

    def test_json_states_and_backup(self):
        import json
        self.sync("Claude", "Qoder", "豆包")
        self.assertEqual(self.change("豆包", "off").status_code, 409)
        for platform, root in [("Claude", ".claude"), ("WorkBuddy", ".workbuddy"), ("Qoder", ".qoder")]:
            path = self.home / root / "settings.json"
            raw = b'{"other":true, "skillOverrides":{"keep":"off"}}'
            path.write_bytes(raw)
            for state in ["manual", "off", "on"]:
                self.assertEqual(self.change(platform, state).status_code, 200)
                self.assertEqual(self.setting(platform)["state"], state)
                data = json.loads(path.read_text())
                self.assertTrue(data["other"])
                self.assertEqual(data["skillOverrides"]["keep"], "off")
            backups = (self.home / ".ming-dashboard/skill-config-backups").glob(f"*/{root[1:]}/settings.json")
            self.assertIn(raw, [p.read_bytes() for p in backups])

    def test_codex_path_and_precedence(self):
        self.sync("Codex")
        path = self.home / ".codex/config.toml"
        path.write_text('# keep\n[[skills.config]]\nname="example"\nenabled=false\n')
        self.assertEqual(self.setting("Codex")["state"], "off")
        self.assertEqual(self.change("Codex", "manual").status_code, 400)
        for state in ["on", "off", "on"]:
            self.assertEqual(self.change("Codex", state).status_code, 200)
            self.assertEqual(self.setting("Codex")["state"], state)
            self.assertIn('# keep', path.read_text())
            self.assertEqual(path.read_text().count("SKILL.md"), 1)

    def test_missing_codex_config_and_multiple_copies(self):
        self.sync("Codex")
        shared = self.home / ".agents/skills/example"
        shared.mkdir(parents=True)
        (shared / "SKILL.md").write_bytes((self.source / "SKILL.md").read_bytes())
        self.assertEqual(self.change("Codex", "off").status_code, 200)
        self.assertEqual(self.setting("Codex")["state"], "off")
        self.assertEqual((self.home / ".codex/config.toml").read_text().count("SKILL.md"), 2)

    def test_changed_or_invalid_settings(self):
        rev = self.setting("WorkBuddy")["revision"]
        path = self.home / ".workbuddy/settings.json"
        path.write_text("{}")
        self.assertEqual(self.change("WorkBuddy", "off", rev).status_code, 409)
        self.assertEqual(path.read_text(), "{}")
        path.write_text("{invalid")
        self.assertEqual(self.setting("WorkBuddy")["state"], "unknown")
        self.assertEqual(self.change("WorkBuddy", "off").status_code, 409)
        self.assertEqual(path.read_text(), "{invalid")

    def test_author_restrictions(self):
        (self.source / "SKILL.md").write_text("---\nname: example\ndisable-model-invocation: true\n---\n")
        self.sync("Qoder")
        self.assertEqual(self.setting("Qoder")["state"], "manual")
        self.assertEqual(self.change("Qoder", "on").status_code, 400)

    def doubao_preferences(self):
        self.sync("豆包")
        path = self.home / "Library/Application Support/Doubao/Default/Preferences"
        path.parent.mkdir(parents=True)
        path.write_bytes(b'{"other": 1.000, "saman":{"agent_skill":{"disabled_local_skill_paths": ["/old"]}}}')
        return path

    def test_doubao_toggle_by_path(self):
        path = self.doubao_preferences()
        original = path.read_bytes()
        folder = self.home / "Doubao/skills/example"
        folder.rename(folder.with_name("目录名"))
        self.assertEqual(self.setting("豆包")["options"], ["on", "off"])
        self.assertEqual(self.change("豆包", "manual").status_code, 400)
        self.assertEqual(self.change("豆包", "off").status_code, 200)
        self.assertEqual(self.setting("豆包")["state"], "off")
        expected = original.replace(b'"/old"', f'"/old","{folder.with_name("目录名")}"'.encode())
        self.assertEqual(path.read_bytes(), expected)
        backups = list((self.home / ".ming-dashboard/skill-config-backups").glob("*/Default/Preferences"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(backups[0].read_bytes(), original)
        self.assertEqual(self.change("豆包", "on").status_code, 200)
        self.assertEqual(path.read_bytes(), original)
        self.assertEqual(self.setting("豆包")["state"], "on")

    def test_doubao_lock_and_invalid_data(self):
        path = self.doubao_preferences()
        original = path.read_bytes()
        lock = path.parent.parent / "SingletonLock"
        lock.symlink_to("host-12345")
        self.assertEqual(self.setting("豆包")["state"], "on")
        response = self.change("豆包", "off")
        self.assertEqual(response.status_code, 409)
        self.assertIn("退出豆包", response.json()["detail"])
        self.assertEqual(path.read_bytes(), original)
        lock.unlink()
        for raw in [b'{}', original.replace(b'["/old"]', b'[123]'), b'{"saman":null}']:
            path.write_bytes(raw)
            self.assertEqual(self.setting("豆包")["state"], "unknown")
            self.assertEqual(self.change("豆包", "off").status_code, 409)
            self.assertEqual(path.read_bytes(), raw)
