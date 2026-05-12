"""Initial seed + idempotent data migration for FMCG Sales DB."""
import os
import uuid
from datetime import datetime, timezone
from typing import List
from db import db
from auth_deps import hash_password
from models import Catalog, Planogram, Company, Product, Outlet, BeatPlan


async def seed_data():
    # Users
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@fmcg.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": admin_email, "name": "Admin User",
            "role": "admin", "password_hash": hash_password(admin_password),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat(),
        })
    if not await db.users.find_one({"email": "manager@fmcg.com"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": "manager@fmcg.com", "name": "Sarah Manager",
            "role": "manager", "password_hash": hash_password("manager123"),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat(),
        })
    if not await db.users.find_one({"email": "rep@fmcg.com"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": "rep@fmcg.com", "name": "Raj Kumar",
            "role": "sales_rep", "password_hash": hash_password("rep12345"),
            "manager_id": None, "created_at": datetime.now(timezone.utc).isoformat(),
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
        if not await db.beat_plans.find_one({"sales_rep_id": rep["id"], "date": today}):
            outlets = await db.outlets.find({}, {"_id": 0, "id": 1}).to_list(4)
            if outlets:
                plan = BeatPlan(sales_rep_id=rep["id"], date=today, outlet_ids=[o["id"] for o in outlets])
                await db.beat_plans.insert_one(plan.dict())

    # Catalogs (idempotent by channel)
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

    # Re-link outlets to channel catalog
    async for outlet in db.outlets.find({}):
        cid = cat_by_channel.get(outlet.get("channel", "general_trade"))
        current = outlet.get("catalog_ids") or []
        if cid and cid not in current:
            current = list({*current, cid})
            await db.outlets.update_one({"id": outlet["id"]}, {"$set": {"catalog_ids": current}})

    # Re-link products
    premium_skus = {"BIS002", "CHO001"}
    gt, mt, hr = cat_by_channel.get("general_trade"), cat_by_channel.get("modern_trade"), cat_by_channel.get("horeca")
    async for prod in db.products.find({}):
        target = [mt, hr] if prod["sku"] in premium_skus else [gt, mt, hr]
        target = [t for t in target if t]
        current = prod.get("catalog_ids") or []
        if set(current) != set(target):
            await db.products.update_one({"id": prod["id"]}, {"$set": {"catalog_ids": target}})

    await db.products.update_many({"catalog_ids": {"$exists": False}}, {"$set": {"catalog_ids": []}})
    await db.outlets.update_many({"catalog_ids": {"$exists": False}}, {"$set": {"catalog_ids": []}})
    await db.outlets.update_many({"planogram_ids": {"$exists": False}}, {"$set": {"planogram_ids": []}})

    # Planograms
    if await db.planograms.count_documents({}) == 0:
        sample_planograms = [
            {"name": "Snacks Endcap Q1 2026", "category": "Snacks", "image_url": "https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=600&q=80", "description": "Premium endcap layout — Lays + Kurkure side-by-side"},
            {"name": "Snacks Mass Aisle", "category": "Snacks", "image_url": "https://images.unsplash.com/photo-1601598704991-eef6114775f9?w=600&q=80", "description": "Standard kirana shelf — value SKUs at eye level"},
            {"name": "Beverages Cooler Layout", "category": "Beverages", "image_url": "https://images.unsplash.com/photo-1581636625402-29b2a704ef13?w=600&q=80", "description": "Cans on shelf 2-3, 1L bottles on bottom shelf"},
            {"name": "Premium Biscuits Aisle", "category": "Biscuits", "image_url": "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=600&q=80", "description": "Oreo + Parle-G alternating; price strips on every facing"},
            {"name": "Checkout Chocolate Display", "category": "Chocolate", "image_url": "https://images.unsplash.com/photo-1623660053975-cf75a8be0908?w=600&q=80", "description": "Impulse-buy display near billing counter"},
        ]
        names_to_ids = {}
        for p in sample_planograms:
            plan = Planogram(**p)
            await db.planograms.insert_one(plan.dict())
            names_to_ids[p["name"]] = plan.id

        async for outlet in db.outlets.find({}):
            channel = outlet.get("channel", "general_trade")
            if channel == "modern_trade":
                ids = list(names_to_ids.values())
            elif channel == "horeca":
                ids = [names_to_ids["Snacks Endcap Q1 2026"], names_to_ids["Beverages Cooler Layout"], names_to_ids["Checkout Chocolate Display"]]
            else:
                ids = [names_to_ids["Snacks Mass Aisle"], names_to_ids["Beverages Cooler Layout"], names_to_ids["Premium Biscuits Aisle"]]
            await db.outlets.update_one({"id": outlet["id"]}, {"$set": {"planogram_ids": ids}})

    # Companies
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
        all_outlets = await db.outlets.find({}, {"_id": 0, "id": 1}).sort("name", 1).to_list(100)
        plan = [(0, 2), (1, 2), (2, 1), (3, 1)]
        idx = 0
        for ci, cnt in plan:
            for _ in range(cnt):
                if idx < len(all_outlets):
                    await db.outlets.update_one({"id": all_outlets[idx]["id"]}, {"$set": {"company_id": company_ids[ci]}})
                    idx += 1

    await db.users.create_index("email", unique=True)
    await db.products.create_index("sku", unique=True)
