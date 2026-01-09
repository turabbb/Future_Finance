# backend/app/routers/simulation_router.py
from fastapi import APIRouter, Query
from ..services.prediction_service import predict_stock
from ..services.simulation_service import simulate_voo_investment, simulate_value_on_day

router = APIRouter(tags=["Investment Simulation"])

@router.get("/simulate")
def simulate(
    ticker: str = Query("VOO", description="ETF ticker (defaults to VOO)"),
    days: int = Query(100, ge=1, le=100),
    amount: float = Query(..., gt=0, description="Dollars invested today"),
    holdings_limit: int = Query(20, ge=1, le=500),
):
    preds = predict_stock(ticker, days)
    if "error" in preds:
        return preds
    sim = simulate_voo_investment(amount, preds, holdings_limit)
    return {
        "ticker": ticker,
        "predictions": preds,
        "simulation": sim
    }

@router.get("/simulate/day")
def simulate_day(
    ticker: str = Query("VOO"),
    days: int = Query(100, ge=1, le=100),
    amount: float = Query(..., gt=0),
    day_index: int = Query(..., ge=0, description="0-based index into future days"),
    holdings_limit: int = Query(20, ge=1, le=500),
):
    preds = predict_stock(ticker, days)
    if "error" in preds:
        return preds
    snap = simulate_value_on_day(amount, preds, day_index, holdings_limit)
    return {
        "ticker": ticker,
        "snapshot": snap
    }
