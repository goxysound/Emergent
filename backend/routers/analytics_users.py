"""Analytics + users router."""
from typing import List
from fastapi import APIRouter, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import UserOut

router = APIRouter()


@router.get("/analytics/summary")
async def analytics_summary(user: dict = Depends(get_current_user)):
    query: dict = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    orders = await db.orders.find(query, {"_id": 0}).to_list(5000)
    total_revenue = sum(o["total"] for o in orders if o["status"] != "rejected")
    total_orders = len(orders)
    pending = len([o for o in orders if o["status"] == "pending"])
    approved = len([o for o in orders if o["status"] == "approved"])

    visit_query: dict = {}
    if user["role"] == "sales_rep":
        visit_query["sales_rep_id"] = user["id"]
    visits_count = await db.visits.count_documents(visit_query)

    target = 100000.0
    product_totals: dict = {}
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
        "top_products": top_products,
    }


@router.get("/analytics/team")
async def analytics_team(user: dict = Depends(require_roles("manager", "admin"))):
    reps = await db.users.find({"role": "sales_rep"}, {"_id": 0, "password_hash": 0}).to_list(500)
    results = []
    for rep in reps:
        orders = await db.orders.find({"sales_rep_id": rep["id"]}, {"_id": 0}).to_list(1000)
        revenue = sum(o["total"] for o in orders if o["status"] != "rejected")
        visits = await db.visits.count_documents({"sales_rep_id": rep["id"]})
        results.append({
            "id": rep["id"], "name": rep["name"], "email": rep["email"],
            "revenue": revenue, "orders": len(orders), "visits": visits,
        })
    results.sort(key=lambda x: -x["revenue"])
    return {"reps": results}


@router.get("/users", response_model=List[UserOut])
async def list_users(user: dict = Depends(require_roles("admin", "manager"))):
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
