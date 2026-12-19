import os
import sys
from pathlib import Path

import pytest

API_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = API_DIR.parents[1]
SAMPLES_DIR = REPO_DIR / "samples" / "plans"

# Tests never call external AI services.
os.environ["MOCK_MODE"] = "true"
for key in ("GOOGLE_AI_API_KEY", "GROQ_API_KEY", "CEREBRAS_API_KEY"):
    os.environ[key] = ""

sys.path.insert(0, str(API_DIR))
sys.path.insert(0, str(API_DIR.parent))  # lets tests import each other as tests.*


@pytest.fixture
def client(tmp_path, monkeypatch):
    """A TestClient whose uploads, cache and debug output go to a temp dir."""
    import main
    from fastapi.testclient import TestClient

    for name in ("UPLOAD_DIR", "DEBUG_DIR", "CACHE_DIR"):
        monkeypatch.setattr(main, name, tmp_path / name.lower())
    monkeypatch.setattr(main, "analysis_cache", {})

    with TestClient(main.app) as c:
        yield c


def pytest_generate_tests(metafunc):
    if "sample_plan" in metafunc.fixturenames:
        plans = sorted(SAMPLES_DIR.glob("*.png")) + sorted(SAMPLES_DIR.glob("*.jpg"))
        metafunc.parametrize("sample_plan", plans, ids=[p.name for p in plans])
