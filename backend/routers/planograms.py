"""Planograms & planogram checks router."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Planogram, PlanogramCreate, PlanogramCheck, PlanogramCheckCreate

router = APIRouter()


@router.get("/planograms", response_model=List[Planogram])
async def list_planograms(user: dict = Depends(get_current_user)):
    return await db.planograms.find({}, {"_id": 0}).to_list(500)


@router.post("/planograms", response_model=Planogram)
async def create_planogram(p: PlanogramCreate, user: dict = Depends(require_roles("admin", "manager"))):
    plan = Planogram(**p.dict())
    await db.planograms.insert_one(plan.dict())
    return plan


@router.delete("/planograms/{planogram_id}")
async def delete_planogram(planogram_id: str, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.planograms.delete_one({"id": planogram_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    await db.outlets.update_many({}, {"$pull": {"planogram_ids": planogram_id}})
    return {"ok": True}


@router.post("/planogram-checks", response_model=PlanogramCheck)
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
    questionnaire_name = None
    if req.questionnaire_id:
        q = await db.questionnaires.find_one({"id": req.questionnaire_id}, {"_id": 0})
        if not q:
            raise HTTPException(status_code=404, detail="Questionnaire not found")
        questionnaire_name = q["name"]
    chk = PlanogramCheck(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        score=req.score, notes=req.notes,
        planogram_id=req.planogram_id, planogram_name=planogram_name,
        photo_base64=req.photo_base64,
        questionnaire_id=req.questionnaire_id, questionnaire_name=questionnaire_name,
        answers=req.answers or [],
    )
    await db.planogram_checks.insert_one(chk.dict())
    return chk
