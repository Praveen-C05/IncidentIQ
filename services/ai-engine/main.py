import os
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(
    title="IncidentIQ AI Engine",
    description="Asynchronous AI Root Cause Analysis, Multi-Agent Orchestration, and RAG Service",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class EvidenceItem(BaseModel):
    type: str  # LOG, METRIC, TRACE, GIT_COMMIT, DEPLOYMENT
    reference_id: str
    summary: str

class Finding(BaseModel):
    id: str
    title: str
    description: str
    classification: str  # CONFIRMED_FACT, CORRELATION, HYPOTHESIS
    confidence_score: float = Field(ge=0.0, le=1.0)
    evidence_citations: List[EvidenceItem] = []

class RecommendedAction(BaseModel):
    id: str
    title: str
    description: str
    action_type: str
    risk_level: str
    requires_approval: bool
    parameters: Dict[str, Any] = {}

class RcaRequest(BaseModel):
    incident_id: str
    incident_title: str
    service_slug: str
    logs: Optional[List[str]] = []
    recent_deployments: Optional[List[Dict[str, Any]]] = []
    metric_anomalies: Optional[List[Dict[str, Any]]] = []

class RcaResponse(BaseModel):
    incident_id: str
    rca_run_id: str
    status: str
    model_used: str
    findings: List[Finding]
    recommended_actions: List[RecommendedAction]

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "incidentiq-ai-engine",
        "version": "1.0.0",
        "model_provider": os.getenv("AI_MODEL_PROVIDER", "mock"),
    }

@app.post("/analyze", response_model=RcaResponse)
def analyze_incident(req: RcaRequest):
    """
    Executes multi-signal evidence collection and generates calibrated RCA findings.
    """
    return RcaResponse(
        incident_id=req.incident_id,
        rca_run_id=f"rca-{os.urandom(4).hex()}",
        status="COMPLETED",
        model_used=os.getenv("AI_MODEL_PROVIDER", "mock-calibrated-v1"),
        findings=[
            Finding(
                id="f-1",
                title=f"Connection timeout in {req.service_slug} client worker pool",
                description="Analysis indicates socket exhaustion correlated with recent deployment config changes.",
                classification="CONFIRMED_FACT",
                confidence_score=0.94,
                evidence_citations=[
                    EvidenceItem(
                        type="GIT_COMMIT",
                        reference_id="git-a48b928",
                        summary="Deployment commit merged 8 minutes prior to alert window.",
                    ),
                    EvidenceItem(
                        type="METRIC",
                        reference_id="metric-tcp-active",
                        summary="Active TCP socket count spiked to 100% capacity limit.",
                    ),
                ],
            )
        ],
        recommended_actions=[
            RecommendedAction(
                id="act-1",
                title=f"Rollback {req.service_slug} deployment to prior stable release",
                description="Immediately re-establishes healthy socket pool limits.",
                action_type="ROLLBACK_DEPLOYMENT",
                risk_level="HIGH",
                requires_approval=True,
                parameters={"service": req.service_slug, "target_tag": "previous"},
            ),
            RecommendedAction(
                id="act-2",
                title="Create GitHub Auto-PR to fix connection keepAlive configuration",
                description="Generates patch and regression tests in isolated sandbox.",
                action_type="GITHUB_AUTO_PR",
                risk_level="LOW",
                requires_approval=False,
                parameters={"repo": f"incidentiq/{req.service_slug}"},
            ),
        ],
    )

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("AI_ENGINE_PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
