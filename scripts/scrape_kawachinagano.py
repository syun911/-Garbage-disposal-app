import re
import urllib.request

BASE = "https://www.city.kawachinagano.lg.jp"
URLS = [
    "https://www.city.kawachinagano.lg.jp/soshiki/15/1808.html",
    "https://www.city.kawachinagano.lg.jp/soshiki/15/",
]

def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")

for url in URLS:
    print("===", url)
    html = fetch(url)
    for m in re.finditer(r'href="([^"]+)"', html):
        h = m.group(1)
        if ".pdf" in h.lower() or "attachment" in h:
            print(h if h.startswith("http") else BASE + h)
