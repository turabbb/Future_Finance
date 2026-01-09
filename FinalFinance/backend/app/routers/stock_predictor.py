from fastapi import APIRouter, HTTPException, Form, Depends
from fastapi.responses import JSONResponse
import logging
import numpy as np
import pandas as pd
import yfinance as yf
from sklearn.linear_model import LinearRegression

from ..services.auth import get_current_user

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["stock-predictor"])


def _extract_close_series(df: pd.DataFrame, ticker: str) -> pd.Series:
    """
    Return a 1-D float Series of Close prices regardless of how yfinance shaped the DataFrame.
    Handles:
      - Single-index columns: ['Open','High','Low','Close',...]
      - MultiIndex columns: columns like ('Close','AAPL')
      - Object dtypes / numpy scalars
    """
    if df is None or df.empty:
        raise HTTPException(status_code=400, detail="No data returned from yfinance.")

    # Case 1: MultiIndex columns (happens sometimes even for single tickers)
    if isinstance(df.columns, pd.MultiIndex):
        # Prefer ('Close', <ticker>) if present
        if ("Close", ticker) in df.columns:
            s = df[("Close", ticker)]
        elif "Close" in df.columns.get_level_values(0):
            # Fall back to the first Close level if ticker key not found explicitly
            close_cols = [c for c in df.columns if c[0] == "Close"]
            if not close_cols:
                raise HTTPException(status_code=400, detail="Downloaded data missing 'Close' column.")
            s = df[close_cols[0]]
        else:
            raise HTTPException(status_code=400, detail="Downloaded data missing 'Close' column.")
    else:
        # Single-index columns
        if "Close" not in df.columns:
            raise HTTPException(status_code=400, detail="Downloaded data missing 'Close' column.")
        s = df["Close"]

    # Ensure it's 1-D float Series
    s = pd.to_numeric(s, errors="coerce").astype("float64").dropna()
    if s.ndim != 1:
        s = pd.Series(np.asarray(s).reshape(-1), index=s.index[: len(np.asarray(s).reshape(-1))])
    return s


@router.post("/predict-stock")
async def predict_stock_api(
    ticker: str = Form(...),
    current_user=Depends(get_current_user),
):
    """
    API endpoint for stock price prediction using linear regression.
    Returns JSON data for frontend chart consumption.
    """
    try:
        t = ticker.strip().upper()
        logger.info(f"Predicting stock for ticker: {t}")

        # Fetch last 60 days (daily)
        df = yf.download(t, period="60d", interval="1d", auto_adjust=False)

        # Always extract a clean 1-D float Series
        close = _extract_close_series(df, t)
        if len(close) < 10:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient historical data for '{t}'. Need at least 10 days of data.",
            )

        # Train linear regression on day index
        y = close.values.astype(float)
        X = np.arange(len(y), dtype=float).reshape(-1, 1)

        model = LinearRegression()
        model.fit(X, y)

        # Predict next 30 days
        future_X = np.arange(len(y), len(y) + 30, dtype=float).reshape(-1, 1)
        preds = model.predict(future_X)
        prediction_list = [round(float(p), 2) for p in np.asarray(preds).reshape(-1).tolist()]

        # Metrics (force Python floats)
        slope = float(np.ravel(model.coef_)[0])
        recent_slice = y[-10:] if len(y) >= 10 else y
        volatility = float(np.std(recent_slice))
        if len(y) >= 10 and float(y[-10]) != 0.0:
            recent_return = float((y[-1] - y[-10]) / y[-10] * 100.0)
        else:
            recent_return = 0.0
        rmse = float(np.sqrt(np.mean((y - model.predict(X)) ** 2)))
        current_price = float(y[-1])

        historical_data = [round(float(v), 2) for v in y.tolist()]

        logger.info(f"Successfully generated prediction for {t}")

        return JSONResponse(
            {
                "ticker": t,
                "historical_data": historical_data,
                "prediction_list": prediction_list,
                "slope": round(slope, 4),
                "volatility": round(volatility, 2),
                "recent_return": round(recent_return, 2),
                "rmse": round(rmse, 2),
                "current_price": round(current_price, 2),
                "data_points": int(len(close)),
                "success": True,
                "message": f"Generated 30-day forecast for {t}",
            }
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Stock prediction error for {ticker}: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Unable to generate prediction for '{ticker.upper()}'. Please try again or check if the ticker symbol is valid.",
        )


@router.get("/stock-info/{ticker}")
async def get_stock_info(
    ticker: str,
    current_user=Depends(get_current_user),
):
    """
    Get basic stock information without prediction.
    Useful for displaying current stock details.
    """
    try:
        t = ticker.strip().upper()
        stock = yf.Ticker(t)
        info = stock.info

        hist = stock.history(period="5d")
        if hist.empty:
            raise HTTPException(status_code=404, detail=f"No data found for ticker '{t}'")

        current_price = float(hist["Close"].iloc[-1])
        prev = float(hist["Close"].iloc[-2]) if len(hist) > 1 else current_price
        change = float(current_price - prev)
        change_percent = float((change / prev * 100)) if prev != 0 else 0.0

        return JSONResponse(
            {
                "ticker": t,
                "company_name": info.get("longName", t),
                "current_price": round(current_price, 2),
                "change": round(change, 2),
                "change_percent": round(change_percent, 2),
                "market_cap": info.get("marketCap"),
                "sector": info.get("sector", "N/A"),
                "industry": info.get("industry", "N/A"),
                "currency": info.get("currency", "USD"),
                "success": True,
            }
        )

    except Exception as e:
        logger.error(f"Error fetching stock info for {ticker}: {str(e)}")
        raise HTTPException(
            status_code=404, detail=f"Could not fetch information for ticker '{ticker.upper()}'"
        )
