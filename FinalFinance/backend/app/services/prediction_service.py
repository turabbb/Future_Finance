import yfinance as yf
import numpy as np
import pandas as pd
from keras.models import load_model

# Load trained LSTM model
MODEL_PATH = "backend/app/models/stock_prediction_model.h5"
model = load_model(MODEL_PATH)

# Constants
LOOK_BACK = 100
ENSEMBLE_SHIFTS = [0, 1, 2]


def scale_window(window: np.ndarray):
    """
    Scales input window to [0,1] range for model prediction.
    Handles edge case when max == min (flat window).
    """
    min_val = window.min()
    max_val = window.max()
    scaled = (window - min_val) / (max_val - min_val) if max_val != min_val else np.zeros_like(window)
    return scaled, min_val, max_val


def predict_stock(ticker: str, num_days: int = 100):
    """
    Predicts future stock prices using an ensemble of shifted LSTM windows.
    Returns historical data + future predictions with volatility bands.
    """

    # ---------------------------
    # Fetch historical data
    # ---------------------------
    try:
        data = yf.download(ticker, period="2y")
        if data.empty or "Close" not in data.columns:
            return {"error": f"No historical data found for ticker '{ticker}'."}
    except Exception as e:
        return {"error": f"Failed to fetch data for {ticker}: {str(e)}"}

    # Keep only closing prices
    data = data[["Close"]]
    all_prices = data["Close"].values.copy()
    input_prices = all_prices[-LOOK_BACK:].reshape(-1, 1)

    # ---------------------------
    # Predict future prices
    # ---------------------------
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

        # Ensemble averaging + SMA anchoring
        day_pred = np.mean(ensemble_preds)
        recent_sma = input_prices[-10:].mean()
        day_pred = 0.7 * day_pred + 0.3 * recent_sma

        predictions.append(day_pred)
        input_prices = np.append(input_prices, [[day_pred]], axis=0)

    # ---------------------------
    # Post-processing
    # ---------------------------
    smoothed_preds = pd.Series(predictions).rolling(window=5, min_periods=1).mean()
    pred_pct_change = pd.Series(predictions).pct_change().fillna(0)
    volatility = pred_pct_change.rolling(window=5, min_periods=1).std().fillna(0)

    upper_band = smoothed_preds * (1 + volatility)
    lower_band = smoothed_preds * (1 - volatility)

    # Ensure JSON-safe (no NaN/Inf)
    smoothed_preds = np.nan_to_num(smoothed_preds, nan=0.0, posinf=0.0, neginf=0.0)
    upper_band = np.nan_to_num(upper_band, nan=0.0, posinf=0.0, neginf=0.0)
    lower_band = np.nan_to_num(lower_band, nan=0.0, posinf=0.0, neginf=0.0)

    # Generate future business-day dates
    future_dates = pd.date_range(
        start=data.index[-1] + pd.Timedelta(days=1),
        periods=num_days,
        freq="B"
    )

    # ---------------------------
    # Return structured response
    # ---------------------------
    return {
        "ticker": ticker,
        # Ensure a flat list is returned here
        "historical_dates": data.index.strftime("%Y-%m-%d").tolist(),
        "historical_prices": data["Close"].to_numpy().flatten().tolist(), # <--- Change this line
        "future_dates": future_dates.strftime("%Y-%m-%d").tolist(),
        "predictions": smoothed_preds.tolist(),
        "upper_band": upper_band.tolist(),
        "lower_band": lower_band.tolist(),
    }

