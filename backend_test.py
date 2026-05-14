"""Backend test suite for FMCG Sales API — questionnaires + outlet + planogram tests."""
import os
import sys
import json
import requests
from typing import Optional

BASE = os.environ.get("BACKEND_URL", "https://field-sales-hub-17.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"

CREDS = {
    "admin": ("admin@fmcg.com", "admin123"),
    "manager": ("manager@fmcg.com", "manager123"),
    "rep": ("rep@fmcg.com", "rep12345"),
}

tokens: dict = {}
results: list = []


def log(name: str, ok: bool, detail: str = ""):
    status = "PASS" if ok else "FAIL"
    line = f"[{status}] {name}"
    if detail:
        line += f" :: {detail}"
    print(line)
    results.append((name, ok, detail))


def headers(role: str) -> dict:
    return {"Authorization": f"Bearer {tokens[role]}", "Content-Type": "application/json"}


def req(method: str, path: str, role: Optional[str] = None, **kw):
    url = f"{API}{path}"
    h = kw.pop("headers", {})
    if role:
        h.update(headers(role))
    elif "Content-Type" not in h:
        h["Content-Type"] = "application/json"
    return requests.request(method, url, headers=h, timeout=30, **kw)


# ============ 1. AUTH ============
def test_auth():
    for role, (email, pw) in CREDS.items():
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": pw}, timeout=30)
        ok = r.status_code == 200 and "token" in r.json()
        if ok:
            tokens[role] = r.json()["token"]
        log(f"AUTH login {role}", ok, f"status={r.status_code} body={r.text[:200]}")


# ============ 2. QUESTIONNAIRES CRUD ============
def test_questionnaires_crud():
    # GET all roles
    for role in ("admin", "manager", "rep"):
        r = req("GET", "/questionnaires", role)
        log(f"GET /questionnaires as {role}", r.status_code == 200 and isinstance(r.json(), list),
            f"status={r.status_code}")

    # POST admin valid
    payload_admin = {
        "name": "Shelf Survey",
        "description": "Basic checks",
        "questions": [
            {"text": "Shelf fully stocked?", "type": "yes_no", "required": True},
            {"text": "Compliance score", "type": "scale", "required": True},
            {"text": "Notes", "type": "text", "required": False},
        ],
    }
    r = req("POST", "/questionnaires", "admin", json=payload_admin)
    ok = r.status_code == 200
    qa_id = None
    if ok:
        body = r.json()
        qa_id = body.get("id")
        qs = body.get("questions", [])
        ids_ok = all(q.get("id") for q in qs) and len(qs) == 3
        log("POST /questionnaires admin (valid)", ids_ok and bool(qa_id),
            f"id={qa_id} ids_ok={ids_ok}")
    else:
        log("POST /questionnaires admin (valid)", False, f"status={r.status_code} body={r.text[:300]}")

    # POST manager valid
    payload_mgr = {
        "name": "Cooler Audit",
        "description": "Beverage cooler check",
        "questions": [
            {"text": "Cooler clean?", "type": "yes_no", "required": True},
            {"text": "Temp (C)", "type": "number", "required": True},
        ],
    }
    r = req("POST", "/questionnaires", "manager", json=payload_mgr)
    ok = r.status_code == 200
    qm_id = r.json().get("id") if ok else None
    log("POST /questionnaires manager (valid)", ok, f"status={r.status_code} id={qm_id} body={r.text[:200] if not ok else ''}")

    # POST rep -> 403
    r = req("POST", "/questionnaires", "rep", json=payload_mgr)
    log("POST /questionnaires rep -> 403", r.status_code == 403, f"status={r.status_code} body={r.text[:200]}")

    # POST admin empty questions -> 400
    r = req("POST", "/questionnaires", "admin",
            json={"name": "Empty Q", "description": "x", "questions": []})
    log("POST /questionnaires admin (empty questions) -> 400", r.status_code == 400,
        f"status={r.status_code} body={r.text[:200]}")

    # GET list >= 2
    r = req("GET", "/questionnaires", "admin")
    log("GET /questionnaires count >= 2", r.status_code == 200 and len(r.json()) >= 2,
        f"status={r.status_code} count={len(r.json()) if r.status_code == 200 else 'na'}")

    # GET single as rep
    if qa_id:
        r = req("GET", f"/questionnaires/{qa_id}", "rep")
        log("GET /questionnaires/{id} as rep -> 200", r.status_code == 200,
            f"status={r.status_code} body={r.text[:200]}")

    # PUT rename as admin
    if qa_id:
        r = req("PUT", f"/questionnaires/{qa_id}", "admin",
                json={"name": "Shelf Survey v2"})
        log("PUT /questionnaires/{id} admin rename -> 200",
            r.status_code == 200 and r.json().get("name") == "Shelf Survey v2",
            f"status={r.status_code} body={r.text[:200]}")

    # PUT as rep -> 403
    if qa_id:
        r = req("PUT", f"/questionnaires/{qa_id}", "rep", json={"name": "nope"})
        log("PUT /questionnaires/{id} rep -> 403", r.status_code == 403,
            f"status={r.status_code} body={r.text[:200]}")

    # DELETE rep -> 403
    if qa_id:
        r = req("DELETE", f"/questionnaires/{qa_id}", "rep")
        log("DELETE /questionnaires/{id} rep -> 403", r.status_code == 403,
            f"status={r.status_code} body={r.text[:200]}")

    # We'll delete a separate questionnaire (so qa_id and qm_id remain for later tests).
    # Create a throwaway and delete it as admin.
    r = req("POST", "/questionnaires", "admin",
            json={"name": "Throwaway", "questions": [{"text": "x", "type": "text", "required": False}]})
    throwaway_id = r.json().get("id") if r.status_code == 200 else None
    if throwaway_id:
        r = req("DELETE", f"/questionnaires/{throwaway_id}", "admin")
        log("DELETE /questionnaires/{id} admin -> 200", r.status_code == 200,
            f"status={r.status_code} body={r.text[:200]}")

    return qa_id, qm_id


# ============ 3. OUTLET QUESTIONNAIRE ASSIGNMENT ============
def test_outlet_assignment(qa_id, qm_id):
    r = req("GET", "/outlets", "admin")
    if r.status_code != 200 or not r.json():
        log("GET /outlets has outlets", False, f"status={r.status_code} body={r.text[:200]}")
        return None
    outlets = r.json()
    outlet_id = outlets[0]["id"]
    log("GET /outlets and pick first", True, f"outlet_id={outlet_id} count={len(outlets)}")

    # PATCH admin
    r = req("PATCH", f"/outlets/{outlet_id}/questionnaires", "admin",
            json={"questionnaire_ids": [qa_id, qm_id]})
    log("PATCH outlet/questionnaires admin -> 200", r.status_code == 200,
        f"status={r.status_code} body={r.text[:200]}")

    # PATCH rep -> 403
    r = req("PATCH", f"/outlets/{outlet_id}/questionnaires", "rep",
            json={"questionnaire_ids": [qa_id]})
    log("PATCH outlet/questionnaires rep -> 403", r.status_code == 403,
        f"status={r.status_code} body={r.text[:200]}")

    # GET outlet questionnaires as rep -> 200 with both
    r = req("GET", f"/outlets/{outlet_id}/questionnaires", "rep")
    ok = r.status_code == 200 and isinstance(r.json(), list)
    if ok:
        ids = [q["id"] for q in r.json()]
        ok = qa_id in ids and qm_id in ids
    log("GET outlet/questionnaires rep returns assigned", ok,
        f"status={r.status_code} body={r.text[:300]}")

    # PATCH unknown outlet -> 404
    r = req("PATCH", "/outlets/nonexistent-uuid-123/questionnaires", "admin",
            json={"questionnaire_ids": [qa_id]})
    log("PATCH unknown outlet/questionnaires -> 404", r.status_code == 404,
        f"status={r.status_code} body={r.text[:200]}")

    return outlet_id


# ============ 4. PLANOGRAM CHECK WITH QUESTIONNAIRE ============
def test_planogram_check(outlet_id, qa_id):
    # Get a planogram first (or create one as admin)
    r = req("GET", "/planograms", "admin")
    planograms = r.json() if r.status_code == 200 else []
    if not planograms:
        # create one
        r = req("POST", "/planograms", "admin", json={
            "name": "Test Planogram",
            "category": "beverages",
            "image_url": "https://example.com/p.jpg",
            "description": "test",
        })
        if r.status_code == 200:
            planograms = [r.json()]
    if not planograms:
        log("Planogram available for check", False, f"status={r.status_code} body={r.text[:200]}")
        return
    planogram_id = planograms[0]["id"]

    # Fetch questionnaire to get a real question id
    r = req("GET", f"/questionnaires/{qa_id}", "rep")
    if r.status_code != 200:
        log("Get questionnaire for QID", False, f"status={r.status_code}")
        return
    qs = r.json()["questions"]
    qid = qs[0]["id"]
    qtext = qs[0]["text"]

    # POST valid
    payload = {
        "outlet_id": outlet_id,
        "score": "good",
        "planogram_id": planogram_id,
        "questionnaire_id": qa_id,
        "answers": [{"question_id": qid, "question_text": qtext, "answer": "yes"}],
    }
    r = req("POST", "/planogram-checks", "rep", json=payload)
    ok = r.status_code == 200
    if ok:
        b = r.json()
        ok = (b.get("questionnaire_id") == qa_id and b.get("questionnaire_name") and
              isinstance(b.get("answers"), list) and len(b["answers"]) == 1)
    log("POST /planogram-checks rep with questionnaire -> 200", ok,
        f"status={r.status_code} body={r.text[:400]}")

    # POST invalid questionnaire_id -> 404
    payload_bad = dict(payload)
    payload_bad["questionnaire_id"] = "nonexistent-q-id"
    r = req("POST", "/planogram-checks", "rep", json=payload_bad)
    log("POST /planogram-checks invalid questionnaire_id -> 404", r.status_code == 404,
        f"status={r.status_code} body={r.text[:200]}")

    # POST without questionnaire_id
    payload_no_q = {
        "outlet_id": outlet_id,
        "score": "good",
        "planogram_id": planogram_id,
    }
    r = req("POST", "/planogram-checks", "rep", json=payload_no_q)
    log("POST /planogram-checks without questionnaire -> 200", r.status_code == 200,
        f"status={r.status_code} body={r.text[:200]}")


# ============ 5. PLANOGRAM CRUD STILL WORKS ============
def test_planogram_crud():
    r = req("GET", "/planograms", "rep")
    log("GET /planograms as rep -> 200", r.status_code == 200, f"status={r.status_code}")

    r = req("POST", "/planograms", "rep", json={
        "name": "Rep planogram", "category": "x", "image_url": "https://x/y.png"
    })
    log("POST /planograms as rep -> 403", r.status_code == 403, f"status={r.status_code} body={r.text[:200]}")

    r = req("POST", "/planograms", "admin", json={
        "name": "Admin planogram", "category": "snacks", "image_url": "https://x/admin.png",
        "description": "ad"
    })
    ok = r.status_code == 200
    pid = r.json().get("id") if ok else None
    log("POST /planograms admin -> 200", ok, f"status={r.status_code} id={pid}")

    if pid:
        r = req("DELETE", f"/planograms/{pid}", "rep")
        log("DELETE /planograms rep -> 403", r.status_code == 403, f"status={r.status_code}")
        r = req("DELETE", f"/planograms/{pid}", "admin")
        log("DELETE /planograms admin -> 200", r.status_code == 200, f"status={r.status_code}")


def main():
    print(f"Testing API at: {API}")
    test_auth()
    if len(tokens) < 3:
        print("AUTH failed; aborting")
        sys.exit(1)
    qa_id, qm_id = test_questionnaires_crud()
    outlet_id = None
    if qa_id and qm_id:
        outlet_id = test_outlet_assignment(qa_id, qm_id)
    if outlet_id and qa_id:
        test_planogram_check(outlet_id, qa_id)
    test_planogram_crud()

    print("\n=== SUMMARY ===")
    passed = sum(1 for _, ok, _ in results if ok)
    failed = [r for r in results if not r[1]]
    print(f"Passed: {passed}/{len(results)}")
    for n, ok, d in failed:
        print(f"FAILED: {n} :: {d}")


if __name__ == "__main__":
    main()
