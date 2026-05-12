"""Iteration 4 backend tests — /api/beat-plan/today/by-company endpoint."""
import os
import pytest
import requests

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL")).rstrip("/")


@pytest.fixture(scope="module")
def rep_token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "rep@fmcg.com", "password": "rep12345"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@fmcg.com", "password": "admin123"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def manager_token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "manager@fmcg.com", "password": "manager123"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


# ===================== /api/beat-plan/today/by-company =====================
class TestRouteByCompany:
    def test_unauthenticated_401(self):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company")
        assert r.status_code == 401

    def test_rep_has_3_companies_4_stores(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(rep_token))
        assert r.status_code == 200, r.text
        data = r.json()
        assert "date" in data and "companies" in data
        companies = data["companies"]
        names = [c["name"] for c in companies]
        # ABC Retail Group should NOT appear (its 2 outlets are BigBasket & Corner — not in beat plan)
        assert "ABC Retail Group" not in names, f"Got {names}"
        # Expected names
        expected = {"Metro Stores Pvt Ltd", "Sunrise Distributors", "Bharat Mart Holdings"}
        assert expected.issubset(set(names)), f"Missing companies. Got: {names}"
        # 3 companies total (no orphans expected)
        non_independent = [c for c in companies if c.get("id") != "_independent"]
        assert len(non_independent) == 3, f"Expected 3 real companies, got {len(non_independent)} → {names}"

        by_name = {c["name"]: c for c in companies}
        assert by_name["Metro Stores Pvt Ltd"]["store_count"] == 2
        assert by_name["Sunrise Distributors"]["store_count"] == 1
        assert by_name["Bharat Mart Holdings"]["store_count"] == 1

        total = sum(c["store_count"] for c in companies)
        assert total == 4

    def test_store_count_matches_stores_len(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(rep_token))
        for c in r.json()["companies"]:
            assert c["store_count"] == len(c["stores"])

    def test_store_entries_have_outlet_fields(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(rep_token))
        for c in r.json()["companies"]:
            for s in c["stores"]:
                for key in ["id", "name", "owner_name", "phone", "address",
                            "latitude", "longitude", "channel", "catalog_ids", "company_id"]:
                    assert key in s, f"missing {key} in store {s.get('name')}"
                assert isinstance(s["catalog_ids"], list)
                # company_id on store must equal parent company id (when not orphan)
                if c.get("id") != "_independent":
                    assert s["company_id"] == c["id"]

    def test_expected_store_names(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(rep_token))
        store_names = set()
        for c in r.json()["companies"]:
            for s in c["stores"]:
                store_names.add(s["name"])
        # Beat plan seeded first 4 outlets by insertion order:
        # Sharma Kirana → Bharat Mart, FreshMart → Metro, Quick Stop Cafe → Sunrise, Daily Needs → Metro
        expected_stores = {"Sharma Kirana Store", "FreshMart Supermarket", "Quick Stop Cafe", "Daily Needs Store"}
        assert store_names == expected_stores, f"Got {store_names}"

    def test_admin_no_beat_plan_returns_empty(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(admin_token))
        assert r.status_code == 200
        data = r.json()
        assert "date" in data
        assert data["companies"] == []

    def test_manager_no_beat_plan_returns_empty(self, manager_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers=_h(manager_token))
        assert r.status_code == 200
        assert r.json()["companies"] == []


# ===================== Regression: legacy flat /beat-plan/today =====================
class TestLegacyBeatPlan:
    def test_rep_flat_outlets_unchanged(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today", headers=_h(rep_token))
        assert r.status_code == 200
        data = r.json()
        assert "date" in data and "outlets" in data
        assert isinstance(data["outlets"], list)
        assert len(data["outlets"]) == 4
        names = {o["name"] for o in data["outlets"]}
        assert names == {"Sharma Kirana Store", "FreshMart Supermarket", "Quick Stop Cafe", "Daily Needs Store"}

    def test_unauth_legacy_401(self):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today")
        assert r.status_code == 401


# ===================== Regression: prior iteration endpoints =====================
class TestRegressionEndpoints:
    def test_auth_me(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=_h(rep_token))
        assert r.status_code == 200
        assert r.json()["email"] == "rep@fmcg.com"

    def test_companies(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/companies", headers=_h(rep_token))
        assert r.status_code == 200
        assert len(r.json()) >= 4

    def test_companies_with_stores(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/companies/with-stores", headers=_h(rep_token))
        assert r.status_code == 200
        data = r.json()
        # All 4 companies + possibly orphans
        named = {c["name"]: c["store_count"] for c in data}
        assert named.get("ABC Retail Group") == 2
        assert named.get("Metro Stores Pvt Ltd") == 2
        assert named.get("Sunrise Distributors") == 1
        assert named.get("Bharat Mart Holdings") == 1

    def test_outlets(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/outlets", headers=_h(rep_token))
        assert r.status_code == 200
        assert len(r.json()) >= 6

    def test_products(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/products", headers=_h(rep_token))
        assert r.status_code == 200
        assert len(r.json()) >= 8

    def test_catalogs(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/catalogs", headers=_h(rep_token))
        assert r.status_code == 200
        assert len(r.json()) >= 3

    def test_analytics_summary(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/summary", headers=_h(rep_token))
        assert r.status_code == 200
        d = r.json()
        for k in ["total_revenue", "total_orders", "achievement_pct", "target", "top_products"]:
            assert k in d

    def test_analytics_team_rep_forbidden(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers=_h(rep_token))
        assert r.status_code == 403

    def test_analytics_team_admin(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers=_h(admin_token))
        assert r.status_code == 200
        assert "reps" in r.json()
