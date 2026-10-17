from flask import Blueprint, jsonify, request
from pydantic import AnyHttpUrl, TypeAdapter, ValidationError

from article.reader import read_article
from feed.reader import FeedReadError

article_blueprint = Blueprint("article", __name__, url_prefix="/articles")
url_adapter = TypeAdapter(AnyHttpUrl)


@article_blueprint.get("/extract")
def extract_article():
    try:
        url = url_adapter.validate_python(request.args.get("url"))
        result = read_article(url)
    except ValidationError:
        return jsonify(detail="Provide a valid http(s) article URL."), 422
    except FeedReadError as error:
        return jsonify(detail=error.detail), error.status_code
    return jsonify(result.model_dump())
