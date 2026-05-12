from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional

# --- DB ---
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# --- App ---
app = FastAPI(title="FMCG Sales API")
api_router = APIRouter(prefix="/api")

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]

# ============ AUTH HELPERS ============
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id, "email": email, "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "access"
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    auth_header = request.headers.get("Authorization", "")
    token = None
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_roles(*roles):
    async def checker(user: dict = Depends(get_current_user)):
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return checker

# ============ MODELS ============
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = "sales_rep"  # sales_rep, manager, admin

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str
    manager_id: Optional[str] = None

class AuthResponse(BaseModel):
    token: str
    user: UserOut

class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sku: str
    name: str
    category: str
    price: float
    stock: int
    image_url: Optional[str] = None
    description: Optional[str] = None
    catalog_ids: List[str] = []

class ProductCreate(BaseModel):
    sku: str
    name: str
    category: str
    price: float
    stock: int
    image_url: Optional[str] = None
    description: Optional[str] = None
    catalog_ids: List[str] = []

class Catalog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    channel: str  # general_trade, modern_trade, horeca, custom
    description: Optional[str] = None

class CatalogCreate(BaseModel):
    name: str
    channel: str
    description: Optional[str] = None

class AssignProductsRequest(BaseModel):
    product_ids: List[str]

class AssignCatalogsRequest(BaseModel):
    catalog_ids: List[str]

class Outlet(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    owner_name: str
    phone: str
    address: str
    latitude: float
    longitude: float
    channel: str = "general_trade"  # general_trade, modern_trade, horeca
    catalog_ids: List[str] = []
    company_id: Optional[str] = None
    planogram_ids: List[str] = []

class OutletCreate(BaseModel):
    name: str
    owner_name: str
    phone: str
    address: str
    latitude: float
    longitude: float
    channel: str = "general_trade"
    catalog_ids: List[str] = []
    company_id: Optional[str] = None
    planogram_ids: List[str] = []

class Company(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    owner_name: str
    contact_phone: str
    headquarters: str
    logo_url: Optional[str] = None

class CompanyCreate(BaseModel):
    name: str
    owner_name: str
    contact_phone: str
    headquarters: str
    logo_url: Optional[str] = None

class OrderItem(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    price: float

class Order(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    items: List[OrderItem]
    total: float
    status: str = "pending"  # pending, approved, delivered, rejected
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class OrderCreate(BaseModel):
    outlet_id: str
    items: List[OrderItem]

class Visit(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    latitude: float
    longitude: float
    notes: Optional[str] = None
    checked_in_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class VisitCreate(BaseModel):
    outlet_id: str
    latitude: float
    longitude: float
    notes: Optional[str] = None

class Attendance(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    type: str  # "check_in" or "check_out"
    latitude: float
    longitude: float
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AttendanceCreate(BaseModel):
    type: str
    latitude: float
    longitude: float

class PlanogramCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    score: str  # "good", "needs_improvement", "poor"
    notes: Optional[str] = None
    planogram_id: Optional[str] = None
    planogram_name: Optional[str] = None
    checked_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class PlanogramCheckCreate(BaseModel):
    outlet_id: str
    score: str
    notes: Optional[str] = None
    planogram_id: Optional[str] = None

class Planogram(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str
    image_url: str
    description: Optional[str] = None

class PlanogramCreate(BaseModel):
    name: str
    category: str
    image_url: str
    description: Optional[str] = None

class BeatPlan(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sales_rep_id: str
    date: str  # YYYY-MM-DD
    outlet_ids: List[str]

class BeatPlanCreate(BaseModel):
    sales_rep_id: str
    date: str
    outlet_ids: List[str]

# ============ AUTH ENDPOINTS ============
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(req: RegisterRequest):
    email = req.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    if req.role not in ["sales_rep", "manager", "admin"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id, "email": email, "name": req.name, "role": req.role,
        "password_hash": hash_password(req.password),
        "manager_id": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    token = create_access_token(user_id, email, req.role)
    return {"token": token, "user": {"id": user_id, "email": email, "name": req.name, "role": req.role, "manager_id": None}}

@api_router.post("/auth/login", response_model=AuthResponse)
async def login(req: LoginRequest):
    email = req.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "manager_id": user.get("manager_id")}}

@api_router.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "manager_id": user.get("manager_id")}

# ============ PRODUCTS ============
@api_router.get("/products", response_model=List[Product])
async def list_products(user: dict = Depends(get_current_user)):
    items = await db.products.find({}, {"_id": 0}).to_list(1000)
    return items

@api_router.post("/products", response_model=Product)
async def create_product(p: ProductCreate, user: dict = Depends(require_roles("admin"))):
    prod = Product(**p.dict())
    await db.products.insert_one(prod.dict())
    return prod

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str, user: dict = Depends(require_roles("admin"))):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}

# ============ OUTLETS ============
@api_router.get("/outlets", response_model=List[Outlet])
async def list_outlets(user: dict = Depends(get_current_user)):
    items = await db.outlets.find({}, {"_id": 0}).to_list(1000)
    return items

@api_router.post("/outlets", response_model=Outlet)
async def create_outlet(o: OutletCreate, user: dict = Depends(require_roles("admin", "manager"))):
    outlet = Outlet(**o.dict())
    await db.outlets.insert_one(outlet.dict())
    return outlet

@api_router.get("/outlets/{outlet_id}/products", response_model=List[Product])
async def list_outlet_products(outlet_id: str, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    cat_ids = outlet.get("catalog_ids", []) or []
    if not cat_ids:
        return []
    items = await db.products.find(
        {"catalog_ids": {"$in": cat_ids}}, {"_id": 0}
    ).to_list(1000)
    return items

@api_router.patch("/outlets/{outlet_id}/catalogs")
async def assign_outlet_catalogs(outlet_id: str, body: AssignCatalogsRequest, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.outlets.update_one({"id": outlet_id}, {"$set": {"catalog_ids": body.catalog_ids}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Outlet not found")
    return {"ok": True}

@api_router.get("/outlets/{outlet_id}/orders", response_model=List[Order])
async def list_outlet_orders(outlet_id: str, user: dict = Depends(get_current_user)):
    query: dict = {"outlet_id": outlet_id}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    items = await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items

# ============ COMPANIES ============
@api_router.get("/companies", response_model=List[Company])
async def list_companies(user: dict = Depends(get_current_user)):
    items = await db.companies.find({}, {"_id": 0}).to_list(1000)
    return items

@api_router.get("/companies/with-stores")
async def list_companies_with_stores(user: dict = Depends(get_current_user)):
    companies = await db.companies.find({}, {"_id": 0}).to_list(1000)
    result = []
    for c in companies:
        stores = await db.outlets.find({"company_id": c["id"]}, {"_id": 0}).to_list(500)
        result.append({**c, "stores": stores, "store_count": len(stores)})
    # Also include unassigned outlets under a synthetic "Independent" group
    orphans = await db.outlets.find({"$or": [{"company_id": None}, {"company_id": {"$exists": False}}]}, {"_id": 0}).to_list(500)
    if orphans:
        result.append({
            "id": "_independent",
            "name": "Independent Outlets",
            "owner_name": "—",
            "contact_phone": "—",
            "headquarters": "—",
            "logo_url": None,
            "stores": orphans,
            "store_count": len(orphans),
        })
    return result

@api_router.post("/companies", response_model=Company)
async def create_company(c: CompanyCreate, user: dict = Depends(require_roles("admin", "manager"))):
    comp = Company(**c.dict())
    await db.companies.insert_one(comp.dict())
    return comp

@api_router.delete("/companies/{company_id}")
async def delete_company(company_id: str, user: dict = Depends(require_roles("admin"))):
    result = await db.companies.delete_one({"id": company_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    # Detach stores from this company
    await db.outlets.update_many({"company_id": company_id}, {"$set": {"company_id": None}})
    return {"ok": True}

# ============ CATALOGS ============
@api_router.get("/catalogs", response_model=List[Catalog])
async def list_catalogs(user: dict = Depends(get_current_user)):
    items = await db.catalogs.find({}, {"_id": 0}).to_list(1000)
    return items

@api_router.post("/catalogs", response_model=Catalog)
async def create_catalog(c: CatalogCreate, user: dict = Depends(require_roles("admin", "manager"))):
    cat = Catalog(**c.dict())
    await db.catalogs.insert_one(cat.dict())
    return cat

@api_router.delete("/catalogs/{catalog_id}")
async def delete_catalog(catalog_id: str, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.catalogs.delete_one({"id": catalog_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    # Detach from products/outlets
    await db.products.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    await db.outlets.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    return {"ok": True}

@api_router.patch("/catalogs/{catalog_id}/products")
async def assign_catalog_products(catalog_id: str, body: AssignProductsRequest, user: dict = Depends(require_roles("admin", "manager"))):
    cat = await db.catalogs.find_one({"id": catalog_id})
    if not cat:
        raise HTTPException(status_code=404, detail="Catalog not found")
    # Remove this catalog from all products first
    await db.products.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    # Add to selected products
    await db.products.update_many(
        {"id": {"$in": body.product_ids}},
        {"$addToSet": {"catalog_ids": catalog_id}}
    )
    return {"ok": True}

# ============ ORDERS ============
@api_router.get("/orders", response_model=List[Order])
async def list_orders(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    items = await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return items

@api_router.post("/orders", response_model=Order)
async def create_order(req: OrderCreate, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": req.outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    total = sum(item.quantity * item.price for item in req.items)
    order = Order(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        items=req.items, total=total
    )
    await db.orders.insert_one(order.dict())
    return order

@api_router.patch("/orders/{order_id}/status")
async def update_order_status(order_id: str, body: dict, user: dict = Depends(require_roles("manager", "admin"))):
    status = body.get("status")
    if status not in ["pending", "approved", "delivered", "rejected"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    result = await db.orders.update_one({"id": order_id}, {"$set": {"status": status}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"ok": True}

# ============ VISITS ============
@api_router.get("/visits", response_model=List[Visit])
async def list_visits(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    items = await db.visits.find(query, {"_id": 0}).sort("checked_in_at", -1).to_list(500)
    return items

@api_router.post("/visits", response_model=Visit)
async def create_visit(req: VisitCreate, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": req.outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    visit = Visit(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        latitude=req.latitude, longitude=req.longitude, notes=req.notes
    )
    await db.visits.insert_one(visit.dict())
    return visit

# ============ PLANOGRAM CHECKS ============
@api_router.post("/planogram-checks", response_model=PlanogramCheck)
async def create_planogram_check(req: PlanogramCheckCreate, user: dict = Depends(get_current_user)):
    if req.score not in ["good", "needs_improvement", "poor"]:
        raise HTTPException(status_code=400, detail="Invalid score")
    outlet = await db.outlets.find_one({"id": req.outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    planogram_name = None
    if req.planogram_id:
        plan = await db.planograms.find_one({"id": req.planogram_id}, {"_id": 0})
        if not plan:
            raise HTTPException(status_code=404, detail="Planogram not found")
        planogram_name = plan["name"]
    chk = PlanogramCheck(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        score=req.score, notes=req.notes,
        planogram_id=req.planogram_id, planogram_name=planogram_name,
    )
    await db.planogram_checks.insert_one(chk.dict())
    return chk

@api_router.get("/outlets/{outlet_id}/planogram-checks", response_model=List[PlanogramCheck])
async def list_outlet_planogram_checks(outlet_id: str, user: dict = Depends(get_current_user)):
    query: dict = {"outlet_id": outlet_id}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    items = await db.planogram_checks.find(query, {"_id": 0}).sort("checked_at", -1).to_list(200)
    return items

# ============ PLANOGRAMS ============
@api_router.get("/planograms", response_model=List[Planogram])
async def list_planograms(user: dict = Depends(get_current_user)):
    items = await db.planograms.find({}, {"_id": 0}).to_list(500)
    return items

@api_router.post("/planograms", response_model=Planogram)
async def create_planogram(p: PlanogramCreate, user: dict = Depends(require_roles("admin", "manager"))):
    plan = Planogram(**p.dict())
    await db.planograms.insert_one(plan.dict())
    return plan

@api_router.get("/outlets/{outlet_id}/planograms", response_model=List[Planogram])
async def list_outlet_planograms(outlet_id: str, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    ids = outlet.get("planogram_ids", []) or []
    if not ids:
        return []
    items = await db.planograms.find({"id": {"$in": ids}}, {"_id": 0}).to_list(200)
    return items

# ============ ATTENDANCE ============
@api_router.get("/attendance", response_model=List[Attendance])
async def list_attendance(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "sales_rep":
        query["user_id"] = user["id"]
    items = await db.attendance.find(query, {"_id": 0}).sort("timestamp", -1).to_list(500)
    return items

@api_router.post("/attendance", response_model=Attendance)
async def create_attendance(req: AttendanceCreate, user: dict = Depends(get_current_user)):
    if req.type not in ["check_in", "check_out"]:
        raise HTTPException(status_code=400, detail="Invalid type")
    att = Attendance(
        user_id=user["id"], user_name=user["name"],
        type=req.type, latitude=req.latitude, longitude=req.longitude
    )
    await db.attendance.insert_one(att.dict())
    return att

# ============ BEAT PLAN ============
@api_router.get("/beat-plan/today")
async def beat_plan_today(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    plan = await db.beat_plans.find_one({"sales_rep_id": user["id"], "date": today}, {"_id": 0})
    if not plan:
        return {"date": today, "outlets": []}
    outlets = await db.outlets.find({"id": {"$in": plan["outlet_ids"]}}, {"_id": 0}).to_list(100)
    return {"date": today, "outlets": outlets}

@api_router.get("/beat-plan/today/by-company")
async def beat_plan_today_by_company(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    plan = await db.beat_plans.find_one({"sales_rep_id": user["id"], "date": today}, {"_id": 0})
    if not plan or not plan.get("outlet_ids"):
        return {"date": today, "companies": []}
    outlets = await db.outlets.find({"id": {"$in": plan["outlet_ids"]}}, {"_id": 0}).to_list(100)
    # Group by company_id
    company_ids = list({o.get("company_id") for o in outlets if o.get("company_id")})
    companies = await db.companies.find({"id": {"$in": company_ids}}, {"_id": 0}).to_list(100) if company_ids else []
    by_company: dict = {c["id"]: {**c, "stores": []} for c in companies}
    orphans: List[dict] = []
    for o in outlets:
        cid = o.get("company_id")
        if cid and cid in by_company:
            by_company[cid]["stores"].append(o)
        else:
            orphans.append(o)
    result = list(by_company.values())
    if orphans:
        result.append({"id": "_independent", "name": "Independent Stores", "owner_name": "—", "contact_phone": "—", "headquarters": "—", "logo_url": None, "stores": orphans})
    for c in result:
        c["store_count"] = len(c["stores"])
    return {"date": today, "companies": result}

@api_router.post("/beat-plan", response_model=BeatPlan)
async def create_beat_plan(req: BeatPlanCreate, user: dict = Depends(require_roles("manager", "admin"))):
    await db.beat_plans.delete_many({"sales_rep_id": req.sales_rep_id, "date": req.date})
    plan = BeatPlan(**req.dict())
    await db.beat_plans.insert_one(plan.dict())
    return plan

# ============ ANALYTICS ============
@api_router.get("/analytics/summary")
async def analytics_summary(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    orders = await db.orders.find(query, {"_id": 0}).to_list(5000)
    total_revenue = sum(o["total"] for o in orders if o["status"] != "rejected")
    total_orders = len(orders)
    pending = len([o for o in orders if o["status"] == "pending"])
    approved = len([o for o in orders if o["status"] == "approved"])

    visit_query = {}
    if user["role"] == "sales_rep":
        visit_query["sales_rep_id"] = user["id"]
    visits_count = await db.visits.count_documents(visit_query)

    # Target hardcoded per user
    target = 100000.0
    # Top products
    product_totals = {}
    for o in orders:
        for it in o.get("items", []):
            k = it["product_name"]
            product_totals[k] = product_totals.get(k, 0) + it["quantity"] * it["price"]
    top_products = sorted(product_totals.items(), key=lambda x: -x[1])[:5]
    top_products = [{"name": n, "revenue": v} for n, v in top_products]

    return {
        "total_revenue": total_revenue,
        "total_orders": total_orders,
        "pending_orders": pending,
        "approved_orders": approved,
        "visits": visits_count,
        "target": target,
        "achievement_pct": round(min(100, (total_revenue / target) * 100), 1) if target > 0 else 0,
        "top_products": top_products
    }

@api_router.get("/analytics/team")
async def analytics_team(user: dict = Depends(require_roles("manager", "admin"))):
    reps = await db.users.find({"role": "sales_rep"}, {"_id": 0, "password_hash": 0}).to_list(500)
    results = []
    for rep in reps:
        orders = await db.orders.find({"sales_rep_id": rep["id"]}, {"_id": 0}).to_list(1000)
        revenue = sum(o["total"] for o in orders if o["status"] != "rejected")
        visits = await db.visits.count_documents({"sales_rep_id": rep["id"]})
        results.append({
            "id": rep["id"], "name": rep["name"], "email": rep["email"],
            "revenue": revenue, "orders": len(orders), "visits": visits
        })
    results.sort(key=lambda x: -x["revenue"])
    return {"reps": results}

# ============ USERS (admin) ============
@api_router.get("/users", response_model=List[UserOut])
async def list_users(user: dict = Depends(require_roles("admin", "manager"))):
    items = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return items

# ============ SEEDING ============
async def seed_data():
    # Admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@fmcg.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": admin_email, "name": "Admin User",
            "role": "admin", "password_hash": hash_password(admin_password),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat()
        })

    # Manager
    if not await db.users.find_one({"email": "manager@fmcg.com"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": "manager@fmcg.com", "name": "Sarah Manager",
            "role": "manager", "password_hash": hash_password("manager123"),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat()
        })

    # Sales Rep
    if not await db.users.find_one({"email": "rep@fmcg.com"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": "rep@fmcg.com", "name": "Raj Kumar",
            "role": "sales_rep", "password_hash": hash_password("rep12345"),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat()
        })

    # Products
    if await db.products.count_documents({}) == 0:
        sample_products = [
            {"sku": "CHP001", "name": "Lays Classic Salted 52g", "category": "Snacks", "price": 20.0, "stock": 500, "image_url": "https://images.unsplash.com/photo-1694101493127-eca6dfef5011?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Crispy classic salted potato chips"},
            {"sku": "CHP002", "name": "Kurkure Masala Munch 85g", "category": "Snacks", "price": 30.0, "stock": 300, "image_url": "https://images.unsplash.com/photo-1694101493127-eca6dfef5011?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Tangy masala flavored snacks"},
            {"sku": "BEV001", "name": "Coca-Cola 300ml Can", "category": "Beverages", "price": 40.0, "stock": 800, "image_url": "https://images.unsplash.com/photo-1696739696220-8d2e27465662?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Refreshing cola drink"},
            {"sku": "BEV002", "name": "Sprite 300ml Can", "category": "Beverages", "price": 40.0, "stock": 600, "image_url": "https://images.unsplash.com/photo-1696739696220-8d2e27465662?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Lemon-lime soda"},
            {"sku": "BEV003", "name": "Bisleri Water 1L", "category": "Beverages", "price": 20.0, "stock": 1000, "image_url": "https://images.unsplash.com/photo-1696739696220-8d2e27465662?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Packaged drinking water"},
            {"sku": "BIS001", "name": "Parle-G 100g", "category": "Biscuits", "price": 10.0, "stock": 1500, "image_url": "https://images.unsplash.com/photo-1694101493127-eca6dfef5011?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Glucose biscuits"},
            {"sku": "BIS002", "name": "Oreo Chocolate 120g", "category": "Biscuits", "price": 35.0, "stock": 450, "image_url": "https://images.unsplash.com/photo-1694101493127-eca6dfef5011?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Chocolate sandwich cookies"},
            {"sku": "CHO001", "name": "Dairy Milk Silk 60g", "category": "Chocolate", "price": 80.0, "stock": 200, "image_url": "https://images.unsplash.com/photo-1694101493127-eca6dfef5011?crop=entropy&cs=srgb&fm=jpg&w=400&q=80", "description": "Smooth milk chocolate"},
        ]
        for p in sample_products:
            prod = Product(**p)
            await db.products.insert_one(prod.dict())

    # Outlets
    if await db.outlets.count_documents({}) == 0:
        sample_outlets = [
            {"name": "Sharma Kirana Store", "owner_name": "Rajesh Sharma", "phone": "+91 9876543210", "address": "Shop 12, MG Road, Bangalore", "latitude": 12.9716, "longitude": 77.5946, "channel": "general_trade"},
            {"name": "FreshMart Supermarket", "owner_name": "Priya Nair", "phone": "+91 9876543211", "address": "Indiranagar 100ft Rd, Bangalore", "latitude": 12.9784, "longitude": 77.6408, "channel": "modern_trade"},
            {"name": "Quick Stop Cafe", "owner_name": "Arjun Mehta", "phone": "+91 9876543212", "address": "Koramangala 5th Block, Bangalore", "latitude": 12.9352, "longitude": 77.6245, "channel": "horeca"},
            {"name": "Daily Needs Store", "owner_name": "Sunita Reddy", "phone": "+91 9876543213", "address": "HSR Layout Sector 2, Bangalore", "latitude": 12.9121, "longitude": 77.6446, "channel": "general_trade"},
            {"name": "BigBasket Hub", "owner_name": "Kiran Rao", "phone": "+91 9876543214", "address": "Whitefield Main Rd, Bangalore", "latitude": 12.9698, "longitude": 77.7500, "channel": "modern_trade"},
            {"name": "Corner Grocery", "owner_name": "Mohammed Ali", "phone": "+91 9876543215", "address": "Jayanagar 4th Block, Bangalore", "latitude": 12.9250, "longitude": 77.5938, "channel": "general_trade"},
        ]
        for o in sample_outlets:
            outlet = Outlet(**o)
            await db.outlets.insert_one(outlet.dict())

    # Beat plan for rep today
    rep = await db.users.find_one({"email": "rep@fmcg.com"})
    if rep:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        existing = await db.beat_plans.find_one({"sales_rep_id": rep["id"], "date": today})
        if not existing:
            outlets = await db.outlets.find({}, {"_id": 0, "id": 1}).to_list(4)
            if outlets:
                plan = BeatPlan(sales_rep_id=rep["id"], date=today, outlet_ids=[o["id"] for o in outlets])
                await db.beat_plans.insert_one(plan.dict())

    # Catalogs (seed defaults idempotently — recreate any missing default channel)
    default_catalogs = [
        {"name": "General Trade", "channel": "general_trade", "description": "Kirana stores, mom-and-pop shops"},
        {"name": "Modern Trade", "channel": "modern_trade", "description": "Supermarkets, hypermarkets, chains"},
        {"name": "HORECA", "channel": "horeca", "description": "Hotels, restaurants, cafes"},
    ]
    cat_by_channel = {}
    for c in default_catalogs:
        existing = await db.catalogs.find_one({"channel": c["channel"]}, {"_id": 0})
        if existing:
            cat_by_channel[c["channel"]] = existing["id"]
        else:
            cat = Catalog(**c)
            await db.catalogs.insert_one(cat.dict())
            cat_by_channel[c["channel"]] = cat.id

    # Re-link outlets to their channel catalog if missing
    async for outlet in db.outlets.find({}):
        cid = cat_by_channel.get(outlet.get("channel", "general_trade"))
        current = outlet.get("catalog_ids") or []
        if cid and cid not in current:
            current = list({*current, cid})
            await db.outlets.update_one({"id": outlet["id"]}, {"$set": {"catalog_ids": current}})

    # Re-link products: premium SKUs → MT+HORECA only; others → all 3
    premium_skus = {"BIS002", "CHO001"}
    gt, mt, hr = cat_by_channel.get("general_trade"), cat_by_channel.get("modern_trade"), cat_by_channel.get("horeca")
    async for prod in db.products.find({}):
        target = [mt, hr] if prod["sku"] in premium_skus else [gt, mt, hr]
        target = [t for t in target if t]
        current = prod.get("catalog_ids") or []
        if set(current) != set(target):
            await db.products.update_one({"id": prod["id"]}, {"$set": {"catalog_ids": target}})

    # Ensure existing docs without catalog_ids field get an empty list (idempotent)
    await db.products.update_many({"catalog_ids": {"$exists": False}}, {"$set": {"catalog_ids": []}})
    await db.outlets.update_many({"catalog_ids": {"$exists": False}}, {"$set": {"catalog_ids": []}})
    await db.outlets.update_many({"planogram_ids": {"$exists": False}}, {"$set": {"planogram_ids": []}})

    # Planograms (seed once + assign to outlets if not yet assigned)
    if await db.planograms.count_documents({}) == 0:
        sample_planograms = [
            {"name": "Snacks Endcap Q1 2026", "category": "Snacks", "image_url": "https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=600&q=80", "description": "Premium endcap layout — Lays + Kurkure side-by-side"},
            {"name": "Snacks Mass Aisle", "category": "Snacks", "image_url": "https://images.unsplash.com/photo-1601598704991-eef6114775f9?w=600&q=80", "description": "Standard kirana shelf — value SKUs at eye level"},
            {"name": "Beverages Cooler Layout", "category": "Beverages", "image_url": "https://images.unsplash.com/photo-1581636625402-29b2a704ef13?w=600&q=80", "description": "Cans on shelf 2-3, 1L bottles on bottom shelf"},
            {"name": "Premium Biscuits Aisle", "category": "Biscuits", "image_url": "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=600&q=80", "description": "Oreo + Parle-G alternating; price strips on every facing"},
            {"name": "Checkout Chocolate Display", "category": "Chocolate", "image_url": "https://images.unsplash.com/photo-1623660053975-cf75a8be0908?w=600&q=80", "description": "Impulse-buy display near billing counter"},
        ]
        planogram_ids_by_name = {}
        for p in sample_planograms:
            plan = Planogram(**p)
            await db.planograms.insert_one(plan.dict())
            planogram_ids_by_name[p["name"]] = plan.id

        # Assign to outlets: GT gets mass+beverages; MT gets all 5; HORECA gets endcap+beverages+chocolate
        async for outlet in db.outlets.find({}):
            channel = outlet.get("channel", "general_trade")
            if channel == "modern_trade":
                ids = list(planogram_ids_by_name.values())
            elif channel == "horeca":
                ids = [planogram_ids_by_name["Snacks Endcap Q1 2026"], planogram_ids_by_name["Beverages Cooler Layout"], planogram_ids_by_name["Checkout Chocolate Display"]]
            else:  # general_trade
                ids = [planogram_ids_by_name["Snacks Mass Aisle"], planogram_ids_by_name["Beverages Cooler Layout"], planogram_ids_by_name["Premium Biscuits Aisle"]]
            await db.outlets.update_one({"id": outlet["id"]}, {"$set": {"planogram_ids": ids}})

    # Companies (seed 4 + map existing outlets if not assigned)
    if await db.companies.count_documents({}) == 0:
        sample_companies = [
            {"name": "ABC Retail Group", "owner_name": "Anil Bhatia", "contact_phone": "+91 9810000001", "headquarters": "MG Road, Bangalore"},
            {"name": "Metro Stores Pvt Ltd", "owner_name": "Meera Iyer", "contact_phone": "+91 9810000002", "headquarters": "Indiranagar, Bangalore"},
            {"name": "Sunrise Distributors", "owner_name": "Suresh Patel", "contact_phone": "+91 9810000003", "headquarters": "Koramangala, Bangalore"},
            {"name": "Bharat Mart Holdings", "owner_name": "Bhavana Rao", "contact_phone": "+91 9810000004", "headquarters": "HSR Layout, Bangalore"},
        ]
        company_ids: List[str] = []
        for c in sample_companies:
            comp = Company(**c)
            await db.companies.insert_one(comp.dict())
            company_ids.append(comp.id)
        # Distribute existing outlets across companies: 2 + 2 + 1 + 1
        all_outlets = await db.outlets.find({}, {"_id": 0, "id": 1}).sort("name", 1).to_list(100)
        plan = [(0, 2), (1, 2), (2, 1), (3, 1)]  # (company_index, count)
        idx = 0
        for ci, cnt in plan:
            for _ in range(cnt):
                if idx < len(all_outlets):
                    await db.outlets.update_one({"id": all_outlets[idx]["id"]}, {"$set": {"company_id": company_ids[ci]}})
                    idx += 1

    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.products.create_index("sku", unique=True)

@app.on_event("startup")
async def startup_event():
    await seed_data()

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
