"""Iteration 2 - Multi-catalog feature tests for FMCG Sales API."""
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

PREMIUM_SKUS = {"BIS002", "CHO001"}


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


@pytest.fixture(scope="module")
def catalogs(tokens):
    r = requests.get(f"{API}/catalogs", headers=h(tokens["rep"]["token"]), timeout=10)
    assert r.status_code == 200
    return r.json()


# ---- CATALOG LISTING ----
class TestCatalogList:
    def test_three_seeded_catalogs(self, catalogs):
        names = {c["name"] for c in catalogs}
        channels = {c["channel"] for c in catalogs}
        assert {"General Trade", "Modern Trade", "HORECA"}.issubset(names), names
        assert {"general_trade", "modern_trade", "horeca"}.issubset(channels), channels
        for c in catalogs:
            assert "id" in c and "name" in c and "channel" in c

    def test_rep_can_get_catalogs(self, tokens):
        r = requests.get(f"{API}/catalogs", headers=h(tokens["rep"]["token"]), timeout=10)
        assert r.status_code == 200


# ---- OUTLETS WITH CATALOG_IDS ----
class TestOutletCatalogAssignment:
    def test_outlets_have_catalog_ids(self, tokens, catalogs):
        r = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"]), timeout=10)
        assert r.status_code == 200
        outlets = r.json()
        chan_map = {c["channel"]: c["id"] for c in catalogs}
        assert len(outlets) >= 6
        for o in outlets:
            assert "catalog_ids" in o
            assert "channel" in o
            expected = chan_map.get(o["channel"])
            if expected:
                assert expected in o["catalog_ids"], f"Outlet {o['name']} (channel={o['channel']}) missing catalog {expected}: {o['catalog_ids']}"

    def test_sharma_kirana_is_general_trade(self, tokens, catalogs):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        sharma = next((o for o in outlets if "Sharma Kirana" in o["name"]), None)
        assert sharma is not None
        gt = next(c for c in catalogs if c["channel"] == "general_trade")
        assert gt["id"] in sharma["catalog_ids"]


# ---- PRODUCT CATALOG ASSIGNMENT ----
class TestProductCatalogAssignment:
    def test_products_have_catalog_ids(self, tokens, catalogs):
        prods = requests.get(f"{API}/products", headers=h(tokens["rep"]["token"])).json()
        chan_map = {c["channel"]: c["id"] for c in catalogs}
        gt, mt, hr = chan_map["general_trade"], chan_map["modern_trade"], chan_map["horeca"]
        for p in prods:
            assert "catalog_ids" in p
            if p["sku"] in PREMIUM_SKUS:
                assert gt not in p["catalog_ids"], f"Premium {p['sku']} should NOT be in GT"
                assert mt in p["catalog_ids"]
                assert hr in p["catalog_ids"]
            else:
                # Other products in all 3
                assert gt in p["catalog_ids"], f"{p['sku']} missing GT"
                assert mt in p["catalog_ids"], f"{p['sku']} missing MT"
                assert hr in p["catalog_ids"], f"{p['sku']} missing HORECA"


# ---- OUTLET PRODUCTS ENDPOINT ----
class TestOutletProducts:
    def test_general_trade_outlet_excludes_premium(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        r = requests.get(f"{API}/outlets/{sharma['id']}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        prods = r.json()
        skus = {p["sku"] for p in prods}
        assert "BIS002" not in skus, "Premium Oreo should be excluded"
        assert "CHO001" not in skus, "Premium Dairy Milk Silk should be excluded"
        assert len(prods) == 6, f"Expected 6 products for GT outlet, got {len(prods)}: {skus}"

    def test_modern_trade_outlet_includes_premium(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        freshmart = next(o for o in outlets if "FreshMart" in o["name"])
        r = requests.get(f"{API}/outlets/{freshmart['id']}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        prods = r.json()
        skus = {p["sku"] for p in prods}
        assert "BIS002" in skus
        assert "CHO001" in skus
        assert len(prods) == 8, f"Expected 8 products for MT outlet, got {len(prods)}: {skus}"

    def test_horeca_outlet_includes_premium(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        cafe = next(o for o in outlets if "Quick Stop Cafe" in o["name"])
        r = requests.get(f"{API}/outlets/{cafe['id']}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        assert len(r.json()) == 8

    def test_outlet_not_found(self, tokens):
        r = requests.get(f"{API}/outlets/nonexistent-id/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 404


# ---- CATALOG CRUD + RBAC ----
class TestCatalogCRUD:
    def test_rep_denied_create_catalog(self, tokens):
        r = requests.post(f"{API}/catalogs",
                          json={"name": "TEST_RepCat", "channel": "custom"},
                          headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403

    def test_admin_can_create_catalog(self, tokens):
        r = requests.post(f"{API}/catalogs",
                          json={"name": "TEST_AdminCat", "channel": "custom", "description": "test"},
                          headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        cat = r.json()
        assert cat["name"] == "TEST_AdminCat"
        pytest.shared_admin_cat = cat["id"]
        # Verify persistence via GET
        catalogs = requests.get(f"{API}/catalogs", headers=h(tokens["admin"]["token"])).json()
        assert any(c["id"] == cat["id"] for c in catalogs)

    def test_manager_can_create_catalog(self, tokens):
        r = requests.post(f"{API}/catalogs",
                          json={"name": "TEST_MgrCat", "channel": "custom"},
                          headers=h(tokens["manager"]["token"]))
        assert r.status_code == 200
        pytest.shared_mgr_cat = r.json()["id"]

    def test_assign_products_to_catalog(self, tokens):
        cid = pytest.shared_admin_cat
        prods = requests.get(f"{API}/products", headers=h(tokens["admin"]["token"])).json()
        target_ids = [p["id"] for p in prods[:2]]
        r = requests.patch(f"{API}/catalogs/{cid}/products",
                           json={"product_ids": target_ids},
                           headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        # Verify
        prods_after = requests.get(f"{API}/products", headers=h(tokens["admin"]["token"])).json()
        assigned = [p for p in prods_after if cid in p.get("catalog_ids", [])]
        assert len(assigned) == 2
        assert {p["id"] for p in assigned} == set(target_ids)

    def test_assign_outlet_catalogs(self, tokens, catalogs):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["admin"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        original = list(sharma["catalog_ids"])
        # Add admin cat
        new_ids = original + [pytest.shared_admin_cat]
        r = requests.patch(f"{API}/outlets/{sharma['id']}/catalogs",
                           json={"catalog_ids": new_ids},
                           headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        # Verify
        outlets_after = requests.get(f"{API}/outlets", headers=h(tokens["admin"]["token"])).json()
        sharma_after = next(o for o in outlets_after if o["id"] == sharma["id"])
        assert pytest.shared_admin_cat in sharma_after["catalog_ids"]
        # Restore
        requests.patch(f"{API}/outlets/{sharma['id']}/catalogs",
                       json={"catalog_ids": original},
                       headers=h(tokens["admin"]["token"]))

    def test_delete_catalog_cleans_references(self, tokens):
        cid = pytest.shared_admin_cat
        r = requests.delete(f"{API}/catalogs/{cid}", headers=h(tokens["admin"]["token"]))
        assert r.status_code == 200
        # Verify catalog gone
        cats = requests.get(f"{API}/catalogs", headers=h(tokens["admin"]["token"])).json()
        assert not any(c["id"] == cid for c in cats)
        # Verify pulled from products
        prods = requests.get(f"{API}/products", headers=h(tokens["admin"]["token"])).json()
        for p in prods:
            assert cid not in p.get("catalog_ids", [])
        # Cleanup mgr cat
        requests.delete(f"{API}/catalogs/{pytest.shared_mgr_cat}", headers=h(tokens["admin"]["token"]))

    def test_rep_denied_delete_catalog(self, tokens, catalogs):
        # Use an existing seeded catalog id but with rep token - should be 403
        cid = catalogs[0]["id"]
        r = requests.delete(f"{API}/catalogs/{cid}", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 403


# ---- REGRESSION (iteration_1) ----
class TestRegression:
    def test_products_still_listable(self, tokens):
        r = requests.get(f"{API}/products", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200 and len(r.json()) >= 8

    def test_orders_create_with_outlet_products(self, tokens):
        outlets = requests.get(f"{API}/outlets", headers=h(tokens["rep"]["token"])).json()
        sharma = next(o for o in outlets if "Sharma Kirana" in o["name"])
        op = requests.get(f"{API}/outlets/{sharma['id']}/products", headers=h(tokens["rep"]["token"])).json()
        assert len(op) > 0
        item = op[0]
        payload = {"outlet_id": sharma["id"],
                   "items": [{"product_id": item["id"], "product_name": item["name"], "quantity": 2, "price": item["price"]}]}
        r = requests.post(f"{API}/orders", json=payload, headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        assert r.json()["total"] == pytest.approx(2 * item["price"])

    def test_beat_plan_today(self, tokens):
        r = requests.get(f"{API}/beat-plan/today", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        assert len(r.json().get("outlets", [])) > 0

    def test_analytics_summary(self, tokens):
        r = requests.get(f"{API}/analytics/summary", headers=h(tokens["rep"]["token"]))
        assert r.status_code == 200
        for k in ("total_revenue", "total_orders", "target", "achievement_pct"):
            assert k in r.json()
