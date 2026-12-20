"""Evidence inventory for risk assessment; score stays withheld without evidence."""

from datetime import datetime, timezone
import math
from typing import Any

_ASSUMED_WEIGHTS = {
    "visibility": 40,
    "transport_disruption": 25,
    "verified_waiting_point": 20,
    "community_report_freshness": 15,
}


def assess_risk(weather: dict[str, Any] | None, now: datetime | None = None) -> dict[str, Any]:
    """Return evidence and gaps. Current Phase 4B has no validated scoring policy."""
    current = weather.get("current") if isinstance(weather, dict) else None
    visibility = current.get("visibility_m") if isinstance(current, dict) else None
    visibility_available = isinstance(visibility, (int, float)) and not isinstance(visibility, bool) and math.isfinite(visibility)
    visibility_factor = {
        "name": "Visibility",
        "status": "model_forecast" if visibility_available else "unavailable",
        "value": visibility if visibility_available else None,
        "unit": current.get("visibility_m_unit", "m") if visibility_available else None,
        "classification": current.get("classification", "model_forecast") if visibility_available else None,
        "source": weather.get("source") if visibility_available else None,
        "timestamp": current.get("time") if visibility_available else None,
        "contribution": None,
        "explanation": "Provider supplied a model-based visibility forecast; it is not a direct observation." if visibility_available else "No usable visibility field is available from the weather provider.",
    }
    factors = [
        visibility_factor,
        {"name": "Transport disruption", "status": "unavailable", "value": None, "unit": None, "classification": None, "source": None, "timestamp": None, "contribution": None, "explanation": "No verified Hyderabad transport status provider is connected."},
        {"name": "Verified waiting point", "status": "unavailable", "value": None, "unit": None, "classification": None, "source": None, "timestamp": None, "contribution": None, "explanation": "No verified waiting-point availability source is connected."},
        {"name": "Community report freshness", "status": "unavailable", "value": None, "unit": None, "classification": None, "source": None, "timestamp": None, "contribution": None, "explanation": "No community report provider is connected."},
    ]
    available_count = sum(factor["status"] != "unavailable" for factor in factors)
    missing = [factor["name"] for factor in factors if factor["status"] == "unavailable"]
    assessment_time = (now or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat()
    sources = sorted({factor["source"] for factor in factors if factor.get("source")})
    return {
        "assessment_status": "incomplete",
        "risk_level": None,
        "score": None,
        "factors": factors,
        "evidence_completeness": {
            "available_factors": available_count,
            "required_factors": len(factors),
            "fraction": round(available_count / len(factors), 2),
        },
        "missing_factors": missing,
        "uncertainty": "A risk level and score are withheld because transport status, verified waiting-point availability, and current community-report evidence are missing. Available visibility is a model forecast, not an observation.",
        "data_sources": sources,
        "assessed_at": assessment_time,
        "recommendations": [
            "Check current official weather and transport information before travel.",
            "Do not treat this incomplete assessment as evidence that a journey is safe.",
        ],
        "design_weight_assumptions": _ASSUMED_WEIGHTS,
        "weight_note": "Initial 40/25/20/15 design assumptions only. They are not validated and are not used to calculate a score.",
        "validated_prediction": False,
        "disclaimer": "Incomplete decision support only. This is not a validated safety prediction, travel clearance, or emergency service.",
    }
