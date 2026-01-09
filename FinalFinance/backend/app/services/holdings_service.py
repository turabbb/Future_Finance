from typing import List, Dict, Any

# Hardcoded top 20 VOO holdings (approximate weights)
VOO_HOLDINGS = [
    {"symbol": "AAPL", "name": "Apple Inc.", "weight_pct": 7.0},
    {"symbol": "MSFT", "name": "Microsoft Corp.", "weight_pct": 6.0},
    {"symbol": "AMZN", "name": "Amazon.com Inc.", "weight_pct": 3.5},
    {"symbol": "NVDA", "name": "NVIDIA Corp.", "weight_pct": 3.0},
    {"symbol": "GOOGL", "name": "Alphabet Inc. Class A", "weight_pct": 2.5},
    {"symbol": "GOOG", "name": "Alphabet Inc. Class C", "weight_pct": 2.4},
    {"symbol": "TSLA", "name": "Tesla Inc.", "weight_pct": 2.0},
    {"symbol": "BRK.B", "name": "Berkshire Hathaway Inc. Class B", "weight_pct": 1.8},
    {"symbol": "UNH", "name": "UnitedHealth Group Inc.", "weight_pct": 1.7},
    {"symbol": "JNJ", "name": "Johnson & Johnson", "weight_pct": 1.6},
    {"symbol": "XOM", "name": "Exxon Mobil Corp.", "weight_pct": 1.4},
    {"symbol": "JPM", "name": "JPMorgan Chase & Co.", "weight_pct": 1.3},
    {"symbol": "V", "name": "Visa Inc.", "weight_pct": 1.2},
    {"symbol": "PG", "name": "Procter & Gamble Co.", "weight_pct": 1.1},
    {"symbol": "HD", "name": "Home Depot Inc.", "weight_pct": 1.0},
    {"symbol": "MA", "name": "Mastercard Inc.", "weight_pct": 0.9},
    {"symbol": "DIS", "name": "Walt Disney Co.", "weight_pct": 0.8},
    {"symbol": "PYPL", "name": "PayPal Holdings Inc.", "weight_pct": 0.7},
    {"symbol": "BAC", "name": "Bank of America Corp.", "weight_pct": 0.6},
    {"symbol": "KO", "name": "Coca-Cola Co.", "weight_pct": 0.6},
]

def get_etf_holdings(ticker: str = "VOO", limit: int = 20) -> List[Dict[str, Any]]:
    """ Returns ETF holdings (hardcoded for VOO). """
    if ticker.upper() == "VOO":
        return VOO_HOLDINGS[:limit]
    return []  # empty for other tickers

def allocate_amount_by_holdings(amount: float, holdings: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """ Splits a user investment amount across holdings by weight. """
    total_weight = sum(h.get("weight_pct", 0.0) for h in holdings) or 1.0
    allocated = []
    for h in holdings:
        w = float(h.get("weight_pct", 0.0))
        dollars = amount * (w / total_weight)
        allocated.append({
            "symbol": h.get("symbol"),
            "name": h.get("name"),
            "weight_pct": round(w, 2),
            "allocated_amount": round(dollars, 2),
        })
    return allocated
