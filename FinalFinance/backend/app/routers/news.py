# Create this file as: backend/app/routers/news.py

from fastapi import APIRouter, HTTPException, Depends
import httpx
import os
from typing import List, Dict, Any
from datetime import datetime, timedelta
import asyncio

router = APIRouter(prefix="/api/news", tags=["news"])

# Free NewsAPI.org - Get your free API key from https://newsapi.org/register
NEWS_API_KEY = os.getenv("NEWS_API_KEY", "your_newsapi_key_here")
NEWS_API_BASE = "https://newsapi.org/v2"


async def fetch_newsapi_articles() -> List[Dict[str, Any]]:
    """Fetch financial news from NewsAPI.org"""
    if NEWS_API_KEY == "your_newsapi_key_here":
        return []

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # Get financial news from the past 7 days
            from_date = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")

            params = {
                "apiKey": NEWS_API_KEY,
                "q": "finance OR stock market OR economy OR investment OR trading OR cryptocurrency",
                "language": "en",
                "sortBy": "publishedAt",
                "pageSize": 20,
                "from": from_date
            }

            response = await client.get(f"{NEWS_API_BASE}/everything", params=params)

            if response.status_code == 200:
                data = response.json()
                articles = []

                for article in data.get("articles", []):
                    # Filter out articles with [Removed] content
                    if article.get("title") and "[Removed]" not in article.get("title", ""):
                        articles.append({
                            "id": f"newsapi_{hash(article.get('url', ''))}",
                            "title": article.get("title", "").replace(" - " + article.get("source", {}).get("name", ""),
                                                                      ""),
                            "description": article.get("description", "")[:200] + "..." if len(
                                article.get("description", "")) > 200 else article.get("description", ""),
                            "source": article.get("source", {}).get("name", "Unknown"),
                            "url": article.get("url"),
                            "publishedAt": article.get("publishedAt"),
                            "urlToImage": article.get("urlToImage")
                        })

                return articles[:15]  # Limit to 15 articles

    except Exception as e:
        print(f"NewsAPI fetch error: {e}")

    return []


async def fetch_backup_news() -> List[Dict[str, Any]]:
    """Backup financial news using Financial Modeling Prep (free tier)"""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # FMP offers free general market news
            response = await client.get("https://financialmodelingprep.com/api/v3/stock_news?limit=15")

            if response.status_code == 200:
                data = response.json()
                articles = []

                for i, article in enumerate(data[:15]):
                    articles.append({
                        "id": f"fmp_{i}",
                        "title": article.get("title", "Financial News Update"),
                        "description": article.get("text", "")[:200] + "..." if len(
                            article.get("text", "")) > 200 else article.get("text", ""),
                        "source": article.get("site", "Financial Modeling Prep"),
                        "url": article.get("url", "#"),
                        "publishedAt": article.get("publishedDate", datetime.now().isoformat()),
                        "urlToImage": article.get("image")
                    })

                return articles

    except Exception as e:
        print(f"Backup news fetch error: {e}")

    return []


async def get_mock_news() -> List[Dict[str, Any]]:
    """Generate mock financial news as fallback"""
    mock_articles = [
        {
            "id": "mock_1",
            "title": "Global Markets Show Resilience Amid Economic Uncertainty",
            "description": "Major stock indices maintain stability as investors navigate through mixed economic signals and geopolitical developments.",
            "source": "Market Watch",
            "url": "#",
            "publishedAt": datetime.now().isoformat(),
            "urlToImage": None
        },
        {
            "id": "mock_2",
            "title": "Cryptocurrency Market Experiences Renewed Interest",
            "description": "Digital assets see increased trading volume as institutional investors explore blockchain technology applications.",
            "source": "Crypto Daily",
            "url": "#",
            "publishedAt": (datetime.now() - timedelta(hours=2)).isoformat(),
            "urlToImage": None
        },
        {
            "id": "mock_3",
            "title": "Central Bank Policies Impact Global Investment Strategies",
            "description": "Financial experts analyze the effects of monetary policy changes on international investment flows and market dynamics.",
            "source": "Financial Times",
            "url": "#",
            "publishedAt": (datetime.now() - timedelta(hours=4)).isoformat(),
            "urlToImage": None
        },
        {
            "id": "mock_4",
            "title": "Technology Sector Leads Market Innovation",
            "description": "Tech companies continue to drive market growth with breakthrough innovations in artificial intelligence and cloud computing.",
            "source": "Tech Finance",
            "url": "#",
            "publishedAt": (datetime.now() - timedelta(hours=6)).isoformat(),
            "urlToImage": None
        },
        {
            "id": "mock_5",
            "title": "Emerging Markets Attract International Investment",
            "description": "Developing economies see increased capital inflows as investors seek diversification and growth opportunities.",
            "source": "Global Economics",
            "url": "#",
            "publishedAt": (datetime.now() - timedelta(hours=8)).isoformat(),
            "urlToImage": None
        },
        {
            "id": "mock_6",
            "title": "Sustainable Finance Gains Momentum",
            "description": "ESG investing continues to grow as companies and investors prioritize environmental and social responsibility.",
            "source": "Green Finance",
            "url": "#",
            "publishedAt": (datetime.now() - timedelta(hours=10)).isoformat(),
            "urlToImage": None
        }
    ]

    return mock_articles


@router.get("/financial")
async def get_financial_news():
    """Get latest financial news from multiple sources"""
    try:
        # Try NewsAPI first
        articles = await fetch_newsapi_articles()

        # If NewsAPI fails or returns few articles, try backup
        if len(articles) < 5:
            backup_articles = await fetch_backup_news()
            articles.extend(backup_articles)

        # If still not enough articles, use mock data
        if len(articles) < 3:
            mock_articles = await get_mock_news()
            articles.extend(mock_articles)

        # Remove duplicates based on title similarity
        seen_titles = set()
        unique_articles = []

        for article in articles:
            title_words = set(article.get("title", "").lower().split()[:5])  # First 5 words
            title_signature = frozenset(title_words)

            if title_signature not in seen_titles:
                seen_titles.add(title_signature)
                unique_articles.append(article)

                if len(unique_articles) >= 12:  # Limit to 12 articles
                    break

        return {
            "success": True,
            "articles": unique_articles,
            "total": len(unique_articles),
            "last_updated": datetime.now().isoformat()
        }

    except Exception as e:
        # Return mock data if everything fails
        mock_articles = await get_mock_news()
        return {
            "success": False,
            "error": str(e),
            "articles": mock_articles,
            "total": len(mock_articles),
            "last_updated": datetime.now().isoformat()
        }


@router.get("/sources")
async def get_news_sources():
    """Get available news sources"""
    return {
        "sources": [
            {"id": "newsapi", "name": "NewsAPI.org", "active": NEWS_API_KEY != "your_newsapi_key_here"},
            {"id": "fmp", "name": "Financial Modeling Prep", "active": True},
            {"id": "mock", "name": "Mock Data", "active": True}
        ]
    }