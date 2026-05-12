"""Beat-plan router."""
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import BeatPlan, BeatPlanCreate

router = APIRouter()


@router.get("/beat-plan/today")
async def beat_plan_today(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    plan = await db.beat_plans.find_one({"sales_rep_id": user["id"], "date": today}, {"_id": 0})
    if not plan:
        return {"date": today, "outlets": []}
    outlets = await db.outlets.find({"id": {"$in": plan["outlet_ids"]}}, {"_id": 0}).to_list(100)
    return {"date": today, "outlets": outlets}


@router.get("/beat-plan/today/by-company")
async def beat_plan_today_by_company(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    plan = await db.beat_plans.find_one({"sales_rep_id": user["id"], "date": today}, {"_id": 0})
    if not plan or not plan.get("outlet_ids"):
        return {"date": today, "companies": []}
    outlets = await db.outlets.find({"id": {"$in": plan["outlet_ids"]}}, {"_id": 0}).to_list(100)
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


@router.post("/beat-plan", response_model=BeatPlan)
async def create_beat_plan(req: BeatPlanCreate, user: dict = Depends(require_roles("manager", "admin"))):
    await db.beat_plans.delete_many({"sales_rep_id": req.sales_rep_id, "date": req.date})
    plan = BeatPlan(**req.dict())
    await db.beat_plans.insert_one(plan.dict())
    return plan
