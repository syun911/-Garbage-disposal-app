import io
import sys
import urllib.request
from pypdf import PdfReader

url = sys.argv[1]
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
data = urllib.request.urlopen(req, timeout=30).read()
r = PdfReader(io.BytesIO(data))
text = "\n".join((p.extract_text() or "") for p in r.pages)
out = sys.argv[2] if len(sys.argv) > 2 else None
if out:
    open(out, "w", encoding="utf-8").write(text)
else:
    print(text[:5000])
