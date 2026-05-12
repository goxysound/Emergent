"""Iteration 7 backend tests:
- Regression after server.py → routers/* refactor
- POST /api/planogram-checks accepts new optional photo_base64 (data URL) without truncation
- DELETE /api/planograms/{id} (admin/manager) and verifies outlets.planogram_ids pulled
- PATCH /api/outlets/{outlet_id}/planograms replaces ids; sales_rep gets 403
- POST /api/planograms — admin 200, sales_rep 403
"""
import os
import base64
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://field-sales-hub-17.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ---------- shared fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": "admin@fmcg.com", "password": "admin123"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def manager_token():
    r = requests.post(f"{API}/auth/login", json={"email": "manager@fmcg.com", "password": "manager123"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def rep_token():
    r = requests.post(f"{API}/auth/login", json={"email": "rep@fmcg.com", "password": "rep12345"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def H(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ============ REGRESSION SMOKE (refactor) ============
class TestRegressionSmoke:
    def test_login_admin_manager_rep(self, admin_token, manager_token, rep_token):
        for t in (admin_token, manager_token, rep_token):
            assert isinstance(t, str) and len(t) > 20

    def test_auth_me_admin(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=H(admin_token))
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_products_list(self, rep_token):
        r = requests.get(f"{API}/products", headers=H(rep_token))
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 8
        assert all("catalog_ids" in p for p in data)

    def test_catalogs_list(self, rep_token):
        r = requests.get(f"{API}/catalogs", headers=H(rep_token))
        assert r.status_code == 200
        names = {c["name"] for c in r.json()}
        assert {"General Trade", "Modern Trade", "HORECA"}.issubset(names)

    def test_outlets_list(self, rep_token):
        r = requests.get(f"{API}/outlets", headers=H(rep_token))
        assert r.status_code == 200 and len(r.json()) >= 6

    def test_companies_list(self, rep_token):
        r = requests.get(f"{API}/companies", headers=H(rep_token))
        assert r.status_code == 200 and len(r.json()) >= 4

    def test_companies_with_stores(self, rep_token):
        r = requests.get(f"{API}/companies/with-stores", headers=H(rep_token))
        assert r.status_code == 200
        assert any("stores" in c for c in r.json())

    def test_beat_plan_today(self, rep_token):
        r = requests.get(f"{API}/beat-plan/today", headers=H(rep_token))
        assert r.status_code == 200

    def test_beat_plan_today_by_company(self, rep_token):
        r = requests.get(f"{API}/beat-plan/today/by-company", headers=H(rep_token))
        assert r.status_code == 200

    def test_orders_list(self, rep_token):
        r = requests.get(f"{API}/orders", headers=H(rep_token))
        assert r.status_code == 200

    def test_visits_list(self, rep_token):
        r = requests.get(f"{API}/visits", headers=H(rep_token))
        assert r.status_code == 200

    def test_attendance_list(self, rep_token):
        r = requests.get(f"{API}/attendance", headers=H(rep_token))
        assert r.status_code == 200

    def test_analytics_summary(self, admin_token):
        r = requests.get(f"{API}/analytics/summary", headers=H(admin_token))
        assert r.status_code == 200

    def test_analytics_team_admin_ok_rep_403(self, admin_token, rep_token):
        ra = requests.get(f"{API}/analytics/team", headers=H(admin_token))
        rr = requests.get(f"{API}/analytics/team", headers=H(rep_token))
        assert ra.status_code == 200
        assert rr.status_code == 403

    def test_role_403_create_product_as_rep(self, rep_token):
        r = requests.post(
            f"{API}/products",
            headers=H(rep_token),
            json={"sku": "TEST_FORBID", "name": "x", "category": "Snacks", "price": 1.0, "stock": 1},
        )
        assert r.status_code == 403


# ============ PLANOGRAMS — POST role gating ============
class TestPlanogramCreate:
    def test_admin_can_create(self, admin_token):
        payload = {
            "name": "TEST_iter7_admin_create",
            "category": "Snacks",
            "image_url": "https://example.com/img.jpg",
            "description": "iter7 admin create",
        }
        r = requests.post(f"{API}/planograms", headers=H(admin_token), json=payload)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == payload["name"]
        assert "id" in body
        # cleanup
        requests.delete(f"{API}/planograms/{body['id']}", headers=H(admin_token))

    def test_rep_create_forbidden(self, rep_token):
        r = requests.post(
            f"{API}/planograms",
            headers=H(rep_token),
            json={"name": "TEST_iter7_rep", "category": "Snacks", "image_url": "https://x.com/i.jpg"},
        )
        assert r.status_code == 403


# ============ PLANOGRAMS — DELETE cascades to outlets ============
class TestPlanogramDelete:
    def test_delete_pulls_id_from_outlets(self, admin_token):
        # create
        r = requests.post(
            f"{API}/planograms",
            headers=H(admin_token),
            json={"name": "TEST_iter7_delete_me", "category": "Snacks", "image_url": "https://x.com/del.jpg"},
        )
        assert r.status_code == 200
        pid = r.json()["id"]

        # pick an outlet and assign this planogram (replace strategy: append to existing)
        outlets = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        target = outlets[0]
        existing = list(target.get("planogram_ids") or [])
        new_ids = list(set(existing + [pid]))
        pa = requests.patch(
            f"{API}/outlets/{target['id']}/planograms",
            headers=H(admin_token),
            json={"planogram_ids": new_ids},
        )
        assert pa.status_code == 200

        # verify assignment landed
        outlets2 = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        target2 = next(o for o in outlets2 if o["id"] == target["id"])
        assert pid in target2["planogram_ids"]

        # delete planogram
        d = requests.delete(f"{API}/planograms/{pid}", headers=H(admin_token))
        assert d.status_code == 200

        # confirm planogram removed from list
        plans = requests.get(f"{API}/planograms", headers=H(admin_token)).json()
        assert all(p["id"] != pid for p in plans)

        # confirm pulled from outlet.planogram_ids
        outlets3 = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        target3 = next(o for o in outlets3 if o["id"] == target["id"])
        assert pid not in (target3.get("planogram_ids") or [])

        # restore outlet to original ids (cleanup)
        requests.patch(
            f"{API}/outlets/{target['id']}/planograms",
            headers=H(admin_token),
            json={"planogram_ids": existing},
        )

    def test_delete_manager_ok(self, manager_token, admin_token):
        # admin creates, manager deletes
        r = requests.post(
            f"{API}/planograms",
            headers=H(admin_token),
            json={"name": "TEST_iter7_mgr_delete", "category": "Snacks", "image_url": "https://x.com/m.jpg"},
        )
        pid = r.json()["id"]
        d = requests.delete(f"{API}/planograms/{pid}", headers=H(manager_token))
        assert d.status_code == 200

    def test_delete_rep_forbidden(self, rep_token, admin_token):
        r = requests.post(
            f"{API}/planograms",
            headers=H(admin_token),
            json={"name": "TEST_iter7_rep_del", "category": "Snacks", "image_url": "https://x.com/r.jpg"},
        )
        pid = r.json()["id"]
        d = requests.delete(f"{API}/planograms/{pid}", headers=H(rep_token))
        assert d.status_code == 403
        # cleanup
        requests.delete(f"{API}/planograms/{pid}", headers=H(admin_token))

    def test_delete_404(self, admin_token):
        r = requests.delete(f"{API}/planograms/does-not-exist-id", headers=H(admin_token))
        assert r.status_code == 404


# ============ PATCH /api/outlets/{id}/planograms ============
class TestOutletPlanogramAssignment:
    def test_admin_replaces_list(self, admin_token):
        outlets = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        plans = requests.get(f"{API}/planograms", headers=H(admin_token)).json()
        target = outlets[1]
        original = list(target.get("planogram_ids") or [])

        # replace with first two planogram ids
        new_ids = [plans[0]["id"], plans[1]["id"]]
        r = requests.patch(
            f"{API}/outlets/{target['id']}/planograms",
            headers=H(admin_token),
            json={"planogram_ids": new_ids},
        )
        assert r.status_code == 200

        # verify replaced (not merged)
        outlets2 = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        t2 = next(o for o in outlets2 if o["id"] == target["id"])
        assert set(t2["planogram_ids"]) == set(new_ids)

        # restore
        requests.patch(
            f"{API}/outlets/{target['id']}/planograms",
            headers=H(admin_token),
            json={"planogram_ids": original},
        )

    def test_rep_assign_forbidden(self, rep_token, admin_token):
        outlets = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        r = requests.patch(
            f"{API}/outlets/{outlets[0]['id']}/planograms",
            headers=H(rep_token),
            json={"planogram_ids": []},
        )
        assert r.status_code == 403

    def test_unknown_outlet_404(self, admin_token):
        r = requests.patch(
            f"{API}/outlets/no-such-outlet/planograms",
            headers=H(admin_token),
            json={"planogram_ids": []},
        )
        assert r.status_code == 404


# ============ PlanogramCheck.photo_base64 ============
class TestPlanogramCheckPhoto:
    def _data_url(self, n=200):
        raw = b"\xff\xd8\xff\xe0" + b"a" * n  # JPEG-ish bytes, length = 4+n
        return "data:image/jpeg;base64," + base64.b64encode(raw).decode()

    def test_post_with_photo_base64_saved_no_truncation(self, rep_token, admin_token):
        outlets = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        outlet_id = outlets[0]["id"]
        data_url = self._data_url(500)
        r = requests.post(
            f"{API}/planogram-checks",
            headers=H(rep_token),
            json={
                "outlet_id": outlet_id,
                "score": "good",
                "notes": "TEST_iter7 photo",
                "photo_base64": data_url,
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["photo_base64"] == data_url
        assert len(body["photo_base64"]) == len(data_url)

        # verify persistence — outlet planogram-checks list contains our row with full photo
        checks = requests.get(
            f"{API}/outlets/{outlet_id}/planogram-checks", headers=H(rep_token)
        ).json()
        match = [c for c in checks if c.get("id") == body["id"]]
        assert len(match) == 1
        assert match[0]["photo_base64"] == data_url

    def test_post_without_photo_backward_compat(self, rep_token, admin_token):
        outlets = requests.get(f"{API}/outlets", headers=H(admin_token)).json()
        r = requests.post(
            f"{API}/planogram-checks",
            headers=H(rep_token),
            json={
                "outlet_id": outlets[0]["id"],
                "score": "needs_improvement",
                "notes": "TEST_iter7 no photo",
            },
        )
        assert r.status_code == 200
        assert r.json().get("photo_base64") is None
