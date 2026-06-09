from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import httpx

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Garment Factory ERP")
api_router = APIRouter(prefix="/api")

EMERGENT_AUTH_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix: str = "") -> str:
    return f"{prefix}{uuid.uuid4().hex[:12]}"


def clean(doc: dict) -> dict:
    doc.pop("_id", None)
    return doc


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

async def _resolve_session(token: str):
    """Return the user for a token if its session is valid and unexpired, else None."""
    if not token:
        return None
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        return None
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        return None
    return await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})


async def get_current_user(request: Request) -> dict:
    # Gather both possible tokens. Try the Bearer header first (explicitly sent
    # by our SPA), then the cookie. This way a stale/invalid cookie never blocks
    # a valid Bearer token, and vice-versa.
    auth = request.headers.get("Authorization", "")
    header_token = auth[7:] if auth.startswith("Bearer ") else None
    cookie_token = request.cookies.get("session_token")

    if not header_token and not cookie_token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    for token in (header_token, cookie_token):
        user = await _resolve_session(token)
        if user:
            return user

    raise HTTPException(status_code=401, detail="Invalid or expired session")


def require_roles(*roles):
    async def checker(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") == "Admin" or user.get("role") in roles:
            return user
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return checker


class SessionRequest(BaseModel):
    session_id: str


@api_router.post("/auth/session")
async def process_session(payload: SessionRequest, response: Response):
    async with httpx.AsyncClient() as hc:
        r = await hc.get(EMERGENT_AUTH_URL, headers={"X-Session-ID": payload.session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Failed to validate session")
    data = r.json()

    existing = await db.users.find_one({"email": data["email"]}, {"_id": 0})
    if existing:
        user = existing
    else:
        # First registered user becomes Admin, others default to Worker
        count = await db.users.count_documents({})
        role = "Admin" if count == 0 else "Worker"
        user = {
            "user_id": new_id("user_"),
            "email": data["email"],
            "name": data.get("name", ""),
            "picture": data.get("picture", ""),
            "role": role,
            "created_at": now_iso(),
        }
        await db.users.insert_one(dict(user))
        user = clean(dict(user))

    session_token = data["session_token"]
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user["user_id"],
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": now_iso(),
    })

    response.set_cookie(
        key="session_token", value=session_token, httponly=True,
        secure=True, samesite="none", path="/", max_age=7 * 24 * 60 * 60,
    )
    return {"user": user, "session_token": session_token}


@api_router.get("/auth/me")
async def auth_me(user: dict = Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if token:
        await db.user_sessions.delete_many({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Users / RBAC
# ---------------------------------------------------------------------------

ROLES = ["Admin", "Factory Manager", "Store Keeper", "Accountant",
         "Production Supervisor", "Worker"]


@api_router.get("/users")
async def list_users(user: dict = Depends(require_roles("Admin"))):
    users = await db.users.find({}, {"_id": 0}).to_list(1000)
    return users


class RoleUpdate(BaseModel):
    role: str


@api_router.put("/users/{user_id}/role")
async def update_role(user_id: str, payload: RoleUpdate, user: dict = Depends(require_roles("Admin"))):
    if payload.role not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": payload.role}})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Seed defaults
# ---------------------------------------------------------------------------

async def seed_defaults():
    if await db.departments.count_documents({}) == 0:
        defaults = ["Kurti & Coat", "Polo", "Hosiery", "Clipping", "Cutting Master", "Press & Pack"]
        for i, name in enumerate(defaults):
            await db.departments.insert_one({"id": new_id(), "name": name, "order": i, "created_at": now_iso()})
    if await db.vendor_categories.count_documents({}) == 0:
        for i, name in enumerate(["Button / Kaj", "Printing", "Embroidery", "Press & Pack"]):
            await db.vendor_categories.insert_one({"id": new_id(), "name": name, "order": i, "created_at": now_iso()})


# Departments
class DepartmentIn(BaseModel):
    name: str
    order: Optional[int] = 0


@api_router.get("/departments")
async def get_departments(user: dict = Depends(get_current_user)):
    return await db.departments.find({}, {"_id": 0}).sort("order", 1).to_list(1000)


@api_router.post("/departments")
async def create_department(payload: DepartmentIn, user: dict = Depends(require_roles("Admin", "Factory Manager"))):
    doc = {"id": new_id(), "name": payload.name, "order": payload.order or 0, "created_at": now_iso()}
    await db.departments.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/departments/{item_id}")
async def update_department(item_id: str, payload: DepartmentIn, user: dict = Depends(require_roles("Admin", "Factory Manager"))):
    await db.departments.update_one({"id": item_id}, {"$set": {"name": payload.name, "order": payload.order or 0}})
    return {"ok": True}


@api_router.delete("/departments/{item_id}")
async def delete_department(item_id: str, user: dict = Depends(require_roles("Admin"))):
    await db.departments.delete_one({"id": item_id})
    return {"ok": True}


# Vendor Categories
@api_router.get("/vendor-categories")
async def get_vendor_categories(user: dict = Depends(get_current_user)):
    return await db.vendor_categories.find({}, {"_id": 0}).sort("order", 1).to_list(1000)


@api_router.post("/vendor-categories")
async def create_vendor_category(payload: DepartmentIn, user: dict = Depends(require_roles("Admin"))):
    doc = {"id": new_id(), "name": payload.name, "order": payload.order or 0, "created_at": now_iso()}
    await db.vendor_categories.insert_one(dict(doc))
    return clean(doc)


@api_router.delete("/vendor-categories/{item_id}")
async def delete_vendor_category(item_id: str, user: dict = Depends(require_roles("Admin"))):
    await db.vendor_categories.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Articles
# ---------------------------------------------------------------------------

class ArticleIn(BaseModel):
    article_number: str
    name: str
    department: Optional[str] = ""
    category: Optional[str] = ""
    sizes: List[str] = []
    piece_rate: float = 0
    fabric_type: Optional[str] = ""
    description: Optional[str] = ""
    image: Optional[str] = ""


@api_router.get("/articles")
async def get_articles(user: dict = Depends(get_current_user)):
    return await db.articles.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)


@api_router.post("/articles")
async def create_article(payload: ArticleIn, user: dict = Depends(require_roles("Admin", "Store Keeper", "Factory Manager"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.articles.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/articles/{item_id}")
async def update_article(item_id: str, payload: ArticleIn, user: dict = Depends(require_roles("Admin", "Store Keeper", "Factory Manager"))):
    await db.articles.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/articles/{item_id}")
async def delete_article(item_id: str, user: dict = Depends(require_roles("Admin", "Store Keeper", "Factory Manager"))):
    await db.articles.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Vendors
# ---------------------------------------------------------------------------

class VendorIn(BaseModel):
    name: str
    phone: Optional[str] = ""
    cnic: Optional[str] = ""
    category: Optional[str] = ""
    address: Optional[str] = ""


@api_router.get("/vendors")
async def get_vendors(user: dict = Depends(get_current_user)):
    return await db.vendors.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)


@api_router.post("/vendors")
async def create_vendor(payload: VendorIn, user: dict = Depends(require_roles("Admin", "Accountant", "Store Keeper"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.vendors.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/vendors/{item_id}")
async def update_vendor(item_id: str, payload: VendorIn, user: dict = Depends(require_roles("Admin", "Accountant", "Store Keeper"))):
    await db.vendors.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/vendors/{item_id}")
async def delete_vendor(item_id: str, user: dict = Depends(require_roles("Admin", "Accountant", "Store Keeper"))):
    await db.vendors.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Workers
# ---------------------------------------------------------------------------

class WorkerIn(BaseModel):
    name: str
    father_name: Optional[str] = ""
    phone: Optional[str] = ""
    cnic: Optional[str] = ""
    address: Optional[str] = ""
    department: Optional[str] = ""
    designation: Optional[str] = ""
    joining_date: Optional[str] = ""
    active: bool = True


@api_router.get("/workers")
async def get_workers(search: Optional[str] = None, user: dict = Depends(get_current_user)):
    query: Dict[str, Any] = {}
    if search:
        query = {"$or": [
            {"name": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}},
            {"cnic": {"$regex": search, "$options": "i"}},
        ]}
    return await db.workers.find(query, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/workers")
async def create_worker(payload: WorkerIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Accountant"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.workers.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/workers/{item_id}")
async def update_worker(item_id: str, payload: WorkerIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Accountant"))):
    await db.workers.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/workers/{item_id}")
async def delete_worker(item_id: str, user: dict = Depends(require_roles("Admin"))):
    await db.workers.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Fabric Inventory
# ---------------------------------------------------------------------------

class FabricPurchaseIn(BaseModel):
    purchase_date: Optional[str] = ""
    supplier: Optional[str] = ""
    fabric_type: str
    color: Optional[str] = ""
    gsm: Optional[str] = ""
    lot_number: Optional[str] = ""
    quantity: float = 0  # yards
    rate: float = 0


@api_router.get("/fabric/purchases")
async def get_fabric_purchases(user: dict = Depends(get_current_user)):
    return await db.fabric_purchases.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/fabric/purchases")
async def create_fabric_purchase(payload: FabricPurchaseIn, user: dict = Depends(require_roles("Admin", "Store Keeper", "Accountant"))):
    doc = payload.model_dump()
    doc.update({
        "id": new_id(),
        "total_cost": round(payload.quantity * payload.rate, 2),
        "created_at": now_iso(),
    })
    await db.fabric_purchases.insert_one(dict(doc))
    return clean(doc)


@api_router.get("/fabric/stock")
async def fabric_stock(user: dict = Depends(get_current_user)):
    """Stock grouped by fabric_type + color. Stock = purchased - consumed."""
    purchases = await db.fabric_purchases.find({}, {"_id": 0}).to_list(10000)
    cuttings = await db.cutting.find({}, {"_id": 0}).to_list(10000)

    stock: Dict[str, Dict[str, Any]] = {}
    for p in purchases:
        key = f"{p['fabric_type']}|{p.get('color','')}"
        s = stock.setdefault(key, {"fabric_type": p["fabric_type"], "color": p.get("color", ""),
                                    "purchased": 0.0, "consumed": 0.0})
        s["purchased"] += float(p.get("quantity", 0))
    for c in cuttings:
        key = f"{c.get('fabric_type','')}|{c.get('color','')}"
        if key in stock:
            stock[key]["consumed"] += float(c.get("fabric_consumed", 0))
        else:
            stock[key] = {"fabric_type": c.get("fabric_type", ""), "color": c.get("color", ""),
                          "purchased": 0.0, "consumed": float(c.get("fabric_consumed", 0))}
    result = []
    for s in stock.values():
        s["current_stock"] = round(s["purchased"] - s["consumed"], 2)
        result.append(s)
    return result


# ---------------------------------------------------------------------------
# Accessories Inventory
# ---------------------------------------------------------------------------

class AccessoryIn(BaseModel):
    name: str
    type: Optional[str] = ""  # Labels, Tags, Buttons, etc.
    unit: Optional[str] = "pcs"


class AccessoryTxnIn(BaseModel):
    txn_type: str  # purchase | issue
    quantity: float
    note: Optional[str] = ""
    rate: Optional[float] = 0


@api_router.get("/accessories")
async def get_accessories(user: dict = Depends(get_current_user)):
    items = await db.accessories.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    for it in items:
        txns = await db.accessory_txns.find({"accessory_id": it["id"]}, {"_id": 0}).to_list(10000)
        purchased = sum(t["quantity"] for t in txns if t["txn_type"] == "purchase")
        issued = sum(t["quantity"] for t in txns if t["txn_type"] == "issue")
        it["purchased"] = purchased
        it["issued"] = issued
        it["remaining"] = round(purchased - issued, 2)
    return items


@api_router.post("/accessories")
async def create_accessory(payload: AccessoryIn, user: dict = Depends(require_roles("Admin", "Store Keeper"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.accessories.insert_one(dict(doc))
    return clean(doc)


@api_router.post("/accessories/{item_id}/txn")
async def accessory_txn(item_id: str, payload: AccessoryTxnIn, user: dict = Depends(require_roles("Admin", "Store Keeper"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "accessory_id": item_id, "created_at": now_iso()})
    await db.accessory_txns.insert_one(dict(doc))
    return clean(doc)


@api_router.delete("/accessories/{item_id}")
async def delete_accessory(item_id: str, user: dict = Depends(require_roles("Admin"))):
    await db.accessories.delete_one({"id": item_id})
    await db.accessory_txns.delete_many({"accessory_id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Production Lots  (heart of the ERP)
# ---------------------------------------------------------------------------

class LotIn(BaseModel):
    article_id: Optional[str] = ""
    article_number: Optional[str] = ""
    article_name: Optional[str] = ""
    department: Optional[str] = ""
    color: Optional[str] = ""
    sizes: List[str] = []
    planned_quantity: float = 0
    status: Optional[str] = "Active"


async def gen_lot_number() -> str:
    year = datetime.now(timezone.utc).year
    count = await db.lots.count_documents({})
    return f"LOT-{year}-{count + 1:03d}"


async def compute_tracking(lot_id: str) -> dict:
    cuttings = await db.cutting.find({"lot_id": lot_id}, {"_id": 0}).to_list(1000)
    cut_qty = sum(sum(s.get("qty", 0) for s in c.get("size_breakdown", [])) for c in cuttings)

    embro = await db.embroidery.find({"lot_id": lot_id}, {"_id": 0}).to_list(1000)
    embro_received = sum(e.get("received_qty", 0) for e in embro)
    embro_sent = sum(e.get("sent_qty", 0) for e in embro)

    stitching = await db.stitching.find({"lot_id": lot_id}, {"_id": 0}).to_list(5000)
    stitch_qty = sum(s.get("completed_qty", 0) for s in stitching)

    stages = await db.stage_entries.find({"lot_id": lot_id}, {"_id": 0}).to_list(1000)
    clip_qty = sum(s.get("completed_qty", 0) for s in stages if s.get("stage") == "Clipping")
    pack_qty = sum(s.get("completed_qty", 0) for s in stages if s.get("stage") == "Packing")

    dispatch = await db.dispatch.find({"lot_id": lot_id}, {"_id": 0}).to_list(1000)
    dispatch_qty = sum(d.get("quantity", 0) for d in dispatch)

    return {
        "Cutting": cut_qty,
        "Embroidery": embro_received if embro else 0,
        "EmbroiderySent": embro_sent,
        "Stitching": stitch_qty,
        "Clipping": clip_qty,
        "Packing": pack_qty,
        "Dispatched": dispatch_qty,
    }


@api_router.get("/lots")
async def get_lots(user: dict = Depends(get_current_user)):
    lots = await db.lots.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)
    for lot in lots:
        lot["tracking"] = await compute_tracking(lot["id"])
    return lots


@api_router.post("/lots")
async def create_lot(payload: LotIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Production Supervisor"))):
    doc = payload.model_dump()
    doc.update({
        "id": new_id(),
        "lot_number": await gen_lot_number(),
        "created_at": now_iso(),
    })
    await db.lots.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/lots/{item_id}")
async def update_lot(item_id: str, payload: LotIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Production Supervisor"))):
    await db.lots.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.get("/lots/{item_id}")
async def get_lot(item_id: str, user: dict = Depends(get_current_user)):
    lot = await db.lots.find_one({"id": item_id}, {"_id": 0})
    if not lot:
        raise HTTPException(status_code=404, detail="Lot not found")
    lot["tracking"] = await compute_tracking(item_id)
    lot["cutting"] = await db.cutting.find({"lot_id": item_id}, {"_id": 0}).to_list(1000)
    lot["embroidery"] = await db.embroidery.find({"lot_id": item_id}, {"_id": 0}).to_list(1000)
    lot["stitching"] = await db.stitching.find({"lot_id": item_id}, {"_id": 0}).to_list(5000)
    lot["stages"] = await db.stage_entries.find({"lot_id": item_id}, {"_id": 0}).to_list(1000)
    lot["dispatch"] = await db.dispatch.find({"lot_id": item_id}, {"_id": 0}).to_list(1000)
    return lot


# ---------------------------------------------------------------------------
# Cutting Module
# ---------------------------------------------------------------------------

class SizeQty(BaseModel):
    size: str
    qty: float


class CuttingIn(BaseModel):
    lot_id: str
    article_name: Optional[str] = ""
    fabric_type: Optional[str] = ""
    color: Optional[str] = ""
    cutting_master: Optional[str] = ""
    date: Optional[str] = ""
    size_breakdown: List[SizeQty] = []
    consumption_per_piece: float = 0  # yards per piece


@api_router.get("/cutting")
async def get_cutting(lot_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"lot_id": lot_id} if lot_id else {}
    return await db.cutting.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/cutting")
async def create_cutting(payload: CuttingIn, user: dict = Depends(require_roles("Admin", "Production Supervisor", "Factory Manager"))):
    total_pieces = sum(s.qty for s in payload.size_breakdown)
    fabric_consumed = round(total_pieces * payload.consumption_per_piece, 2)
    doc = payload.model_dump()
    doc.update({
        "id": new_id(),
        "total_pieces": total_pieces,
        "fabric_consumed": fabric_consumed,
        "created_at": now_iso(),
    })
    await db.cutting.insert_one(dict(doc))
    return clean(doc)


# ---------------------------------------------------------------------------
# Embroidery Module
# ---------------------------------------------------------------------------

class EmbroideryIn(BaseModel):
    lot_id: str
    vendor: Optional[str] = ""
    sent_qty: float = 0
    received_qty: float = 0
    rejected_qty: float = 0
    reason: Optional[str] = ""
    date: Optional[str] = ""


@api_router.get("/embroidery")
async def get_embroidery(lot_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"lot_id": lot_id} if lot_id else {}
    return await db.embroidery.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/embroidery")
async def create_embroidery(payload: EmbroideryIn, user: dict = Depends(require_roles("Admin", "Production Supervisor", "Factory Manager"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.embroidery.insert_one(dict(doc))
    return clean(doc)


# ---------------------------------------------------------------------------
# Piece Rates (operations)
# ---------------------------------------------------------------------------

class PieceRateIn(BaseModel):
    operation: str  # Stitching, Cutting, etc.
    article_type: Optional[str] = ""  # suit, shirt
    size_range: Optional[str] = ""  # 24-34
    rate: float = 0


@api_router.get("/piece-rates")
async def get_piece_rates(user: dict = Depends(get_current_user)):
    return await db.piece_rates.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)


@api_router.post("/piece-rates")
async def create_piece_rate(payload: PieceRateIn, user: dict = Depends(require_roles("Admin", "Accountant", "Factory Manager"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.piece_rates.insert_one(dict(doc))
    return clean(doc)


@api_router.put("/piece-rates/{item_id}")
async def update_piece_rate(item_id: str, payload: PieceRateIn, user: dict = Depends(require_roles("Admin", "Accountant", "Factory Manager"))):
    await db.piece_rates.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/piece-rates/{item_id}")
async def delete_piece_rate(item_id: str, user: dict = Depends(require_roles("Admin", "Accountant"))):
    await db.piece_rates.delete_one({"id": item_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Stitching Production  (auto earnings -> worker ledger credit)
# ---------------------------------------------------------------------------

class StitchingIn(BaseModel):
    lot_id: str
    worker_id: str
    worker_name: Optional[str] = ""
    article_name: Optional[str] = ""
    assigned_qty: float = 0
    completed_qty: float = 0
    rejected_qty: float = 0
    missing_qty: float = 0
    piece_rate: float = 0
    date: Optional[str] = ""


@api_router.get("/stitching")
async def get_stitching(lot_id: Optional[str] = None, worker_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q: Dict[str, Any] = {}
    if lot_id:
        q["lot_id"] = lot_id
    if worker_id:
        q["worker_id"] = worker_id
    return await db.stitching.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/stitching")
async def create_stitching(payload: StitchingIn, user: dict = Depends(require_roles("Admin", "Production Supervisor", "Factory Manager"))):
    earnings = round(payload.completed_qty * payload.piece_rate, 2)
    sid = new_id()
    doc = payload.model_dump()
    doc.update({"id": sid, "earnings": earnings, "created_at": now_iso()})
    await db.stitching.insert_one(dict(doc))

    # Auto ledger credit (production earnings)
    if earnings > 0 and payload.worker_id:
        await db.ledger.insert_one({
            "id": new_id(),
            "worker_id": payload.worker_id,
            "type": "credit",
            "category": "Production Earnings",
            "amount": earnings,
            "note": f"Stitching {payload.completed_qty} pcs @ Rs.{payload.piece_rate}",
            "ref_id": sid,
            "date": payload.date or now_iso(),
            "created_at": now_iso(),
        })
    return clean(doc)


# ---------------------------------------------------------------------------
# Generic Stage Entries (Clipping / Packing)
# ---------------------------------------------------------------------------

class StageIn(BaseModel):
    lot_id: str
    stage: str  # Clipping | Packing
    received_qty: float = 0
    completed_qty: float = 0
    rejected_qty: float = 0
    date: Optional[str] = ""


@api_router.get("/stages")
async def get_stages(lot_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"lot_id": lot_id} if lot_id else {}
    return await db.stage_entries.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/stages")
async def create_stage(payload: StageIn, user: dict = Depends(require_roles("Admin", "Production Supervisor", "Factory Manager"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.stage_entries.insert_one(dict(doc))
    return clean(doc)


# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------

class DispatchIn(BaseModel):
    lot_id: str
    customer: Optional[str] = ""
    article_name: Optional[str] = ""
    quantity: float = 0
    size_breakdown: List[SizeQty] = []
    method: Optional[str] = "Courier"  # Cargo, By Hand, Courier, Transport
    date: Optional[str] = ""


@api_router.get("/dispatch")
async def get_dispatch(user: dict = Depends(get_current_user)):
    return await db.dispatch.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/dispatch")
async def create_dispatch(payload: DispatchIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Store Keeper"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "created_at": now_iso()})
    await db.dispatch.insert_one(dict(doc))
    return clean(doc)


# ---------------------------------------------------------------------------
# Payroll / Worker Ledger
# ---------------------------------------------------------------------------

class LedgerIn(BaseModel):
    worker_id: str
    type: str  # credit | debit
    category: str  # Advance, Salary Payment, Other Deduction, Production Earnings
    amount: float
    note: Optional[str] = ""
    date: Optional[str] = ""


@api_router.get("/workers/{worker_id}/ledger")
async def worker_ledger(worker_id: str, user: dict = Depends(get_current_user)):
    entries = await db.ledger.find({"worker_id": worker_id}, {"_id": 0}).sort("created_at", -1).to_list(10000)
    credit = sum(e["amount"] for e in entries if e["type"] == "credit")
    debit = sum(e["amount"] for e in entries if e["type"] == "debit")
    return {"entries": entries, "credit": round(credit, 2), "debit": round(debit, 2),
            "balance": round(credit - debit, 2)}


@api_router.post("/ledger")
async def create_ledger(payload: LedgerIn, user: dict = Depends(require_roles("Admin", "Accountant"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "date": payload.date or now_iso(), "created_at": now_iso()})
    await db.ledger.insert_one(dict(doc))
    return clean(doc)


@api_router.get("/payroll/summary")
async def payroll_summary(user: dict = Depends(get_current_user)):
    workers = await db.workers.find({}, {"_id": 0}).to_list(5000)
    ledger = await db.ledger.find({}, {"_id": 0}).to_list(50000)
    by_worker: Dict[str, Dict[str, float]] = {}
    for e in ledger:
        b = by_worker.setdefault(e["worker_id"], {"credit": 0.0, "debit": 0.0})
        b[e["type"]] += e["amount"]
    result = []
    for w in workers:
        b = by_worker.get(w["id"], {"credit": 0.0, "debit": 0.0})
        result.append({
            "worker_id": w["id"], "name": w["name"], "department": w.get("department", ""),
            "designation": w.get("designation", ""),
            "earned": round(b["credit"], 2), "paid_advance": round(b["debit"], 2),
            "balance": round(b["credit"] - b["debit"], 2),
        })
    return result


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------

class ExpenseIn(BaseModel):
    category: str  # Electricity, Gas, Rent, etc.
    amount: float
    date: Optional[str] = ""
    note: Optional[str] = ""


@api_router.get("/expenses")
async def get_expenses(user: dict = Depends(get_current_user)):
    return await db.expenses.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api_router.post("/expenses")
async def create_expense(payload: ExpenseIn, user: dict = Depends(require_roles("Admin", "Accountant"))):
    doc = payload.model_dump()
    doc.update({"id": new_id(), "date": payload.date or now_iso(), "created_at": now_iso()})
    await db.expenses.insert_one(dict(doc))
    return clean(doc)


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

@api_router.get("/dashboard")
async def dashboard(user: dict = Depends(get_current_user)):
    lots = await db.lots.find({}, {"_id": 0}).to_list(5000)
    active_lots = sum(1 for l in lots if l.get("status") == "Active")
    completed_lots = sum(1 for l in lots if l.get("status") == "Completed")

    today = datetime.now(timezone.utc).date().isoformat()
    stitching = await db.stitching.find({}, {"_id": 0}).to_list(50000)
    today_output = sum(s.get("completed_qty", 0) for s in stitching if str(s.get("date", "")).startswith(today))
    total_completed = sum(s.get("completed_qty", 0) for s in stitching)
    total_rejected = sum(s.get("rejected_qty", 0) for s in stitching)
    rejection_pct = round((total_rejected / (total_completed + total_rejected) * 100), 2) if (total_completed + total_rejected) > 0 else 0

    purchases = await db.fabric_purchases.find({}, {"_id": 0}).to_list(10000)
    cuttings = await db.cutting.find({}, {"_id": 0}).to_list(10000)
    fabric_stock = round(sum(p.get("quantity", 0) for p in purchases) - sum(c.get("fabric_consumed", 0) for c in cuttings), 2)

    ledger = await db.ledger.find({}, {"_id": 0}).to_list(50000)
    credit = sum(e["amount"] for e in ledger if e["type"] == "credit")
    debit = sum(e["amount"] for e in ledger if e["type"] == "debit")
    outstanding = round(credit - debit, 2)

    dispatch = await db.dispatch.find({}, {"_id": 0}).to_list(5000)
    dispatched_qty = sum(d.get("quantity", 0) for d in dispatch)
    pending_dispatch = active_lots

    recent = sorted(lots, key=lambda x: x.get("created_at", ""), reverse=True)[:5]
    for l in recent:
        l["tracking"] = await compute_tracking(l["id"])

    expenses = await db.expenses.find({}, {"_id": 0}).to_list(5000)
    total_expenses = round(sum(e.get("amount", 0) for e in expenses), 2)

    return {
        "active_lots": active_lots,
        "completed_lots": completed_lots,
        "total_lots": len(lots),
        "today_output": today_output,
        "total_output": total_completed,
        "rejection_pct": rejection_pct,
        "fabric_stock": fabric_stock,
        "outstanding_payments": outstanding,
        "dispatched_qty": dispatched_qty,
        "pending_dispatch": pending_dispatch,
        "total_expenses": total_expenses,
        "total_workers": await db.workers.count_documents({}),
        "recent_lots": recent,
    }

# ---------------------------------------------------------------------------
# Edit / Delete endpoints (manage your own data)
# ---------------------------------------------------------------------------

PROD_ROLES = ("Admin", "Production Supervisor", "Factory Manager")
STORE_ROLES = ("Admin", "Store Keeper", "Accountant")
ACCT_ROLES = ("Admin", "Accountant")


# --- Fabric purchases ---
@api_router.put("/fabric/purchases/{item_id}")
async def update_fabric_purchase(item_id: str, payload: FabricPurchaseIn, user: dict = Depends(require_roles(*STORE_ROLES))):
    data = payload.model_dump()
    data["total_cost"] = round(payload.quantity * payload.rate, 2)
    await db.fabric_purchases.update_one({"id": item_id}, {"$set": data})
    return {"ok": True}


@api_router.delete("/fabric/purchases/{item_id}")
async def delete_fabric_purchase(item_id: str, user: dict = Depends(require_roles(*STORE_ROLES))):
    await db.fabric_purchases.delete_one({"id": item_id})
    return {"ok": True}


# --- Accessory transaction delete ---
@api_router.delete("/accessories/{item_id}/txn/{txn_id}")
async def delete_accessory_txn(item_id: str, txn_id: str, user: dict = Depends(require_roles("Admin", "Store Keeper"))):
    await db.accessory_txns.delete_one({"id": txn_id, "accessory_id": item_id})
    return {"ok": True}


# --- Lots ---
@api_router.delete("/lots/{item_id}")
async def delete_lot(item_id: str, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.lots.delete_one({"id": item_id})
    return {"ok": True}


# --- Cutting (stock auto-reverts since it is computed) ---
@api_router.put("/cutting/{item_id}")
async def update_cutting(item_id: str, payload: CuttingIn, user: dict = Depends(require_roles(*PROD_ROLES))):
    total_pieces = sum(s.qty for s in payload.size_breakdown)
    data = payload.model_dump()
    data["total_pieces"] = total_pieces
    data["fabric_consumed"] = round(total_pieces * payload.consumption_per_piece, 2)
    await db.cutting.update_one({"id": item_id}, {"$set": data})
    return {"ok": True}


@api_router.delete("/cutting/{item_id}")
async def delete_cutting(item_id: str, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.cutting.delete_one({"id": item_id})
    return {"ok": True}


# --- Embroidery ---
@api_router.put("/embroidery/{item_id}")
async def update_embroidery(item_id: str, payload: EmbroideryIn, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.embroidery.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/embroidery/{item_id}")
async def delete_embroidery(item_id: str, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.embroidery.delete_one({"id": item_id})
    return {"ok": True}


# --- Stitching (keep linked ledger credit in sync) ---
@api_router.put("/stitching/{item_id}")
async def update_stitching(item_id: str, payload: StitchingIn, user: dict = Depends(require_roles(*PROD_ROLES))):
    earnings = round(payload.completed_qty * payload.piece_rate, 2)
    data = payload.model_dump()
    data["earnings"] = earnings
    await db.stitching.update_one({"id": item_id}, {"$set": data})
    # Sync the auto ledger credit
    await db.ledger.delete_many({"ref_id": item_id})
    if earnings > 0 and payload.worker_id:
        await db.ledger.insert_one({
            "id": new_id(), "worker_id": payload.worker_id, "type": "credit",
            "category": "Production Earnings", "amount": earnings,
            "note": f"Stitching {payload.completed_qty} pcs @ Rs.{payload.piece_rate}",
            "ref_id": item_id, "date": payload.date or now_iso(), "created_at": now_iso(),
        })
    return {"ok": True}


@api_router.delete("/stitching/{item_id}")
async def delete_stitching(item_id: str, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.stitching.delete_one({"id": item_id})
    await db.ledger.delete_many({"ref_id": item_id})
    return {"ok": True}


# --- Stage entries ---
@api_router.put("/stages/{item_id}")
async def update_stage(item_id: str, payload: StageIn, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.stage_entries.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/stages/{item_id}")
async def delete_stage(item_id: str, user: dict = Depends(require_roles(*PROD_ROLES))):
    await db.stage_entries.delete_one({"id": item_id})
    return {"ok": True}


# --- Dispatch ---
@api_router.put("/dispatch/{item_id}")
async def update_dispatch(item_id: str, payload: DispatchIn, user: dict = Depends(require_roles("Admin", "Factory Manager", "Store Keeper"))):
    await db.dispatch.update_one({"id": item_id}, {"$set": payload.model_dump()})
    return {"ok": True}


@api_router.delete("/dispatch/{item_id}")
async def delete_dispatch(item_id: str, user: dict = Depends(require_roles("Admin", "Factory Manager", "Store Keeper"))):
    await db.dispatch.delete_one({"id": item_id})
    return {"ok": True}


# --- Expenses ---
@api_router.put("/expenses/{item_id}")
async def update_expense(item_id: str, payload: ExpenseIn, user: dict = Depends(require_roles(*ACCT_ROLES))):
    data = payload.model_dump()
    data["date"] = payload.date or now_iso()
    await db.expenses.update_one({"id": item_id}, {"$set": data})
    return {"ok": True}


@api_router.delete("/expenses/{item_id}")
async def delete_expense(item_id: str, user: dict = Depends(require_roles(*ACCT_ROLES))):
    await db.expenses.delete_one({"id": item_id})
    return {"ok": True}


# --- Ledger entries ---
@api_router.delete("/ledger/{item_id}")
async def delete_ledger(item_id: str, user: dict = Depends(require_roles(*ACCT_ROLES))):
    await db.ledger.delete_one({"id": item_id})
    return {"ok": True}




# ---------------------------------------------------------------------------

@api_router.get("/")
async def root():
    return {"message": "Garment Factory ERP API"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup():
    await seed_defaults()


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
()
