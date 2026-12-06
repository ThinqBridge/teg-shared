import httpx
import pytest
from pydantic import AnyHttpUrl, TypeAdapter

import app as app_module
from app import create_app
from feed import reader
from feed.reader import FeedReadError, FeedResult, read_feed

FEED_XML = b'''<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>Example News</title>
    <link>https://example.org/</link>
    <description>Latest stories</description>
    <item>
      <guid>story-1</guid>
      <title>First story</title>
      <link>https://example.org/story-1</link>
      <pubDate>Sat, 17 Oct 2026 12:00:00 GMT</pubDate>
      <description>A short summary</description>
    </item>
  </channel>
</rss>'''


def as_url(value: str) -> AnyHttpUrl:
    return TypeAdapter(AnyHttpUrl).validate_python(value)


def test_parses_feed_metadata_and_entries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=FEED_XML, request=request))

    result = read_feed(as_url("https://example.org/rss"), transport=transport)

    assert result.title == "Example News"
    assert result.description == "Latest stories"
    assert len(result.entries) == 1
    assert result.entries[0].id == "story-1"
    assert result.entries[0].title == "First story"
    assert result.entries[0].link == "https://example.org/story-1"


def test_rejects_private_host_before_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["127.0.0.1"])
    transport = httpx.MockTransport(lambda _request: pytest.fail("must not fetch private host"))

    with pytest.raises(FeedReadError) as error:
        read_feed(as_url("http://localhost/feed"), transport=transport)

    assert error.value.status_code == 422


def test_follows_feed_redirects_and_resolves_relative_entries(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    calls = []

    def respond(request):
        calls.append(str(request.url))
        if request.url.host == "example.org":
            return httpx.Response(301, headers={"location": "https://feeds.example.com/news/rss"})
        return httpx.Response(200, content=FEED_XML.replace(b"https://example.org/story-1", b"story-1"))

    result = read_feed(as_url("http://example.org/rss"), transport=httpx.MockTransport(respond))
    assert len(calls) == 2
    assert result.entries[0].link == "https://feeds.example.com/news/story-1"


def test_feed_redirect_cannot_fetch_private_destination(monkeypatch):
    monkeypatch.setattr(
        reader, "resolve_host",
        lambda host: ["127.0.0.1"] if host == "localhost" else ["93.184.216.34"]
    )
    calls = []

    def respond(request):
        calls.append(str(request.url))
        return httpx.Response(302, headers={"location": "http://localhost/private"})

    with pytest.raises(FeedReadError, match="public IP"):
        read_feed(as_url("https://example.org/rss"), transport=httpx.MockTransport(respond))
    assert len(calls) == 1


def test_feed_redirect_loop_is_bounded(monkeypatch):
    monkeypatch.setattr(reader, "resolve_host", lambda _host: ["93.184.216.34"])
    calls = []

    def respond(request):
        calls.append(str(request.url))
        return httpx.Response(302, headers={"location": "/rss"})

    with pytest.raises(FeedReadError, match="redirect limit"):
        read_feed(as_url("https://example.org/rss"), transport=httpx.MockTransport(respond))
    assert len(calls) == 6


@pytest.mark.parametrize("prefix", ["", "/service"])
def test_parse_route_returns_normalized_feed(monkeypatch: pytest.MonkeyPatch, prefix: str) -> None:
    monkeypatch.setattr("feed.routes.read_feed", lambda _url: FeedResult(title="Example News", entries=[]))
    response = create_app().test_client().get(f"{prefix}/feeds/parse", query_string={"url": "https://example.org/rss"})

    assert response.status_code == 200
    assert response.json == {"description": None, "entries": [], "link": None, "title": "Example News", "updated": None}


@pytest.mark.parametrize("path", ["/health", "/service/health"])
def test_health_route(path: str) -> None:
    response = create_app().test_client().get(path)
    assert response.status_code == 200
    assert response.json == {"status": "ok"}


def test_cors_allows_only_configured_origins_and_get(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://app.example.com,http://localhost:3001")
    client = create_app().test_client()

    allowed = client.get("/health", headers={"Origin": "https://app.example.com"})
    rejected = client.get("/health", headers={"Origin": "https://untrusted.example"})
    preflight = client.options(
        "/feeds/parse",
        headers={
            "Origin": "http://localhost:3001",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Accept"
        }
    )
    post_preflight = client.options(
        "/feeds/parse",
        headers={"Origin": "https://app.example.com", "Access-Control-Request-Method": "POST"}
    )

    assert allowed.headers["Access-Control-Allow-Origin"] == "https://app.example.com"
    assert "Access-Control-Allow-Origin" not in rejected.headers
    assert preflight.status_code == 200
    assert preflight.headers["Access-Control-Allow-Origin"] == "http://localhost:3001"
    assert "GET" in preflight.headers["Access-Control-Allow-Methods"]
    assert "POST" not in post_preflight.headers.get("Access-Control-Allow-Methods", "")


def test_cors_rejects_non_origin_configuration() -> None:
    with pytest.raises(ValueError, match="Invalid CORS origin"):
        app_module.configured_origins("https://app.example.com/path")


def test_run_uses_port_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, object]] = []
    monkeypatch.setenv("PORT", "9123")
    monkeypatch.setattr(app_module, "app", type("App", (), {"run": lambda _self, **kwargs: calls.append(kwargs)})())

    app_module.run()

    assert calls == [{"host": "0.0.0.0", "port": 9123}]
