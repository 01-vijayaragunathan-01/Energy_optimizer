import math
import os
import random
import requests as http_requests
import numpy as np
from datetime import datetime, timedelta
from typing import List, Dict

try:
    from sklearn.ensemble import IsolationForest
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False

OPENWEATHER_KEY = os.environ.get('OPENWEATHER_API_KEY', '')
SALEM_LAT = 11.6543
SALEM_LON = 78.1460

# ─── Company HQ Building — 8 Zones ────────────────────────────────────────────
ZONES = [
    {"id": "Z1", "name": "Open Office Floor 1",   "area_sqft": 4200, "floor": 1, "max_occupancy": 120, "type": "office",     "sensors": ["SENS-OF1-T","SENS-OF1-H","SENS-OF1-O"]},
    {"id": "Z2", "name": "Seminar Hall",           "area_sqft": 1800, "floor": 2, "max_occupancy": 80,  "type": "seminar",    "sensors": ["SENS-SH1-T","SENS-SH1-O"]},
    {"id": "Z3", "name": "Server Room",            "area_sqft": 600,  "floor": 0, "max_occupancy": 5,   "type": "server",     "sensors": ["SENS-SR1-T","SENS-SR1-H","SENS-SR1-P"]},
    {"id": "Z4", "name": "Executive Cabin Wing",   "area_sqft": 2100, "floor": 3, "max_occupancy": 15,  "type": "executive",  "sensors": ["SENS-EX1-T","SENS-EX1-O"]},
    {"id": "Z5", "name": "Cafeteria",              "area_sqft": 2400, "floor": 1, "max_occupancy": 150, "type": "cafeteria",  "sensors": ["SENS-CA1-T","SENS-CA1-H","SENS-CA1-O"]},
    {"id": "Z6", "name": "Reception & Lobby",      "area_sqft": 1200, "floor": 0, "max_occupancy": 40,  "type": "reception",  "sensors": ["SENS-RL1-T","SENS-RL1-O"]},
    {"id": "Z7", "name": "Restrooms & Common Area","area_sqft": 800,  "floor": 0, "max_occupancy": 20,  "type": "restroom",   "sensors": ["SENS-RC1-T","SENS-RC1-H"]},
    {"id": "Z8", "name": "Parking Basement",       "area_sqft": 5000, "floor": -1,"max_occupancy": 0,   "type": "parking",    "sensors": ["SENS-PK1-T","SENS-PK1-V"]},
]


class BuildingDataSimulator:

    def __init__(self):
        self.zones = ZONES
        random.seed(42)
        self._weather_cache = None
        self._weather_cached_at = None

    def get_zones(self):
        return self.zones

    # ── Weather ────────────────────────────────────────────────────────────────
    def fetch_openweather(self) -> dict | None:
        """Fetch real weather from OpenWeatherMap. Returns dict or None."""
        if not OPENWEATHER_KEY:
            return None
        # Cache for 30 minutes
        if (self._weather_cache and self._weather_cached_at and
                (datetime.now() - self._weather_cached_at).seconds < 1800):
            return self._weather_cache
        try:
            url = (
                f"https://api.openweathermap.org/data/2.5/weather"
                f"?lat={SALEM_LAT}&lon={SALEM_LON}"
                f"&appid={OPENWEATHER_KEY}&units=metric"
            )
            r = http_requests.get(url, timeout=5)
            r.raise_for_status()
            data = r.json()
            result = {
                "temp_c":       round(data["main"]["temp"], 1),
                "feels_like":   round(data["main"]["feels_like"], 1),
                "humidity":     data["main"]["humidity"],
                "description":  data["weather"][0]["description"],
                "source":       "openweathermap",
                "city":         "Salem, Tamil Nadu",
            }
            self._weather_cache = result
            self._weather_cached_at = datetime.now()
            return result
        except Exception as e:
            print(f"[WEATHER] OpenWeatherMap failed: {e}")
            return None

    def get_current_outdoor_temp(self, hour: int) -> tuple:
        """Returns (temp_c, source). Uses OWM if available, else physics sim."""
        ow = self.fetch_openweather()
        if ow:
            return ow["temp_c"], "openweathermap"
        return self._weather_temp(hour), "simulated"

    # ── Occupancy patterns per zone type ──────────────────────────────────────
    def _occupancy_factor(self, zone: dict, hour: int, weekday: int) -> float:
        is_weekend = weekday >= 5
        ztype = zone["type"]

        if ztype == "office":
            if is_weekend: return 0.02
            if 8 <= hour <= 9:   return 0.3 + (hour - 8) * 0.5
            if 9 <= hour <= 12:  return 0.85 + random.uniform(-0.05, 0.05)
            if 12 <= hour <= 13: return 0.55  # lunch break
            if 13 <= hour <= 17: return 0.80 + random.uniform(-0.08, 0.08)
            if 17 <= hour <= 19: return max(0, 0.8 - (hour - 17) * 0.35)
            return 0.02

        elif ztype == "seminar":
            if is_weekend: return 0.0
            # Scheduled sessions: 10-12, 14-16
            if 10 <= hour < 12:  return 0.75 + random.uniform(-0.1, 0.1)
            if 14 <= hour < 16:  return 0.65 + random.uniform(-0.1, 0.1)
            return 0.05 if 8 <= hour <= 18 else 0.0

        elif ztype == "server":
            # 24/7 — no people, but always cooling
            return 0.95 + random.uniform(-0.02, 0.02)

        elif ztype == "executive":
            if is_weekend: return 0.0
            if 9 <= hour <= 12:  return 0.70 + random.uniform(-0.1, 0.1)
            if 13 <= hour <= 18: return 0.60 + random.uniform(-0.1, 0.1)
            if 12 <= hour <= 13: return 0.30  # lunch
            return 0.05 if 8 <= hour <= 19 else 0.0

        elif ztype == "cafeteria":
            if is_weekend: return 0.05
            if 7 <= hour <= 9:   return 0.35  # breakfast
            if 12 <= hour <= 13: return 0.90 + random.uniform(-0.05, 0.05)  # lunch peak
            if 13 <= hour <= 14: return 0.60  # late lunch
            if 16 <= hour <= 17: return 0.30  # tea time
            return 0.05 if 8 <= hour <= 18 else 0.0

        elif ztype == "reception":
            if is_weekend: return 0.05
            if 8 <= hour <= 10:  return 0.7   # morning rush
            if 10 <= hour <= 17: return 0.40 + random.uniform(-0.1, 0.1)
            if 17 <= hour <= 19: return 0.55  # evening rush
            return 0.05 if 7 <= hour <= 20 else 0.0

        elif ztype == "restroom":
            # Always some baseline usage during working hours
            if is_weekend: return 0.10
            if 8 <= hour <= 18:  return 0.30 + random.uniform(-0.05, 0.05)
            return 0.10

        elif ztype == "parking":
            # Cars present during work hours, minimal HVAC
            if is_weekend: return 0.05
            if 8 <= hour <= 18:  return 0.70 + random.uniform(-0.1, 0.1)
            return 0.10

        return 0.1

    # ── HVAC physics ───────────────────────────────────────────────────────────
    def _base_hvac_kw(self, zone: dict, hour: int, temp_c: float, occ_factor: float) -> float:
        """ASHRAE Q = UA*(Tin-Tout) + occupant_heat + solar_gain"""
        area        = zone["area_sqft"] * 0.0929  # sq meters
        U_val       = 0.35
        perimeter_m = math.sqrt(area) * 4
        height_m    = 3.5
        envelope_kw = U_val * perimeter_m * height_m * abs(22 - temp_c) / 1000
        occupants   = zone["max_occupancy"] * occ_factor
        occupant_kw = occupants * 100 / 1000
        solar_factor= max(0, math.sin(math.pi * (hour - 6) / 12)) if 6 <= hour <= 18 else 0
        solar_kw    = area * 0.08 * solar_factor
        equip_kw    = area * 0.015 * occ_factor

        # Server room — constant high load
        if zone["type"] == "server":
            return area * 0.45

        # Parking — ventilation fans only, minimal HVAC
        if zone["type"] == "parking":
            return max(0.3, area * 0.005 * (1 + occ_factor))

        # Restrooms — exhaust fans + minimal conditioning
        if zone["type"] == "restroom":
            return max(0.2, area * 0.02 * occ_factor + 0.5)

        total = (envelope_kw + occupant_kw + solar_kw + equip_kw) * 1.15
        return max(0.5, round(total, 2))

    def _lighting_kw(self, zone: dict, hour: int, occ_factor: float) -> float:
        if occ_factor < 0.05 and zone["type"] not in ("restroom", "parking"):
            return 0.0
        area = zone["area_sqft"] * 0.0929

        # Parking — minimal lighting
        if zone["type"] == "parking":
            if 7 <= hour <= 20:
                return round(area * 0.003, 2)
            return round(area * 0.001, 2)

        # Restrooms — always some lighting
        if zone["type"] == "restroom":
            return round(area * 0.008 * max(0.3, occ_factor), 2)

        lux_density = 0.010
        if 9 <= hour <= 16:
            daylight    = 0.4 * math.sin(math.pi * (hour - 6) / 12)
            lux_density *= max(0.3, 1 - daylight)
        return round(area * lux_density * occ_factor, 2)

    def _weather_temp(self, hour: int, day_offset: int = 0) -> float:
        base         = 34
        daily_swing  = 8
        seasonal     = 2 * math.sin(2 * math.pi * day_offset / 365)
        hourly       = daily_swing * math.sin(math.pi * (hour - 5) / 14) if 5 <= hour <= 19 else -2
        noise        = random.uniform(-0.5, 0.5)
        return round(base + seasonal + hourly + noise, 1)

    # ── Live snapshot ──────────────────────────────────────────────────────────
    def get_live_snapshot(self) -> dict:
        now     = datetime.now()
        hour    = now.hour
        weekday = now.weekday()
        temp, weather_source = self.get_current_outdoor_temp(hour)

        zones_data = []
        total_kw   = 0
        for zone in self.zones:
            occ   = self._occupancy_factor(zone, hour, weekday)
            hvac  = self._base_hvac_kw(zone, hour, temp, occ)
            light = self._lighting_kw(zone, hour, occ)
            total = round(hvac + light, 2)
            total_kw += total
            zones_data.append({
                "zone_id":              zone["id"],
                "zone_name":            zone["name"],
                "zone_type":            zone["type"],
                "floor":                zone["floor"],
                "current_kw":           total,
                "hvac_kw":              hvac,
                "lighting_kw":          light,
                "occupancy_pct":        round(occ * 100),
                "temperature_setpoint": 22.0,
                "current_temp":         round(22 + random.uniform(-0.5, 0.5), 1),
                "outdoor_temp":         temp,
                "status":               "optimized" if random.random() > 0.15 else "baseline",
            })

        return {
            "timestamp":            now.isoformat(),
            "building_id":          "HQ-TOWER-01",
            "building_name":        "Company Headquarters",
            "outdoor_temp_c":       temp,
            "total_kw":             round(total_kw, 2),
            "zones":                zones_data,
            "zone_count":           len(self.zones),
            "grid_carbon_intensity":round(0.42 + random.uniform(-0.05, 0.05), 3),
            "weather_source":       weather_source,
            "data_source":          "simulated",
        }

    # ── Historical data ────────────────────────────────────────────────────────
    def get_historical_data(self, zone_id: str, hours: int = 168) -> dict:
        now   = datetime.now()
        records = []
        zones_to_include = self.zones if zone_id == "all" else [z for z in self.zones if z["id"] == zone_id]

        for h in range(hours, 0, -1):
            ts      = now - timedelta(hours=h)
            hour    = ts.hour
            weekday = ts.weekday()
            temp    = self._weather_temp(hour, ts.timetuple().tm_yday)
            rec     = {"timestamp": ts.isoformat(), "hour": hour, "zones": {}}

            for zone in zones_to_include:
                occ      = self._occupancy_factor(zone, hour, weekday)
                hvac     = self._base_hvac_kw(zone, hour, temp, occ)
                light    = self._lighting_kw(zone, hour, occ)
                anomaly  = random.random() < 0.02
                mult     = random.uniform(1.4, 2.0) if anomaly else 1.0
                rec["zones"][zone["id"]] = {
                    "kw":            round((hvac + light) * mult, 2),
                    "hvac_kw":       round(hvac * mult, 2),
                    "lighting_kw":   round(light, 2),
                    "occupancy_pct": round(occ * 100),
                    "temp_c":        temp,
                    "is_anomaly":    anomaly,
                }
            records.append(rec)

        return {"zone_id": zone_id, "hours": hours, "records": records}

    # ── Anomaly detection ──────────────────────────────────────────────────────
    def detect_anomalies(self) -> dict:
        """
        Combined detection:
        - Z-score (statistical baseline)
        - Isolation Forest (scikit-learn ML) if available
        Results merged and de-duplicated.
        """
        data   = self.get_historical_data("all", 72)
        zone_readings = {z["id"]: [] for z in self.zones}
        zone_timestamps = {z["id"]: [] for z in self.zones}

        for rec in data["records"]:
            for zid, zdata in rec["zones"].items():
                zone_readings[zid].append(zdata["kw"])
                zone_timestamps[zid].append(rec["timestamp"])

        anomalies = []

        for zid, readings in zone_readings.items():
            if len(readings) < 24:
                continue
            zone_name = next((z["name"] for z in self.zones if z["id"] == zid), zid)
            readings_arr = np.array(readings)

            # Z-score detection
            mean = float(np.mean(readings_arr))
            std  = float(np.std(readings_arr))
            z_anomalies = {}

            for i, val in enumerate(readings[-12:]):  # last 12 hours
                z_score = (val - mean) / std if std > 0 else 0
                if abs(z_score) > 2.5:
                    ts = zone_timestamps[zid][-(12 - i)]
                    deviation_pct = round((val / mean - 1) * 100, 1) if mean > 0 else 0
                    z_anomalies[ts] = {
                        "zone_id":          zid,
                        "zone_name":        zone_name,
                        "timestamp":        ts,
                        "value_kw":         round(val, 2),
                        "expected_kw":      round(mean, 2),
                        "z_score":          round(z_score, 2),
                        "isolation_score":  None,
                        "deviation_pct":    deviation_pct,
                        "severity":         "critical" if abs(z_score) > 3.5 else "warning",
                        "detection_method": "z_score",
                        "resolved":         False,
                        "message": f"Consumption {deviation_pct}% above normal ({round(val,1)} kW vs avg {round(mean,1)} kW)",
                    }

            # Isolation Forest detection (on last 48 hours)
            if SKLEARN_AVAILABLE and len(readings) >= 48:
                X = readings_arr[-48:].reshape(-1, 1)
                clf = IsolationForest(contamination=0.05, random_state=42)
                clf.fit(X)
                preds   = clf.predict(X)          # -1 = anomaly
                scores  = clf.decision_function(X) # lower = more anomalous

                for i, (pred, score) in enumerate(zip(preds[-12:], scores[-12:])):
                    if pred == -1:
                        val = readings[-(12 - i)]
                        ts  = zone_timestamps[zid][-(12 - i)]
                        deviation_pct = round((val / mean - 1) * 100, 1) if mean > 0 else 0
                        if ts not in z_anomalies:
                            z_anomalies[ts] = {
                                "zone_id":          zid,
                                "zone_name":        zone_name,
                                "timestamp":        ts,
                                "value_kw":         round(val, 2),
                                "expected_kw":      round(mean, 2),
                                "z_score":          round((val - mean) / std, 2) if std > 0 else 0,
                                "isolation_score":  round(float(score), 4),
                                "deviation_pct":    deviation_pct,
                                "severity":         "critical" if score < -0.1 else "warning",
                                "detection_method": "isolation_forest",
                                "resolved":         False,
                                "message": f"ML anomaly detected ({round(val,1)} kW, IF score {round(score,3)})",
                            }
                        else:
                            # Update existing with isolation score
                            z_anomalies[ts]["isolation_score"]  = round(float(score), 4)
                            z_anomalies[ts]["detection_method"] = "combined"

            anomalies.extend(z_anomalies.values())

        anomalies.sort(key=lambda a: a["timestamp"], reverse=True)
        return {
            "anomalies":        anomalies[:20],
            "total_detected":   len(anomalies),
            "detection_methods":["z_score"] + (["isolation_forest"] if SKLEARN_AVAILABLE else []),
            "building_id":      "HQ-TOWER-01",
        }