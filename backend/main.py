from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import requests
from dotenv import load_dotenv
import os
import time
import xml.etree.ElementTree as ET
from urllib.parse import quote

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; Oryn/0.1)"}

CATEGORY_KEYWORDS = {
    "Cyber": ["cyberattack", "hacking", "malware", "ransomware", "cybersecurity", "cyber"],
    "Défense": ["military", "army", "nato", "defense", "weapon", "missile", "war", "troops", "armée", "défense"],
    "Renseignement": ["intelligence", "cia", "spy", "surveillance", "espionage", "secret", "renseignement"],
    "Désinformation": ["disinformation", "propaganda", "fake news", "misinformation", "désinformation"],
    "Tech": ["ai", "artificial intelligence", "technology", "algorithm", "data", "technologie"],
    "Diplomatie": ["treaty", "summit", "diplomacy", "sanctions", "talks", "accord", "négociation"],
}

def detect_category(text):
    text_lower = text.lower()
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in text_lower for kw in keywords):
            return category
    return "Politique"

def format_time(timestamp):
    diff = int(time.time() - timestamp)
    if diff < 60: return f"{diff}s"
    elif diff < 3600: return f"{diff // 60}min"
    elif diff < 86400: return f"{diff // 3600}h"
    else: return f"{diff // 86400}j"

@app.get("/")
def root():
    return {"status": "Oryn API is running"}

@app.get("/api/reddit")
def get_reddit(query: str = "geopolitics"):
    try:
        url = f"https://www.reddit.com/r/geopolitics+worldnews+europe+intelligence+cybersecurity/search.json?q={quote(query)}&sort=new&limit=15"
        response = requests.get(url, headers={"User-Agent": "oryn_app/0.1"}, timeout=10)
        data = response.json()
        results = []
        for post in data["data"]["children"]:
            p = post["data"]
            results.append({
                "id": p["id"],
                "source": f"Reddit r/{p['subreddit']}",
                "text": p["title"],
                "score": p["score"],
                "time": format_time(p["created_utc"]),
                "category": detect_category(p["title"]),
                "url": f"https://reddit.com{p['permalink']}",
            })
        return results
    except Exception as e:
        return []

@app.get("/api/news")
def get_news(query: str = "geopolitique"):
    try:
        key = os.getenv("NEWS_API_KEY")
        url = f"https://newsapi.org/v2/everything?q={quote(query)}&sortBy=publishedAt&pageSize=15&apiKey={key}"
        data = requests.get(url, timeout=10).json()
        results = []
        for article in data.get("articles", []):
            if not article.get("title") or article["title"] == "[Removed]":
                continue
            results.append({
                "id": article["url"],
                "source": article["source"]["name"],
                "text": article["title"],
                "score": None,
                "time": article["publishedAt"][:10],
                "category": detect_category(article["title"]),
                "url": article["url"],
            })
        return results
    except Exception as e:
        return []

@app.get("/api/googlenews")
def get_google_news(query: str = "geopolitique"):
    try:
        url = f"https://news.google.com/rss/search?q={quote(query)}&hl=fr&gl=FR&ceid=FR:fr"
        response = requests.get(url, headers=HEADERS, timeout=10)
        root = ET.fromstring(response.content)
        results = []
        items = root.findall(".//item")[:15]
        for item in items:
            title = item.findtext("title", "")
            link = item.findtext("link", "#")
            pub_date = item.findtext("pubDate", "")
            source_el = item.find("source")
            source_name = source_el.text if source_el is not None else "Google News"
            if not title:
                continue
            results.append({
                "id": link,
                "source": source_name,
                "text": title,
                "score": None,
                "time": pub_date[:16] if pub_date else "",
                "category": detect_category(title),
                "url": link,
            })
        return results
    except Exception as e:
        return []

@app.get("/api/feed")
def get_full_feed(query: str = "geopolitics"):
    reddit = get_reddit(query)
    news = get_news(query)
    google = get_google_news(query)
    all_results = reddit + google + news
    seen = set()
    unique = []
    for item in all_results:
        if item["text"] not in seen:
            seen.add(item["text"])
            unique.append(item)
    return unique