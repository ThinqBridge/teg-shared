import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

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
    body, final_url = fetch_public_document(url, transport=transport, follow_redirects=True)
    parsed = feedparser.parse(body)
    if parsed.bozo and not parsed.version:
        raise FeedReadError(422, "Response is not a valid RSS or Atom feed.")

    entries = [
        FeedEntry(
            id=str(entry.get("id") or entry.get("link") or entry.get("title") or index),
            link=urljoin(final_url, entry["link"]) if entry.get("link") else None,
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


def fetch_public_document(
    url: AnyHttpUrl,
    transport: httpx.BaseTransport | None = None,
    max_bytes: int = MAX_FEED_BYTES,
    follow_redirects: bool = False
) -> tuple[bytes, str]:
    document_url = str(url)
    body = bytearray()
    try:
        with httpx.Client(
            follow_redirects=False,
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport,
            trust_env=False
        ) as client:
            for hop in range(6):
                document_url = validate_public_url(AnyHttpUrl(document_url))
                with client.stream("GET", document_url) as response:
                    if response.is_redirect:
                        if not follow_redirects:
                            raise FeedReadError(422, "Feed redirects are not supported.")
                        location = response.headers.get("location")
                        if not location or hop == 5:
                            raise FeedReadError(422, "Content redirect limit exceeded or missing destination.")
                        document_url = str(response.url.join(location))
                        continue
                    response.raise_for_status()
                    for chunk in response.iter_bytes():
                        body.extend(chunk)
                        if len(body) > max_bytes:
                            raise FeedReadError(413, f"Response exceeds the {max_bytes // 1_000_000} MB limit.")
                    return bytes(body), document_url
    except FeedReadError:
        raise
    except httpx.TimeoutException as error:
        raise FeedReadError(504, "Content request timed out.") from error
    except httpx.HTTPStatusError as error:
        raise FeedReadError(502, "Content server returned an unsuccessful response.") from error
    except httpx.HTTPError as error:
        raise FeedReadError(502, "Unable to read content response.") from error

    raise FeedReadError(422, "Content redirect limit exceeded.")
