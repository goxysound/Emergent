"""Iteration 6: Catalog bug-fix + Planogram entity + outlet planogram assignments + planogram-check planogram_id."""
import os
import pytest
import requests

BASE_URL = (os.environ.get('EXPO_PUBLIC_BACKEND_URL') or os.environ.get('EXPO_BACKEND_URL') or '').rstrip('/')
assert BASE_URL, "EXPO_PUBLIC_BACKEND_URL not set"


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
def outlets(rep_token):
    r = requests.get(f"{BASE_URL}/api/outlets", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
    assert r.status_code == 200
    return r.json()


def _find(outlets, name_substr):
    for o in outlets:
        if name_substr.lower() in o["name"].lower():
            return o
    return None


# ============ BUG FIX: Catalogs ============
class TestCatalogBugFix:
    def test_three_default_catalogs(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/catalogs", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        cats = r.json()
        names = {c["name"] for c in cats}
        assert "General Trade" in names
        assert "Modern Trade" in names
        assert "HORECA" in names
        # Exactly 3 (no orphans)
        assert len(cats) == 3, f"Expected exactly 3 catalogs, got {len(cats)}: {names}"

    def test_outlets_relinked_to_catalogs(self, outlets):
        # Every outlet must have at least one catalog id assigned
        for o in outlets:
            assert isinstance(o.get("catalog_ids"), list)
            assert len(o["catalog_ids"]) >= 1, f"Outlet {o['name']} has no catalog_ids"

    def test_products_have_catalog_ids(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/products", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        products = r.json()
        # At least most products should be linked
        linked = [p for p in products if p.get("catalog_ids")]
        assert len(linked) == len(products), "Some products have no catalog_ids after re-link"


# ============ NEW: Planograms ============
class TestPlanograms:
    def test_list_planograms_seeded(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/planograms", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        items = r.json()
        # iter6 spec says exactly 5; tolerate >=5 in case tests created more
        assert len(items) >= 5, f"Expected >=5 planograms, got {len(items)}"
        # Required fields
        for p in items:
            assert p.get("id")
            assert p.get("name")
            assert p.get("category") in ("Snacks", "Beverages", "Biscuits", "Chocolate")
            assert p.get("image_url", "").startswith("http")
        # Two snacks planograms (one-category-many-planograms)
        snacks = [p for p in items if p["category"] == "Snacks"]
        assert len(snacks) >= 2, f"Expected >=2 Snacks planograms, got {len(snacks)}"

    def test_create_planogram_requires_admin(self, rep_token):
        r = requests.post(f"{BASE_URL}/api/planograms",
                          json={"name": "TEST_iter6_forbidden", "category": "Snacks",
                                "image_url": "https://example.com/x.jpg", "description": "nope"},
                          headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 403

    def test_create_planogram_admin_ok(self, admin_token):
        payload = {"name": "TEST_iter6_admin_create", "category": "Snacks",
                   "image_url": "https://example.com/test.jpg", "description": "TEST_iter6"}
        r = requests.post(f"{BASE_URL}/api/planograms", json=payload,
                          headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["name"] == payload["name"]
        assert d["category"] == "Snacks"
        assert d["id"]
        # Verify persistence
        r2 = requests.get(f"{BASE_URL}/api/planograms",
                          headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
        assert any(p["id"] == d["id"] for p in r2.json())


# ============ NEW: Outlet planogram assignments ============
class TestOutletPlanograms:
    def test_modern_trade_all_5(self, rep_token, outlets):
        o = _find(outlets, "FreshMart")
        assert o is not None, "FreshMart Supermarket not seeded"
        assert o.get("channel") == "modern_trade"
        r = requests.get(f"{BASE_URL}/api/outlets/{o['id']}/planograms",
                         headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        plans = r.json()
        names = {p["name"] for p in plans}
        # All 5 seed names must be present (extra TEST_ ones tolerated)
        expected = {"Snacks Endcap Q1 2026", "Snacks Mass Aisle",
                    "Beverages Cooler Layout", "Premium Biscuits Aisle",
                    "Checkout Chocolate Display"}
        assert expected.issubset(names), f"MT missing: {expected - names}"

    def test_horeca_3_specific(self, rep_token, outlets):
        o = _find(outlets, "Quick Stop")
        assert o is not None, "Quick Stop Cafe not seeded"
        assert o.get("channel") == "horeca"
        r = requests.get(f"{BASE_URL}/api/outlets/{o['id']}/planograms",
                         headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        names = {p["name"] for p in r.json()}
        expected = {"Snacks Endcap Q1 2026", "Beverages Cooler Layout", "Checkout Chocolate Display"}
        assert names == expected, f"HORECA: expected {expected}, got {names}"

    def test_general_trade_3_specific(self, rep_token, outlets):
        o = _find(outlets, "Sharma")
        assert o is not None, "Sharma Kirana not seeded"
        assert o.get("channel") == "general_trade"
        r = requests.get(f"{BASE_URL}/api/outlets/{o['id']}/planograms",
                         headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        names = {p["name"] for p in r.json()}
        expected = {"Snacks Mass Aisle", "Beverages Cooler Layout", "Premium Biscuits Aisle"}
        assert names == expected, f"GT: expected {expected}, got {names}"

    def test_shared_planogram_across_stores(self, rep_token, outlets):
        # Beverages Cooler Layout must appear in all 3 channel outlets
        fm = _find(outlets, "FreshMart"); qs = _find(outlets, "Quick Stop"); sh = _find(outlets, "Sharma")
        headers = {"Authorization": f"Bearer {rep_token}"}
        for o in (fm, qs, sh):
            r = requests.get(f"{BASE_URL}/api/outlets/{o['id']}/planograms", headers=headers, timeout=20)
            assert "Beverages Cooler Layout" in {p["name"] for p in r.json()}

    def test_outlet_404(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/outlets/nonexistent-uuid/planograms",
                         headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 404


# ============ NEW: Planogram check with planogram_id ============
class TestPlanogramCheckWithPlanogramId:
    @pytest.fixture(scope="class")
    def fresh_outlet(self, rep_token, outlets):
        o = _find(outlets, "FreshMart")
        assert o is not None
        return o

    @pytest.fixture(scope="class")
    def some_planogram(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/planograms", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        return r.json()[0]

    def test_check_with_planogram_id_includes_name(self, rep_token, fresh_outlet, some_planogram):
        r = requests.post(f"{BASE_URL}/api/planogram-checks",
                          json={"outlet_id": fresh_outlet["id"], "score": "good",
                                "notes": "TEST_iter6 with planogram",
                                "planogram_id": some_planogram["id"]},
                          headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["planogram_id"] == some_planogram["id"]
        assert d["planogram_name"] == some_planogram["name"]

    def test_check_invalid_planogram_id_404(self, rep_token, fresh_outlet):
        r = requests.post(f"{BASE_URL}/api/planogram-checks",
                          json={"outlet_id": fresh_outlet["id"], "score": "good",
                                "planogram_id": "no-such-planogram-id"},
                          headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 404

    def test_check_without_planogram_id_backward_compat(self, rep_token, fresh_outlet):
        r = requests.post(f"{BASE_URL}/api/planogram-checks",
                          json={"outlet_id": fresh_outlet["id"], "score": "needs_improvement",
                                "notes": "TEST_iter6 no planogram"},
                          headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d.get("planogram_id") is None
        assert d.get("planogram_name") is None


# ============ REGRESSION smoke ============
class TestRegression:
    def test_auth_me(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_products(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/products", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200
        assert len(r.json()) >= 8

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

    def test_beat_plan_today(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_beat_plan_today_by_company(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/beat-plan/today/by-company", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_orders(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/orders", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_visits(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/visits", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_attendance(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/attendance", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_summary(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/summary", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_team_admin(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
        assert r.status_code == 200

    def test_analytics_team_rep_forbidden(self, rep_token):
        r = requests.get(f"{BASE_URL}/api/analytics/team", headers={"Authorization": f"Bearer {rep_token}"}, timeout=20)
        assert r.status_code == 403
