"""Module 5 SDK wrappers: Control-Plane Ops Copilot & Closed-Loop Active Learning."""

from typing import Any, Dict, List


class CopilotAPI:
    """Control-plane SLM / SQL diagnostic interface for rollback post-mortems & queries."""

    def __init__(self, http):
        self._http = http

    def query(self, question: str) -> Dict[str, Any]:
        """Run a natural-language fleet query backed by read-only DB diagnostics."""
        return self._http.request("POST", "/copilot/query", json={"question": question})

    def incidents(self, limit: int = 25) -> List[Dict[str, Any]]:
        """List autonomous rollback incidents and generated post-mortems."""
        data = self._http.request("GET", f"/copilot/incidents?limit={limit}")
        return data.get("data", [])

    def report_incident(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Submit an edge rollback event for automated post-mortem generation."""
        return self._http.request("POST", "/copilot/incidents", json=payload)


class ActiveLearningAPI:
    """Hard-example mining ingestion and export for closed-loop model retraining."""

    def __init__(self, http):
        self._http = http

    def samples(self, limit: int = 50) -> List[Dict[str, Any]]:
        """List perceptual-hash deduplicated anomalous samples captured on edge nodes."""
        data = self._http.request("GET", f"/active-learning/samples?limit={limit}")
        return data.get("data", [])

    def export(self) -> Dict[str, Any]:
        """Export curated hard-example dataset manifest (Roboflow/HF/YOLO compatible)."""
        return self._http.request("GET", "/active-learning/export")
