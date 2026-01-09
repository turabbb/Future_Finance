from fastapi import APIRouter, Query
from ..services.prediction_service import predict_stock

router = APIRouter(tags=["Stock Prediction"])

@router.get("/")
def get_prediction(
    ticker: str = Query(..., description="Stock ticker symbol"),
    days: int = Query(100, ge=1, le=100, description="Number of days to predict (max 100)")
):
    result = predict_stock(ticker, days)
    return result
