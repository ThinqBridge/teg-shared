import hashlib
from datetime import timezone

import httpx
from newspaper import Article
from newspaper.article import ArticleException
from pydantic import AnyHttpUrl, BaseModel

from feed.reader import FeedReadError, fetch_public_document

MAX_ARTICLE_BYTES = 5_000_000


class ArticleResult(BaseModel):
    author: str | None
    contentHash: str
    contentText: str
    description: str | None
    imageUrl: str | None
    language: str | None
    publishedAt: str | None
    siteName: str | None
    title: str


def read_article(url: AnyHttpUrl, transport: httpx.BaseTransport | None = None) -> ArticleResult:
    html, final_url = fetch_public_document(
        url, transport=transport, max_bytes=MAX_ARTICLE_BYTES, follow_redirects=True
    )
    article = Article(
        final_url, fetch_images=False, follow_meta_refresh=False, max_text=MAX_ARTICLE_BYTES
    )
    try:
        article.download(input_html=html, ignore_read_more=True)
        article.parse()
    except ArticleException as error:
        raise FeedReadError(422, "Unable to extract article content.") from error

    text = article.text.strip()
    title = article.title.strip()
    if not text or not title:
        raise FeedReadError(422, "Page does not contain an extractable article title and text.")
    published = article.publish_date
    if published and published.tzinfo is None:
        published = published.replace(tzinfo=timezone.utc)
    return ArticleResult(
        author=", ".join(article.authors) or None,
        contentHash=hashlib.sha256(text.encode("utf-8")).hexdigest(),
        contentText=text,
        description=article.meta_description or None,
        imageUrl=article.top_image or None,
        language=article.meta_lang or None,
        publishedAt=published.isoformat() if published else None,
        siteName=article.meta_site_name or None,
        title=title
    )
