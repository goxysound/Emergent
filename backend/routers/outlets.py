"""Outlets router — also exposes outlet-scoped sub-resources."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import (
    Outlet, OutletCreate, Product, Order, Planogram, PlanogramCheck,
    AssignCatalogsRequest, AssignPlanogramsRequest, AssignQuestionnairesRequest,
    Questionnaire,
)

router = APIRouter()


@router.get("/outlets", response_model=List[Outlet])
async def list_outlets(user: dict = Depends(get_current_user)):
    return await db.outlets.find({}, {"_id": 0}).to_list(1000)


@router.post("/outlets", response_model=Outlet)
async def create_outlet(o: OutletCreate, user: dict = Depends(require_roles("admin", "manager"))):
    outlet = Outlet(**o.dict())
    await db.outlets.insert_one(outlet.dict())
    return outlet


@router.get("/outlets/{outlet_id}/products", response_model=List[Product])
async def list_outlet_products(outlet_id: str, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    cat_ids = outlet.get("catalog_ids", []) or []
    if not cat_ids:
        return []
    return await db.products.find({"catalog_ids": {"$in": cat_ids}}, {"_id": 0}).to_list(1000)


@router.patch("/outlets/{outlet_id}/catalogs")
async def assign_outlet_catalogs(outlet_id: str, body: AssignCatalogsRequest, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.outlets.update_one({"id": outlet_id}, {"$set": {"catalog_ids": body.catalog_ids}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Outlet not found")
    return {"ok": True}


@router.patch("/outlets/{outlet_id}/planograms")
async def assign_outlet_planograms(outlet_id: str, body: AssignPlanogramsRequest, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.outlets.update_one({"id": outlet_id}, {"$set": {"planogram_ids": body.planogram_ids}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Outlet not found")
    return {"ok": True}


@router.patch("/outlets/{outlet_id}/questionnaires")
async def assign_outlet_questionnaires(outlet_id: str, body: AssignQuestionnairesRequest, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.outlets.update_one({"id": outlet_id}, {"$set": {"questionnaire_ids": body.questionnaire_ids}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Outlet not found")
    return {"ok": True}


@router.get("/outlets/{outlet_id}/questionnaires", response_model=List[Questionnaire])
async def list_outlet_questionnaires(outlet_id: str, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    ids = outlet.get("questionnaire_ids", []) or []
    if not ids:
        return []
    return await db.questionnaires.find({"id": {"$in": ids}}, {"_id": 0}).to_list(200)


@router.get("/outlets/{outlet_id}/orders", response_model=List[Order])
async def list_outlet_orders(outlet_id: str, user: dict = Depends(get_current_user)):
    query: dict = {"outlet_id": outlet_id}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    return await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.get("/outlets/{outlet_id}/planograms", response_model=List[Planogram])
async def list_outlet_planograms(outlet_id: str, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    ids = outlet.get("planogram_ids", []) or []
    if not ids:
        return []
    return await db.planograms.find({"id": {"$in": ids}}, {"_id": 0}).to_list(200)


@router.get("/outlets/{outlet_id}/planogram-checks", response_model=List[PlanogramCheck])
async def list_outlet_planogram_checks(outlet_id: str, user: dict = Depends(get_current_user)):
    query: dict = {"outlet_id": outlet_id}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    return await db.planogram_checks.find(query, {"_id": 0}).sort("checked_at", -1).to_list(200)
