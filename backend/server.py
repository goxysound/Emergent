"""FMCG Sales API — slim entry point. All endpoints live in routers/."""
from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import logging
from fastapi import FastAPI, APIRouter
from starlette.middleware.cors import CORSMiddleware

from db import client
from seed import seed_data
from routers import auth, products, catalogs, outlets, companies, orders, visits_attendance, planograms, beat_plan, analytics_users, questionnaires

app = FastAPI(title="FMCG Sales API")
api_router = APIRouter(prefix="/api")

# Wire all sub-routers under /api
for module in (
    auth, products, catalogs, outlets, companies, orders,
    visits_attendance, planograms, beat_plan, analytics_users, questionnaires,
):
    api_router.include_router(module.router)

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup_event():
    await seed_data()


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
