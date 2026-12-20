"""Run the Lambda API locally using only Python's standard library."""

import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlsplit

from app.handlers.api import handle_event, local_event
from app.services.journey_store import InMemoryJourneyStore


class ApiHandler(BaseHTTPRequestHandler):
    store = InMemoryJourneyStore()

    def _handle(self) -> None:
        content_length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(content_length).decode("utf-8") if content_length else None
        parsed_url = urlsplit(self.path)
        query = {key: values[0] for key, values in parse_qs(parsed_url.query, keep_blank_values=True).items() if values}
        headers = {key: value for key, value in self.headers.items()}
        result = handle_event(local_event(self.command, parsed_url.path, body, headers, query), self.store)
        encoded = result["body"].encode("utf-8")
        self.send_response(result["statusCode"])
        for key, value in result["headers"].items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        if encoded:
            self.wfile.write(encoded)

    do_GET = _handle
    do_POST = _handle
    do_PATCH = _handle
    do_OPTIONS = _handle

    def log_message(self, fmt: str, *args: object) -> None:
        print("%s - %s" % (self.address_string(), fmt % args))


if __name__ == "__main__":
    server = HTTPServer(("127.0.0.1", 8000), ApiHandler)
    print("Frostline API running at http://127.0.0.1:8000")
    print("Ctrl+C to stop. Journey writes use temporary in-memory storage.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
