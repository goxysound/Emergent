"""Iteration 3 - Companies → Stores hierarchy tests."""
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

EXPECTED_COMPANIES = {
    "ABC Retail Group": 2,
    "Metro Stores Pvt Ltd": 2,
    "Sunrise Distributors": 1,
    "Bharat Mart Holdings": 1,
}


def h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def tokens():
    out = {}
    for role, c in CREDS.items():
        r = requests.post(f"{API}/auth/login", json=c, timeout=15)
        assert r.status_code == 200, f"login {role}: {r.status_code} {r.text}"
        out[role] = r.json()
    return out


# ---- GET /api/companies ----
class TestCompaniesList:
    def test_rep_can_list_companies(self, tokens):
        r = requests.get(f"{API}/companies", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        data = r.json()
        names = {c["name"] for c in data}
        assert set(EXPECTED_COMPANIES.keys()).issubset(names), names

    def test_manager_can_list_companies(self, tokens):
        r = requests.get(f"{API}/companies", headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200
        assert len(r.json()) >= 4

    def test_admin_can_list_companies(self, tokens):
        r = requests.get(f"{API}/companies", headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        assert len(r.json()) >= 4

    def test_company_has_required_fields(self, tokens):
        data = requests.get(f"{API}/companies", headers=h(tokens["rep"]["token"])).json()
        for c in data:
            for k in ("id", "name", "owner_name", "contact_phone", "headquarters"):
                assert k in c, f"missing {k} in {c}"


# ---- GET /api/companies/with-stores ----
class TestCompaniesWithStores:
    def test_with_stores_structure(self, tokens):
        r = requests.get(f"{API}/companies/with-stores", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        data = r.json()
        # filter out _independent (orphans)
        real = [c for c in data if c["id"] != "_independent"]
        assert len(real) == 4, f"Expected 4 real companies, got {len(real)}"
        for c in real:
            assert "stores" in c
            assert "store_count" in c
            assert c["store_count"] == len(c["stores"])

    def test_store_counts_match_seed(self, tokens):
        data = requests.get(f"{API}/companies/with-stores", headers=h(tokens["rep"]["token"])).json()
        counts = {c["name"]: c["store_count"] for c in data if c["name"] in EXPECTED_COMPANIES}
        for name, expected in EXPECTED_COMPANIES.items():
            assert counts.get(name) == expected, f"{name}: expected {expected}, got {counts.get(name)}"

    def test_total_stores_is_six(self, tokens):
        data = requests.get(f"{API}/companies/with-stores", headers=h(tokens["rep"]["token"])).json()
        real = [c for c in data if c["id"] != "_independent"]
        total = sum(c["store_count"] for c in real)
        assert total == 6, f"Total stores across 4 companies should be 6, got {total}"

    def test_no_orphan_outlets(self, tokens):
        data = requests.get(f"{API}/companies/with-stores", headers=h(tokens["rep"]["token"])).json()
        orphan = next((c for c in data if c["id"] == "_independent"), None)
        # All 6 outlets must be assigned -> no orphan group
        assert orphan is None, f"Found orphan outlets: {orphan}"

    def test_seed_mapping(self, tokens):
        """ABC→BigBasket+Corner, Metro→FreshMart+Daily, Sunrise→QuickStop, Bharat→Sharma."""
        data = requests.get(f"{API}/companies/with-stores", headers=h(tokens["rep"]["token"])).json()
        expected_map = {
            "ABC Retail Group": {"BigBasket Hub", "Corner Grocery"},
            "Metro Stores Pvt Ltd": {"FreshMart Supermarket", "Daily Needs Store"},
            "Sunrise Distributors": {"Quick Stop Cafe"},
            "Bharat Mart Holdings": {"Sharma Kirana Store"},
        }
        for c in data:
            if c["name"] in expected_map:
                got = {s["name"] for s in c["stores"]}
                assert got == expected_map[c["name"]], f"{c['name']}: expected {expected_map[c['name']]}, got {got}"


# ---- GET /api/outlets has company_id ----
class TestOutletsHaveCompanyId:
    def test_all_outlets_have_company_id(self, tokens):
        r = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        outlets = r.json()
        assert len(outlets) >= 6
        for o in outlets[:6]:
            assert "company_id" in o
            assert o["company_id"] is not None, f"Outlet {o['name']} has null company_id"


# ---- GET /api/outlets/{id}/orders ----
class TestOutletOrders:
    def test_rep_sees_only_own_orders(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        # Place a rep order
        prods = requests.get(f"{API}/outlets/{sharma['id']}/products", headers=h(tokens["rep"]["token"])).json()
        if prods:
            item = prods[0]
            requests.post(f"{API}/orders",
                          json={"outlet_id": sharma["id"],
                                "items": [{"product_id": item["id"], "product_name": item["name"],
                                           "quantity": 1, "price": item["price"]}]},
                          headers=h(tokens["rep"]["token"]))
        r = requests.get(f"{API}/outlets/{sharma['id']}/orders", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        orders = r.json()
        rep_id = tokens["rep"]["user"]["id"]
        for o in orders:
            assert o["sales_rep_id"] == rep_id, "rep saw another rep's order"
            assert o["outlet_id"] == sharma["id"]

    def test_admin_sees_all_orders_for_outlet(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["admin"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        r = requests.get(f"{API}/outlets/{sharma['id']}/orders", headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        for o in r.json():
            assert o["outlet_id"] == sharma["id"]

    def test_manager_sees_all_orders_for_outlet(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["manager"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        r = requests.get(f"{API}/outlets/{sharma['id']}/orders", headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200


# ---- POST /api/companies RBAC ----
class TestCompanyCreateRBAC:
    def test_rep_denied(self, tokens):
        r = requests.post(f"{API}/companies",
                          json={"name": "TEST_RepCo", "owner_name": "x", "contact_phone": "1", "headquarters": "y"},
                          headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403

    def test_admin_can_create(self, tokens):
        r = requests.post(f"{API}/companies",
                          json={"name": "TEST_AdminCo", "owner_name": "A", "contact_phone": "+91", "headquarters": "BLR"},
                          headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        cid = r.json()["id"]
        # Verify persistence
        all_c = requests.get(f"{API}/companies", headers=h(tokens["admin"]["token"])).json()
        assert any(c["id"] == cid for c in all_c)

    def test_manager_can_create(self, tokens):
        r = requests.post(f"{API}/companies",
                          json={"name": "TEST_MgrCo", "owner_name": "M", "contact_phone": "+91", "headquarters": "BLR"},
                          headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200


# ---- REGRESSION (iter1+iter2) ----
class TestRegression:
    def test_auth_me(self, tokens):
        r = requests.get(f"{API}/auth/me", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        assert r.json()["email"] == "rep@fmcg.com"

    def test_products(self, tokens):
        r = requests.get(f"{API}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200 and len(r.json()) >= 8

    def test_catalogs(self, tokens):
        r = requests.get(f"{API}/catalogs", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200 and len(r.json()) >= 3

    def test_outlet_products(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        r = requests.get(f"{API}/outlets/{sharma['id']}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200 and len(r.json()) >= 6

    def test_visits_create(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        o = outlets[0]
        r = requests.post(f"{API}/visits",
                          json={"outlet_id": o["id"], "latitude": o["latitude"], "longitude": o["longitude"]},
                          headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        assert r.json()["outlet_id"] == o["id"]

    def test_attendance(self, tokens):
        r = requests.post(f"{API}/attendance",
                          json={"type": "check_in", "latitude": 12.97, "longitude": 77.59},
                          headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200

    def test_beat_plan_today(self, tokens):
        r = requests.get(f"{API}/beat-plan/today", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200

    def test_analytics_summary(self, tokens):
        r = requests.get(f"{API}/analytics/summary", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        for k in ("total_revenue", "total_orders", "target", "achievement_pct"):
            assert k in r.json()

    def test_analytics_team_admin(self, tokens):
        r = requests.get(f"{API}/analytics/team", headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        assert "reps" in r.json()

    def test_analytics_team_rep_denied(self, tokens):
        r = requests.get(f"{API}/analytics/team", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403
