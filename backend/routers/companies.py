"""Companies router."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Company, CompanyCreate

router = APIRouter()


@router.get("/companies", response_model=List[Company])
async def list_companies(user: dict = Depends(get_current_user)):
    return await db.companies.find({}, {"_id": 0}).to_list(1000)


@router.get("/companies/with-stores")
async def list_companies_with_stores(user: dict = Depends(get_current_user)):
    companies = await db.companies.find({}, {"_id": 0}).to_list(1000)
    result = []
    for c in companies:
        stores = await db.outlets.find({"company_id": c["id"]}, {"_id": 0}).to_list(500)
        result.append({**c, "stores": stores, "store_count": len(stores)})
    orphans = await db.outlets.find({"$or": [{"company_id": None}, {"company_id": {"$exists": False}}]}, {"_id": 0}).to_list(500)
    if orphans:
        result.append({
            "id": "_independent", "name": "Independent Outlets", "owner_name": "—",
            "contact_phone": "—", "headquarters": "—", "logo_url": None,
            "stores": orphans, "store_count": len(orphans),
        })
    return result


@router.post("/companies", response_model=Company)
async def create_company(c: CompanyCreate, user: dict = Depends(require_roles("admin", "manager"))):
    comp = Company(**c.dict())
    await db.companies.insert_one(comp.dict())
    return comp


@router.delete("/companies/{company_id}")
async def delete_company(company_id: str, user: dict = Depends(require_roles("admin"))):
    result = await db.companies.delete_one({"id": company_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    await db.outlets.update_many({"company_id": company_id}, {"$set": {"company_id": None}})
    return {"ok": True}
