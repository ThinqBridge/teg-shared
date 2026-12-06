import os
from urllib.parse import urlsplit

from flask import Flask, jsonify
from flask_cors import CORS

from article.routes import article_blueprint
from feed.routes import feed_blueprint


def configured_origins(value: str | None = None) -> list[str]:
    raw_origins = os.getenv("ALLOWED_ORIGINS", "") if value is None else value
    origins: set[str] = set()
    for item in raw_origins.split(","):
        origin = item.strip()
        if not origin:
            continue
        parsed = urlsplit(origin)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(f"Invalid CORS origin: {origin}")
        try:
            port = parsed.port
        except ValueError as error:
            raise ValueError(f"Invalid CORS origin: {origin}") from error
        host = parsed.hostname.lower()
        if ":" in host:
            host = f"[{host}]"
        if port and port != (443 if parsed.scheme == "https" else 80):
            host = f"{host}:{port}"
        origins.add(f"{parsed.scheme}://{host}")
    return sorted(origins)


def create_app() -> Flask:
    application = Flask(__name__)
    origins = configured_origins()
    if origins:
        CORS(
            application,
            allow_headers=["Accept"],
            max_age=600,
            methods=["GET"],
            origins=origins,
            supports_credentials=False
        )
    application.register_blueprint(feed_blueprint)
    application.register_blueprint(article_blueprint)
    application.register_blueprint(feed_blueprint, name="service_feed", url_prefix="/service/feeds")
    application.register_blueprint(article_blueprint, name="service_article", url_prefix="/service/articles")

    @application.get("/health")
    @application.get("/service/health")
    def health():
        return jsonify(status="ok")

    return application


app = create_app()


def run() -> None:
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
