"""Orders router."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Order, OrderCreate

router = APIRouter()


@router.get("/orders", response_model=List[Order])
async def list_orders(user: dict = Depends(get_current_user)):
    query: dict = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    return await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)


@router.post("/orders", response_model=Order)
async def create_order(req: OrderCreate, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": req.outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    total = sum(item.quantity * item.price for item in req.items)
    order = Order(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        items=req.items, total=total,
    )
    await db.orders.insert_one(order.dict())
    return order


@router.patch("/orders/{order_id}/status")
async def update_order_status(order_id: str, body: dict, user: dict = Depends(require_roles("manager", "admin"))):
    status = body.get("status")
    if status not in ["pending", "approved", "delivered", "rejected"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    result = await db.orders.update_one({"id": order_id}, {"$set": {"status": status}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"ok": True}
