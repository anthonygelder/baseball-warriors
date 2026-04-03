import http.server, os

os.chdir('/Users/anthonygelder/Documents/baseball-warriors')

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # silence logs

http.server.HTTPServer(('', 3000), Handler).serve_forever()
