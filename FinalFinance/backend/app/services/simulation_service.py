from __future__ import annotations
from typing import Dict, Any, List
import numpy as np
import pandas as pd
from .holdings_service import get_etf_holdings, allocate_amount_by_holdings
from .advisory_service import generate_investment_advice
import yfinance as yf
from keras.models import load_model

# Load trained model
MODEL_PATH = "backend/app/models/stock_prediction_model.h5"
model = load_model(MODEL_PATH)

LOOK_BACK = 100
ENSEMBLE_SHIFTS = [0, 1, 2]

def _json_safe(arr: List[float]) -> List[float]:
    clean = np.nan_to_num(np.array(arr, dtype=float), nan=0.0, posinf=0.0, neginf=0.0)
    return clean.tolist()

def scale_window(window: np.ndarray):
    min_val = window.min()
    max_val = window.max()
    scaled = (window - min_val) / (max_val - min_val) if max_val != min_val else np.zeros_like(window)
    return scaled, min_val, max_val

def predict_stock(ticker: str, num_days: int = 100):
    """Predict future stock prices using LSTM ensemble."""
    try:
        data = yf.download(ticker, period="2y")
        if data.empty or "Close" not in data.columns:
            return {"error": f"No historical data for {ticker}."}
    except Exception as e:
        return {"error": str(e)}

    data = data[["Close"]]
    all_prices = data["Close"].values.copy()
    input_prices = all_prices[-LOOK_BACK:].reshape(-1, 1)

    predictions = []
    for day in range(num_days):
        ensemble_preds = []
        for shift in ENSEMBLE_SHIFTS:
            start_idx = max(0, len(input_prices) - LOOK_BACK - shift)
            window = input_prices[start_idx:start_idx + LOOK_BACK].reshape(-1, 1)
            scaled_window, min_val, max_val = scale_window(window)
            X_test = np.array([scaled_window])
            pred_scaled = model.predict(X_test, verbose=0)
            pred_price = pred_scaled[0][0] * (max_val - min_val) + min_val
            ensemble_preds.append(pred_price)
        day_pred = np.mean(ensemble_preds)
        recent_sma = input_prices[-10:].mean()
        day_pred = 0.7 * day_pred + 0.3 * recent_sma
        predictions.append(day_pred)
        input_prices = np.append(input_prices, [[day_pred]], axis=0)

    smoothed_preds = pd.Series(predictions).rolling(window=5, min_periods=1).mean()
    pred_pct_change = pd.Series(predictions).pct_change().fillna(0)
    volatility = pred_pct_change.rolling(window=5, min_periods=1).std().fillna(0)
    upper_band = smoothed_preds * (1 + volatility)
    lower_band = smoothed_preds * (1 - volatility)

    future_dates = pd.date_range(
        start=data.index[-1] + pd.Timedelta(days=1),
        periods=num_days,
        freq="B"
    )

    return {
        "ticker": ticker,
        "historical_dates": data.index.strftime("%Y-%m-%d").tolist(),
        "historical_prices": data["Close"].to_numpy().flatten().tolist(),
        "future_dates": future_dates.strftime("%Y-%m-%d").tolist(),
        "predictions": smoothed_preds.tolist(),
        "upper_band": upper_band.tolist(),
        "lower_band": lower_band.tolist(),
    }

def simulate_voo_investment(amount: float, prediction_payload: Dict[str, Any], holdings_limit: int = 20) -> Dict[str, Any]:
    hist_prices = prediction_payload["historical_prices"]
    preds = prediction_payload["predictions"]
    up = prediction_payload["upper_band"]
    low = prediction_payload["lower_band"]
    fut_dates = prediction_payload["future_dates"]

    if not hist_prices or not preds:
        return {"error": "Missing price series for simulation."}

    today_price = float(hist_prices[-1])
    factors = [float(p) / today_price if today_price else 0.0 for p in preds]
    factors_up = [float(u) / today_price if today_price else 0.0 for u in up]
    factors_low = [float(l) / today_price if today_price else 0.0 for l in low]

    values = [amount * f for f in factors]
    values_up = [amount * f for f in factors_up]
    values_low = [amount * f for f in factors_low]

    holdings = get_etf_holdings(limit=holdings_limit)
    allocation_now = allocate_amount_by_holdings(amount, holdings)

    return {
        "amount_invested": amount,
        "today_price": today_price,
        "future_dates": fut_dates,
        "projected_values": _json_safe(values),
        "projected_values_upper": _json_safe(values_up),
        "projected_values_lower": _json_safe(values_low),
        "holdings_allocation_now": allocation_now,
    }

def simulate_value_on_day(amount: float, prediction_payload: Dict[str, Any], day_index: int, holdings_limit: int = 20):
    sim = simulate_voo_investment(amount, prediction_payload, holdings_limit)
    if "error" in sim: return sim
    if day_index < 0 or day_index >= len(sim["future_dates"]):
        return {"error": f"day_index {day_index} out of range"}
    
    value = sim["projected_values"][day_index]
    value_up = sim["projected_values_upper"][day_index]
    value_low = sim["projected_values_lower"][day_index]
    date = sim["future_dates"][day_index]

    holdings_at_day = [
        {**h, "allocated_amount": round(h["allocated_amount"] * (value / sim["amount_invested"] if sim["amount_invested"] else 0.0), 2)}
        for h in sim["holdings_allocation_now"]
    ]

    advice = generate_investment_advice(
        date=date,
        day_index=day_index,
        projected_value=value,
        projected_value_upper=value_up,
        projected_value_lower=value_low,
        holdings_allocation=holdings_at_day,
        amount_invested=sim["amount_invested"]
    )

    return {
        "date": date,
        "day_index": day_index,
        "projected_value": value,
        "projected_value_upper": value_up,
        "projected_value_lower": value_low,
        "holdings_allocation_at_day": holdings_at_day,
        "advice": advice,
    }
