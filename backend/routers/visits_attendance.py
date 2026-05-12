"""Visits & Attendance routers."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user
from models import Visit, VisitCreate, Attendance, AttendanceCreate

router = APIRouter()


@router.get("/visits", response_model=List[Visit])
async def list_visits(user: dict = Depends(get_current_user)):
    query: dict = {}
    if user["role"] == "sales_rep":
        query["sales_rep_id"] = user["id"]
    return await db.visits.find(query, {"_id": 0}).sort("checked_in_at", -1).to_list(500)


@router.post("/visits", response_model=Visit)
async def create_visit(req: VisitCreate, user: dict = Depends(get_current_user)):
    outlet = await db.outlets.find_one({"id": req.outlet_id}, {"_id": 0})
    if not outlet:
        raise HTTPException(status_code=404, detail="Outlet not found")
    visit = Visit(
        outlet_id=outlet["id"], outlet_name=outlet["name"],
        sales_rep_id=user["id"], sales_rep_name=user["name"],
        latitude=req.latitude, longitude=req.longitude, notes=req.notes,
    )
    await db.visits.insert_one(visit.dict())
    return visit


@router.get("/attendance", response_model=List[Attendance])
async def list_attendance(user: dict = Depends(get_current_user)):
    query: dict = {}
    if user["role"] == "sales_rep":
        query["user_id"] = user["id"]
    return await db.attendance.find(query, {"_id": 0}).sort("timestamp", -1).to_list(500)


@router.post("/attendance", response_model=Attendance)
async def create_attendance(req: AttendanceCreate, user: dict = Depends(get_current_user)):
    if req.type not in ["check_in", "check_out"]:
        raise HTTPException(status_code=400, detail="Invalid type")
    att = Attendance(
        user_id=user["id"], user_name=user["name"],
        type=req.type, latitude=req.latitude, longitude=req.longitude,
    )
    await db.attendance.insert_one(att.dict())
    return att
