import math
from dataclasses import dataclass
from datetime import datetime, timedelta

import numpy as np

from ai_engine.data_simulator import BuildingDataSimulator, ZONES
from ai_engine.llm_client import LLMClient

try:
    from sklearn.linear_model import LinearRegression

    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False

ELECTRICITY_RATE = 8.5
CARBON_FACTOR = 0.82
WEATHER_CONDITION_OFFSETS = {
    "Clear": 0.0,
    "Cloudy": -1.5,
    "Rain": -3.0,
    "Extreme Heat": 6.0,
    "Cold Front": -5.5,
}
BASELINE_SETPOINTS = {
    "office": 22.0,
    "seminar": 22.0,
    "server": 20.0,
    "executive": 22.0,
    "cafeteria": 22.0,
    "reception": 22.0,
    "restroom": 26.0,
    "parking": 30.0,
}


@dataclass
class ScenarioConfig:
    target_temp_min: float = 22.0
    target_temp_max: float = 25.0
    occupancy_override: float | None = None
    tariff: float = ELECTRICITY_RATE
    prioritize_comfort: bool = False
    outdoor_temp_override: float | None = None
    hour_of_day: int | None = None
    weather_condition: str = "Clear"
    hvac_efficiency: float = 1.0
    lighting_auto: bool = True
    schedule_type: str = "Weekday"


class EnergyOptimizer:
    def __init__(self):
        self.simulator = BuildingDataSimulator()
        self.llm = LLMClient()

    def _normalize_scenario(self, **kwargs) -> ScenarioConfig:
        target_temp_min = float(kwargs.get("target_temp_min", 22.0))
        target_temp_max = float(kwargs.get("target_temp_max", 25.0))
        if target_temp_min > target_temp_max:
            target_temp_min, target_temp_max = target_temp_max, target_temp_min

        occupancy_override = kwargs.get("occupancy_override")
        if occupancy_override is not None:
            occupancy_override = float(occupancy_override)
            if occupancy_override > 1:
                occupancy_override /= 100.0
            occupancy_override = max(0.0, min(1.0, occupancy_override))

        hour_of_day = kwargs.get("hour_of_day")
        hour_of_day = int(hour_of_day) if hour_of_day is not None else None
        if hour_of_day is not None:
            hour_of_day = max(0, min(23, hour_of_day))

        return ScenarioConfig(
            target_temp_min=max(16.0, min(30.0, target_temp_min)),
            target_temp_max=max(18.0, min(32.0, target_temp_max)),
            occupancy_override=occupancy_override,
            tariff=max(0.0, float(kwargs.get("tariff", ELECTRICITY_RATE))),
            prioritize_comfort=bool(kwargs.get("prioritize_comfort", False)),
            outdoor_temp_override=float(kwargs["outdoor_temp_override"]) if kwargs.get("outdoor_temp_override") is not None else None,
            hour_of_day=hour_of_day,
            weather_condition=str(kwargs.get("weather_condition", "Clear")),
            hvac_efficiency=max(0.5, min(1.5, float(kwargs.get("hvac_efficiency", 1.0)))),
            lighting_auto=bool(kwargs.get("lighting_auto", True)),
            schedule_type=str(kwargs.get("schedule_type", "Weekday")).title(),
        )

    def _occupancy_for_schedule(self, zone: dict, hour: int, scenario: ScenarioConfig) -> float:
        schedule_type = scenario.schedule_type
        weekday = 1
        if schedule_type == "Weekend":
            weekday = 6

        base = self.simulator._occupancy_factor(zone, hour, weekday)

        if schedule_type == "Holiday":
            if zone["type"] in ("server", "parking"):
                base *= 0.8
            elif zone["type"] == "reception":
                base = 0.15
            else:
                base = min(base, 0.12)
        elif schedule_type == "Emergency":
            emergency_defaults = {
                "server": 1.0,
                "parking": 0.35,
                "reception": 0.4,
                "office": 0.18,
                "seminar": 0.05,
                "executive": 0.12,
                "cafeteria": 0.08,
                "restroom": 0.18,
            }
            base = emergency_defaults.get(zone["type"], base)

        if scenario.occupancy_override is not None:
            base = (base * 0.35) + (scenario.occupancy_override * 0.65)

        return max(0.0, min(1.0, base))

    def _solar_radiation(self, hour: int) -> float:
        if hour < 6 or hour > 19:
            return 0.0
        return max(0.0, 900.0 * math.sin(math.pi * (hour - 6) / 13))

    def _temperature_shift(self, scenario: ScenarioConfig) -> float:
        weather_offset = WEATHER_CONDITION_OFFSETS.get(scenario.weather_condition, 0.0)
        if scenario.outdoor_temp_override is None or scenario.hour_of_day is None:
            return weather_offset

        baseline = self.simulator._weather_temp(scenario.hour_of_day)
        return weather_offset + (scenario.outdoor_temp_override - baseline)

    def _outdoor_temp_for_hour(self, hour: int, scenario: ScenarioConfig) -> float:
        return round(self.simulator._weather_temp(hour) + self._temperature_shift(scenario), 1)

    def _baseline_setpoint(self, zone: dict) -> float:
        return BASELINE_SETPOINTS.get(zone["type"], 22.0)

    def _optimal_setpoint(self, zone: dict, hour: int, occ_factor: float, temp_out: float, solar_w: float, scenario: ScenarioConfig, min_setpoint_by_zone: dict) -> float:
        if zone["type"] == "server":
            return 20.0
        if zone["type"] == "parking":
            return 30.0
        if zone["type"] == "restroom":
            return 26.0 if occ_factor > 0.1 else 28.0

        if hour < 6 or hour > 22:
            base_setpoint = 27.5
        elif occ_factor >= 0.75:
            base_setpoint = 23.0
        elif occ_factor >= 0.45:
            base_setpoint = 23.5
        elif occ_factor < 0.15:
            base_setpoint = 25.8
        else:
            base_setpoint = 24.4

        if zone["type"] == "cafeteria" and 11 <= hour <= 13:
            base_setpoint -= 0.5
        if solar_w > 400:
            base_setpoint -= 0.4
        if temp_out > 38:
            base_setpoint -= 0.3

        if scenario.prioritize_comfort and occ_factor > 0.35:
            base_setpoint -= 0.5
        elif not scenario.prioritize_comfort and occ_factor < 0.35:
            base_setpoint += 0.6

        base_setpoint = max(scenario.target_temp_min, min(scenario.target_temp_max, base_setpoint))
        zone_min = min_setpoint_by_zone.get(zone["id"])
        if zone_min is not None:
            base_setpoint = max(base_setpoint, zone_min)
        return round(base_setpoint, 1)

    def _lighting_level(self, zone: dict, hour: int, occ_factor: float, scenario: ScenarioConfig) -> int:
        if zone["type"] == "server":
            return 15
        if zone["type"] == "parking":
            return 30 if 7 <= hour <= 20 else 10
        if zone["type"] == "restroom":
            return 45 if occ_factor > 0.1 else 20
        if not scenario.lighting_auto:
            return 95 if occ_factor > 0.1 else 35
        if occ_factor < 0.05:
            return 0
        if 9 <= hour <= 16:
            return max(25, int(85 - (self._solar_radiation(hour) / 18)))
        return 80 if occ_factor > 0.5 else 55

    def _baseline_lighting_kw(self, zone: dict, hour: int, occ_factor: float) -> float:
        if zone["type"] == "server":
            return 0.6
        if zone["type"] == "parking":
            return 2.8 if 7 <= hour <= 20 else 1.2
        if zone["type"] == "restroom":
            return 0.8 if occ_factor > 0.1 else 0.35

        area_m2 = zone["area_sqft"] * 0.0929
        occupancy_multiplier = 1.0 if occ_factor > 0.05 else 0.2
        return round(max(0.2, area_m2 * 0.011 * occupancy_multiplier), 2)

    def _optimized_hvac_kw(self, baseline_hvac_kw: float, setpoint: float, baseline_setpoint: float, scenario: ScenarioConfig, zone_type: str) -> float:
        effective_baseline = baseline_hvac_kw / scenario.hvac_efficiency
        if zone_type in ("server", "parking", "restroom"):
            return round(effective_baseline, 2)

        setpoint_delta = setpoint - baseline_setpoint
        factor = max(0.55, 1 - (setpoint_delta * 0.07))
        if scenario.prioritize_comfort:
            factor *= 1.03
        return round(max(0.25, effective_baseline * factor), 2)

    def _build_schedule(self, building_id: str, scenario: ScenarioConfig, admin_rules: list | None = None) -> dict:
        generated_at = datetime.now()
        min_setpoint_by_zone = {}
        for rule in admin_rules or []:
            zone_key = rule.get("zoneKey") or rule.get("zone_id")
            value = rule.get("minSetpointC")
            if zone_key and isinstance(value, (int, float)):
                min_setpoint_by_zone[zone_key] = float(value)

        schedule = []
        baseline_total = 0.0
        optimized_total = 0.0
        hvac_baseline_total = 0.0
        hvac_optimized_total = 0.0
        lighting_baseline_total = 0.0
        lighting_optimized_total = 0.0
        comfort_samples = []

        for hour in range(24):
            temp_out = self._outdoor_temp_for_hour(hour, scenario)
            solar = self._solar_radiation(hour)
            hour_row = {"hour": hour, "time_label": f"{hour:02d}:00", "zones": []}

            for zone in ZONES:
                occ = self._occupancy_for_schedule(zone, hour, scenario)
                baseline_setpoint = self._baseline_setpoint(zone)
                optimized_setpoint = self._optimal_setpoint(zone, hour, occ, temp_out, solar, scenario, min_setpoint_by_zone)
                lighting_pct = self._lighting_level(zone, hour, occ, scenario)

                raw_hvac_kw = self.simulator._base_hvac_kw(zone, hour, temp_out, occ)
                baseline_hvac_kw = round(raw_hvac_kw / scenario.hvac_efficiency, 2)
                optimized_hvac_kw = self._optimized_hvac_kw(raw_hvac_kw, optimized_setpoint, baseline_setpoint, scenario, zone["type"])

                baseline_light_kw = self._baseline_lighting_kw(zone, hour, occ)
                optimized_light_kw = round(baseline_light_kw * (lighting_pct / 100.0), 2)

                baseline_kw = round(baseline_hvac_kw + baseline_light_kw, 2)
                optimized_kw = round(optimized_hvac_kw + optimized_light_kw, 2)

                baseline_total += baseline_kw
                optimized_total += optimized_kw
                hvac_baseline_total += baseline_hvac_kw
                hvac_optimized_total += optimized_hvac_kw
                lighting_baseline_total += baseline_light_kw
                lighting_optimized_total += optimized_light_kw

                ideal_center = 23.5 if zone["type"] not in ("server", "parking") else baseline_setpoint
                comfort_penalty = abs(optimized_setpoint - ideal_center) * max(occ, 0.15)
                comfort_samples.append(max(0.0, 10.0 - (comfort_penalty * 2.1)))

                hour_row["zones"].append({
                    "zone_id": zone["id"],
                    "zone_name": zone["name"],
                    "zone_type": zone["type"],
                    "hvac_setpoint_c": optimized_setpoint,
                    "baseline_setpoint_c": baseline_setpoint,
                    "lighting_pct": lighting_pct,
                    "occupancy_pct": round(occ * 100),
                    "optimized_kw": optimized_kw,
                    "baseline_kw": baseline_kw,
                    "hvac_kw": optimized_hvac_kw,
                    "baseline_hvac_kw": baseline_hvac_kw,
                    "lighting_kw": optimized_light_kw,
                    "baseline_lighting_kw": baseline_light_kw,
                    "outdoor_temp_c": temp_out,
                    "solar_w_m2": round(solar),
                })

            schedule.append(hour_row)

        savings_kwh = round(baseline_total - optimized_total, 2)
        savings_pct = round((savings_kwh / baseline_total) * 100, 2) if baseline_total else 0.0
        cost_saved = round(savings_kwh * scenario.tariff, 2)
        co2_saved = round(savings_kwh * CARBON_FACTOR, 2)
        comfort_score = round(float(np.mean(comfort_samples)) if comfort_samples else 0.0, 2)
        peak_demand_kw = round(max(sum(zone["optimized_kw"] for zone in hour["zones"]) for hour in schedule), 2)

        return {
            "building_id": building_id,
            "generated_at": generated_at.isoformat(),
            "schedule": schedule,
            "baseline": {
                "total_kwh": round(baseline_total, 2),
                "hvac_kwh": round(hvac_baseline_total, 2),
                "lighting_kwh": round(lighting_baseline_total, 2),
                "peak_demand_kw": round(max(sum(zone["baseline_kw"] for zone in hour["zones"]) for hour in schedule), 2),
            },
            "simulated": {
                "total_kwh": round(optimized_total, 2),
                "hvac_kwh": round(hvac_optimized_total, 2),
                "lighting_kwh": round(lighting_optimized_total, 2),
                "comfort_score": comfort_score,
                "peak_demand_kw": peak_demand_kw,
            },
            "summary": {
                "total_optimized_kwh": round(optimized_total, 2),
                "total_baseline_kwh": round(baseline_total, 2),
                "kwh_saved": savings_kwh,
                "savings_kwh": savings_kwh,
                "pct_saved": savings_pct,
                "savings_pct": savings_pct,
                "cost_saved_inr": cost_saved,
                "savings_cost": cost_saved,
                "co2_saved_kg": co2_saved,
                "comfort_score": comfort_score,
                "peak_demand_kw": peak_demand_kw,
            },
            "parameters": {
                "target_temp_min": scenario.target_temp_min,
                "target_temp_max": scenario.target_temp_max,
                "occupancy_override_pct": None if scenario.occupancy_override is None else round(scenario.occupancy_override * 100, 1),
                "tariff": scenario.tariff,
                "prioritize_comfort": scenario.prioritize_comfort,
                "outdoor_temp_override": scenario.outdoor_temp_override,
                "hour_of_day": scenario.hour_of_day,
                "weather_condition": scenario.weather_condition,
                "hvac_efficiency": scenario.hvac_efficiency,
                "lighting_auto": scenario.lighting_auto,
                "schedule_type": scenario.schedule_type,
            },
        }

    def _extract_key_decisions(self, schedule: list) -> list:
        decisions = []
        for hour_row in schedule:
            for zone in hour_row["zones"]:
                if hour_row["hour"] in (6, 7, 8) and zone["occupancy_pct"] < 30 and zone["hvac_setpoint_c"] <= 23.0:
                    decisions.append({
                        "type": "pre_cooling",
                        "hour": hour_row["hour"],
                        "zone": zone["zone_name"],
                        "zone_type": zone["zone_type"],
                        "setpoint": zone["hvac_setpoint_c"],
                        "solar_forecast": zone["solar_w_m2"],
                    })
                elif zone["hvac_setpoint_c"] >= 25.5 and zone["occupancy_pct"] < 20:
                    decisions.append({
                        "type": "setback",
                        "hour": hour_row["hour"],
                        "zone": zone["zone_name"],
                        "zone_type": zone["zone_type"],
                        "setpoint": zone["hvac_setpoint_c"],
                        "occupancy": zone["occupancy_pct"],
                    })
                elif zone["lighting_pct"] <= 45 and 9 <= hour_row["hour"] <= 16 and zone["occupancy_pct"] > 30:
                    decisions.append({
                        "type": "daylight_harvest",
                        "hour": hour_row["hour"],
                        "zone": zone["zone_name"],
                        "zone_type": zone["zone_type"],
                        "light_pct": zone["lighting_pct"],
                        "solar": zone["solar_w_m2"],
                    })
        return decisions[:8]

    def _explanation_sections(self, schedule_result: dict) -> dict:
        summary = schedule_result["summary"]
        parameters = schedule_result["parameters"]
        return {
            "key_decisions": [
                f"Optimised around {parameters['weather_condition']} conditions with a {parameters['target_temp_min']:.1f}°C-{parameters['target_temp_max']:.1f}°C target band.",
                f"Applied occupancy-aware HVAC setbacks to achieve {summary['kwh_saved']} kWh of modeled savings versus baseline.",
                f"Peak demand was constrained to {summary['peak_demand_kw']} kW while holding comfort at {summary['comfort_score']}/10.",
            ],
            "energy_savings_reasoning": f"The optimiser compares each hour against a fixed baseline schedule and saves {summary['pct_saved']}% by relaxing setpoints during low occupancy, trimming lighting output, and avoiding unnecessary peak-cooling hours.",
            "weather_impact_considered": f"Outdoor temperatures were shifted using the '{parameters['weather_condition']}' weather mode, and the HVAC schedule adapts pre-cooling when solar gain and ambient heat are expected to rise.",
            "occupancy_patterns_used": f"Zone schedules follow the {parameters['schedule_type'].lower()} occupancy pattern, with an occupancy override of {parameters['occupancy_override_pct']}% when supplied.",
        }

    def forecast_energy(self, zone_id: str = "all", hours_ahead: int = 24) -> dict:
        hist = self.simulator.get_historical_data(zone_id, 168)
        records = hist["records"]
        zone_forecasts = {}
        overall_mape_values = []
        overall_abs_errors = []
        overall_sq_errors = []

        zones_to_forecast = ZONES if zone_id == "all" else [zone for zone in ZONES if zone["id"] == zone_id]

        for zone in zones_to_forecast:
            zid = zone["id"]
            features = []
            targets = []

            for record in records:
                if zid not in record["zones"]:
                    continue
                zone_record = record["zones"][zid]
                timestamp = datetime.fromisoformat(record["timestamp"])
                features.append([
                    record["hour"],
                    timestamp.weekday(),
                    zone_record["occupancy_pct"],
                    zone_record["temp_c"],
                ])
                targets.append(zone_record["kw"])

            if len(features) < 48:
                continue

            X = np.array(features)
            y = np.array(targets)
            split = max(24, int(len(X) * 0.8))
            split = min(split, len(X) - 12)

            X_train, X_test = X[:split], X[split:]
            y_train, y_test = y[:split], y[split:]

            if SKLEARN_AVAILABLE:
                model = LinearRegression()
                model.fit(X_train, y_train)
                y_pred = model.predict(X_test)
            else:
                hourly_average = {}
                for feature_row, value in zip(X_train, y_train):
                    hourly_average.setdefault(int(feature_row[0]), []).append(value)
                y_pred = np.array([
                    float(np.mean(hourly_average.get(int(feature_row[0]), [float(np.mean(y_train))])))
                    for feature_row in X_test
                ])

            safe_pairs = [(actual, pred) for actual, pred in zip(y_test, y_pred) if actual > 0]
            mape_values = [abs((actual - pred) / actual) * 100 for actual, pred in safe_pairs]
            mae = float(np.mean(np.abs(y_test - y_pred))) if len(y_test) else 0.0
            rmse = float(np.sqrt(np.mean((y_test - y_pred) ** 2))) if len(y_test) else 0.0
            mape = round(float(np.mean(mape_values)) if mape_values else 0.0, 2)

            overall_mape_values.extend(mape_values)
            overall_abs_errors.extend(np.abs(y_test - y_pred).tolist())
            overall_sq_errors.extend(((y_test - y_pred) ** 2).tolist())

            future_points = []
            for step in range(hours_ahead):
                future_dt = datetime.now() + timedelta(hours=step + 1)
                occ = self._occupancy_for_schedule(zone, future_dt.hour, self._normalize_scenario())
                temp = self.simulator._weather_temp(future_dt.hour)
                future_points.append([future_dt.hour, future_dt.weekday(), occ * 100, temp])

            future_X = np.array(future_points)
            if SKLEARN_AVAILABLE:
                future_pred = model.predict(future_X)
            else:
                hourly_average = {}
                for feature_row, value in zip(X_train, y_train):
                    hourly_average.setdefault(int(feature_row[0]), []).append(value)
                future_pred = np.array([
                    float(np.mean(hourly_average.get(int(feature_row[0]), [float(np.mean(y_train))])))
                    for feature_row in future_X
                ])

            zone_forecasts[zid] = {
                "zone_name": zone["name"],
                "predictions": [
                    {
                        "hour": int((datetime.now() + timedelta(hours=step + 1)).hour),
                        "predicted_kw": round(float(pred), 2),
                    }
                    for step, pred in enumerate(future_pred)
                ],
                "mape_pct": mape,
                "mae_kwh": round(mae, 2),
                "rmse_kwh": round(rmse, 2),
                "model": "LinearRegression" if SKLEARN_AVAILABLE else "hourly_average",
            }

        overall_mape = round(float(np.mean(overall_mape_values)) if overall_mape_values else 0.0, 2)
        overall_mae = round(float(np.mean(overall_abs_errors)) if overall_abs_errors else 0.0, 2)
        overall_rmse = round(float(np.sqrt(np.mean(overall_sq_errors))) if overall_sq_errors else 0.0, 2)

        return {
            "building_id": "HQ-TOWER-01",
            "forecast_hours": hours_ahead,
            "overall_mape_pct": overall_mape,
            "overall_mae_kwh": overall_mae,
            "overall_rmse_kwh": overall_rmse,
            "zone_forecasts": zone_forecasts,
            "model_type": "LinearRegression" if SKLEARN_AVAILABLE else "hourly_average",
            "training_data_hours": 168,
            "generated_at": datetime.now().isoformat(),
        }

    def generate_schedule(self, building_id: str = "HQ-TOWER-01", weather_forecast=None, admin_rules=None, **kwargs) -> dict:
        scenario = self._normalize_scenario(
            target_temp_min=kwargs.get("target_temp_min", 22.0),
            target_temp_max=kwargs.get("target_temp_max", 25.0),
            occupancy_override=kwargs.get("occupancy_override"),
            tariff=kwargs.get("tariff", ELECTRICITY_RATE),
            prioritize_comfort=kwargs.get("prioritize_comfort", False),
            weather_condition=kwargs.get("weather_condition", "Clear"),
            hvac_efficiency=kwargs.get("hvac_efficiency", 1.0),
            lighting_auto=kwargs.get("lighting_auto", True),
            schedule_type=kwargs.get("schedule_type", "Weekday"),
        )

        result = self._build_schedule(building_id, scenario, admin_rules)
        forecast = self.forecast_energy("all", 24)
        result["summary"]["mape_pct"] = forecast["overall_mape_pct"]
        result["summary"]["mape"] = forecast["overall_mape_pct"]
        result["summary"]["mae_kwh"] = forecast["overall_mae_kwh"]
        result["summary"]["rmse_kwh"] = forecast["overall_rmse_kwh"]
        result["summary"]["efficiency_score"] = round(min(100.0, 58 + (result["summary"]["pct_saved"] * 1.8) + (result["summary"]["comfort_score"] * 2.2)), 1)
        result["summary"]["weather_adjusted"] = weather_forecast is not None
        result["key_decisions"] = self._extract_key_decisions(result["schedule"])
        result["ai_insights"] = self.llm.generate_insights(result["key_decisions"], result["summary"], admin_rules=admin_rules)
        result["explanation"] = self._explanation_sections(result)
        result["weather_source"] = "scenario" if weather_forecast else "simulated"
        return result

    def simulate(self, building_id: str = "HQ-TOWER-01", **kwargs) -> dict:
        scenario = self._normalize_scenario(
            target_temp_min=kwargs.get("target_temp_min", 22.0),
            target_temp_max=kwargs.get("target_temp_max", 25.0),
            occupancy_override=kwargs.get("occupancy_override"),
            tariff=kwargs.get("tariff", ELECTRICITY_RATE),
            prioritize_comfort=kwargs.get("prioritize_comfort", False),
            outdoor_temp_override=kwargs.get("outdoor_temp_override"),
            hour_of_day=kwargs.get("hour_of_day"),
            weather_condition=kwargs.get("weather_condition", "Clear"),
            hvac_efficiency=kwargs.get("hvac_efficiency", 1.0),
            lighting_auto=kwargs.get("lighting_auto", True),
            schedule_type=kwargs.get("schedule_type", "Weekday"),
        )

        result = self._build_schedule(building_id, scenario)
        result["key_decisions"] = self._extract_key_decisions(result["schedule"])
        result["ai_insights"] = self.llm.generate_insights(result["key_decisions"], result["summary"], admin_rules=None)
        result["explanation"] = self._explanation_sections(result)
        result["weather_source"] = "scenario"
        result["predicted_kwh"] = result["simulated"]["total_kwh"]
        result["predicted_savings"] = result["summary"]["kwh_saved"]
        result["predicted_savings_cost"] = result["summary"]["cost_saved_inr"]
        result["comfort_score"] = result["summary"]["comfort_score"]
        return result

    def calculate_kpis(self) -> dict:
        history = self.simulator.get_historical_data("all", 24)
        total_24h = 0.0
        peak_demand_kw = 0.0
        zone_breakdown = {}
        for record in history["records"]:
            peak_demand_kw = max(peak_demand_kw, float(record.get("total_kw", 0.0)))
            for zid, zdata in record["zones"].items():
                total_24h += zdata["kw"]
                zone_breakdown[zid] = zone_breakdown.get(zid, 0.0) + zdata["kw"]

        baseline_schedule = self._build_schedule("HQ-TOWER-01", self._normalize_scenario())
        savings_kwh = round(baseline_schedule["baseline"]["total_kwh"] - total_24h, 2)
        savings_pct = round((savings_kwh / baseline_schedule["baseline"]["total_kwh"]) * 100, 2) if baseline_schedule["baseline"]["total_kwh"] else 0.0
        forecast = self.forecast_energy("all", 24)
        live = self.simulator.get_live_snapshot()

        return {
            "building_id": "HQ-TOWER-01",
            "current_power_draw_kw": live["total_kw"],
            "today_energy_used_kwh": round(total_24h, 2),
            "total_kwh_24h": round(total_24h, 2),
            "cost_24h_inr": round(total_24h * ELECTRICITY_RATE, 2),
            "co2_24h_kg": round(total_24h * CARBON_FACTOR, 2),
            "baseline_kwh_24h": round(baseline_schedule["baseline"]["total_kwh"], 2),
            "savings_kwh": savings_kwh,
            "savings_pct": savings_pct,
            "predicted_savings_today_kwh": baseline_schedule["summary"]["kwh_saved"],
            "predicted_savings_today_cost_inr": baseline_schedule["summary"]["cost_saved_inr"],
            "forecast_accuracy_mape": forecast["overall_mape_pct"],
            "mape": forecast["overall_mape_pct"],
            "mae_kwh": forecast["overall_mae_kwh"],
            "rmse_kwh": forecast["overall_rmse_kwh"],
            "efficiency_score": round(min(100.0, 60 + (savings_pct * 1.7)), 1),
            "peak_demand_kw": round(peak_demand_kw, 2),
            "zone_breakdown": {zone_id: round(value, 2) for zone_id, value in zone_breakdown.items()},
            "top_consumer": max(zone_breakdown, key=zone_breakdown.get) if zone_breakdown else "Z1",
            "carbon_trees_equiv": round((total_24h * CARBON_FACTOR) / 21.7, 1),
            "zone_count": len(ZONES),
        }
