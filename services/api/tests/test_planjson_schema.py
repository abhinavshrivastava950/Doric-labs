"""PlanJSON contract tests: every example validates against the schema and is geometrically consistent."""
import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from pipeline.planjson import check_plan_consistency

SCHEMA_DIR = Path(__file__).resolve().parents[3] / "packages" / "plan-schema"
SCHEMA = json.loads((SCHEMA_DIR / "planjson.schema.json").read_text(encoding="utf-8"))
EXAMPLES = sorted((SCHEMA_DIR / "examples").glob("*.json"))


def test_schema_is_valid():
    Draft202012Validator.check_schema(SCHEMA)


def test_examples_exist():
    assert EXAMPLES, "packages/plan-schema/examples/ should contain at least one plan"


@pytest.mark.parametrize("path", EXAMPLES, ids=lambda p: p.name)
def test_example_is_valid(path):
    plan = json.loads(path.read_text(encoding="utf-8"))
    errors = [f"{list(e.path)}: {e.message}" for e in Draft202012Validator(SCHEMA).iter_errors(plan)]
    assert not errors, "\n".join(errors)
    assert not check_plan_consistency(plan)
