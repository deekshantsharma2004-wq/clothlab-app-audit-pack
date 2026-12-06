"""Extract SAFE catalogue seed from the website data.json.

Copies ONLY: services (name/tagline/prices), offers, FAQs and public settings.
Never copies: sessionSecret, accounts, otps, orders, admin, whatsapp/phone.
Run: python3 scripts/extract-seed.py
"""
import json, pathlib

src_path = pathlib.Path(__file__).resolve().parents[2] / "clothlab-real-website" / "data.json"
out_path = pathlib.Path(__file__).resolve().parents[1] / "src" / "data" / "catalogue.json"

src = json.loads(src_path.read_text())
services, total = [], 0
for s in sorted(src["services"], key=lambda x: x.get("sortOrder", 0)):
    items = [{"name": it["name"], "group": it.get("group"), "price": it["price"],
              "xtraPrice": it.get("xtraPrice"),
              "variants": [{"name": v["name"], "note": v.get("note"), "price": v["price"],
                            "xtraPrice": v.get("xtraPrice")} for v in it.get("variants", [])]}
             for it in s["items"]]
    total += len(items)
    services.append({"slug": s["slug"], "name": s["name"], "tagline": s.get("tagline"),
                     "cardLine": s.get("cardLine"), "description": s.get("description"),
                     "priceFrom": s.get("priceFrom"), "unit": s.get("unit"),
                     "visible": s.get("visible", True), "items": items})

out = {
    "meta": {"source": "clothlab-real-website/data.json (services+offers+public settings only)",
             "extractedOn": "2026-12-06", "serviceCount": len(services), "itemCount": total},
    "settings": {"serviceArea": src["settings"].get("serviceArea"),
                 "deliveryWording": src["settings"].get("deliveryWording"),
                 "priceCaveat": src["settings"].get("priceCaveat"),
                 "instagram": src["settings"].get("instagram"),
                 "supportEmail": src["settings"].get("email"),
                 "features": src["settings"].get("features"),
                 "offerActive": src["settings"].get("offerActive")},
    "offers": [{"id": o["id"], "title": o["title"], "description": o["description"], "terms": o["terms"]}
               for o in src["offers"]],
    "services": services,
    "faqs": [{"id": f["id"], "question": f["question"], "answer": f["answer"]} for f in src["faqs"]],
}
out_path.write_text(json.dumps(out, indent=1, ensure_ascii=False))
print(f"services={len(services)} items={total} -> {out_path}")
assert total == 155, "ITEM COUNT MISMATCH — STOP"
