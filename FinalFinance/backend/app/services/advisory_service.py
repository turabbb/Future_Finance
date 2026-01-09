from __future__ import annotations
import os
import math
from typing import List, Dict, Any, Optional
from openai import OpenAI
from openai._exceptions import OpenAIError

# ---- Config ----
_OPENAI_MODEL = os.getenv("OPENAI_ADVISOR_MODEL", "gpt-4o-mini")
_client: Optional[OpenAI] = None

def _get_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI()
    return _client

def _fmt_currency(x: float) -> str:
    try:
        if x is None or math.isnan(float(x)) or math.isinf(float(x)):
            return "-"
        return f"${float(x):,.2f}"
    except Exception:
        return "-"

def _summarize_top_holdings(holdings_allocation: List[Dict[str, Any]], top_n: int = 10) -> str:
    if not holdings_allocation:
        return "No holdings allocation available."
    rows = []
    for h in holdings_allocation[:top_n]:
        sym = h.get("symbol") or "—"
        name = h.get("name") or "—"
        w = h.get("weight_pct", 0.0)
        amt = h.get("allocated_amount", 0.0)
        rows.append(f"- {sym} ({name}): {w:.2f}% weight, ~{_fmt_currency(amt)} allocated")
    if len(holdings_allocation) > top_n:
        rows.append(f"- (+{len(holdings_allocation)-top_n} more)")
    return "\n".join(rows)

def _build_prompt(
    date: str,
    day_index: int,
    projected_value: float,
    projected_value_upper: float,
    projected_value_lower: float,
    holdings_allocation: List[Dict[str, Any]],
    amount_invested: float,
) -> str:
    holdings_text = _summarize_top_holdings(holdings_allocation, top_n=10)
    invested = _fmt_currency(amount_invested)
    pv = _fmt_currency(projected_value)
    pv_up = _fmt_currency(projected_value_upper)
    pv_low = _fmt_currency(projected_value_lower)
    
    examples = """
    Example 1: Projection: $4,800 (range $4,780–$4,820), Investment: $5,000
    
    • Market Analysis: VOO displays stability around $4,800 with minimal volatility ($4,780-$4,820), indicating balanced market conditions.
    • Current Position: Investment of $5,000 against projected value of $4,800 suggests 4% unrealized loss.
    • Technical Outlook: Support level identified at $4,780; resistance at $4,820 with narrow trading range.
    • Recommended Strategy: Maintain core position while implementing dollar-cost averaging on dips approaching $4,780 support.
    • Position Management: Set price alerts at range boundaries to capitalize on potential breakouts or breakdowns.
    
    Example 2: Projection: $4,950 (range $4,900–$5,000), Investment: $10,000
    
    • Market Analysis: ETF demonstrates positive momentum with approaching resistance at psychological $5,000 level.
    • Current Position: $10,000 allocation trending toward projected $4,950, indicating 1-2% unrealized loss with improvement potential.
    • Technical Outlook: Established support at $4,900 with clear resistance at $5,000; consolidation likely before next directional move.
    • Recommended Strategy: Consider rebalancing 10-15% of position near upper range ($5,000) if volume indicators confirm resistance.
    • Risk Management: Implement trailing stop methodology at 2% below dynamic moving average to protect against potential reversals.
    """
    
    return f"""
You are an elite investment strategist providing precise, actionable market analysis. Your expertise combines technical analysis, quantitative modeling, and market psychology.

INVESTMENT SNAPSHOT:
Ticker: VOO
Date: {date} (Day index: {day_index})
Capital Deployed: {invested}
Projected Valuation: {pv} (range {pv_low}–{pv_up})
Portfolio Composition:
{holdings_text}

RESPONSE FORMAT INSTRUCTIONS:
- Present your analysis as professional bullet points without asterisks, bold formatting, or markdown
- Each bullet should start with a clear category label followed by a colon
- Use precise financial terminology appropriate for sophisticated investors
- Provide specific technical levels, percentages, and actionable insights
- Never include disclaimers, qualifiers, or statements about "not being financial advice"

KEY ANALYSIS COMPONENTS:
• Market Analysis: Current position relative to projections and market context
• Technical Outlook: Support/resistance levels, volatility assessment, trend direction
• Risk Assessment: Quantify downside exposure and probability based on projection range
• Strategic Recommendation: Specific position management tactics (entry/exit points, allocation adjustments)
• Opportunity Framework: Timeline for potential tactical adjustments based on market movements

FORMAT EXAMPLES:
{examples}

Now provide your professional investment analysis for the above portfolio snapshot:
""".strip()

def generate_investment_advice(
    date: str,
    day_index: int,
    projected_value: float,
    projected_value_upper: float,
    projected_value_lower: float,
    holdings_allocation: List[Dict[str, Any]],
    amount_invested: float,
) -> str:
    prompt = _build_prompt(
        date=date,
        day_index=day_index,
        projected_value=projected_value,
        projected_value_upper=projected_value_upper,
        projected_value_lower=projected_value_lower,
        holdings_allocation=holdings_allocation,
        amount_invested=amount_invested,
    )
    try:
        client = _get_client()
        resp = client.chat.completions.create(
            model=_OPENAI_MODEL,
            messages=[
                {"role": "system", "content": "You are an elite investment strategist providing precise, actionable market analysis in bullet point format. Never include disclaimers about 'not being financial advice'."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.7,
            max_tokens=450,
        )
        text = (resp.choices[0].message.content or "").strip()
        if not text:
            raise ValueError("Empty response from model.")
        return text
    except (OpenAIError, Exception):
        # Calculate some metrics for the fallback response
        volatility_range = projected_value_upper - projected_value_lower
        performance_pct = ((projected_value/amount_invested) - 1) * 100 if amount_invested > 0 else 0
        
        return (
            f"• Market Update: Analysis for VOO as of {date} indicates projected valuation of {_fmt_currency(projected_value)} within a range of {_fmt_currency(projected_value_lower)} to {_fmt_currency(projected_value_upper)}.\n"
            f"• Technical Assessment: Current projection demonstrates a {_fmt_currency(volatility_range)} volatility band, suggesting {abs(volatility_range) < projected_value * 0.02 and 'low' or 'moderate'} market uncertainty.\n"
            f"• Capital Position: With deployed capital of {_fmt_currency(amount_invested)}, position shows a {performance_pct:.1f}% projected performance variance.\n"
            f"• Strategic Recommendation: Maintain position with heightened monitoring of support/resistance levels while preparing contingency tactics for both bullish and bearish scenarios.\n"
            f"• Risk Management: Implement appropriate position sizing and consider tactical hedging strategies if volatility expands beyond projected boundaries."
        )
