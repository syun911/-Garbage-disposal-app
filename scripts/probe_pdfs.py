import io
import urllib.request
from pypdf import PdfReader

PDFS = [
    45441, 46712, 46713, 46749, 44497, 44622, 45380, 46661,
    34463, 34464, 39259, 39260, 37953, 28351, 29825,
]

for aid in PDFS:
    url = f"https://www.city.kawachinagano.lg.jp/uploaded/attachment/{aid}.pdf"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=20).read()
        r = PdfReader(io.BytesIO(data))
        text = "\n".join((p.extract_text() or "") for p in r.pages)
        t = text.replace("\n", " ").strip()
        print(aid, "pages", len(r.pages), "chars", len(t), "sample:", t[:80].replace("\n", " "))
    except Exception as e:
        print(aid, "ERR", e)
