from fastapi import APIRouter, Query
from ..services.holdings_service import get_etf_holdings, allocate_amount_by_holdings

router = APIRouter(tags=["Holdings"])

@router.get("/holdings")
def get_holdings(
    ticker: str = Query("VOO", description="ETF ticker symbol"),
    limit: int = Query(20, ge=1, le=500),
):
    rows = get_etf_holdings(ticker, limit)
    return {"ticker": ticker, "count": len(rows), "holdings": rows}


@router.get("/holdings/allocate")
def allocate(
    amount: float = Query(..., gt=0, description="User investment amount"),
    ticker: str = Query("VOO", description="ETF ticker symbol"),
    limit: int = Query(20, ge=1, le=500),
):
    rows = get_etf_holdings(ticker, limit)
    alloc = allocate_amount_by_holdings(amount, rows)
    return {"ticker": ticker, "amount": amount, "allocation": alloc}
