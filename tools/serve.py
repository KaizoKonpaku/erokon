#!/usr/bin/env python3
"""Runs erokon on this computer, including the page for setting up suss.

    python3 tools/serve.py [port]

The editor only exists here. It writes straight into assets/suss, so a
published copy of the site can be played but not edited.
"""
import hashlib
import json
import os
import re
import secrets
import sys
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

SITE = Path(__file__).resolve().parent.parent
GAME = SITE / "assets/suss/game.json"
IMAGES = SITE / "assets/suss/images"
IMAGE_NAME = re.compile(r"[0-9a-f]{16}\.(?:webp|jpg|png)")
MAX_IMAGE = 15 * 1024 * 1024
MAX_GAME = 1024 * 1024
LOCK = threading.Lock()


class Rejected(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def version(data):
    return hashlib.sha256(data).hexdigest()[:16]


def image_extension(data):
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    raise Rejected(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "That file isn’t a picture I can save.")


def clean_game(value):
    """Return the game with only the known fields, or explain what is wrong."""

    def fail(reason):
        raise Rejected(HTTPStatus.BAD_REQUEST, reason)

    def text(item, longest, name, required=True):
        if not isinstance(item, str):
            fail(f"{name} must be text.")
        item = item.strip()
        if required and not item:
            fail(f"{name} is empty.")
        if len(item) > longest:
            fail(f"{name} can be up to {longest} characters.")
        return item

    if not isinstance(value, dict):
        fail("That isn’t a game.")
    options, pictures = value.get("options"), value.get("pictures")
    if not isinstance(options, list) or not 2 <= len(options) <= 50:
        fail("The game needs 2 to 50 options.")
    if not isinstance(pictures, list) or len(pictures) > 200:
        fail("The game fits up to 200 pictures.")

    question = text(value.get("question"), 120, "The question")
    options = [text(option, 40, f"Option {number}") for number, option in enumerate(options, 1)]
    if len({option.casefold() for option in options}) != len(options):
        fail("Two options are the same.")

    cleaned = []
    for number, picture in enumerate(pictures, 1):
        if not isinstance(picture, dict):
            fail(f"Picture {number} isn’t a picture.")
        image, answer = picture.get("image"), picture.get("answer")
        if not isinstance(image, str) or not IMAGE_NAME.fullmatch(image):
            fail(f"Picture {number} has a bad name.")
        if not (IMAGES / image).is_file():
            fail(f"Picture {number} is missing.")
        if type(answer) is not int or not 0 <= answer < len(options):
            fail(f"Picture {number} needs an answer.")
        note = text(picture.get("note", ""), 200, f"The note on picture {number}", required=False)
        cleaned.append({"image": image, "answer": answer, "note": note})
    if len({picture["image"] for picture in cleaned}) != len(cleaned):
        fail("The same picture is in there twice.")
    return {"question": question, "options": options, "pictures": cleaned}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def translate_path(self, path):
        route = unquote(urlsplit(path).path)
        if route == "/suss/edit":
            return str(SITE / "tools/edit.html")
        found = super().translate_path(path)
        if not Path(found).exists() and Path(f"{found}.html").is_file():
            return f"{found}.html"
        return found

    def send_error(self, code, message=None, explain=None):
        if code != HTTPStatus.NOT_FOUND or self.command not in ("GET", "HEAD"):
            return super().send_error(code, message, explain)
        self.reply(HTTPStatus.NOT_FOUND, (SITE / "404.html").read_bytes(), "text/html; charset=utf-8")

    def reply(self, status, body, kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def check_caller(self, writing):
        """Keep other websites open in the same browser away from the editor."""
        port = self.server.server_port
        hosts = {f"localhost:{port}", f"127.0.0.1:{port}"}
        if self.headers.get("Host") not in hosts:
            raise Rejected(HTTPStatus.FORBIDDEN, "Open the editor from this computer.")
        if writing and self.headers.get("Origin") not in {f"http://{host}" for host in hosts}:
            raise Rejected(HTTPStatus.FORBIDDEN, "Only the editor can save the game.")

    def read_body(self, limit):
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Rejected(HTTPStatus.LENGTH_REQUIRED, "Nothing was sent.") from None
        if not 0 < length <= limit:
            self.close_connection = True
            raise Rejected(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "That’s too big to save.")
        return self.rfile.read(length)

    def api(self, action, writing=True):
        try:
            self.check_caller(writing)
            self.reply(HTTPStatus.OK, action())
        except Rejected as problem:
            # An unread body would be taken for the next request.
            self.close_connection = True
            self.reply(problem.status, {"error": str(problem)})

    def do_GET(self):
        if urlsplit(self.path).path == "/api/suss/game":
            return self.api(self.load_game, writing=False)
        super().do_GET()

    def do_POST(self):
        if urlsplit(self.path).path == "/api/suss/images":
            return self.api(self.save_image)
        self.send_error(HTTPStatus.NOT_FOUND)

    def do_PUT(self):
        if urlsplit(self.path).path == "/api/suss/game":
            return self.api(self.save_game)
        self.send_error(HTTPStatus.NOT_FOUND)

    def load_game(self):
        data = GAME.read_bytes()
        return {"version": version(data), "game": json.loads(data)}

    def save_image(self):
        data = self.read_body(MAX_IMAGE)
        # A random name, so the file name never hints at the answer.
        name = f"{secrets.token_hex(8)}.{image_extension(data)}"
        IMAGES.mkdir(parents=True, exist_ok=True)
        (IMAGES / name).write_bytes(data)
        return {"image": name}

    def save_game(self):
        try:
            sent = json.loads(self.read_body(MAX_GAME))
            game, based_on = sent["game"], sent["version"]
        except (ValueError, KeyError, TypeError):
            raise Rejected(HTTPStatus.BAD_REQUEST, "That game couldn’t be read.") from None

        with LOCK:
            if based_on != version(GAME.read_bytes()):
                raise Rejected(
                    HTTPStatus.CONFLICT,
                    "The game was changed somewhere else. Reload this page, then try again.",
                )
            game = clean_game(game)
            data = (json.dumps(game, indent=2, ensure_ascii=False) + "\n").encode()
            draft = GAME.with_suffix(".tmp")
            draft.write_bytes(data)
            os.replace(draft, GAME)

            used = {picture["image"] for picture in game["pictures"]}
            for file in IMAGES.glob("*"):
                if IMAGE_NAME.fullmatch(file.name) and file.name not in used:
                    file.unlink()
        return {"version": version(data)}


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError as problem:
        sys.exit(f"Can’t use port {port}: {problem.strerror}. Try: python3 tools/serve.py {port + 1}")
    print(f"site    http://localhost:{port}", flush=True)
    print(f"editor  http://localhost:{port}/suss/edit", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()
