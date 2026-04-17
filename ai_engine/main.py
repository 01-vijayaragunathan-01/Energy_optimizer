from dotenv import load_dotenv

load_dotenv()

import logging
import os
import time
from datetime import datetime

import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ai_engine.data_simulator import BuildingDataSimulator
from ai_engine.optimizer import EnergyOptimizer

app = FastAPI(title="EcoSmart AI Engine — Company HQ", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

optimizer = EnergyOptimizer()
simulator = BuildingDataSimulator()
API_GATEWAY_URL = os.environ.get("API_GATEWAY_URL", "http://localhost:3001").rstrip("/")

logging.basicConfig(level=logging.INFO, format="[AI-ENGINE] %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


def fetch_feedback_rules() -> list:
    url = f"{API_GATEWAY_URL}/api/feedback/rules"
    try:
        response = requests.get(url, timeout=8)
        if response.status_code >= 400:
            return []
        data = response.json()
        return data.get("rules", []) if isinstance(data, dict) else []
    except Exception:
        return []


class OptimizeRequest(BaseModel):
    building_id: str = "HQ-TOWER-01"
    target_temp_min: float = 22.0
    target_temp_max: float = 25.0
    occupancy_override: float | None = None
    tariff: float = 8.5
    prioritize_comfort: bool = False
    weather_condition: str = "Clear"
    hvac_efficiency: float = 1.0
    lighting_auto: bool = True
    schedule_type: str = "Weekday"
    force: bool = False


class ForecastRequest(BaseModel):
    zone_id: str = "all"
    hours_ahead: int = 24


class ValidateRequest(BaseModel):
    zone_id: str = "all"
    hours_ahead: int = 24
    pass_mape_pct: float = 8.0


class AnomalyDetectRequest(BaseModel):
    zone_id: str = "all"
    hours: int = 72


class FeedbackAdjustRequest(BaseModel):
    zoneId: str
    adjustment: str
    votes: int
    current_setpoint: float | None = None


class SimulateRequest(BaseModel):
    building_id: str = "HQ-TOWER-01"
    outdoor_temp: float | None = None
    occupancy: float | None = None
    tariff: float = 8.5
    hour: int | None = None
    weather_condition: str = "Clear"
    hvac_efficiency: float = 1.0
    lighting_auto: bool = True
    schedule_type: str = "Weekday"
    target_temp_min: float = 22.0
    target_temp_max: float = 25.0
    prioritize_comfort: bool = False


@app.get("/health")
def health():
    has_llm = bool(os.environ.get("GEMINI_API_KEY", ""))
    has_weather = bool(os.environ.get("OPENWEATHER_API_KEY", ""))
    weather = simulator.fetch_openweather() if has_weather else None
    return {
        "status": "ok",
        "engine": "EcoSmart AI v3.0",
        "llm_mode": "gemini" if has_llm else "fallback",
        "weather_mode": "openweathermap" if weather else "simulated",
        "sklearn": True,
        "location": "Salem, Tamil Nadu",
        "zone_count": len(simulator.zones),
        "current_temp": weather["temp_c"] if weather else None,
        "layers": ["ingestion", "processing", "storage", "presentation"],
    }


@app.get("/api/building/live")
def get_live_data():
    return simulator.get_live_snapshot()


@app.get("/api/building/history")
def get_history(zone_id: str = "all", hours: int = 168):
    return simulator.get_historical_data(zone_id, hours)


@app.get("/api/zones")
def get_zones():
    return simulator.get_zones()


@app.post("/api/optimize")
def optimize_schedule(req: OptimizeRequest):
    try:
        rules = fetch_feedback_rules()
        return optimizer.generate_schedule(
            building_id=req.building_id,
            admin_rules=rules,
            target_temp_min=req.target_temp_min,
            target_temp_max=req.target_temp_max,
            occupancy_override=req.occupancy_override,
            tariff=req.tariff,
            prioritize_comfort=req.prioritize_comfort,
            weather_condition=req.weather_condition,
            hvac_efficiency=req.hvac_efficiency,
            lighting_auto=req.lighting_auto,
            schedule_type=req.schedule_type,
        )
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/simulate")
def simulate(req: SimulateRequest):
    try:
        return optimizer.simulate(
            building_id=req.building_id,
            outdoor_temp_override=req.outdoor_temp,
            occupancy_override=req.occupancy,
            tariff=req.tariff,
            hour_of_day=req.hour,
            weather_condition=req.weather_condition,
            hvac_efficiency=req.hvac_efficiency,
            lighting_auto=req.lighting_auto,
            schedule_type=req.schedule_type,
            target_temp_min=req.target_temp_min,
            target_temp_max=req.target_temp_max,
            prioritize_comfort=req.prioritize_comfort,
        )
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/feedback-adjust")
def feedback_adjust(req: FeedbackAdjustRequest):
    start = time.time()
    try:
        rules = fetch_feedback_rules()
        zone_rules = [rule for rule in rules if rule.get("zoneId") == req.zoneId]
        result = optimizer.llm.generate_feedback_adjustment(
            zone_id=req.zoneId,
            adjustment=req.adjustment,
            votes=req.votes,
            rules=zone_rules,
            current_setpoint=req.current_setpoint if req.current_setpoint is not None else 24.0,
        )
        logger.info("Feedback adjustment completed in %.1fms", (time.time() - start) * 1000)
        return result
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/api/forecast")
def forecast_energy(req: ForecastRequest):
    try:
        return optimizer.forecast_energy(zone_id=req.zone_id, hours_ahead=req.hours_ahead)
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/api/validate")
def validate_accuracy(req: ValidateRequest):
    try:
        result = optimizer.forecast_energy(zone_id=req.zone_id, hours_ahead=req.hours_ahead)
        per_zone = []
        for zone_id, details in (result.get("zone_forecasts") or {}).items():
            per_zone.append({
                "zone_id": zone_id,
                "zone_name": details.get("zone_name"),
                "mape_pct": details.get("mape_pct"),
                "mae_kwh": details.get("mae_kwh"),
                "rmse_kwh": details.get("rmse_kwh"),
            })

        per_zone.sort(key=lambda item: (item.get("mape_pct") is None, -(item.get("mape_pct") or 0)))
        return {
            "building_id": result.get("building_id", "HQ-TOWER-01"),
            "zone_id": req.zone_id,
            "hours_ahead": req.hours_ahead,
            "overall_mape_pct": result.get("overall_mape_pct", 0),
            "overall_mae_kwh": result.get("overall_mae_kwh", 0),
            "overall_rmse_kwh": result.get("overall_rmse_kwh", 0),
            "pass_mape_pct": req.pass_mape_pct,
            "pass": bool(result.get("overall_mape_pct", 0) <= req.pass_mape_pct),
            "model_type": result.get("model_type"),
            "training_data_hours": result.get("training_data_hours"),
            "generated_at": result.get("generated_at"),
            "per_zone": per_zone,
        }
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.post("/api/anomaly-detect")
@app.post("/detect-anomalies")
def detect_anomalies_explicit(req: AnomalyDetectRequest):
    try:
        return simulator.detect_anomalies()
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@app.get("/api/anomalies")
def get_anomalies():
    return simulator.detect_anomalies()


@app.get("/api/kpis")
def get_kpis():
    return optimizer.calculate_kpis()


@app.get("/api/weather")
def get_weather():
    weather = simulator.fetch_openweather()
    forecast = []
    for hour in range(24):
        temp = simulator._weather_temp(hour)
        forecast.append({
            "hour": hour,
            "temp": temp,
            "humidity": 65,
            "condition": "Clear" if temp < 36 else "Extreme Heat",
        })

    if weather:
        weather["forecast"] = forecast
        return weather

    return {
        "temp_c": simulator._weather_temp(datetime.now().hour),
        "humidity": 65,
        "source": "simulated",
        "description": "hot, clear (Salem simulation)",
        "city": "Salem, Tamil Nadu",
        "forecast": forecast,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("ai_engine.main:app", host="0.0.0.0", port=8000, reload=True)
