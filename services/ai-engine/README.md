# IncidentIQ AI Engine

Python FastAPI microservice dedicated to:
- Multi-signal Root Cause Analysis (RCA) orchestration (LangGraph)
- Evidence scoring and uncertainty calibration
- Semantic incident similarity search using PostgreSQL `pgvector`
- Guarded GitHub Auto-PR patch generation

## Setup & Running Locally

```bash
# 1. Create Python virtual environment
python -m venv .venv
.venv\Scripts\activate   # Windows

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start AI engine
python main.py
```
API runs on `http://localhost:8000`. Documentation is available at `http://localhost:8000/docs`.
