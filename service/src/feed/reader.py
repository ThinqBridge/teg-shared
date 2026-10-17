import ipaddress
import socket
from urllib.parse import urlsplit

import feedparser
import httpx
from pydantic import AnyHttpUrl, BaseModel

MAX_FEED_BYTES = 2_000_000
REQUEST_TIMEOUT_SECONDS = 10
USER_AGENT = "thinqBridge-feed-reader/0.1"


class FeedReadError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


class FeedEntry(BaseModel):
    id: str
    link: str | None = None
    published: str | None = None
    summary: str | None = None
    title: str


class FeedResult(BaseModel):
    description: str | None = None
    entries: list[FeedEntry]
    link: str | None = None
    title: str
    updated: str | None = None


def resolve_host(host: str) -> list[str]:
    try:
        results = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except OSError as error:
        raise FeedReadError(502, "Unable to resolve feed host.") from error
    return list({result[4][0] for result in results})


def validate_public_url(url: AnyHttpUrl) -> str:
    parsed = urlsplit(str(url))
    if parsed.username or parsed.password or not parsed.hostname:
        raise FeedReadError(422, "Feed URL must not include credentials.")

    addresses = resolve_host(parsed.hostname)
    if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
        raise FeedReadError(422, "Feed host must resolve to a public IP address.")
    return str(url)


def read_feed(url: AnyHttpUrl, transport: httpx.BaseTransport | None = None) -> FeedResult:
    feed_url = validate_public_url(url)
    body = bytearray()
    try:
        with httpx.Client(
            follow_redirects=False,
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport
        ) as client:
            with client.stream("GET", feed_url) as response:
                if response.is_redirect:
                    raise FeedReadError(422, "Feed redirects are not supported.")
                response.raise_for_status()
                for chunk in response.iter_bytes():
                    body.extend(chunk)
                    if len(body) > MAX_FEED_BYTES:
                        raise FeedReadError(413, "Feed response exceeds the 2 MB limit.")
    except FeedReadError:
        raise
    except httpx.TimeoutException as error:
        raise FeedReadError(504, "Feed request timed out.") from error
    except httpx.HTTPStatusError as error:
        raise FeedReadError(502, "Feed server returned an unsuccessful response.") from error
    except httpx.HTTPError as error:
        raise FeedReadError(502, "Unable to read feed response.") from error

    parsed = feedparser.parse(bytes(body))
    if parsed.bozo and not parsed.version:
        raise FeedReadError(422, "Response is not a valid RSS or Atom feed.")

    entries = [
        FeedEntry(
            id=str(entry.get("id") or entry.get("link") or entry.get("title") or index),
            link=entry.get("link"),
            published=entry.get("published") or entry.get("updated"),
            summary=entry.get("summary"),
            title=str(entry.get("title") or "Untitled")
        )
        for index, entry in enumerate(parsed.entries)
    ]
    return FeedResult(
        description=parsed.feed.get("subtitle") or parsed.feed.get("description"),
        entries=entries,
        link=parsed.feed.get("link"),
        title=str(parsed.feed.get("title") or "Untitled feed"),
        updated=parsed.feed.get("updated")
    )
