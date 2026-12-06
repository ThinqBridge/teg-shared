import hashlib

import httpx
import pytest
from pydantic import AnyHttpUrl

from app import create_app
from article.reader import read_article
from feed import reader
from feed.reader import FeedReadError

ARTICLE_HTML = (
    '<html lang="en"><head><title>A practical guide to community gardens</title>'
    '<meta property="og:type" content="article">'
    '<meta property="og:site_name" content="Example News">'
    '<meta name="author" content="Alex Smith">'
    '<meta name="description" content="How neighbours grow food together.">'
    '<meta property="article:published_time" content="2026-10-17T12:00:00Z">'
    '</head><body><article><h1>A practical guide to community gardens</h1>'
    + '<p>Community gardens give neighbours a place to grow vegetables together. '
    'Volunteers share tools, prepare the soil, and help new growers learn useful skills. '
    'A reliable watering schedule keeps the plants healthy throughout the summer. '
    'Each garden also creates space for conversations and shared meals.</p>' * 6
    + '</article></body></html>'
).encode()


def test_extracts_article_text_and_metadata(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    result = read_article(
        AnyHttpUrl("https://example.org/gardening"),
        transport=httpx.MockTransport(lambda request: httpx.Response(200, content=ARTICLE_HTML))
    )
    assert result.title == "A practical guide to community gardens"
    assert "Community gardens give neighbours" in result.contentText
    assert result.siteName == "Example News"
    assert result.author == "Alex Smith"
    assert result.description == "How neighbours grow food together."
    assert result.contentHash == hashlib.sha256(result.contentText.encode()).hexdigest()
    assert result.publishedAt == "2026-10-17T12:00:00+00:00"


def test_article_redirect_revalidates_destination(monkeypatch):
    monkeypatch.setattr(
        reader, "resolve_host",
        lambda host: ["127.0.0.1"] if host == "localhost" else ["93.184.216.34"]
    )
    calls = []

    def respond(request):
        calls.append(str(request.url))
        return httpx.Response(302, headers={"location": "http://localhost/private"})

    with pytest.raises(FeedReadError, match="public IP"):
        read_article(AnyHttpUrl("https://example.org/article"), transport=httpx.MockTransport(respond))
    assert len(calls) == 1


def test_article_follows_public_redirect(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    calls = []

    def respond(request):
        calls.append(request.url.path)
        if request.url.path == "/old":
            return httpx.Response(302, headers={"location": "/article"})
        return httpx.Response(200, content=ARTICLE_HTML)

    result = read_article(AnyHttpUrl("https://example.org/old"), transport=httpx.MockTransport(respond))
    assert result.contentText
    assert calls == ["/old", "/article"]


def test_article_response_size_is_bounded(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    with pytest.raises(FeedReadError, match="5 MB"):
        read_article(
            AnyHttpUrl("https://example.org/article"),
            transport=httpx.MockTransport(lambda request: httpx.Response(200, content=b"x" * 5_000_001))
        )


def test_article_requires_text_and_title(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    with pytest.raises(FeedReadError, match="extractable article"):
        read_article(
            AnyHttpUrl("https://example.org/empty"),
            transport=httpx.MockTransport(lambda request: httpx.Response(200, content=b"<html></html>"))
        )


@pytest.mark.parametrize("prefix", ["", "/service"])
def test_article_endpoint_validation_and_errors(monkeypatch, prefix):
    client = create_app().test_client()
    assert client.get(f"{prefix}/articles/extract").status_code == 422

    def fail(_url):
        raise FeedReadError(504, "Article request timed out.")

    monkeypatch.setattr("article.routes.read_article", fail)
    response = client.get(f"{prefix}/articles/extract", query_string={"url": "https://example.org/article"})
    assert response.status_code == 504
    assert response.json == {"detail": "Article request timed out."}
