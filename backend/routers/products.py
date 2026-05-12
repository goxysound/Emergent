"""Products router."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Product, ProductCreate

router = APIRouter()


@router.get("/products", response_model=List[Product])
async def list_products(user: dict = Depends(get_current_user)):
    return await db.products.find({}, {"_id": 0}).to_list(1000)


@router.post("/products", response_model=Product)
async def create_product(p: ProductCreate, user: dict = Depends(require_roles("admin"))):
    prod = Product(**p.dict())
    await db.products.insert_one(prod.dict())
    return prod


@router.delete("/products/{product_id}")
async def delete_product(product_id: str, user: dict = Depends(require_roles("admin"))):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}
