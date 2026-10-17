from flask import Blueprint, jsonify, request
from pydantic import AnyHttpUrl, TypeAdapter, ValidationError

from feed.reader import FeedReadError, read_feed

feed_blueprint = Blueprint("feed", __name__, url_prefix="/feeds")
url_adapter = TypeAdapter(AnyHttpUrl)


@feed_blueprint.get("/parse")
def parse_feed():
    try:
        url = url_adapter.validate_python(request.args.get("url"))
    except ValidationError:
        return jsonify(detail="Provide a valid http(s) feed URL."), 422

    try:
        result = read_feed(url)
    except FeedReadError as error:
        return jsonify(detail=error.detail), error.status_code
    return jsonify(result.model_dump())
