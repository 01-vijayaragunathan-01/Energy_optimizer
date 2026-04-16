from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import os
import time
import logging
import requests
from optimizer import EnergyOptimizer
from data_simulator import BuildingDataSimulator

app = FastAPI(title="EcoSmart AI Engine — Company HQ", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

optimizer  = EnergyOptimizer()
simulator  = BuildingDataSimulator()
API_GATEWAY_URL = os.environ.get('API_GATEWAY_URL', 'http://localhost:3001').rstrip('/')

logging.basicConfig(level=logging.INFO, format='[AI-ENGINE] %(levelname)s %(message)s')
logger = logging.getLogger(__name__)
logger.info('API_GATEWAY_URL=%s', API_GATEWAY_URL)


def fetch_feedback_rules() -> list:
    url = f"{API_GATEWAY_URL}/api/feedback/rules"
    try:
        logger.info("Fetching feedback rules: %s", url)
        resp = requests.get(url, timeout=8)

        if resp.status_code >= 400:
            logger.warning(
                "Rules fetch failed: status=%s body=%s",
                resp.status_code,
                (resp.text or "")[:200],
            )
            return []

        data = resp.json()
        if isinstance(data, dict) and isinstance(data.get('rules'), list):
            rules = data['rules']
            logger.info("Rules fetched: count=%s", len(rules))
            return rules

        logger.warning("Rules response unexpected shape: %s", str(data)[:200])
        return []
    except requests.Timeout:
        logger.error("Rules fetch timeout (8s): %s", url)
        return []
    except Exception as e:
        logger.error("Rules fetch exception: %s", e)
        return []

# ─── Request Models ────────────────────────────────────────────────────────────
class OptimizeRequest(BaseModel):
    building_id:      str            = "HQ-TOWER-01"
    date:             Optional[str]  = None
    weather_forecast: Optional[List[dict]] = None
    force:            Optional[bool] = False

class ForecastRequest(BaseModel):
    zone_id:      str = "all"
    hours_ahead:  int = 24

class ValidateRequest(BaseModel):
    zone_id:        str = "all"
    hours_ahead:    int = 24
    pass_mape_pct:  float = 8.0

class AnomalyDetectRequest(BaseModel):
    zone_id:  str = "all"
    hours:    int = 72


class FeedbackAdjustRequest(BaseModel):
    zoneId: str
    adjustment: str
    votes: int
    current_setpoint: Optional[float] = None

# ─── LAYER 1: INGESTION — Health & Data Endpoints ─────────────────────────────
@app.get("/health")
def health():
    has_llm     = bool(os.environ.get("GEMINI_API_KEY", ""))
    has_weather = bool(os.environ.get("OPENWEATHER_API_KEY", ""))
    ow = simulator.fetch_openweather() if has_weather else None
    return {
        "status":         "ok",
        "engine":         "EcoSmart AI v2.0 — Company HQ Optimizer",
        "llm_mode":       "gemini" if has_llm else "fallback",
        "weather_mode":   "openweathermap" if ow else "simulated",
        "sklearn":        True,
        "location":       "Salem, Tamil Nadu",
        "base_temp_c":    34,
        "current_temp":   ow["temp_c"] if ow else None,
        "zone_count":     len(simulator.zones),
        "layers":         ["ingestion", "processing", "storage", "presentation"],
    }

# ─── Building data (Ingestion Layer) ──────────────────────────────────────────
@app.get("/api/building/live")
def get_live_data():
    """Real-time simulated sensor data for all zones"""
    return simulator.get_live_snapshot()

@app.get("/api/building/history")
def get_history(zone_id: str = "all", hours: int = 168):
    """Historical energy data (past N hours)"""
    return simulator.get_historical_data(zone_id, hours)

@app.get("/api/zones")
def get_zones():
    """All zone metadata for the company building"""
    return simulator.get_zones()

# ─── LAYER 2: PROCESSING — AI/ML Endpoints ───────────────────────────────────
@app.post("/api/optimize")
def optimize_schedule(req: OptimizeRequest):
    """Generate 24-hour optimized HVAC + lighting schedule with AI reasoning"""
    try:
        rules = fetch_feedback_rules()
        result = optimizer.generate_schedule(
            building_id=req.building_id,
            weather_forecast=req.weather_forecast,
            admin_rules=rules,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/feedback-adjust")
def feedback_adjust(req: FeedbackAdjustRequest):
    start = time.time()
    logger.info(
        "Feedback adjust request: zoneId=%s adjustment=%s votes=%s current_setpoint=%s",
        req.zoneId,
        req.adjustment,
        req.votes,
        req.current_setpoint,
    )

    try:
        if req.adjustment not in ("increase_temp", "decrease_temp"):
            logger.warning("Feedback adjust invalid adjustment: %s", req.adjustment)
            raise HTTPException(status_code=400, detail="adjustment must be increase_temp or decrease_temp")

        rules = fetch_feedback_rules()
        zone_rules = [r for r in rules if r.get('zoneId') == req.zoneId]
        logger.info("Feedback adjust applicable rules: %s", len(zone_rules))

        result = optimizer.llm.generate_feedback_adjustment(
            zone_id=req.zoneId,
            adjustment=req.adjustment,
            votes=req.votes,
            rules=zone_rules,
            current_setpoint=req.current_setpoint if req.current_setpoint is not None else 24.0,
        )

        elapsed_ms = (time.time() - start) * 1000
        new_sp = result.get('new_setpoint') if isinstance(result, dict) else None
        logger.info("Feedback adjust result: new_setpoint=%s elapsed_ms=%.1f", new_sp, elapsed_ms)

        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Feedback adjust failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/forecast")
def forecast_energy(req: ForecastRequest):
    """Predict energy consumption using scikit-learn with MAPE calculation"""
    try:
        result = optimizer.forecast_energy(
            zone_id=req.zone_id,
            hours_ahead=req.hours_ahead,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/validate")
def validate_accuracy(req: ValidateRequest):
    """Return a simple pass/fail accuracy validation summary for the judge view."""
    try:
        result = optimizer.forecast_energy(
            zone_id=req.zone_id,
            hours_ahead=req.hours_ahead,
        )

        overall = result.get("overall_mape_pct", 0)
        zone_forecasts = result.get("zone_forecasts", {}) or {}

        per_zone = []
        if isinstance(zone_forecasts, dict):
            for zid, z in zone_forecasts.items():
                if not isinstance(z, dict):
                    continue
                per_zone.append({
                    "zone_id": zid,
                    "zone_name": z.get("zone_name"),
                    "mape_pct": z.get("mape_pct"),
                })

        per_zone.sort(key=lambda x: (x.get("mape_pct") is None, -(x.get("mape_pct") or 0)))

        return {
            "building_id": result.get("building_id", "HQ-TOWER-01"),
            "zone_id": req.zone_id,
            "hours_ahead": req.hours_ahead,
            "overall_mape_pct": overall,
            "pass_mape_pct": req.pass_mape_pct,
            "pass": bool(overall <= req.pass_mape_pct),
            "model_type": result.get("model_type"),
            "training_data_hours": result.get("training_data_hours"),
            "generated_at": result.get("generated_at"),
            "per_zone": per_zone,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/anomaly-detect")
def detect_anomalies_explicit(req: AnomalyDetectRequest):
    """Run Z-score + Isolation Forest anomaly detection on latest data"""
    try:
        return simulator.detect_anomalies()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ─── Anomalies (auto-detection) ───────────────────────────────────────────────
@app.get("/api/anomalies")
def get_anomalies():
    """Combined Z-score + Isolation Forest anomaly detection"""
    return simulator.detect_anomalies()

# ─── KPIs ─────────────────────────────────────────────────────────────────────
@app.get("/api/kpis")
def get_kpis():
    """Building-wide KPIs: savings, MAPE, efficiency score"""
    return optimizer.calculate_kpis()

# ─── Weather ──────────────────────────────────────────────────────────────────
@app.get("/api/weather")
def get_weather():
    ow = simulator.fetch_openweather()
    if ow:
        return ow
    hour = __import__('datetime').datetime.now().hour
    return {
        "temp_c":      simulator._weather_temp(hour),
        "humidity":     65,
        "source":      "simulated",
        "description": "hot, clear (Salem simulation)",
        "city":        "Salem, Tamil Nadu",
    }

# ─── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)