"""Smoke tests: the API starts and the pipeline turns a sample plan into a 3D scene."""


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"


def test_rejects_non_image_upload(client):
    r = client.post("/api/upload", files={"file": ("plan.txt", b"not an image", "text/plain")})
    assert r.status_code == 400


def test_sample_plan_end_to_end(client, sample_plan):
    with open(sample_plan, "rb") as f:
        r = client.post("/api/upload", files={"file": (sample_plan.name, f, "image/png")})
    assert r.status_code == 200, r.text
    file_id = r.json()["file_id"]

    r = client.post(f"/api/analyze/{file_id}")
    assert r.status_code == 200, r.text
    body = r.json()

    assert body["status"] == "complete"
    assert "3d_extrusion" in body["stages_completed"]
    assert len(body["parse_result"]["rooms"]) > 0
    assert len(body["scene_graph"]["walls"]) > 0
    assert body["plan_errors"] == []
    assert body["plan"]["schema_version"] == "1.0.0"

    r = client.get(f"/api/plan/{file_id}")
    assert r.status_code == 200
    assert r.json()["plan"]["id"] == file_id

    # Results are retrievable afterwards.
    r = client.get(f"/api/scene/{file_id}")
    assert r.status_code == 200
