from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.routes.geo import router as geo_router
from backend.routes.pan_india_router import pan_india_router
from backend.routes.climate_discovery import discovery_router

app = FastAPI(
    title="MicroClimate AI — Geospatial Climate Intelligence API",
    version="1.0.0",
    description="SIH26074 (Ministry of Earth Sciences · Group G36) National & Sub-State Climate API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pan_india_router, prefix="/api")
app.include_router(discovery_router, prefix="/api")
app.include_router(geo_router, prefix="/api")
