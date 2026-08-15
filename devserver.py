"""Dev-only static server.

Identical to `python -m http.server` except it forbids caching. Without this the
browser holds on to stale js/*.js between edits, which makes tests.html report
results for code that is no longer on disk.

Not needed to use the app - index.html opens straight from the filesystem.
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def lan_address():
    """Best guess at this machine's address on the local network."""
    import socket
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("8.8.8.8", 80))       # no packets sent, just picks the route
        return probe.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        probe.close()


if __name__ == "__main__":
    args = sys.argv[1:]
    lan = "lan" in args
    ports = [a for a in args if a.isdigit()]
    port = int(ports[0]) if ports else 8777

    if lan:
        # Bind every interface so a phone on the same Wi-Fi can reach it.
        # Anyone on your network can too, so use this for testing, not always.
        print("serving on http://%s:%d  (open this on your phone)" % (lan_address(), port))
        print("also http://localhost:%d" % port)
        ThreadingHTTPServer(("0.0.0.0", port), NoCacheHandler).serve_forever()
    else:
        print("serving on http://localhost:%d (no-cache)" % port)
        print("add 'lan' to let a phone on the same Wi-Fi connect: python devserver.py %d lan" % port)
        ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler).serve_forever()
