# Cursira

Dark pit-wall telemetry console (rebuilt 2026-12-13 after the light
minimalist build was rejected as too minimalist). Static Next.js export,
hand-written CSS, no backend. Demo clip pending, not in this build.
Data exported from the pitwall-ai repo:

    cd ~/workspace/pitwall-ai
    PYTHONPATH=src .venv/bin/python scripts/export_site_data.py

Preview locally (port 3100):

    cd ~/workspace/pitwall-site
    npm install
    npm run build
    python3 -m http.server 3100 --directory out
    # open http://localhost:3100/

Nothing is deployed. Deploy only on Kartikey's explicit yes after preview.
