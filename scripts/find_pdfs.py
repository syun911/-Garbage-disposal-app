import re
import urllib.request

BASE = "https://www.city.kawachinagano.lg.jp"
START = [
    "https://www.city.kawachinagano.lg.jp/soshiki/15/1808.html",
    "https://www.city.kawachinagano.lg.jp/life/1/6/35/",
    "https://www.city.kawachinagano.lg.jp/soshiki/15/",
]

seen = set()
queue = list(START)

while queue and len(seen) < 30:
    url = queue.pop(0)
    if url in seen:
        continue
    seen.add(url)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        html = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", "replace")
    except Exception as e:
        print("ERR", url, e)
        continue
    for m in re.finditer(r'href="(/[^"]+)"', html):
        path = m.group(1)
        if path.endswith(".pdf"):
            print(BASE + path)
        if path.startswith("/soshiki/15/") and path.endswith(".html") and path not in seen:
            queue.append(BASE + path)
