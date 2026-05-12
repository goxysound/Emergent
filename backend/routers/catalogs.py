"""Catalogs router."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Catalog, CatalogCreate, AssignProductsRequest

router = APIRouter()


@router.get("/catalogs", response_model=List[Catalog])
async def list_catalogs(user: dict = Depends(get_current_user)):
    return await db.catalogs.find({}, {"_id": 0}).to_list(1000)


@router.post("/catalogs", response_model=Catalog)
async def create_catalog(c: CatalogCreate, user: dict = Depends(require_roles("admin", "manager"))):
    cat = Catalog(**c.dict())
    await db.catalogs.insert_one(cat.dict())
    return cat


@router.delete("/catalogs/{catalog_id}")
async def delete_catalog(catalog_id: str, user: dict = Depends(require_roles("admin", "manager"))):
    result = await db.catalogs.delete_one({"id": catalog_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    await db.products.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    await db.outlets.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    return {"ok": True}


@router.patch("/catalogs/{catalog_id}/products")
async def assign_catalog_products(catalog_id: str, body: AssignProductsRequest, user: dict = Depends(require_roles("admin", "manager"))):
    cat = await db.catalogs.find_one({"id": catalog_id})
    if not cat:
        raise HTTPException(status_code=404, detail="Catalog not found")
    await db.products.update_many({}, {"$pull": {"catalog_ids": catalog_id}})
    await db.products.update_many(
        {"id": {"$in": body.product_ids}},
        {"$addToSet": {"catalog_ids": catalog_id}},
    )
    return {"ok": True}
