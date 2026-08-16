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


def open_when_ready(port):
    """Open a browser once the socket is actually accepting connections.

    Launching the browser before the server binds gives a connection error and
    a page the user then has to reload by hand, which is the exact confusion
    this script exists to avoid. The query string differs every run so no
    cached copy can be served in place of the current one.
    """
    import random
    import threading
    import time
    import webbrowser

    def go():
        for _ in range(50):
            try:
                import socket
                probe = socket.create_connection(("127.0.0.1", port), 0.2)
                probe.close()
                break
            except OSError:
                time.sleep(0.1)
        webbrowser.open("http://localhost:%d/index.html?v=%d" % (port, random.randrange(10 ** 9)))

    threading.Thread(target=go, daemon=True).start()


if __name__ == "__main__":
    args = sys.argv[1:]
    lan = "lan" in args
    launch = "open" in args
    ports = [a for a in args if a.isdigit()]
    port = int(ports[0]) if ports else 8777

    host = "0.0.0.0" if lan else "127.0.0.1"
    # flush=True because this output is the whole point when serving to a
    # phone, and Python buffers stdout the moment it is not a terminal.
    if lan:
        # Bind every interface so a phone on the same Wi-Fi can reach it.
        # Anyone on your network can too, so use this for testing, not always.
        print("", flush=True)
        print("    ON YOUR PHONE, GO TO:   http://%s:%d" % (lan_address(), port), flush=True)
        print("", flush=True)
        print("    (Windows may ask to allow Python through the firewall.", flush=True)
        print("     Say yes for private networks, or the phone cannot connect.)", flush=True)
        print("", flush=True)
    print("serving on http://localhost:%d (no-cache)" % port, flush=True)
    if not lan:
        print("add 'lan' to let a phone on the same Wi-Fi connect: python devserver.py %d lan" % port,
              flush=True)

    if launch:
        open_when_ready(port)

    ThreadingHTTPServer((host, port), NoCacheHandler).serve_forever()
