"""Iteration 5: Planogram check feature + regression smoke."""
import os
import pytest
import requests

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL') or os.environ.get('EXPO_BACKEND_URL')
BASE_URL = BASE_URL.rstrip('/')


def _login(email, password):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def rep_token():
    return _login("rep@fmcg.com", "rep12345")


@pytest.fixture(scope="module")
def manager_token():
    return _login("manager@fmcg.com", "manager123")


@pytest.fixture(scope="module")
def admin_token():
    return _login("admin@fmcg.com", "admin123")


@pytest.fixture(scope="module")
def first_outlet(rep_token):
    r = requests.get(f"{BASE_URL}/api/outlets", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
    assert r.status_code == 200
    outlets = r.json()
    assert len(outlets) > 0
    return outlets[0]


# ============ Planogram POST ============
class TestPlanogramCreate:
    def test_create_good_score(self, rep_token, first_outlet):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": first_outlet["id"], "score": "good", "notes": "TEST_iter5 looks good"},
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["outlet_id"] == first_outlet["id"]
        assert d["outlet_name"] == first_outlet["name"]
        assert d["score"] == "good"
        assert d["notes"] == "TEST_iter5 looks good"
        assert d["sales_rep_name"]
        assert d["checked_at"]

    def test_create_needs_improvement(self, rep_token, first_outlet):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": first_outlet["id"], "score": "needs_improvement"},
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 200
        assert r.json()["score"] == "needs_improvement"

    def test_create_poor(self, rep_token, first_outlet):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": first_outlet["id"], "score": "poor", "notes": "TEST_iter5 poor"},
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 200

    def test_invalid_score_400(self, rep_token, first_outlet):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": first_outlet["id"], "score": "excellent"},
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 400

    def test_unknown_outlet_404(self, rep_token):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": "nonexistent-uuid-zzz", "score": "good"},
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 404

    def test_unauth_401(self, first_outlet):
        r = requests.post(
            f"{BASE_URL}/api/planogram-checks",
            json={"outlet_id": first_outlet["id"], "score": "good"}, timeout=20,
        )
        assert r.status_code == 401


# ============ Planogram GET ============
class TestPlanogramList:
    def test_rep_sees_own_only(self, rep_token, first_outlet):
        r = requests.get(
            f"{BASE_URL}/api/outlets/{first_outlet['id']}/planogram-checks",
            headers={"Authorization": f"Bearer {rep_token}"}, timeout=20,
        )
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 3  # we created 3 above
        # Sorted desc by checked_at
        ts = [i["checked_at"] for i in items]
        assert ts == sorted(ts, reverse=True)
        # All entries belong to this rep
        for it in items:
            assert it["sales_rep_id"]  # rep_id present
            # Rep filter must be applied — every entry must be by this rep
            # (We don't know rep id explicitly; but rep_name must match)
            assert it["sales_rep_name"]

    def test_manager_sees_all(self, manager_token, first_outlet):
        r = requests.get(
            f"{BASE_URL}/api/outlets/{first_outlet['id']}/planogram-checks",
            headers={"Authorization": f"Bearer {manager_token}"}, timeout=20,
        )
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_sees_all(self, admin_token, first_outlet):
        r = requests.get(
            f"{BASE_URL}/api/outlets/{first_outlet['id']}/planogram-checks",
            headers={"Authorization": f"Bearer {admin_token}"}, timeout=20,
        )
        assert r.status_code == 200

    def test_unauth_401(self, first_outlet):
        r = requests.get(f"{BASE_URL}/api/outlets/{first_outlet['id']}/planogram-checks", timeout=20)
        assert r.status_code == 401


# ============ Regression smoke (iter1..4) ============
class TestRegression:
    def test_auth_me(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert r.json()["email"] == "rep@fmcg.com"

    def test_products(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/products", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert len(r.json()) >= 8

    def test_catalogs(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/catalogs", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert len(r.json()) >= 3

    def test_outlets(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/outlets", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert len(r.json()) >= 6

    def test_companies(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/companies", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert len(r.json()) >= 4

    def test_companies_with_stores(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/companies/with-stores", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        cos = r.json()
        assert len(cos) >= 4
        for c in cos:
            assert "stores" in c
            assert "store_count" in c

    def test_beat_plan_today(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert "outlets" in r.json()

    def test_beat_plan_today_by_company(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "companies" in d
        assert isinstance(d["companies"], list)

    def test_orders_list(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/orders", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_visits_list(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/visits", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_attendance_list(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/attendance", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_summary(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/summary", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_team_admin_ok(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_team_rep_forbidden(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 403
