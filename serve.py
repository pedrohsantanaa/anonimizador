#!/usr/bin/env python3
"""Servidor local do AnonimizaDoc com cabeçalhos de segurança.

Uso:
    python serve.py
    python serve.py --port 8080
    python serve.py --bind 0.0.0.0 --port 8080

O servidor expõe apenas os arquivos estáticos do diretório atual. Não há
upload, API ou registro de conteúdo documental.
"""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self'; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "form-action 'self'; "
    "frame-ancestors 'none'"
)

SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
}


class AnonimizaHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }

    def end_headers(self):
        for name, value in SECURITY_HEADERS.items():
            self.send_header(name, value)
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, "Não encontrado")
        return None


def main():
    parser = argparse.ArgumentParser(description="Servidor local do AnonimizaDoc")
    parser.add_argument("--port", type=int, default=8000, help="porta (padrão: 8000)")
    parser.add_argument("--bind", default="127.0.0.1", help="endereço de escuta (padrão: 127.0.0.1)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.bind, args.port), AnonimizaHandler)
    print(f"AnonimizaDoc disponível em http://{args.bind}:{args.port}/")
    print("Pressione Ctrl+C para encerrar.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
