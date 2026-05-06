"""FMCG Sales API pytest suite - covers auth, products, outlets, orders, visits, attendance, beat-plan, analytics, RBAC"""
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://field-sales-hub-17.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

CREDS = {
    "admin": {"email": "admin@fmcg.com", "password": "admin123"},
    "manager": {"email": "manager@fmcg.com", "password": "manager123"},
    "rep": {"email": "rep@fmcg.com", "password": "rep12345"},
}

@pytest.fixture(scope="module")
def tokens():
    out = {}
    for role, c in CREDS.items():
        r = requests.post(f"{API}/auth/login", json=c, timeout=15)
        assert r.status_code == 200, f"login {role} failed: {r.status_code} {r.text}"
        data = r.json()
        assert "token" in data and "user" in data
        assert data["user"]["role"] in ("sales_rep", "manager", "admin")
        out[role] = {"token": data["token"], "user": data["user"]}
    return out

def h(tok):
    return {"Authorization": f"Bearer {tok}"}

# ---- AUTH ----
class TestAuth:
    def test_login_bad_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": "admin@fmcg.com", "password": "wrong"}, timeout=10)
        assert r.status_code == 401

    def test_me(self, tokens):
        for role in ("admin", "manager", "rep"):
            r = requests.get(f"{API}/auth/me", headers=h(tokens[role]["token"]), timeout=10)
            assert r.status_code == 200
            assert r.json()["email"] == CREDS[role]["email"]

    def test_me_unauth(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401

# ---- PRODUCTS / OUTLETS ----
class TestCatalog:
    def test_products_seeded(self, tokens):
        r = requests.get(f"{API}/products", headers=h(tokens["rep"]["token"]), timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 8
        assert all("id" in p and "price" in p for p in data)

    def test_outlets_seeded(self, tokens):
        r = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"]), timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 6

# ---- ORDERS ----
class TestOrders:
    def test_create_order_and_list(self, tokens):
        # get outlet + product
        outlet = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()[0]
        prod = requests.get(f"{API}/products", headers=h(tokens["rep"]["token"])).json()[0]
        payload = {
            "outlet_id": outlet["id"],
            "items": [{"product_id": prod["id"], "product_name": prod["name"], "quantity": 3, "price": prod["price"]}]
        }
        r = requests.post(f"{API}/orders", json=payload, headers=h(tokens["rep"]["token"]), timeout=10)
        assert r.status_code == 200, r.text
        order = r.json()
        assert order["total"] == pytest.approx(3 * prod["price"])
        assert order["sales_rep_id"] == tokens["rep"]["user"]["id"]
        assert order["status"] == "pending"
        pytest.shared_order_id = order["id"]

        # rep lists only own
        rep_list = requests.get(f"{API}/orders", headers=h(tokens["rep"]["token"])).json()
        assert any(o["id"] == order["id"] for o in rep_list)
        assert all(o["sales_rep_id"] == tokens["rep"]["user"]["id"] for o in rep_list)

        # manager sees all
        mgr_list = requests.get(f"{API}/orders", headers=h(tokens["manager"]["token"])).json()
        assert any(o["id"] == order["id"] for o in mgr_list)

    def test_rep_cannot_approve(self, tokens):
        oid = getattr(pytest, "shared_order_id", None)
        assert oid
        r = requests.patch(f"{API}/orders/{oid}/status", json={"status": "approved"}, headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403

    def test_manager_can_approve(self, tokens):
        oid = pytest.shared_order_id
        r = requests.patch(f"{API}/orders/{oid}/status", json={"status": "approved"}, headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200
        # verify
        lst = requests.get(f"{API}/orders", headers=h(tokens["manager"]["token"])).json()
        updated = next(o for o in lst if o["id"] == oid)
        assert updated["status"] == "approved"

    def test_invalid_status(self, tokens):
        oid = pytest.shared_order_id
        r = requests.patch(f"{API}/orders/{oid}/status", json={"status": "foo"}, headers=h(tokens["manager"]["token"]))
        assert r.status_code == 400

# ---- VISITS & ATTENDANCE ----
class TestVisitsAttendance:
    def test_create_visit(self, tokens):
        outlet = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()[0]
        r = requests.post(f"{API}/visits", json={"outlet_id": outlet["id"], "latitude": 12.97, "longitude": 77.59, "notes": "TEST_visit"}, headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        v = r.json()
        assert v["outlet_id"] == outlet["id"] and v["sales_rep_id"] == tokens["rep"]["user"]["id"]

    def test_attendance_check_in_out(self, tokens):
        for t in ("check_in", "check_out"):
            r = requests.post(f"{API}/attendance", json={"type": t, "latitude": 12.97, "longitude": 77.59}, headers=h(tokens["rep"]["token"]))
            assert r.status_code == 200
            assert r.json()["type"] == t

# ---- BEAT PLAN ----
class TestBeatPlan:
    def test_rep_has_plan_today(self, tokens):
        r = requests.get(f"{API}/beat-plan/today", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        data = r.json()
        assert "outlets" in data and len(data["outlets"]) > 0

# ---- ANALYTICS ----
class TestAnalytics:
    def test_summary(self, tokens):
        r = requests.get(f"{API}/analytics/summary", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        d = r.json()
        for k in ("total_revenue", "total_orders", "pending_orders", "visits", "target", "achievement_pct", "top_products"):
            assert k in d

    def test_team_manager_ok(self, tokens):
        r = requests.get(f"{API}/analytics/team", headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200
        assert "reps" in r.json()

    def test_team_rep_forbidden(self, tokens):
        r = requests.get(f"{API}/analytics/team", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403
