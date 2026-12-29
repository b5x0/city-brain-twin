"""Mount the presenter tour only in an explicitly opted-in session."""

import json
from pathlib import Path

import streamlit as st
from streamlit.components.v1 import html


def render_tour():
    if st.query_params.get("tour") != "1":
        return

    source = Path(__file__).with_name("tour.js").read_text(encoding="utf-8")
    script = json.dumps(source).replace("<", r"\u003c")
    # Run in the parent realm so timers and event listeners outlive this iframe.
    html(
        f"""<script>
        const host = window.parent;
        window.frameElement.tabIndex = -1;
        if (!host.__tripletPresenterTour) {{
            const script = host.document.createElement("script");
            script.textContent = {script};
            host.document.head.append(script);
            script.remove();
        }}
        </script>""",
        height=0,
    )
