# Static version of the shop

The site on Netlify is plain files, so it needs no server or database.

- **Products and prices:** edit `static_site/products.json`. Photos go in `media/products/`.
  Set `"available": false` to hide a product.
- **Pages:** edit the same templates as before (`core/templates`, `shop/templates`, `templates/base.html`).
- **WhatsApp number for orders:** `WHATSAPP_NUMBER` in `static_site/build.py`.
- **Preview:** `pip install -r requirements.txt`, `python static_site/build.py`, then
  `python -m http.server -d dist` and open http://localhost:8000.
