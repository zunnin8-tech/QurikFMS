"""StitchFlow Backend API regression tests.

Covers:
  - Auth (bearer, cookie, no-auth)
  - Master Data (departments seed, vendor categories)
  - Articles, Workers (with search)
  - Fabric Inventory (purchases -> stock)
  - Accessories (txn aggregation)
  - Production Lots (auto numbering, tracking)
  - Cutting (computes pieces & fabric_consumed; impacts stock)
  - Stitching (auto ledger credit)
  - Ledger / Payroll summary
  - Stages (Clipping/Packing) & Dispatch tracking
  - Dashboard aggregates
  - RBAC (admin vs worker)
"""
import os
import time
import uuid
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://erp-fabric-flow-1.preview.emergentagent.com").rstrip("/")
ADMIN_TOKEN = "demo_session_admin_001"
ADMIN_HEADERS = {"Authorization": f"Bearer {ADMIN_TOKEN}", "Content-Type": "application/json"}

# Worker (non-admin) seeded in MongoDB for RBAC test
WORKER_TOKEN = f"test_worker_session_{int(time.time())}"
WORKER_USER_ID = f"test_worker_{int(time.time())}"


@pytest.fixture(scope="session", autouse=True)
def seed_worker_session():
    """Seed a non-admin Worker user + session for RBAC tests."""
    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    db_name = os.environ.get("DB_NAME", "test_database")
    client = MongoClient(mongo_url)
    db = client[db_name]
    db.users.insert_one({
        "user_id": WORKER_USER_ID,
        "email": f"{WORKER_USER_ID}@stitchflow.test",
        "name": "Test Worker",
        "role": "Worker",
        "created_at": "2026-01-01T00:00:00+00:00",
    })
    from datetime import datetime, timezone, timedelta
    db.user_sessions.insert_one({
        "user_id": WORKER_USER_ID,
        "session_token": WORKER_TOKEN,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    yield
    db.users.delete_one({"user_id": WORKER_USER_ID})
    db.user_sessions.delete_many({"session_token": WORKER_TOKEN})
    client.close()


# ---------------- Auth ----------------
class TestAuth:
    def test_me_bearer(self):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=ADMIN_HEADERS)
        assert r.status_code == 200
        body = r.json()
        assert body["role"] == "Admin"
        assert body["user_id"] == "user_demoadmin01"

    def test_me_cookie(self):
        r = requests.get(f"{BASE_URL}/api/auth/me", cookies={"session_token": ADMIN_TOKEN})
        assert r.status_code == 200
        assert r.json()["email"] == "demo.admin@stitchflow.test"

    def test_me_no_auth(self):
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401


# ---------------- Master Data ----------------
class TestMasterData:
    def test_departments_seeded(self):
        r = requests.get(f"{BASE_URL}/api/departments", headers=ADMIN_HEADERS)
        assert r.status_code == 200
        names = [d["name"] for d in r.json()]
        for expected in ["Kurti & Coat", "Polo", "Hosiery", "Clipping", "Cutting Master", "Press & Pack"]:
            assert expected in names, f"Missing default dept: {expected}"

    def test_create_and_delete_department(self):
        name = f"TEST_DEPT_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{BASE_URL}/api/departments", json={"name": name, "order": 99}, headers=ADMIN_HEADERS)
        assert r.status_code == 200
        dept_id = r.json()["id"]
        r2 = requests.delete(f"{BASE_URL}/api/departments/{dept_id}", headers=ADMIN_HEADERS)
        assert r2.status_code == 200

    def test_vendor_categories_seeded(self):
        r = requests.get(f"{BASE_URL}/api/vendor-categories", headers=ADMIN_HEADERS)
        assert r.status_code == 200
        assert len(r.json()) >= 4


# ---------------- Articles ----------------
class TestArticles:
    def test_create_and_list_article(self):
        payload = {
            "article_number": f"TEST_K101_{uuid.uuid4().hex[:4]}",
            "name": "TEST Ladies Kurti",
            "department": "Kurti & Coat",
            "sizes": ["24-34", "16-24", "32-38"],
            "piece_rate": 160,
        }
        r = requests.post(f"{BASE_URL}/api/articles", json=payload, headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["piece_rate"] == 160
        assert created["sizes"] == payload["sizes"]
        lst = requests.get(f"{BASE_URL}/api/articles", headers=ADMIN_HEADERS).json()
        assert any(a["id"] == created["id"] for a in lst)


# ---------------- Workers ----------------
@pytest.fixture(scope="session")
def created_worker():
    payload = {
        "name": f"TEST_Worker_{uuid.uuid4().hex[:4]}",
        "phone": "0300-9999999",
        "cnic": "12345-9999999-9",
        "department": "Stitching",
    }
    r = requests.post(f"{BASE_URL}/api/workers", json=payload, headers=ADMIN_HEADERS)
    assert r.status_code == 200, r.text
    return r.json()


class TestWorkers:
    def test_create_worker(self, created_worker):
        assert created_worker["id"]
        assert created_worker["name"].startswith("TEST_Worker_")

    def test_search_worker(self, created_worker):
        r = requests.get(f"{BASE_URL}/api/workers", params={"search": created_worker["phone"]}, headers=ADMIN_HEADERS)
        assert r.status_code == 200
        assert any(w["id"] == created_worker["id"] for w in r.json())


# ---------------- Fabric ----------------
class TestFabric:
    def test_create_purchase_and_stock(self):
        ftype = f"TEST_Cotton_{uuid.uuid4().hex[:4]}"
        payload = {"fabric_type": ftype, "color": "White", "quantity": 100, "rate": 250, "supplier": "Test Mill"}
        r = requests.post(f"{BASE_URL}/api/fabric/purchases", json=payload, headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total_cost"] == 25000.0
        stock = requests.get(f"{BASE_URL}/api/fabric/stock", headers=ADMIN_HEADERS).json()
        match = [s for s in stock if s["fabric_type"] == ftype]
        assert match and match[0]["current_stock"] == 100.0


# ---------------- Accessories ----------------
class TestAccessories:
    def test_create_with_txns(self):
        r = requests.post(f"{BASE_URL}/api/accessories",
                          json={"name": f"TEST_Buttons_{uuid.uuid4().hex[:4]}", "unit": "pcs"},
                          headers=ADMIN_HEADERS)
        assert r.status_code == 200
        acc_id = r.json()["id"]
        requests.post(f"{BASE_URL}/api/accessories/{acc_id}/txn",
                      json={"txn_type": "purchase", "quantity": 500}, headers=ADMIN_HEADERS).raise_for_status()
        requests.post(f"{BASE_URL}/api/accessories/{acc_id}/txn",
                      json={"txn_type": "issue", "quantity": 120}, headers=ADMIN_HEADERS).raise_for_status()
        lst = requests.get(f"{BASE_URL}/api/accessories", headers=ADMIN_HEADERS).json()
        item = next(a for a in lst if a["id"] == acc_id)
        assert item["purchased"] == 500
        assert item["issued"] == 120
        assert item["remaining"] == 380


# ---------------- Production Lots, Cutting, Stitching, Stages, Dispatch ----------------
@pytest.fixture(scope="session")
def created_lot():
    payload = {
        "article_name": "TEST Kurti",
        "department": "Kurti & Coat",
        "color": "Blue",
        "sizes": ["24-34"],
        "planned_quantity": 500,
        "status": "Active",
    }
    r = requests.post(f"{BASE_URL}/api/lots", json=payload, headers=ADMIN_HEADERS)
    assert r.status_code == 200, r.text
    return r.json()


class TestLots:
    def test_lot_auto_number(self, created_lot):
        assert created_lot["lot_number"].startswith("LOT-")

    def test_lots_have_tracking(self, created_lot):
        lots = requests.get(f"{BASE_URL}/api/lots", headers=ADMIN_HEADERS).json()
        l = next(l for l in lots if l["id"] == created_lot["id"])
        assert "tracking" in l
        for k in ["Cutting", "Stitching", "Clipping", "Packing", "Dispatched"]:
            assert k in l["tracking"]


class TestCutting:
    def test_cutting_computes_and_consumes(self, created_lot):
        ftype = f"TEST_CutFab_{uuid.uuid4().hex[:4]}"
        # purchase stock first
        requests.post(f"{BASE_URL}/api/fabric/purchases",
                      json={"fabric_type": ftype, "color": "Red", "quantity": 200, "rate": 100},
                      headers=ADMIN_HEADERS).raise_for_status()
        payload = {
            "lot_id": created_lot["id"],
            "fabric_type": ftype, "color": "Red",
            "size_breakdown": [{"size": "M", "qty": 50}, {"size": "L", "qty": 30}],
            "consumption_per_piece": 1.5,
        }
        r = requests.post(f"{BASE_URL}/api/cutting", json=payload, headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total_pieces"] == 80
        assert body["fabric_consumed"] == 120.0
        # tracking reflects cutting
        lot = requests.get(f"{BASE_URL}/api/lots/{created_lot['id']}", headers=ADMIN_HEADERS).json()
        assert lot["tracking"]["Cutting"] == 80
        # stock consumed updated
        stock = requests.get(f"{BASE_URL}/api/fabric/stock", headers=ADMIN_HEADERS).json()
        match = next(s for s in stock if s["fabric_type"] == ftype and s["color"] == "Red")
        assert match["consumed"] == 120.0
        assert match["current_stock"] == 80.0


class TestStitching:
    def test_stitching_creates_ledger_credit(self, created_lot, created_worker):
        payload = {
            "lot_id": created_lot["id"],
            "worker_id": created_worker["id"],
            "worker_name": created_worker["name"],
            "completed_qty": 50,
            "rejected_qty": 2,
            "piece_rate": 40,
        }
        r = requests.post(f"{BASE_URL}/api/stitching", json=payload, headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["earnings"] == 2000.0
        # tracking updated
        lot = requests.get(f"{BASE_URL}/api/lots/{created_lot['id']}", headers=ADMIN_HEADERS).json()
        assert lot["tracking"]["Stitching"] >= 50
        # ledger credit posted
        ledger = requests.get(f"{BASE_URL}/api/workers/{created_worker['id']}/ledger", headers=ADMIN_HEADERS).json()
        assert ledger["credit"] >= 2000.0
        assert any(e["category"] == "Production Earnings" for e in ledger["entries"])


class TestLedgerPayroll:
    def test_debit_and_balance(self, created_worker):
        before = requests.get(f"{BASE_URL}/api/workers/{created_worker['id']}/ledger", headers=ADMIN_HEADERS).json()
        r = requests.post(f"{BASE_URL}/api/ledger",
                          json={"worker_id": created_worker["id"], "type": "debit",
                                "category": "Advance", "amount": 500, "note": "TEST advance"},
                          headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        after = requests.get(f"{BASE_URL}/api/workers/{created_worker['id']}/ledger", headers=ADMIN_HEADERS).json()
        assert round(after["debit"] - before["debit"], 2) == 500.0
        assert round(after["balance"], 2) == round(after["credit"] - after["debit"], 2)

    def test_payroll_summary(self, created_worker):
        r = requests.get(f"{BASE_URL}/api/payroll/summary", headers=ADMIN_HEADERS)
        assert r.status_code == 200
        rows = r.json()
        row = next((x for x in rows if x["worker_id"] == created_worker["id"]), None)
        assert row is not None
        assert "earned" in row and "paid_advance" in row and "balance" in row


class TestStagesDispatch:
    def test_stages_and_dispatch_tracking(self, created_lot):
        for stage in ["Clipping", "Packing"]:
            r = requests.post(f"{BASE_URL}/api/stages",
                              json={"lot_id": created_lot["id"], "stage": stage,
                                    "received_qty": 50, "completed_qty": 48},
                              headers=ADMIN_HEADERS)
            assert r.status_code == 200, r.text
        r = requests.post(f"{BASE_URL}/api/dispatch",
                          json={"lot_id": created_lot["id"], "customer": "TEST_Cust",
                                "quantity": 40, "method": "Courier"},
                          headers=ADMIN_HEADERS)
        assert r.status_code == 200, r.text
        lot = requests.get(f"{BASE_URL}/api/lots/{created_lot['id']}", headers=ADMIN_HEADERS).json()
        t = lot["tracking"]
        assert t["Clipping"] == 48 and t["Packing"] == 48 and t["Dispatched"] == 40


class TestDashboard:
    def test_dashboard_keys(self):
        r = requests.get(f"{BASE_URL}/api/dashboard", headers=ADMIN_HEADERS)
        assert r.status_code == 200
        body = r.json()
        for k in ["active_lots", "today_output", "fabric_stock", "outstanding_payments",
                  "rejection_pct", "pending_dispatch", "total_workers", "recent_lots"]:
            assert k in body, f"Missing dashboard key: {k}"
        # recent_lots each has tracking
        for lot in body["recent_lots"]:
            assert "tracking" in lot


# ---------------- RBAC ----------------
class TestRBAC:
    def test_admin_can_list_users(self):
        r = requests.get(f"{BASE_URL}/api/users", headers=ADMIN_HEADERS)
        assert r.status_code == 200

    def test_worker_forbidden_users(self):
        r = requests.get(f"{BASE_URL}/api/users",
                         headers={"Authorization": f"Bearer {WORKER_TOKEN}"})
        assert r.status_code == 403
